// Blender products from tools/ship/ironworks.py. The source record at
// the end of each packet belongs to the model (GPT Image / Tripo AI).
// Positions use 40 mm ticks. Do not let torn or mismatched stock hide
// the low-detail, always available collision surface.
import * as T from 'three'
import { modelRequest } from './modelrequest.js'

function check(ok) {
  if (!ok) throw Error('Invalid foundry stock')
}
function unpack(bytes) {
  const header = new DataView(bytes)
  check(header.getUint32(0) === 0x46525931)
  let offset = 32
  const blocks = []
  for (let i = 0; i < 7; i++) {
    const length = header.getUint32(4 + i * 4, true)
    check(length > 0 && length <= 4194304 && offset + length <= bytes.byteLength)
    blocks.push(new Uint8Array(bytes, offset, length))
    offset += length
  }
  check(offset === bytes.byteLength)
  const geometry = blocks.slice(0, 3).map((b) => {
    const info = new DataView(bytes, b.byteOffset, b.length)
    const n = info.getUint32(0, true),
      m = info.getUint32(4, true)
    check(n > 0 && n < 65536 && m > 0 && m % 3 === 0 && 8 + n * 20 + m * 2 === b.length)
    const index = new Uint16Array(bytes, b.byteOffset + 8 + n * 20, m)
    const xyz = new Float32Array(n * 3),
      norm = new Int16Array(n * 3)
    const uv = new Uint16Array(n * 2),
      tint = new Uint8Array(n * 4)
    for (let i = 0; i < m; i++) check(index[i] < n)
    for (let i = 0; i < n; i++) {
      const k = i * 20 + 8
      for (let q = 0; q < 3; q++) {
        xyz[3 * i + q] = info.getInt16(k + q * 2, true) / 25
        norm[3 * i + q] = info.getInt16(k + 6 + q * 2, true)
      }
      for (let q = 0; q < 2; q++) uv[2 * i + q] = info.getUint16(k + 12 + q * 2, true)
      tint.set(b.subarray(k + 16, k + 20), i * 4)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(xyz, 3))
    geo.setAttribute('normal', new T.BufferAttribute(norm, 3, true))
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2, true))
    geo.setAttribute('milled', new T.BufferAttribute(tint, 4, true))
    geo.setIndex(new T.BufferAttribute(index, 1))
    geo.computeBoundingSphere()
    return geo
  })
  return { geometry, images: blocks.slice(3, 6) }
}

export function ironStock(url) {
  return modelRequest(url, async (response) => {
    const { geometry, images } = unpack(await response.arrayBuffer())
    const textures = []
    function release() {
      for (const g of geometry) g.dispose()
      for (const tex of textures)
        if (tex) {
          tex.dispose()
          tex.image.close()
        }
    }
    const status = await Promise.allSettled(
      images.map(async (data, i) => {
        const frame = await createImageBitmap(new Blob([data], { type: 'image/jpeg' }), {
          imageOrientation: 'flipY',
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none',
        })
        const tex = (textures[i] = new T.Texture(frame))
        check(frame.width === 2048 && frame.height === 2048)
        tex.flipY = false
        tex.anisotropy = 6
        tex.colorSpace = i ? T.NoColorSpace : T.SRGBColorSpace
        tex.needsUpdate = true
      }),
    )
    if (status.some((r) => r.status === 'rejected')) {
      release()
      throw Error('Missing foundry image')
    }
    const [map, normalMap, iron] = textures
    const material = new T.MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap: iron,
      metalnessMap: iron,
      roughness: 1,
      metalness: 1,
      normalScale: new T.Vector2(0.84, 0.84),
    })
    material.addEventListener('dispose', release)
    return { geometry, material }
  })
}

// UVs belong only to the casting. The new trim uses linear metal
// colours, with a separate emission mask for inspection windows and lamps.
export function paintIron(shader, emission = 'totalEmissiveRadiance+=trim*filament*3.4;') {
  const varying = 'varying vec4 alloy; varying vec3 yardPoint,yardNormal;\n'
  shader.vertexShader =
    'attribute vec4 milled; ' +
    varying +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    alloy=milled;
    yardPoint=(instanceMatrix*vec4(position,1.)).xyz;
    yardNormal=normalize(mat3(instanceMatrix)*normal);
 `,
    )
  shader.fragmentShader =
    varying +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
    #include <map_fragment>
    float worked=step(.002,alloy.w);
    float filament=step(.5,alloy.w);
    vec3 trim=pow(alloy.rgb,vec3(2.2));
    diffuseColor.rgb=mix(diffuseColor.rgb*1.155,trim,worked);
 `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
    #include <roughnessmap_fragment>
    roughnessFactor=mix(clamp(roughnessFactor*.91,.27,.79),.43,worked);
 `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `
    #include <metalnessmap_fragment>
    metalnessFactor=mix(clamp(metalnessFactor,.27,.82),.57,worked);
 `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
    vec3 machinedNormal=normal;
    #include <normal_fragment_maps>
    normal=mix(normal,machinedNormal,worked);
 `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
    ${emission}
 `,
      )
}

// Select in projectObject's LOD pass, before Three uploads any instance
// matrices. The angular span, including optical zoom, remains meaningful
// when the whole installation is rescaled along a long sightline.
export function ironBatch({ material, geometry }, poses, name) {
  const branch = new T.LOD()
  branch.name = name
  branch.raycast = () => {}
  const at = new T.Vector3(),
    eye = new T.Vector3()
  const centers = poses.map(({ matrix, center }) => center.clone().applyMatrix4(matrix))
  const widths = poses.map(({ matrix }) => matrix.getMaxScaleOnAxis() * 1000)
  const objects = geometry.map((g, rank) => {
    const batch = new T.InstancedMesh(g, material, poses.length)
    batch.name = name + ' / LOD ' + rank
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    batch.frustumCulled = false
    batch.raycast = () => {}
    branch.add(batch)
    return batch
  })
  const last = new Int8Array(poses.length).fill(-1)
  const span = new Float32Array(poses.length)
  branch.update = (cam) => {
    const scale = branch.matrixWorld.getMaxScaleOnAxis()
    const h = cam.projectionMatrix.elements[5] * 0.5
    eye.setFromMatrixPosition(cam.matrixWorld)
    let dirty = false
    for (let j = 0; j < poses.length; j++) {
      at.copy(centers[j]).applyMatrix4(branch.matrixWorld)
      span[j] = (h * widths[j] * scale) / Math.max(0.00001, at.distanceTo(eye))
      const level =
        span[j] > (last[j] === 0 ? 0.211 : 0.252) ? 0 : span[j] > (last[j] === 2 ? 0.074 : 0.054) ? 1 : 2
      if (last[j] !== level) {
        dirty = true
        last[j] = level
      }
    }
    if (!dirty) return
    for (const b of objects) b.count = 0
    for (let j = 0; j < poses.length; j++) {
      const b = objects[last[j]]
      b.setMatrixAt(b.count++, poses[j].matrix)
    }
    for (const b of objects) {
      b.visible = b.count > 0
      if (b.visible) b.instanceMatrix.needsUpdate = true
    }
  }
  return {
    branch,
    release() {
      branch.removeFromParent()
      for (const obj of objects) obj.dispose()
      material.dispose()
    },
  }
}
