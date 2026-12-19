// Two very different destinations can share the same name. Work from
// the actual eye in kilometres before converting either ray to angles.
import { gateWay } from './galaxy.js'
import { offset, radians, eclipse } from './parallax.js'
import { aimAt } from './sightline.js'
import { direction } from './firmament.js'
import { separation, KM_AU } from './astrometry.js'

export function sightPair(observer, to, sun = direction(observer.id, to, observer.origin)) {
  const { id, way, origin } = observer
  const gate = gateWay(id, to)
  if (!sun || gate == null || gate === way) return null
  const endpoint = aimAt(id, way, gate, origin)
  if (!endpoint) return null
  const { n, km, yaw, pitch } = endpoint
  const local = observer.byKey?.get('w' + gate)
  // A foreground marker can coincide with the apparent disc of a planet
  // behind it. A finite ray stops at the gate, unlike the stellar ray.
  const shadow = local
    ? local.shadow
    : eclipse({ n, distance: km, half: 0, radius: 0 }, observer.discs || [])
  const door = {
    id: gate,
    n,
    x: n[0],
    y: n[1],
    z: n[2],
    distance: km,
    label: separation(km / KM_AU),
    yaw,
    latitude: pitch,
    azimuth: (yaw / radians + 360) % 360,
    elevation: pitch / radians,
    blocker: shadow?.center ? shadow.disc : null,
  }
  const start = [sun.x, sun.y, sun.z]
  const angle = offset(start, n)
  return { sun, door, start, end: n, angle, site: gate }
}
// Rectilinear projection is linear *before* the division by depth.
// Use a homogeneous line clip so a point beyond the horizon can never
// fold its marker back into the forward image.
export function screenRay(n, camera, projection, w, h) {
  const x = camera[0] * n[0] + camera[4] * n[1] + camera[8] * n[2]
  const y = camera[1] * n[0] + camera[5] * n[1] + camera[9] * n[2]
  const z = camera[2] * n[0] + camera[6] * n[1] + camera[10] * n[2]
  return [
    (projection[0] * x + projection[8] * z - z) * w * 0.5,
    (-projection[5] * y - projection[9] * z - z) * h * 0.5,
    -z,
  ]
}

export function traceSight(a, b, box) {
  const plane = ([x, y, z]) => [
    z - 1e-7,
    x - box.left * z,
    box.right * z - x,
    y - box.top * z,
    box.bottom * z - y,
  ]
  const l = plane(a),
    r = plane(b)
  let u = 0,
    v = 1
  for (let i = 0; i < 5; i++) {
    const p = l[i],
      q = r[i]
    if (p < 0 && q < 0) return null
    if (p < 0) u = Math.max(u, p / (p - q))
    else if (q < 0) v = Math.min(v, p / (p - q))
    if (u > v) return null
  }
  function at(t) {
    const z = a[2] * (1 - t) + b[2] * t
    return [(a[0] * (1 - t) + b[0] * t) / z, (a[1] * (1 - t) + b[1] * t) / z]
  }
  return { u, v, from: at(u), to: at(v) }
}

// Angular tick spacing must survive perspective. Interpolating screen
// endpoints directly would imply equal pixels per degree at the rim.
export function bearingMarks(angle, a, b) {
  if (angle < 1e-8 || angle > Math.PI - 1e-7) return []
  const step = (angle < 6 * radians ? 1 : angle < 18 * radians ? 2 : 5) * radians
  const result = []
  const scale = 1 / Math.sin(angle)
  for (let i = 1; i * step < angle - 1e-7; i++) {
    const x = Math.sin(angle - i * step) * scale,
      y = Math.sin(i * step) * scale
    const z = a[2] * x + b[2] * y
    if (z > 1e-6)
      result.push([
        (a[0] * x + b[0] * y) / z,
        (a[1] * x + b[1] * y) / z,
        Math.round((i * step) / radians),
      ])
  }
  return result
}
