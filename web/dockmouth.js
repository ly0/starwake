// The pilot beacon sits just ahead of the mouth. Radius and depth define
// the swept volume of a turning hull. The quays occupy only parts of its rim.
import { districtWorks } from './portcrowns.js'
import { gardens } from './gardens.js'
import { armour } from './armouredports.js'
import { quarry } from './quarry.js'
import { exchange } from './skyport.js'
import { medicalInstitute } from './whitehart.js'
import { buildQuay } from './quays.js'
import * as T from 'three'
import { stationRadii, stationElevations, serviceBay } from './stationgauge.js'

const { depth, setback } = serviceBay

function alignCore(yard, radius) {
  const { metal, light, assembly, points, loading } = yard
  const layers = [metal.pos, light.pos, points]
  const t = new T.Matrix4().makeRotationFromEuler(assembly.rotation)
  const v = new T.Vector3()
  let positive = 0,
    limit = 0
  for (const a of layers) {
    for (let i = 0; i < a.length; i += 3) {
      v.fromArray(a, i).applyMatrix4(t).toArray(a, i)
      positive = Math.max(positive, v.z)
      limit = Math.max(limit, v.lengthSq())
    }
  }
  assembly.rotation.set(0, 0, 0)
  // Reserve a cylinder ahead of the main casting. A translation towards
  // the stern preserves the shape of existing windows, dishes and trusses.
  const aft = radius - setback - depth - 280
  const r = radius - 80
  let k = r / Math.sqrt(limit)
  const z = Math.min(0, aft - positive * k)
  if (z < 0) {
    const a = metal.pos
    for (let i = 0; i < a.length; i += 3) {
      const dz = a[i + 2] - positive
      const xy = a[i] * a[i] + a[i + 1] * a[i + 1]
      const d = xy + dz * dz
      if (d * k * k + 2 * dz * k * aft + aft * aft <= r * r) continue
      const b = dz * aft
      k = Math.min(k, (Math.sqrt(b * b + d * (r * r - aft * aft)) - b) / d)
    }
  }
  const shift = Math.min(0, aft - positive * k)
  const metres = 1000 / radius
  const scale = k * metres
  const origin = shift * metres
  for (const a of layers) {
    for (let i = 0; i < a.length; i += 3) {
      a[i] *= scale
      a[i + 1] *= scale
      a[i + 2] = a[i + 2] * scale + origin
    }
  }
  metal.scalePlates(scale)
  for (let i = 0; i < loading.length && loading[i].w; i += 2) {
    const source = loading[i]
    v.copy(source).applyMatrix4(t).multiplyScalar(scale)
    source.set(v.x, v.y, v.z + origin, source.w / (scale * scale))
  }
}

// Berth normal, roll and distance from the survey centre belong to the
// local site. Turn the full district, including its lights, as one rigid
// body before landing bridges are built. The pilot lane stays in world Z.
const attitudes = [
  null,
  null,
  null,
  [245, 105, 131, -1150, 1],
  [115, 90, -81, -2518, 1],
  null,
  [0, 0, 10, 0, 1],
  [0, 0, 15, 0, 1],
  [245, 105, 97, -1174, 1],
  [320, 90, 44, -2570, 0.865],
  [0, 0, 10, -2520, 0.72],
  [215, 120, 81, -3739, 1],
  [130, 90, 75, -445, 1],
  [0, 0, 7, 0, 1],
  [90, 90, -22, -1057, 0.994],
  [220, 45, -49, -227, 1],
  [0, 0, 0, 0, 1],
  [0, 180, 0, -4690, 1],
  [80, 15, -80, -1301, 1],
  [295, 45, 25, -55, 1],
  [0, 0, 0, 0, 1],
  [30, 90, 52, -96, 1],
  [0, 0, 0, 0, 1],
  [0, 0, -3, 0, 1],
  [0, 0, 8, 0, 1],
]

function turnCity(yard, id, unit) {
  const [azimuth, pitch, roll, lift, scale] = attitudes[id]
  const radians = Math.PI / 180
  const turn = new T.Matrix4()
    .makeRotationZ(roll * radians)
    .multiply(new T.Matrix4().makeRotationY(pitch * radians))
    .multiply(new T.Matrix4().makeRotationZ(azimuth * radians))
    .multiplyScalar(scale)
  turn.elements[15] = 1
  turn.elements[14] = lift * unit
  const p = new T.Vector3()
  const { metal, light, points, loading } = yard
  for (const a of [metal.pos, light.pos, points])
    for (let i = 0; i < a.length; i += 3) p.fromArray(a, i).applyMatrix4(turn).toArray(a, i)
  metal.scalePlates(scale)
  for (let i = 0; i < loading.length && loading[i].w; i += 2) {
    const source = loading[i]
    p.copy(source).applyMatrix4(turn)
    source.set(p.x, p.y, p.z, source.w / (scale * scale))
  }
}

export function landmarkPort(id) {
  return id === 0 || id === 1 || id === 2 || id === 5
}

export function fitTerminal(yard, profile) {
  const radius = stationRadii[profile]
  if (yard.metal.pos.length) alignCore(yard, radius)
  const unit = 1000 / radius
  const sill = radius - setback
  // The loft is built along +Z. In flight +Y is up and +Z is south.
  // Keep yaw on the parent so the collider and atlas use the same mesh.
  yard.assembly.rotation.x = -stationElevations[profile] * Math.PI / 180
  if (landmarkPort(profile)) {
    if (profile === 0) exchange(yard, { radius, sill, unit })
    else if (profile === 2) quarry(yard, { radius, sill, unit })
    else medicalInstitute(yard, profile, { radius, sill, unit })
    chamberLights(yard.loading, sill, unit)
    return
  }
  districtWorks(profile, yard, {
    lip: 4360 * unit,
    top: sill * unit,
    base: (sill - depth) * unit,
    unit,
  })
  turnCity(yard, profile, unit)
  armour(yard, profile)
  gardens(yard, profile)
  buildQuay(yard, profile, { radius, sill, unit })
  chamberLights(yard.loading, sill, unit)
}

function chamberLights(loading, sill, unit) {
  // A soft pool on the interior responds to the same timer as the traffic
  // lights. The normal yard shader has a fixed six-emitter budget.
  for (let i = 0; i < 2; i++) {
    const k = loading.findIndex((v, j) => j % 2 === 0 && !v.w)
    if (k < 0) break
    loading[k].set(0, 0, (sill - 1400 - i * 4250) * unit, 1 / (5850 * unit) ** 2)
    loading[k + 1].set(0.28, 0.63, 1, 0)
  }
}
