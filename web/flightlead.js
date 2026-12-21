// Forecast in the same tangent plane as the clipmap. The velocity here
// belongs to the displayed ground track (including wind and sideslip).
// Neither the flight simulation nor the visible camera is extrapolated.
import { clipBounds, levelCount, pitch, snapped, shift } from './heightfield.js'

export function flightLead() {
  let prev,
    vx = 0,
    vz = 0,
    turn = 0
  function step(x, z, dt, speed) {
    const dx = x - prev?.x,
      dz = z - prev?.z
    prev = { x, z }
    const d = Math.hypot(dx, dz)
    if (!(dt > 0 && dt < 0.15 && speed > 0 && d <= speed * dt * 1.65 + 1)) {
      vx = vz = turn = 0
      return
    }
    const k = Math.min(1 / dt, speed / Math.max(0.0001, d))
    const restart = dx * vx + dz * vz <= 0
    const f = restart ? 1 : 1 - Math.exp(-dt * 23)
    const x0 = vx,
      z0 = vz
    vx += (dx * k - vx) * f
    vz += (dz * k - vz) * f
    if (restart) turn = 0
    else {
      const delta = Math.atan2(x0 * vz - z0 * vx, x0 * vx + z0 * vz)
      turn += (delta / dt - turn) * (1 - Math.exp(-dt * 7))
    }
  }
  function ahead(seconds, limit) {
    const span = Math.min(seconds, limit / Math.max(0.001, Math.hypot(vx, vz)))
    // The chord of an arc points through its middle. Include the short
    // lag of the velocity filter, with a bounded estimate for sharp turns.
    const rate = Math.max(-1.6, Math.min(1.6, turn))
    const half = rate * span * 0.5
    const gain = Math.abs(half) < 0.0001 ? span : (span * Math.sin(half)) / half
    const angle = half + rate * 0.041
    const x = Math.cos(angle) * gain,
      z = Math.sin(angle) * gain
    return [prev.x + vx * x - vz * z, prev.z + vz * x + vx * z]
  }
  return { step, ahead }
}

// Park the fine rings a little short of the field on a long approach.
// The last 1200 m track the hull exactly. A quadratic shoulder joins
// them to the 2400 m cap with matching position and velocity at each end.
const shoulder = 1200
export const finalApproach = 3 * shoulder
export function approachRange(distance) {
  if (distance <= shoulder) return distance
  const excess = Math.min(2 * shoulder, distance - shoulder)
  return shoulder + excess * (1 - excess / (4 * shoulder))
}

// During atmospheric entry the server eases horizontal distance as
// (1 - smoothstep(t))^2.94. Near touchdown that is approximately the
// remaining time to the power 5.88. Project towards the stationary fix
// without letting an old velocity carry the forecast through the pad.
export function flareLead(x, z, { to, range }, speed, seconds, limit) {
  if (range < 0.01 || !(speed > 0)) return [x, z]
  const power = 2 * 2.94
  const future = range * Math.max(0, 1 - (speed * seconds) / (power * range)) ** power
  const now = approachRange(range)
  const k = Math.min(limit, now - approachRange(future)) / now
  return [x + (to[0] - x) * k, z + (to[1] - z) * k]
}

// If a delayed strip arrives after reaching the edge of the old one,
// let the detail centre recover over a few frames. Positions and view
// transforms always use the displayed aircraft, never this centre.
export function clipFocus(x, z, center, speed, dt) {
  const dx = x - center.x,
    dz = z - center.y
  const d = Math.hypot(dx, dz)
  if (!(dt > 0 && dt < 0.15) || d < 0.001 || d > 800) return [x, z]
  const t = Math.min(1, ((Math.max(0, speed || 0) + 38) * dt * 1.12) / d + 1 - Math.exp(-dt * 5))
  return [center.x + t * dx, center.y + t * dz]
}

// Workers send only changed rings. Keep each forecast as a complete set
// of references so a cancelled turn never mixes two centre positions.
// Early results wait for the overlap. A reversal can bypass several
// predictions without losing a coarser ring from an intermediate message.
function miss({ left, right, top, bottom }, x, z) {
  const dx = Math.max(0, left - x, x - right),
    dz = Math.max(0, top - z, z - bottom)
  return dx * dx + dz * dz
}

