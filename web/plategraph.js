// Both map and comparison plate refer to a single physical baseline.
// Use the chart (east,south,height) for orbits, then the instrument frame
// (east,height,south) when projecting bearings on a common image plane.
import { observer, ephemeris, waypoint } from './orbitalframe.js'
import { lens, angles, radians } from './parallax.js'
import { KM_AU } from './astrometry.js'

export const cartesian = ([x, z, y]) => [x, y, z]
const sum = (a, b) => a.map((v, i) => v + b[i])
export function angularPlate(pair, width, height) {
  const u = pair.a.q.n,
    v = pair.b.q.n,
    mid = sum(u, v)
  const { yaw, pitch } = angles(mid)
  // Hold one scale for near and far baselines. The wider surveys expand
  // to leave the same margin beside the two marks.
  const range = Math.max((212 * radians) / 3600, pair.turn * 1.56)
  const frame = lens(yaw, pitch, range, width, height)
  return { frame, a: frame.project(u), b: frame.project(v) }
}
export function pointsOf(star, pair) {
  const a = cartesian(pair.a.field.origin),
    b = cartesian(pair.b.field.origin)
  const d = b.map((v, i) => v - a[i])
  const heading = Math.atan2(-d[1], d[0])
  return { a, b, ephemeris: ephemeris(star), sites: star.ways.map(waypoint), heading }
}
export function projection(star, pair, width, height, turn = 0, tilt = 0.86) {
  const data = pointsOf(star, pair)
  const { a, b, heading } = data
  const camera = observer(heading + 0.36 + turn, tilt)
  const [ax, ay] = camera.project(a),
    [bx, by] = camera.project(b)
  // Keep the selected endpoints on the plate, even when a very long
  // baseline occupies just the outskirts of a system.
  const dx = Math.abs(bx - ax),
    dy = Math.abs(by - ay)
  const span = Math.max(0.4 * pair.span, dx, dy)
  const k = Math.min(
    (width * 0.64) / Math.max(dx, 0.57 * span),
    (height * 0.56) / Math.max(dy, 0.42 * span),
  )
  const toScreen = ([x, y, z]) => [
    width * 0.5 + (x - (ax + bx) / 2) * k,
    height * 0.5 + (y - (ay + by) / 2) * k,
    z * k,
  ]
  const project = (p) => toScreen(camera.project(p))
  const au = k * KM_AU
  return { ...data, camera, project, toScreen, au }
}
