// Sixteen extended emission complexes, each with a fixed fiducial point
// in the same (east, south, height) coordinates as the navigation chart.
// The last columns are the calibration distance, orientation, and plate
// scale of the individual survey. Moving the camera cannot move a cloud.
import { stars, regions, lyPerUnit } from './galaxy.js'
import { KM_UNIT } from './astrometry.js'
import { scenery } from './regions.js'
import { dot, unit, cross, delta, distance, scale, sum } from './orbitalframe.js'
const survey = [
  ['燧海', -96.8095, -16.1491, -11.9805, 105, 0.691797, 1],
  ['紫藤', -8.8251, -68.7562, 40.9971, 95, 0.533636, 0.9463],
  ['冷锋', 165.9291, -159.3217, 36.7397, 105, 1.309514, 0.9881],
  ['潮汐弓', 228.8201, -73.8403, -15.5547, 110, -0.287095, 0.9796],
  ['白塔群', 252.289, -38.6533, 56.6954, 130, -0.049445, 0.9817],
  ['红桥', 249.636, 72.8668, -6.9531, 120, 0.441776, 1.0005],
  ['砚盘', 122.5272, 274.2936, 6.5317, 105, 0.400022, 1.0788],
  ['长烬', -51.3438, 265.2864, -42.7838, 130, 0.204731, 1.0018],
  ['雾潮', -265.3478, 166.9769, -34.4216, 105, -0.551286, 0.9978],
  ['金池', -333.5113, 98.4023, -46.0874, 105, 0.441823, 1.0473],
  ['青绡', -283.3607, -87.5564, -61.8287, 90, 0.15301, 1.0828],
  ['双焰', -200.7398, -259.507, -44.6923, 105, -0.813558, 1.0023],
  ['风蚀谷', -63.6996, -222.615, -28.7492, 110, 0.219264, 1.0143],
  ['金沙湾', 105.5514, -188.7534, -15.3213, 105, 0.287568, 1.0195],
  ['水弦', 124.3325, 57.4637, -32.673, 105, 0.380816, 0.92],
  ['黑曜柱', 36.7203, -94.8711, -37.2899, 125, 0.200952, 1.0165],
]
export const clouds = survey.map(([name, x, y, z, plate, roll, scale], i) => ({
  id: i,
  name,
  region: regions[i].name,
  point: [x, z, y],
  plate,
  roll,
  scale,
  ...scenery[i],
}))
const centre = [0, 0, 0]
export function cloudFields(id, origin = centre) {
  const star = stars[id]
  const at = [star.x, star.z, star.y]
  const offset = scale(origin, 1 / KM_UNIT)
  return clouds.map((source) => {
    const { id: group, point, plate, roll } = source
    const v = delta(delta(point, at), offset),
      length = distance(v),
      n = unit(v)
    const e = unit(cross(n, [0, 1, 0]))
    const up = cross(e, n)
    const c = Math.cos(roll),
      s = Math.sin(roll)
    const r = delta(scale(e, c), scale(up, s))
    const u = sum(scale(e, s), scale(up, c))
    const angular = 2 * Math.atan((Math.tan(1.1 / source.scale) * plate) / length)
    // The full plate includes a soft edge. The reference point lies
    // slightly above the image centre in the texture's north-up frame.
    const height = angular * (1.24 / 2.2)
    const bound = Math.hypot(0.51 * angular, 0.6 * height)
    const limit = bound < 1.5 ? Math.cos(bound) : 0.019
    const brightness = group === 7 ? 1.36 : group === 0 ? 1 : 0.94
    const flux = brightness * Math.min(1.14, 1.72 / (1 + 0.72 * (length / plate) ** 2.75))
    return {
      source,
      id: group,
      distance: length * lyPerUnit,
      n,
      r,
      u,
      angular,
      height,
      flux,
      limit,
    }
  })
}
export function sightUV(q, d) {
  const z = dot(q.n, d)
  if (z <= q.limit) return null
  const x = Math.atan2(dot(q.r, d), z) / q.angular + 0.49
  const y = Math.asin(Math.max(-1, Math.min(1, dot(q.u, d)))) / q.height + 0.6
  return x > 0 && x < 1 && y > 0 && y < 1 ? [x, y] : null
}
// mat4 columns. Three can upload the contiguous array without per-frame
// vector allocation. Pack texture offsets on the CPU for mobile GPUs.
export function plateTransform(data, fields) {
  for (const f of fields) {
    const { r, u, n, id, limit, angular, height, flux } = f
    data.set(
      [
        ...r,
        1 / angular,
        ...u,
        1 / height,
        ...n,
        limit,
        (id % 4) * 0.25,
        (3 - (id >> 2)) * 0.25,
        flux,
        id,
      ],
      16 * id,
    )
  }
  return data
}