// At 500 m/s the leading 0.61 seconds can span five fine cells.
// A diagonal can update either axis and several parent grids in turn.
// Keep the full set of in-flight replies through a burst, sharing levels.
export const flightQueueLimit = 16
export function clipQueue() {
  let latest, active, endpoint
  const waiting = [],
    recent = []
  function reset() {
    latest = active = endpoint = null
    waiting.length = recent.length = 0
  }
  function needed(x, z, queued) {
    // A second chart may already have several strips in flight
    // before the first complete height field arrives.
    if (!latest && !queued) return true
    for (let i = 0; i < levelCount; i++) {
      const d = pitch(i)
      if (
        snapped(x, d) !== (queued ? snapped(queued.x, d) : latest[i].x) ||
        snapped(z, d) !== (queued ? snapped(queued.z, d) : latest[i].z)
      )
        return true
    }
    return false
  }
  // A sudden acceleration or an increase in measured latency can move
  // the forecast several cells. Request the intervening strips first so
  // an early response cannot leave a hole between two usable regions.
  function next(x, z, gx, gz, posted, guided = false) {
    if (!needed(gx, gz, posted)) return
    const end = posted || endpoint
    if (end) {
      const u = gx - x,
        v = gz - z,
        d2 = u * u + v * v
      const from = Math.max(0, Math.min(1, ((end.x - x) * u + (end.z - z) * v) / Math.max(0.01, d2)))
      const gap = (1 - from) * Math.max(Math.abs(u), Math.abs(v))
      // Guided flight follows a known line. Leave at least one eighth
      // of a strip in reserve, or half a strip in a manual turn.
      const parts = Math.ceil(gap / (pitch(0) * shift * (guided ? 0.875 : 0.5)))
      for (let i = 1; i < parts; i++) {
        const k = from + ((1 - from) * i) / parts
        const a = x + u * k,
          b = z + v * k
        if (needed(a, b, posted)) return [a, b]
      }
    }
    return [gx, gz]
  }
  function push({ changes, x, z }) {
    if (!latest && changes.length !== levelCount) throw Error('Incomplete terrain')
    const layers = latest ? latest.slice() : Array(levelCount)
    for (const v of changes) layers[v.i] = v
    latest = layers
    endpoint = { x: x ?? layers[0].x, z: z ?? layers[0].z }
    waiting.push({ layers, bounds: clipBounds(layers) })
    if (waiting.length > flightQueueLimit) waiting.shift()
  }
  function take(x, z, actualX = x, actualZ = z) {
    let best = -1,
      back = -1,
      dist = active ? miss(active.bounds, x, z) : Infinity
    // While catching up, choose the smallest step towards the ship. The
    // next valid rectangle can be beyond the eased centre after a stall.
    // Never roll back to an older rectangle that is farther from the hull.
    const recovering = active && (actualX !== x || actualZ !== z)
    const gap = recovering ? miss(active.bounds, actualX, actualZ) : 0
    const advance = dist > 0 && gap > 0
    if (advance) dist = Infinity
    function eligible(p) {
      if (!recovering) return true
      const d = miss(p.bounds, actualX, actualZ)
      return advance ? d < gap : d <= gap
    }
    if (dist > 0)
      for (const [i, p] of recent.entries()) {
        const d = miss(p.bounds, x, z)
        if (d < dist && eligible(p)) {
          back = i
          dist = d
        }
      }
    for (const [i, p] of waiting.entries()) {
      const d = miss(p.bounds, x, z)
      if (d <= dist && eligible(p)) {
        best = i
        dist = d
      }
    }
    if (best < 0 && back < 0) return
    const p = best < 0 ? recent.splice(back, 1)[0] : waiting.splice(0, best + 1).at(-1)
    if (active && Object.keys(p.bounds).some((k) => active.bounds[k] !== p.bounds[k])) recent.push(active)
    if (recent.length > 4) recent.shift()
    active = p
    return p
  }
  return { reset, needed, next, push, take }
}
