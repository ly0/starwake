// The equator is the great circle between the star (left) and the
// local gate (right). Horizontal distances along it are exact angles.
import { dot, cross, sum, delta, scale, unit } from './orbitalframe.js'
import { offset, radians } from './parallax.js'

export function equator(a, b, width, room, wide = false) {
  const angle = offset(a, b)
  // The end points need not occupy opposite hemispheres. Even on a
  // sub-degree baseline maintain an orthonormal, right-handed lens.
  const f =
    angle >= Math.PI - 1e-10
      ? unit(cross(a, Math.abs(a[1]) < 0.94 ? [0, 1, 0] : [1, 0, 0]))
      : unit(sum(a, b))
  const side = angle < 1e-10 ? cross(f, Math.abs(f[1]) < 0.94 ? [0, 1, 0] : [1, 0, 0]) : delta(b, a)
  const u = unit(cross(side, f)),
    r = unit(cross(f, u))
  const span = wide ? 300 * radians : Math.max(0.001 * radians, angle / 0.648)
  const focal = width / span
  const height = Math.max(1, Math.min(Math.floor(room), Math.floor(148 * radians * focal)))
  const local = (n) => [dot(n, r), dot(n, u), dot(n, f)]
  function project(n) {
    const [x, y, z] = local(n)
    const lon = Math.atan2(x, z)
    const lat = Math.atan2(y, Math.hypot(x, z))
    return { x: width * 0.5 + lon * focal, y: height * 0.5 - lat * focal, lon, lat }
  }
  function ray(x, y) {
    const lon = (x - width * 0.5) / focal,
      lat = (height * 0.5 - y) / focal
    const beam = sum(scale(f, Math.cos(lon)), scale(r, Math.sin(lon)))
    return sum(scale(beam, Math.cos(lat)), scale(u, Math.sin(lat)))
  }
  return { width, height, angle, f, r, u, focal, local, project, ray, cone: span, spherical: true }
}
