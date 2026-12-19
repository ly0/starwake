// Kilometre baselines first, then a signed optical axis in renderer space
// (east, up, south). A stellar centre can miss its gate by billions of km.
import { stars, surveyChart, gateDest, gateWay, gateType, KM_UNIT, KM_LY } from './galaxy.js'
import { archNormal } from './proportions.js'

const degree = 180 / Math.PI
const cache = new Map()
// Rows of this orthogonal matrix are right, up, forward. Keeping a
// horizontal right vector fixes roll without a shortest-arc pole flip.
function basis([x, y, z]) {
  const run = Math.hypot(x, z)
  const s = run ? x / run : 0,
    c = run ? -z / run : 1
  return [
    [c, 0, s],
    [-s * y, run, c * y],
    [x, y, z],
  ]
}
const zero = [0, 1, 2].map((i) => basis(archNormal(i, 0).map((x) => -x)))
const yawOf = (n) => Math.atan2(n[0], -n[2])
function turn(from, to) {
  // R = B_to^T B_from. Both bases have the same handedness.
  const m = []
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      m.push(to[0][i] * from[0][j] + to[1][i] * from[1][j] + to[2][i] * from[2][j])
  return m
}
export function linkAxis(id, way, historical = false) {
  const a = surveyChart(id, historical),
    dest = gateDest(a, way)
  if (dest == null) return null
  const code = historical ? historical + '/' + id + '/' + way : id * 256 + way
  if (cache.has(code)) return cache.get(code)
  const b = surveyChart(dest, historical),
    back = gateWay(dest, id)
  const start = a.ways[way],
    end = b.ways[back]
  const vector = [
    (b.x - a.x) * KM_UNIT + (end[0] - start[0]),
    (b.z - a.z) * KM_UNIT + (end[6] - start[6]),
    (b.y - a.y) * KM_UNIT + (end[1] - start[1]),
  ]
  const km = Math.hypot(...vector)
  const n = vector.map((x) => x / km)
  const tier = gateType(a, b)
  const yaw = yawOf(n),
    altitude = Math.atan2(n[1], Math.hypot(n[0], n[2]))
  const axis = {
    id,
    way,
    dest,
    back,
    tier,
    n,
    km,
    ly: km / KM_LY,
    yaw,
    altitude,
    bearing: (yaw * degree + 360) % 360,
    elevation: altitude * degree,
    planRotation: yaw - yawOf(zero[tier][2]),
    matrix: turn(zero[tier], basis(n)),
  }
  if (cache.size >= 512) cache.clear()
  cache.set(code, axis)
  return axis
}
// Model and convex envelope have already incorporated the native assembly
// angles. Install the same rigid transform on the mesh and on its metric hull.
export function mountGate(obj, axis) {
  const [a, b, c, d, e, f, g, h, i] = axis.matrix
  obj.matrix.set(a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1)
  obj.quaternion.setFromRotationMatrix(obj.matrix)
  obj.updateMatrix()
}
export function chartPoint({ matrix: m }, x, y, z) {
  return [
    m[0] * x + m[1] * y + m[2] * z,
    m[6] * x + m[7] * y + m[8] * z,
    m[3] * x + m[4] * y + m[5] * z,
  ]
}
export function formatAxis(axis) {
  const angle = ((Math.round(axis.bearing * 100) % 36000) / 100).toFixed(2).padStart(6, '0')
  return angle + '° / ' + (axis.elevation >= 0 ? '+' : '') + axis.elevation.toFixed(2) + '°'
}
export function gateSight(axis, offset = 0) {
  return {
    yaw: axis.yaw + offset,
    pitch: Math.max(-1.52, Math.min(1.52, -axis.altitude + offset * 0.54)),
  }
}
