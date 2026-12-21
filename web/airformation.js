import * as T from 'three'
import { decode } from './keel.js'

// Split corners before tagging a mechanism. Exporters are free to
// share a vertex between a stationary shell and a moving part.
export function flightMeshes(bytes, profile) {
  const { layers } = decode(bytes, null)
  const kinds = { fixed: 0, tilt: 1, link: 2, shoe: 3 }
  let triangles = 0
  const result = layers.map((g, slot) => {
    const shape = g.toNonIndexed()
    g.dispose()
    shape.deleteAttribute('uv')
    const n = shape.attributes.position.count
    const hinge = new Float32Array(n * 4)
    const stamped = new Uint8Array(n)
    for (const { group, steel, light } of profile.parts) {
      const range = slot ? light : steel
      if (!range) continue
      const [start, length] = range
      const { pivot, motion, drop } = profile.groups[group]
      if (
        !Object.hasOwn(kinds, motion) ||
        !Array.isArray(pivot) ||
        pivot.length !== 3 ||
        !pivot.every(Number.isFinite) ||
        (motion === 'shoe' && !Number.isFinite(drop)) ||
        !Number.isInteger(start) ||
        !Number.isInteger(length) ||
        start % 3 ||
        length < 3 ||
        start < 0 ||
        start + length > n ||
        length % 3
      )
        throw Error('航行舰模关节数据不符')
      for (let i = start; i < start + length; i++) {
        if (stamped[i]) throw Error('航行舰模分组重叠')
        stamped[i] = 1
        hinge.set(pivot, i * 4)
        if (motion === 'shoe') hinge[i * 4] = drop
        hinge[i * 4 + 3] = kinds[motion]
      }
    }
    if (stamped.includes(0)) throw Error('航行舰模不完整')
    triangles += n / 3
    shape.setAttribute('airHinge', new T.BufferAttribute(hinge, 4))
    return shape
  })
  if (triangles !== profile.triangles) throw Error('航行舰模大小不符')
  return result
}

function steering(material, metal, lights) {
  material.onBeforeCompile = (shader) => {
    const project = `
       // In model space the lift fan hinges are parallel to the wing.
       // A strut rotates about its upper pin. Its sole stays horizontal.
       float turn=0.;
       if(airHinge.w==1.)turn=attitude.x+sign(airHinge.x)*attitude.y;
       if(airHinge.w>=2.)turn=sign(airHinge.z)*attitude.z;
       float a=sin(turn), b=cos(turn);
       mat2 hingeMatrix=mat2(b,a,-a,b);
    `
    let body = shader.vertexShader
    if (metal)
      body = body.replace(
        '#include <beginnormal_vertex>',
        project +
          '\n#include <beginnormal_vertex>\nif(airHinge.w==1.||airHinge.w==2.)objectNormal.yz=hingeMatrix*objectNormal.yz;',
      )
    body = body.replace(
      '#include <begin_vertex>',
      (metal ? '' : project) +
        `
        #include <begin_vertex>
        if(airHinge.w==3.){
          float drop=airHinge.x;
          transformed.yz+=drop*vec2(b-1.,a);
        }else if(airHinge.w>0.){
          transformed.yz=airHinge.yz+hingeMatrix*(position.yz-airHinge.yz);
        }
    `,
    )
    if (lights)
      body = body.replace(
        '#include <color_vertex>',
        `
       #include <color_vertex>
       vColor.rgb*= airHinge.w==1.?max(.026,fanPower):position.z>4.4?attitude.w:1.;
    `,
      )
    shader.vertexShader = 'attribute vec4 airHinge, attitude;\nattribute float fanPower;\n' + body
  }
  material.customProgramCacheKey = () => 'formation-' + Number(metal) + '-' + Number(lights)
}

// Estimate apparent wingspan in physical pixels. Keep nearby planes
// intact even out of frame, since they can shadow the landing pad.
// Stay on the fine mesh a little longer when leaving the view.
export function detailedShip(camera, pixelsHigh, position, attached) {
  const eye = camera.matrixWorldInverse.elements
  const { x, y, z } = position
  const depth = -(eye[2] * x + eye[6] * y + eye[10] * z + eye[14])
  const distance = camera.position.distanceTo(position)
  if (distance < 205) return true
  const projection = camera.projectionMatrix.elements
  if (depth < 1 || 17.15 * pixelsHigh * projection[5] < depth * (attached ? 98 : 121)) return false
  const side = eye[0] * x + eye[4] * y + eye[8] * z + eye[12]
  const up = eye[1] * x + eye[5] * y + eye[9] * z + eye[13]
  const extra = attached ? 58 : 27
  return Math.abs(side) < depth / projection[0] + extra && Math.abs(up) < depth / projection[5] + extra
}

// Two material batches for the whole wing. Share the static arrays,
// never an active camera's stream of poses with another viewport.
export function formation({ traffic, rig }, maxShips = 16) {
  const root = new T.Group()
  root.name = 'Distant dropships'
  const pose = new T.InstancedBufferAttribute(new Float32Array(4 * maxShips), 4)
  const power = new T.InstancedBufferAttribute(new Float32Array(maxShips), 1)
  pose.setUsage(T.DynamicDrawUsage)
  power.setUsage(T.DynamicDrawUsage)
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  steering(depth, false, false)
  for (const [slot, base] of traffic.entries()) {
    const shape = new T.BufferGeometry()
    for (const [name, attr] of Object.entries(base.attributes)) shape.setAttribute(name, attr)
    shape.setAttribute('attitude', pose)
    shape.setAttribute('fanPower', power)
    const material = slot
      ? new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
      : new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.49 })
    steering(material, !slot, !!slot)
    const layer = new T.InstancedMesh(shape, material, maxShips)
    layer.instanceMatrix.setUsage(T.DynamicDrawUsage)
    layer.count = 0
    layer.frustumCulled = false
    if (!slot) {
      layer.receiveShadow = layer.castShadow = true
      layer.customDepthMaterial = depth
    }
    root.add(layer)
  }
  let count = 0
  const matrix = new T.Matrix4()
  const rotation = new T.Euler(0, 0, 0, 'YXZ')
  const scale = new T.Vector3().setScalar(rig.scale)
  return {
    root,
    begin() {
      count = 0
    },
    add(position, ship) {
      if (!traffic.length || count >= maxShips) return false
      rotation.set(ship.pitch, -ship.yaw, ship.bank, 'YXZ')
      matrix.makeRotationFromEuler(rotation).scale(scale).setPosition(position)
      for (const layer of root.children) layer.setMatrixAt(count, matrix)
      const fold = 1 - Math.min(1, Math.max(0, ship.gear))
      pose.setXYZW(
        count,
        Math.min(1, Math.max(0, ship.tilt)) * Math.PI * 0.5,
        ship.bank * 0.155,
        1.437 * fold * fold * (3 - 2 * fold),
        0.016 + 1.54 * ship.thrust,
      )
      power.setX(count, ship.lift * 1.35 + ship.thrust * 0.23)
      count++
      return true
    },
    finish() {
      root.visible = count > 0
      for (const layer of root.children) {
        layer.count = count
        if (count) layer.instanceMatrix.needsUpdate = true
      }
      if (count) pose.needsUpdate = power.needsUpdate = true
    },
    dispose() {
      for (const layer of root.children) {
        layer.dispose()
        layer.geometry.dispose()
        layer.material.dispose()
      }
      depth.dispose()
      root.clear()
      root.removeFromParent()
    },
  }
}
