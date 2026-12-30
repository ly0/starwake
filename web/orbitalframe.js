import { bodyIndex } from './orbitaddress.js'
// Physical orbits in a system-centred frame. Coordinates are kilometres
// throughout this module. Keep the observer relative to the system: adding
// cluster coordinates in light years would erase small orbital features.
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const delta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const sum = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const scale = (v, k) => [v[0] * k, v[1] * k, v[2] * k]
export const distance = (v) => Math.hypot(v[0], v[1], v[2])
export const waypoint = (w) => [w[0], w[1], w[6]]
export const unit = (v) => scale(v, 1 / distance(v))
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
// Optical separation in radians, independent of the navigation chart.
export const offset = (a, b) => Math.atan2(distance(cross(a, b)), dot(a, b))
const origin = [0, 0, 0]
export const spinStart = [-0.394, 1.012]
export function observer(yaw = 0, tilt = 0) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    u = Math.cos(tilt),
    v = Math.sin(tilt)
  const right = [c, -s, 0],
    down = [s * u, c * u, -v],
    toward = [s * v, c * v, u]
  const project = (p) => [dot(p, right), dot(p, down), dot(p, toward)]
  const world = ([x, y, z]) => [
    x * c + (u * y + v * z) * s,
    -x * s + (u * y + v * z) * c,
    z * u - y * v,
  ]
  return { yaw, tilt, right, down, toward, project, world }
}
// Fit a common orbital plane z=ax+by through the primary. Normalize each
// position first so a distant gas giant cannot outweigh the inner planets.
// The catalogue fixes positions at one epoch, without velocity vectors.
// The normal is an aid for drawing one consistent family of circles.
export function systemPlane(star) {
  let xx = 1e-8,
    yy = 1e-8,
    xy = 0,
    xz = 0,
    yz = 0
  for (let j = 0; j < star.planets; j++) {
    const [x, y, z] = unit(star.bodies[j])
    xx += x * x
    yy += y * y
    xy += x * y
    xz += x * z
    yz += y * z
  }
  const det = xx * yy - xy * xy
  return unit([(xy * yz - yy * xz) / det, (xy * xz - xx * yz) / det, 1])
}

export function orbitThrough(center, p, normal) {
  const a = delta(p, center)
  const radius = distance(a)
  if (!(radius > 0)) throw RangeError('An orbit requires two distinct centres')
  let axis = cross(normal, a)
  if (distance(axis) < 1e-9 * radius)
    axis = cross(Math.abs(a[0]) < radius * 0.95 ? [1, 0, 0] : [0, 1, 0], a)
  const b = scale(unit(axis), radius)
  return { center, a, b, radius, normal: unit(cross(a, b)) }
}
export function pointOn(path, t) {
  return sum(path.center, sum(scale(path.a, Math.cos(t)), scale(path.b, Math.sin(t))))
}
export function celestialPaths(star) {
  const plane = systemPlane(star)
  const paths = []
  const bodies = star.bodies.map((p) => p.slice(0, 3))
  for (const [j, p] of bodies.entries()) {
    const host = j < star.planets ? -1 : star.ways[j + 5][2] - 1
    const path = orbitThrough(bodies[host] || origin, p, paths[host]?.normal || plane)
    paths.push({ ...path, host, way: j + 5 })
  }
  return {paths,bodies,plane}
}
export function ephemeris(star){
 const {paths,bodies,plane}=celestialPaths(star)
 const sites = star.ways.map((w, i) => {
    if (!w[2]) return null
    const host = bodyIndex(star, i)
    return { ...orbitThrough(bodies[host], waypoint(w), paths[host].normal), host, way: i }
  })
  return { paths, sites, bodies, plane }
}

// The two axes need not be perpendicular after projection. Preserve the
// projected conic instead of approximating it by a screen-aligned ellipse.
export function projectOrbit(frame, path) {
  const [x, y, z] = frame.project(path.center)
  const [ax, ay, az] = frame.project(path.a),
    [bx, by, bz] = frame.project(path.b)
  // For t = 0 the point is exactly the charted body. Near and far halves
  // are separated by the two zeroes of the view-space depth.
  const start = Math.atan2(-az, bz)
  return { x, y, z, ax, ay, az, bx, by, bz, start, radius: path.radius }
}
export function sideView(a, b) {
  const [x, y] = delta(b, a)
  return observer(-Math.atan2(y, x), Math.PI / 2)
}

// Aim across the site radius first so the installation never opens
// behind its parent. Oblique by 31° to show the inner and outer halves.
// Rotate the orbital pole about the site radius toward the star when
// possible, so an illuminated limb is visible in the initial disc.
export function orbitView(path, starward = path.center) {
  const n = path.normal,
    b = scale(path.b, 1 / path.radius)
  const t = Math.PI * 0.172
  const toward = (sign) => sum(scale(n, Math.cos(t)), scale(b, sign * Math.sin(t)))
  const a = toward(1),
    c = toward(-1)
  let pole = dot(a, starward) < dot(c, starward) ? a : c
  if (pole[2] < 0) pole = scale(pole, -1)
  return observer(Math.atan2(pole[0], pole[1]), Math.acos(Math.min(1, pole[2])))
}
export function occulted(frame, path, radius) {
  const [x, y, d] = frame.project(path.a)
  return d < 0 && x * x + y * y < radius * radius
}
