import { fireUniforms, reflectedFire, hullLighting, orbitalReflection } from './battlelight.js'
import { modelRequest } from './modelrequest.js'
// Optional Blender-made assembly. The stock ship (including drives, fit
// changes and all controls) stays usable while the fetch is in flight.
import * as T from 'three'
import { machine, rollSteel, steel } from './steel.js'

export function plating(material) {
  const original = material.map
  if (!original) return
  const canvas = original.image
  const g = canvas.getContext('2d')
  let state = 832912
  const r = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  const n = canvas.width
  // Carbon deposits behind vents, marks from handling and small abrasions
  // use the hull-space coordinates of the base model.
  for (let j = 0; j < 850; j++) {
    const x = n * r(),
      y = n * r(),
      w = 15 + r() ** 3 * 112,
      h = 1 + r() ** 3 * 19
    const shade = g.createLinearGradient(x, y, x + w, y)
    shade.addColorStop(0, 'rgba(39,31,26,0)')
    shade.addColorStop(0.83, 'rgba(53,51,46,' + (0.08 + r() * 0.24) + ')')
    shade.addColorStop(1, 'rgba(44,28,18,0)')
    g.fillStyle = shade
    g.fillRect(x, y, w, h)
    g.fillStyle = '#111a2580'
    if (j % 7 === 0) g.fillRect(x + w * 0.82, y, 3, h)
  }
  for (let i = 0; i < 5300; i++) {
    g.fillStyle = i % 3 ? '#171e2a54' : '#fffffcb0'
    g.fillRect(r() * n, r() * n, 1 + r() ** 4 * 32, 0.4 + r() * 1.7)
  }
  original.needsUpdate = true
  material.bumpMap = original
  material.roughness = 0.54
  material.metalness = 0.25
}

