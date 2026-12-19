// Velocities in m/s. Rehearse the same translating plane as the
// autopilot using only the target's public velocity. The active pilot
// knows their own orbit normal. When previewing a new circle, obtain
// the initial normal from elevation and the horizontal tangent.
import { sectionOf } from './spatial.js'
const normalise = (x, y, z) => {
  const d = Math.hypot(x, y, z)
  return d > 1e-8 ? [x / d, y / d, z / d] : [1, 0, 0]
}
export function normalFor(s, e, radius) {
  const m = s.self
  // Repeating the same order retains a settled plane. Changing the
  // radius makes the server recalculate it from the current arm.
  if (m?.action === 'orbit' && m.target === e.id && m.helm?.plane &&
    (radius == null || m.orbitKm === radius)) return normalise(...m.helm.plane)
  const { x, y, z } = sectionOf(s.me, e)
  const [a, b, c] = normalise(x, y, z)
  const [i, j] = normalise(-b, a, 0)
  return normalise(-c * j, c * i, a * j - b * i)
}
export function wingPace(s, e, radius) {
  if (!s.me || !e?.wake || e.id === s.me.id || e.docked || e.action === 'cross' || e.action === 'slip')
    return null
  const v = e.wake.slice(0, 3).map((n) => n / 10)
  const speed = Math.hypot(...v)
  if (speed < 0.4) return null
  const axis = normalFor(s, e, radius)
  const height = axis.reduce((q, b, i) => q + b * v[i], 0)
  const plane = Math.hypot(...v.map((t, i) => t - axis[i] * height))
  return { speed, height, plane }
}
export function circleBudget(reference, limit) {
  if (!reference) return limit
  const { height, plane } = reference
  const spare = Math.sqrt(Math.max(0, limit * limit - height * height)) - plane
  return spare < 0.5 ? 0 : spare
}
export function powerNeeded(reference, top) {
  // Following at equal speed leaves no room to pull closer. Require a
  // positive reserve for the approach and for turns around the target.
  return Math.max(1, Math.ceil(((reference.speed + 0.5) * 100) / top))
}
