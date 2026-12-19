// A rescue pass may involve several pilots. Keep all envelopes and
// their transfer arcs in one optical view. A change in capsule progress
// never changes the bearing or substitutes a different model scale.
import { basis, passFrame } from './passframe.js'
import { localBounds } from './localorbit.js'
const dot = (p, n) => p[0] * n[0] + p[1] * n[1] + p[2] * n[2]

function fleetBearing(points, box) {
  const aspect = (box.right - box.left) / (box.bottom - box.top)
  let best = -Infinity,
    chosen
  for (const tilt of [16, -16, 32, -32, 50, -50, 66, -66]) {
    for (let i = 0; i < 24; i++) {
      const pose = basis(((i + 0.27) * Math.PI) / 12, (tilt * Math.PI) / 180)
      const p = points.map((v) => [dot(v, pose.right), dot(v, pose.up), v[3]])
      let nearest = Infinity,
        x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity
      for (let j = 0; j < p.length; j++) {
        const [x, y, r] = p[j]
        x0 = Math.min(x0, x - r)
        x1 = Math.max(x1, x + r)
        y0 = Math.min(y0, y - r)
        y1 = Math.max(y1, y + r)
        for (let k = 0; k < j; k++) {
          const [a, b, s] = p[k]
          nearest = Math.min(nearest, Math.hypot(x - a, y - b) - r - s)
        }
      }
      // Maximise the closest screen-space separation, accounting for
      // physical lengths, available aspect ratio and comfort near zenith.
      const score = (nearest + 0.32) / Math.max((x1 - x0) / aspect, y1 - y0, 0.01) - Math.abs(tilt) * 0.0003
      if (score > best) {
        chosen = pose
        best = score
      }
    }
  }
  return chosen
}
export function squadFrame(pair, options, last) {
  const { delta, first, second, corridors, crew } = pair
  const { w, h, clear } = options
  const bounds = options.bounds ?? localBounds(w, h, clear)
  const group = [w, h, +clear, ...crew.map((e) => e.id)].join('/')
  const center = delta.map((x) => x * 0.5)
  const own = center.map((x) => -x)
  const spheres = crew.map((a) => [...a.offset, a.radius])
  const sight =
    last?.group === group
      ? last.bearing
      : fleetBearing([[...own, first * 0.625], [...center, second * 0.625], ...spheres], bounds)
  const paths = [...corridors, spheres]
  for (const a of crew) {
    // Each other receiving ship changes only the far endpoint of the
    // same three launch curves. Fit all three to prevent changes of zoom.
    for (const path of corridors) {
      paths.push(path.map((p, j) => p.map((v, k) => v + ((a.offset[k] - own[k]) * j) / (path.length - 1))))
    }
  }
  const pose = passFrame(delta, first, second, paths, { ...options, bounds }, sight)
  return { ...pose, group, distance: Math.hypot(...delta) }
}