// The procedural paint represents only a few centimetres of relief on a
// 160 m hull. Keep it in proportion at both tactical and inspection scales.
export function finish(material, base, stripe = null, plates = false, pitch = 1) {
  const detailed = plates && steel(material)
  const fire = fireUniforms()
  const lighting = hullLighting()
  const scale = new T.Vector3()
  material.onBeforeRender = (_renderer, _scene, _camera, _geometry, mesh) => {
    fire.use(_scene)
    lighting.use(_scene)
    material.bumpScale = 0.005 * scale.setFromMatrixScale(mesh.matrixWorld).x
  }
  material.customProgramCacheKey = () =>
    (base ? 'carrier' : stripe ? 'insignia' : 'ceramic') + (detailed ? '-machined2' : '')
  material.onBeforeCompile = (shader) => {
    fire.wire(shader)
    lighting.wire(shader)
    if (detailed) machine(shader, pitch)
    if (base)
      shader.vertexShader =
        'attribute float occlusion;\n' +
        shader.vertexShader.replace(
          '#include <color_vertex>',
          '#include <color_vertex>\n vColor.rgb *= .27+.73*occlusion;',
        )
    if (stripe) {
      shader.uniforms.enamel = stripe
      shader.vertexShader =
        'attribute float stripe;uniform vec3 enamel;\n' +
        shader.vertexShader.replace(
          '#include <color_vertex>',
          `#include <color_vertex>
      if(enamel.r>=0. && stripe>.5) {
        float strongest=max(max(vColor.r,vColor.g),vColor.b);
        vColor.rgb=enamel*clamp(strongest+.12,.15,1.);
      }`,
        )
    }
    // Broad cold fill reflected by the nearby planet and a warm glancing
    // highlight keep seam and paint detail readable on the unlit side.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 look=normalize(vViewPosition);
      float glancing=pow(1.-clamp(dot(normal,look),0.,1.),3.1);
      if (hasSun) {
        ${orbitalReflection}
      } else {
        float warmEdge=smoothstep(-.45,.69,dot(normal,normalize(vec3(.34,.63,-.21))));
        vec3 reflection=mix(vec3(.093,.21,.32),vec3(.55,.395,.185),warmEdge);
        vec3 canopy=reflect(-look,normal);
        float horizon=dot(canopy,normalize(vec3(-.17,.98,.24)));
        float sheen=.8*exp2(-abs(horizon-.28)*8.)+.52*exp2(-abs(horizon-.43)*42.);
        vec3 foil=mix(vec3(.032),diffuseColor.rgb,metalnessFactor);
        outgoingLight+=foil*sheen*(1.14-roughnessFactor)*vec3(.64,.89,1.05);
        outgoingLight+=reflection*glancing*(.294+.85*diffuseColor.rgb);
        outgoingLight+=diffuseColor.rgb*vec3(.067,.085,.126);
      }
      ${reflectedFire}
      #include <opaque_fragment>
    `,
    )
  }
  material.needsUpdate = true
}

// All channels of the packed paint are 8-bit sRGB. Use Three's transfer
// curve once per code value, including its Float32 rounding at upload.
const linear = Float32Array.from({ length: 256 }, (_, i) => {
  const v = i / 255
  return new T.Color().setRGB(v, v, v, T.SRGBColorSpace).r
})

// See tools/ship/forge.py. Positions use signed 16-bit coordinates. Hard
// normals and vertex paint occupy three bytes each. Indices are uint32.
export function decode(data, baseCount) {
  const view = new DataView(data)
  let offset = 0
  function word() {
    const w = view.getUint32(offset, true)
    offset += 4
    return w
  }
  const magic = word(),
    count = word()
  if (baseCount === null) {
    if (magic !== 0x31465753) throw Error('Fleet mesh mismatch')
    baseCount = count
  } else if (magic !== 0x314b5753 || baseCount !== count) throw Error('Hull revision mismatch')
  const sizes = [
    [word(), word()],
    [word(), word()],
  ]
  const wear = new Uint8Array(data, offset, baseCount)
  offset += (baseCount + 3) & ~3
  if (sizes.reduce((n, [v, i]) => n + v * 12 + i * 4, offset) !== data.byteLength)
    throw Error('Incomplete assembly')
  const layers = sizes.map(([v, i], lit) => {
    const position = new Float32Array(v * 3),
      normal = new Int8Array(v * 3),
      color = new Float32Array(v * 3)
    const uv = new Float32Array(v * 2)
    for (let j = 0; j < v; j++, offset += 12) {
      const a = j * 3
      const x = (position[a] = view.getInt16(offset, true) / 5700)
      const y = (position[a + 1] = view.getInt16(offset + 2, true) / 5700)
      const z = (position[a + 2] = view.getInt16(offset + 4, true) / 5700)
      const nx = Math.abs((normal[a] = view.getInt8(offset + 6)))
      const ny = Math.abs((normal[a + 1] = view.getInt8(offset + 7)))
      const nz = Math.abs((normal[a + 2] = view.getInt8(offset + 8)))
      uv[2 * j] = (nx > ny && nx > nz ? z : x) / 2.48
      uv[2 * j + 1] = (ny > nx && ny > nz ? z : y) / 2.48
      color[a] = linear[view.getUint8(offset + 9)]
      color[a + 1] = linear[view.getUint8(offset + 10)]
      color[a + 2] = linear[view.getUint8(offset + 11)]
    }
    const geo = new T.BufferGeometry()
    geo.setIndex(new T.BufferAttribute(new Uint32Array(data, offset, i), 1))
    offset += i * 4
    geo.setAttribute('position', new T.BufferAttribute(position, 3))
    geo.setAttribute('color', new T.BufferAttribute(color, 3))
    if (!lit) {
      geo.setAttribute('normal', new T.BufferAttribute(normal, 3, true))
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
    }
    return geo
  })
  return { wear, layers }
}

let buffer
const attachments = new WeakMap()
export function attachKeel(ship) {
  if (!attachments.has(ship)) attachments.set(ship, assemble(ship))
  return attachments.get(ship)
}

async function assemble(ship) {
  if (typeof document === 'undefined') return false
  try {
    const base = ship.children[0]
    const count = base.geometry.attributes.position.count
    buffer ??= modelRequest(new URL('./media/keel.bin', import.meta.url), async (r) => {
      const data = await r.arrayBuffer()
      return { data, initial: decode(data, count) }
    })
    const [packet] = await Promise.all([buffer, rollSteel()])
    const { wear, layers } = packet.initial || decode(packet.data, count)
    packet.initial = null
    const solid = base.material
    plating(solid)
    const shell = solid.clone()
    shell.roughness = 0.52
    base.geometry.setAttribute('occlusion', new T.BufferAttribute(wear, 1, true))
    finish(solid, true, null, true)
    finish(shell, false, null, true)
    const parts = new T.Mesh(layers[0], shell),
      lights = new T.Mesh(layers[1], new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
    parts.name = 'Machined exterior'
    lights.name = 'Observation decks'
    ship.add(parts, lights)
    return true
  } catch (err) {
    buffer = null
    console.warn('Using stock frigate.', err)
    return false
  }
}
