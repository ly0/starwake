import * as T from 'three'
import { modelRequest } from './modelrequest.js'
import { unpackCastings } from './castingstock.js'

// Crosspiece between the two original rows of windscreen panes. Keep
// the glazing, camera, longitudinal ribs and all flight surfaces fixed.
// A shallow clamping strip replaces the heavy round seal here. Reshape
// both rows of end fittings on the shared airframe, including its outside.
export function fitPressureShell(geometry) {
  const { position, normal } = geometry.attributes
  const n = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    // The baked hand rest under the new grip must have the same width
    // as its replacement. The rounded joint and column stay in place.
    const seat = Math.sign(x) * 0.435
    if (
      Math.abs(x - seat) < 0.075 &&
      Math.abs(x - seat) > 0.061 &&
      Math.abs(z + 2.878) < 0.028 &&
      y > 0.682 &&
      y < 0.727
    ) {
      position.setXYZ(i, seat + (x - seat) * 0.612, y - 0.021, z + 0.012)
      n.fromBufferAttribute(normal, i)
      n.x /= 0.612
      n.normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
      continue
    }
    if (Math.abs(z + 2.799) > 0.033 || Math.abs(x) > 0.806) continue
    const slope = -Math.sign(x) * (0.066 / 0.789)
    const p = 1.297 + x * slope
    if (Math.abs(y - p) > 0.051) continue
    const k = 0.335
    position.setXYZ(i, x, p + k * (y - p), -2.799 + k * (z + 2.799))
    n.fromBufferAttribute(normal, i)
    n.x = k * n.x - (1 - k) * slope * n.y
    n.normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
  }
  geometry.computeBoundingSphere()
}

const seats = {
  primary: 2,
  wing: 4,
  lower: 8,
  crown: 4,
  gasket: 6,
  throttle: 1,
  dial: 8,
  rocker: 12,
  handle: 2,
  lever: 2,
}
let parts
export function seatStock() {
  parts ??= modelRequest(new URL('./media/descent/inlay.bin', import.meta.url), async (r) =>
    readStock(await r.arrayBuffer()),
  ).catch((e) => {
    parts = undefined
    throw e
  })
  return parts
}

export function readStock(raw) {
  const stock = unpackCastings(raw, seats)
  const faces = [],
    offsets = [],
    n = [],
    rgb = [],
    emit = []
  const p = new T.Vector3()
  const a = new T.Vector3()
  const q = new T.Quaternion()
  const m = new T.Matrix4()
  function mount(key, position, rotation) {
    const member = stock.get(key)
    const { pos, nrm, col, code, index } = member
    const start = offsets.length / 3
    for (let i = 0; i < pos.length; i += 3) {
      p.fromArray(pos, i).multiplyScalar(0.002).applyQuaternion(rotation).add(position)
      offsets.push(p.x, p.y, p.z)
      p.fromArray(nrm, i).applyQuaternion(rotation).normalize()
      n.push(Math.round(127 * p.x), Math.round(127 * p.y), Math.round(127 * p.z))
      rgb.push(col[i], col[i + 1], col[i + 2])
      emit.push(code[2 * (i / 3)] === 2 ? 255 : 0)
    }
    for (const id of index) faces.push(start + id)
  }
  function front(key, x, y, z, tilt = 0, roll = 0) {
    q.setFromEuler(new T.Euler(tilt, 0, roll))
    mount(key, a.set(x, y, z), q)
  }
  function strut(key, from, to, out, dist = 0) {
    const b = new T.Vector3(...from),
      e = new T.Vector3(...to)
    const axis = e.clone().sub(b).normalize()
    const side = new T.Vector3().crossVectors(new T.Vector3(...out), axis).normalize()
    const toward = new T.Vector3().crossVectors(axis, side)
    q.setFromRotationMatrix(m.makeBasis(axis, side, toward))
    for (const t of [0.25, 0.75]) mount(key, a.copy(b).lerp(e, t).addScaledVector(toward, dist), q)
  }
  for (const s of [-1, 1]) {
    const x = s * 0.435
    front('handle', x, 0.682, -2.866)
    front('lever', s * 0.034, 0.804, -2.739, -0.22)
    for (let j = 0; j < 6; j++) front('rocker', s * 0.755, 0.63, -2.983 + j * 0.093, -Math.PI / 2)
    front('primary', x, 0.822, -2.989, -0.22)
    const joint = [0, 1.297, -2.799],
      corner = [s * 0.789, 1.231, -2.799]
    strut('crown', s < 0 ? corner : joint, s < 0 ? joint : corner, [0, 0, 1])
    for (const i of [-1, 1]) {
      front('wing', x + i * 0.243, 0.818, -3.002, -0.22)
      for (const h of [-1, 1]) {
        front('lower', x + i * (h < 0 ? 0.125 : 0.212), 0.627, -2.981, -0.095)
        front('dial', x + i * 0.273, 0.623 + h * 0.038, -2.966, 0, i * 0.48)
      }
    }
    strut('gasket', [s * 0.736, 0.861, -3.569], [s * 0.789, 1.231, -2.799], [0, -1, 0.55], 0.029)
  }
  strut('gasket', [0, 0.902, -3.569], [0, 1.297, -2.799], [0, -1, 0.55], 0.041)
  front('throttle', 0, 0.72, -2.973, -Math.PI / 2)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(offsets, 3))
  g.setAttribute('normal', new T.Int8BufferAttribute(n, 3, true))
  g.setAttribute('color', new T.Uint8BufferAttribute(rgb, 3, true))
  g.setAttribute('lamp', new T.Uint8BufferAttribute(emit, 1, true))
  g.setIndex(faces)
  g.computeBoundingSphere()
  return g
}

// The cabin is usually in the shadow of the pressure hull. Local
// illumination from the MFDs falls off across the coaming and the
// fasteners catch the moving exterior light as the hull banks.
function trimMaterial() {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0.34,
  })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float lamp; varying float liveKey; varying vec3 cabinPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       liveKey=lamp;
       cabinPoint=position;`,
      )
    shader.fragmentShader =
      'varying float liveKey; varying vec3 cabinPoint;\n' +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
       // Break the mirror finish on the stamped parts. Filter the
       // brushing out once it drops under a pixel.
       vec2 grain=cabinPoint.xy*vec2(237.,1191.);
       float polish=(.5+.5*sin(grain.y+sin(1.2*grain.x)))*clamp(1.-fwidth(grain.y)*.28,0.,1.);
       roughnessFactor-=.107*polish;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
       float falloff=exp2(-7.*abs(cabinPoint.y-.819));
       float edge=pow(clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
       vec3 wash=mix(vec3(.10,.158,.22),vec3(.16,.30,.48),falloff);
       totalEmissiveRadiance+=diffuseColor.rgb*(wash+vec3(1.63)*liveKey);
       totalEmissiveRadiance+=vec3(.011,.023,.036)*edge;`,
        )
  }
  return material
}

// The stock backplate and the seven live displays are available immediately,
// including when the separately cached high resolution fittings fail to load.
export function installTrim(group) {
  let alive = true,
    detail
  seatStock()
    .then((g) => {
      if (!alive) return
      detail = new T.Mesh(g.clone(), trimMaterial())
      detail.name = 'Sandpiper instrument retainers'
      group.add(detail)
    })
    .catch(() => {})
  return {
    blocks(probe, distance) {
      if (!detail) return false
      const rim = probe.intersectObject(detail, false)[0]
      return rim && rim.distance < distance
    },
    close() {
      alive = false
    },
  }
}
