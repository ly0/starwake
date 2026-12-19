import { carrierStops } from './carriercamera.js'
import { forgeStops } from './forgecamera.js'
import { aidStops } from './aidcamera.js'
import { assaultStops } from './dreadcamera.js'

// Camera stations in the same ten-unit hull frame as the hangar. Each
// detail specifies a subject, an attitude and a vertical field at the
// subject plane. Wide shots are fitted to the actual convex silhouette.
const decks = {
  'TT-11': [
    ['前瞭望台', -0.82, 0.35, 0.08, 2.36, 0.64, 0.06, 2.1],
    ['王座双翼', 0.46, 0.52, 0.15, -1.81, 1.06, 0.75, 3.62],
    ['回收廊道', -0.28, -0.21, -0.08, -1.38, -0.59, 2.08, 1.88],
    ['环列喷口', 1.17, 0.16, 0.05, -4.24, 0.18, 0.47, 3.24],
  ],
  'TT-32': [
    ['领航平台', -0.82, 0.36, 0.08, 3.13, 1.04, 0.26, 2.16],
    ['城脊长街', 0.28, 0.69, 0.12, -1.22, 2.28, 0.28, 3.1],
    ['山麓船坞', -0.31, -0.13, -0.13, -1.91, -0.27, 2.07, 1.93],
    ['铜穹机群', 1.04, 0.25, 0.13, -4, 0.31, 0.8, 3.3],
  ],
  'TT-53': [
    ['听潮台', -0.83, 0.44, 0.1, 3.16, 1.02, 0.23, 2.15],
    ['双层花冠', -0.55, 1.34, 0.17, 0.04, 0.01, 0, 3.46],
    ['潮汐船坞', -0.52, -0.32, -0.1, 2.43, -0.71, 1.78, 1.64],
    ['深绿尾焰', 1.21, 0.16, 0.1, -4.4, 0.08, 0.83, 3.81],
  ],
  'TT-74': [
    ['破冰双轨', -0.93, 0.43, 0.05, 3.21, 0.47, 0.2, 2.79],
    ['极地舰桥', 0.1, 0.42, 0.14, -1.73, 2.12, 0.72, 2.6],
    ['冰缘船坞', -0.29, -0.2, -0.09, -2.42, 0.2, 2.19, 1.87],
    ['六联主机', 1.19, 0.07, 0.12, -4.23, 0.01, 0.93, 3.72],
  ],
  'XT-11': [
    ['日冕尖塔', -0.87, 0.31, 0.1, 2.23, 0.51, 0.32, 2.62],
    ['逆转日环', -0.62, 0.32, 0.18, -1.7, 1.12, 1.77, 3.56],
    ['赤金船坞', -0.47, -0.19, -0.11, -0.38, -0.27, 1.89, 2.25],
    ['十三重焰', 1.29, 0.08, 0.15, -4.23, 0.21, 0.23, 4.79],
  ],
  'XT-32': [
    ['观星台', -0.89, 0.44, 0.13, 2.85, 1.48, 0.06, 2.01],
    ['三叠风帆', 0.43, 0.17, 0.08, -1.53, 2.23, 0.54, 3.47],
    ['海面舱门', -0.38, -0.21, -0.11, -2.13, 0.25, 2.27, 2.38],
    ['分体主机', 1.24, 0.22, 0.12, -4.22, -0.17, 0.61, 4.04],
  ],
  'XT-53': [
    ['长枝舰桥', -0.94, 0.32, 0.09, 2.86, 1.25, 0.05, 2.57],
    ['双螺旋芯', 0.19, 0.58, 0.06, -0.17, 0.81, 0.16, 3.49],
    ['枝间船坞', -0.32, -0.16, -0.08, -2.21, 0.73, 2.31, 2.17],
    ['萤火主机', 1.17, 0.21, 0.08, -4.11, 0.06, 0.41, 4.07],
  ],
  'XT-74': [
    ['前缘镜廊', -0.84, 0.29, 0.09, 3.05, 0.22, 0.93, 2.11],
    ['同轴双环', 0.035, 0.077, 0.09, -0.014, 0.002, 0.26, 2.73],
    ['环侧船坞', -0.3, -0.22, -0.09, -2.31, -0.06, 1.81, 1.74],
    ['紫辉矩阵', 1.16, 0.12, 0.14, -4.26, 0, 0.58, 3.44],
  ],
}
export const landmarks = ['lookout', 'core', 'bays', 'engine']
export const sweepDuration = 64
const tau = 2 * Math.PI

// Hermite with zero slope at extrema, so close-ups cannot undershoot
// their clearances. Yaw is unwrapped for an uninterrupted second orbit.
function interpolate(a, b, c, d, t, prev, next) {
  const tangent = (x, y) => (x * y > 0 ? (2 * x * y) / (x + y) : 0)
  const s = tangent((b - a) * prev, c - b),
    e = tangent(c - b, (d - c) * next)
  return b + t * (s + t * (3 * (c - b) - 2 * s - e + t * (s + e - 2 * (c - b))))
}
export function hullTour(code) {
  const carrier = carrierStops(code)
  const assault = assaultStops(code)
  const medical = aidStops(code)
  const industry=forgeStops(code)
  if (!industry && !medical && !assault && !carrier && !Object.hasOwn(decks, code)) return null
  const points = (carrier?.detail ?? industry ?? medical ?? assault ?? decks[code]).map(([name, ...data], i) => ({
    name,
    id: landmarks[i],
    time: [9, 22, 33, 46][i],
    data: [...data, 1],
  }))
  const wide = (time, name, yaw, pitch, roll) => ({ time, name, data: [yaw, pitch, roll, 0, 0, 0, 6, 0] })
  const keys = [
    wide(0, '舰艏全景', -1.02, 0.24, 0.115),
    points[0],
    wide(15, '上层甲板', -0.44, 0.69, 0.07),
    points[1],
    wide(28, '右舷全景', -0.14, 0.16, 0.025),
    points[2],
    wide(39, '后斜全景', 0.57, -0.016, 0.12),
    points[3],
    wide(52, '左舷全景', 2.59, 0.36, 0.071),
    wide(59, '舰底掠影', 3.96, -0.49, -0.09),
  ]
  const n = keys.length
  function sample(t) {
    t = ((t % sweepDuration) + sweepDuration) % sweepDuration
    const i = keys.findLastIndex((k) => k.time <= t)
    const start = keys[i],
      end = keys[(i + 1) % n]
    const when = (k) => keys[(k + n) % n].time + sweepDuration * Math.floor(k / n)
    const duration = when(i + 1) - start.time
    const ratio = (t - start.time) / duration
    const prev = duration / (start.time - when(i - 1))
    const next = duration / (when(i + 2) - when(i + 1))
    const read = (k, dim) => keys[(k + n) % n].data[dim] + (dim === 0 ? tau * Math.floor(k / n) : 0)
    const pose = start.data.map((_, dim) =>
      interpolate(read(i - 1, dim), read(i, dim), read(i + 1, dim), read(i + 2, dim), ratio, prev, next),
    )
    return { time: t, pose, chapter: ratio < 0.5 ? start : end }
  }
  return { points, sample, locks: carrier?.locks ?? [], siege: !!(assault || medical || industry), medical: !!medical, industrial: !!industry }
}
