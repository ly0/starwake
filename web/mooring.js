import { complex } from './reach.js'
import { rendezvousTime } from './propulsion.js'
import { localLimitKM, slipSpan } from './flightbounds.js'
// A private mark is a snapshot of an actual position. It is never
// reinterpreted as a new grid, a dock command or a remote combat actor.
import { wayAt, stars, gateDest } from './galaxy.js'
import { berthPosition } from './installation.js'
import { incomingLane } from './approachplan.js'
import { range3, liftOf } from './spatial.js'
const coordinate = (n) => Number.isFinite(n) && Math.abs(n) <= localLimitKM
export const markWay = (q) => q.orbit ?? 0
export function isFix(id, q) {
  return (
    !!q &&
    q.id === id &&
    Number.isInteger(markWay(q)) &&
    !!wayAt(stars[id], markWay(q)) &&
    typeof q.name === 'string' &&
    q.name.length > 0 &&
    q.name.length <= 96 &&
    coordinate(q.x) &&
    coordinate(q.y) &&
    coordinate(liftOf(q))
  )
}
export function sameFix(a, b) {
  return (
    !!a &&
    !!b &&
    a.id === b.id &&
    a.name === b.name &&
    markWay(a) === markWay(b) &&
    a.x === b.x &&
    a.y === b.y &&
    liftOf(a) === liftOf(b)
  )
}
export function validPin(id, q) {
  return (
    isFix(id, q.fix) &&
    q.orbit === markWay(q.fix) &&
    Number.isInteger(q.bookmark) &&
    q.bookmark >= 0 &&
    q.bookmark < 32 &&
    (q.rangeKm == null || q.rangeKm === 0) &&
    [q.entryKm, q.localKm].every(
      (n) =>
        n === undefined || (n >= 0 && n <= 2 * localLimitKM * Math.sqrt(3) + 1e-6 && Number.isFinite(n)),
    )
  )
}
export { slipSpan }
// Both edge cases at 10 m wire precision are settled by the server.
// Offer the action in the possible rounding interval (√3 × 5 m).
export function canSlipTo(s, q) {
  return !!(
    s.features?.markSlip &&
    !complex(s.scene?.sector.orbit) &&
    q &&
    s.me &&
    s.self &&
    !s.self.docked &&
    q.id === s.scene.sector.id &&
    markWay(q) === (s.scene.sector.orbit || 0) &&
    !['cross', 'slip'].includes(s.self.action) &&
    range3(q, s.me) >= slipSpan - 0.009
  )
}
export function markFields(q, index, here) {
  return {
    origin: q.id + 1,
    item: here,
    slot: markWay(q),
    value: index,
    note: q.name,
    x: q.x,
    y: q.y,
    z: liftOf(q),
  }
}
export function pinDestination(q, index, pilot, me, docked = false) {
  if (!q || !isFix(q.id, q)) return null
  const orbit = markWay(q)
  const value = { orbit, fix: { ...q }, bookmark: index }
  if (gateDest(stars[q.id], orbit) != null) {
    const hub = { x: -7.8, y: 10.4 }
    const { dx, dy } = incomingLane(pilot || '', hub)
    const point = { x: hub.x + 12 * dx, y: hub.y + 12 * dy }
    value.entryKm = onMark(q, point) ? 0 : range3(q, point)
  }
  if (me) {
    // The undock pad is one km east and one km south of the berth.
    const [x, y] = docked ? berthPosition(q.id, orbit) : [0, 0]
    const position = docked ? { x: x + 1, y: y - 1 } : me
    value.localKm = onMark(q, position) ? 0 : range3(q, position)
  }
  return value
}
export function pinLocation(s, index) {
  const q = s.brief?.career?.markers?.[index]
  return pinDestination(
    q,
    index,
    s.id,
    q?.id === s.scene.sector.id && markWay(q) === (s.scene.sector.orbit || 0) ? s.me : null,
    s.self.docked,
  )
}
export const onMark = (q, p) =>
  !!p &&
  Math.abs(p.x - q.x) <= 0.00501 &&
  Math.abs(p.y - q.y) <= 0.00501 &&
  Math.abs(liftOf(p) - liftOf(q)) <= 0.00501
export function markTime(km, speed, drive) {
  if (drive) return rendezvousTime(drive, km * 1000)
  return Math.max(0, Math.ceil(((km - 1e-7) * 5000) / Math.max(speed, 1))) / 5
}
