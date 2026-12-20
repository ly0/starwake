// Shared local-to-orbital flight geometry. Distances are in km in the
// chart basis (east, south, up). The transmission grid is east, north, up.
// See internal/sim/endpoints.go for the server's independent calculation.
import { arrivalPoint as physicalArrival } from './clearray.js'
import { wayAt, stars, gateDest } from './galaxy.js'
import { waypoint, dot, unit, delta, sum, scale, distance } from './orbitalframe.js'
import { pilotPhase, finalApproach } from './approachplan.js'
import { berthPosition, installation } from './installation.js'
import { modelOffset, objectScale } from './proportions.js'
export const transmitted = (n) => (Math.sign(n) * Math.round(Math.abs(n) * 100)) / 100
export const offsetAt = (q, hub) => [
  transmitted(q.x) - transmitted(hub.x),
  transmitted(hub.y) - transmitted(q.y),
  transmitted(q.z ?? 0) - transmitted(hub.z ?? 0),
]
export function trafficPad(pilot, hub) {
  const x = Math.cos(2.399963) - hub.x,
    y = Math.sin(2.399963) - hub.y
  const a = (((pilotPhase(pilot) % 65521) / 65520 - 0.5) * 1.9) / Math.max(1, Math.hypot(x, y))
  const c = Math.cos(a),
    s = Math.sin(a)
  return { x: hub.x + c * x - s * y, y: hub.y + s * x + c * y }
}

export function arc(id, from, to, a, b, out = null, back = null) {
  const star = stars[id],
    start = waypoint(wayAt(star, from)),
    end = waypoint(wayAt(star, to))
  const travel = sum(delta(end, start), delta(b, a)),
    km = distance(travel)
  return { id, from, to, start, end, a, b, travel, km, out, back }
}
function perpendicular(v) {
  return Math.abs(v[2]) < 0.99 ? [v[1], -v[0], 0] : [0, -v[2], v[1]]
}
export function clearanceVector(local, along, r, limit) {
  const start = Math.min(32, limit * 0.1)
  if (r <= start) return local
  let t = Math.log(r / start) / Math.log(limit / start)
  t = t * t * t * (10 + t * (-15 + 6 * t))
  const c = Math.max(-1, Math.min(1, dot(local, along)))
  if (c > 1 - 1e-12) return along
  let tangent = delta(along, scale(local, c))
  if (distance(tangent) < 1e-9) tangent = perpendicular(local)
  const angle = Math.acos(c) * t
  return sum(scale(local, Math.cos(angle)), scale(unit(tangent), Math.sin(angle)))
}
export function alongArc(path, fraction) {
  const { id, from, to, start, end, a, b, out, back, travel, km } = path
  const first = fraction <= 0.5
  const local = first ? out : back
  const where = { id, way: first ? from : to, base: first ? start : end, offset: first ? a : b }
  const u = first ? fraction : 1 - fraction
  if (u <= 0) return where
  const r = km * u
  const limit = Math.min(2400, km * 0.3)
  const diff =
    local && r < limit
      ? scale(clearanceVector(local, scale(travel, (first ? 1 : -1) / km), r, limit), r)
      : scale(travel, (first ? 1 : -1) * u)
  where.offset = sum(where.offset, diff)
  return where
}

const render = ([x, y, z]) => [x, z, y]
function release(facing, axis, radius) {
  const r = distance(axis)
  if (r < 1e-6) return facing
  const v = scale(axis, 1 / r)
  const limit =
    r <= radius ? Math.max(-0.93, (r - radius) / radius) : Math.sqrt(1 - (radius * radius) / (r * r))
  const c = dot(v, facing)
  if (c <= limit) return facing
  const tangent = c < 0.99999999 ? delta(facing, scale(v, c)) : perpendicular(v)
  return sum(scale(v, limit), scale(unit(tangent), Math.sqrt(1 - limit * limit)))
}
export function exitVector(facing, axis, clearance) {
  return render(release(render(facing), render(axis), clearance))
}

function anchor(star, i) {
  if (gateDest(star, i) != null) return { kind: 'gate', x: -7.8, y: 10.4 }
  const [x, y] = berthPosition(star.id, i)
  return { x, y, kind: wayAt(star, i)[5] ? 'station' : 'landmark' }
}
// Both the cockpit and cinematic camera need the endpoint assigned
// at commitment. A solo diversion belongs only to its own pilot.
export const flightSeat = (m, pilot) =>
  m?.drop && m.drop.pilot === pilot ? m.drop : m?.wing?.seats?.find((q) => q.pilot === pilot)
export function endPoint(id, from, to, pilot, catalog, m) {
  const seat = flightSeat(m, pilot)
  if (seat) return seat
  if (m.fix) return m.fix
  const hub = anchor(stars[id], to)
  if (m.orbitKm > 0 || hub.kind === 'gate') {
    const plan = finalApproach(id, to, pilot, catalog, from, m.lane || 0)
    if (plan) return physicalArrival(plan, m.orbitKm || 7.8)
  }
  return trafficPad(pilot, hub)
}
export function pilotTrack(s, from, to) {
  const me = s.me,
    m = s.self,
    id = s.scene?.sector?.id
  const pilot = s.id || m?.id || me?.id
  const star = stars[id]
  if (
    !me ||
    !Number.isFinite(me.x) ||
    !Number.isFinite(me.y) ||
    !wayAt(star, from) ||
    !wayAt(star, to) ||
    !pilot ||
    !s.catalog
  )
    return null
  const hub = installation(star, from, s.catalog),
    dest = anchor(star, to)
  const near = offsetAt(me, hub),
    far = offsetAt(endPoint(id, from, to, pilot, s.catalog, m), dest)
  const gate = hub.kind === 'gate'
  const facing = hub.kind === 'landmark'
    ? null
    : unit(delta(waypoint(wayAt(star, to)), waypoint(wayAt(star, from))))
  // Earlier servers bend only the first kilometres around a displaced
  // exclusion sphere. Match their tangent when reading the track of a
  // live pilot (including mid-course marks) during a rolling upgrade.
  const center =
    gate && s.features && !s.features.gateCenter
      ? [0, 0, 1.2]
      : render(modelOffset({ ...hub, x: transmitted(hub.x), y: transmitted(hub.y) }))
  const out = hub.kind === 'landmark' ? null : release(facing, delta(center, near), gate ? 2.66 : objectScale(hub) + 2.8)
  const portal = m.inbound?.kind === 'citadel' && m.inbound.pier?.out
  const yaw = portal && portal[0] * Math.PI / 18000
  const back = portal ? [Math.sin(yaw), -Math.cos(yaw), 0]
    : dest.kind === 'landmark' || !distance(far) ? null : unit(far)
  return arc(id, from, to, near, far, out, back)
}

// Derive the nose and exhaust direction from the actual curve, not
// a fictitious bearing from the ship back to the departure beacon.
export function courseTangent(path, fraction) {
  const at = Math.max(0, Math.min(1, fraction))
  const forward = at < 0.5
  const bearing = forward ? path.out : path.back
  const limit = Math.min(2400, path.km * 0.3)
  const d = path.km * (forward ? at : 1 - at)
  if (!bearing || d >= limit) return unit(path.travel)
  if (d <= Math.min(32, limit * 0.1)) return forward ? bearing : scale(bearing, -1)
  const h = 0.02 / path.km
  return unit(delta(alongArc(path, at + h).offset, alongArc(path, at - h).offset))
}
