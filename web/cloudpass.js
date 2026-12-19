// Compare directions to a single fixed tracer before, at, and after a
// gate. Each leg has an independent baseline. Neither proxy sprites nor
// the planet in the remote gate aperture are used for this measurement.
import { stars, gateWay, gateType, passages } from './galaxy.js'
import { KM_AU, KM_LY } from './astrometry.js'
import { delta, distance, unit, sum } from './orbitalframe.js'
import { angles, offset, eclipse, fieldAt, radians } from './parallax.js'
import { cloudFields } from './clouds.js'
import { linkAxis } from './gateaxis.js'

export function cloudBearing(q) {
  const { n } = q
  const { yaw, pitch } = angles(n)
  return {
    ...q,
    x: n[0],
    y: n[1],
    z: n[2],
    yaw,
    latitude: pitch,
    azimuth: (yaw / radians + 360) % 360,
    elevation: pitch / radians,
  }
}
export function bearings(home, eye) {
  return cloudFields(home, eye).map(cloudBearing)
}
function station(field, index) {
  const q = cloudFields(field.id, field.origin)[index]
  const shadow = eclipse({ ...q, distance: q.distance * KM_LY, half: 0, radius: 0 }, field.discs)
  return { q, field, shadow }
}
function chord(a, b) {
  return { a, b, gap: offset(a.q.n, b.q.n) }
}
export function transit(id, way, origin, target, index) {
  if (!stars[id]?.links.includes(target)) return null
  const at = gateWay(id, target),
    back = gateWay(target, id)
  const here = station(fieldAt(id, way, origin?.slice()), index)
  const near = station(fieldAt(id, at), index)
  const far = station(fieldAt(target, back), index)
  const au = distance(delta(here.field.origin, near.field.origin)) / KM_AU
  const intra = { ...chord(here, near), au }
  const span = { ...chord(near, far), ly: linkAxis(id, at).ly }
  return {
    here,
    near,
    far,
    intra,
    span,
    at,
    back,
    target,
    id,
    way,
    index,
    origin: here.field.origin,
    tier: passages[gateType(stars[id], stars[target])],
  }
}
export function pairView(measurement) {
  const { a, b, gap } = measurement
  // Aiming halfway between the rays preserves the two sightlines in the
  // same inertial tangent plane. Equal-angle and equal-size photography.
  const axis = unit(sum(a.q.n, b.q.n))
  const { yaw, pitch } = angles(axis)
  const wide = Math.max(a.q.angular, b.q.angular)
  const base = Math.min(0.87, Math.max(0.19, wide * 0.44))
  const span = Math.max(base, Math.tan(gap * 0.5) / 0.57)
  const cone = 2 * Math.atan(span)
  return { yaw, pitch, cone }
}
