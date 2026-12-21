// Forecast in the same tangent plane as the clipmap. The velocity here
// belongs to the displayed ground track (including wind and sideslip).
// Neither the flight simulation nor the visible camera is extrapolated.
import { clipBounds, levelCount, pitch, snapped, shift, morphLo } from './heightfield.js'
import { assemble } from './landreserve.js'
import { flightTickMs } from './flightbuffer.js'

// Eight strips of 32 posts on the 2 m grid.
export const cruiseLead = 8 * shift * pitch(0)
const unit = (v) => Math.max(0, Math.min(1, v))

export function flightLead() {
  const interval = flightTickMs / 1000
  const trail = []
  let prev,
    vx = 0,
    vz = 0,
    turn = 0,
    turnChange = 0,
    age = 0,
    lastSpeed = 0,
    acceleration = 0,
    braking = 0
  function reset() {
    trail.length = 0
    age = vx = vz = turn = turnChange = braking = acceleration = 0
  }
  function step(x, z, dt, speed) {
    const start = prev
    prev = { x, z }
    const before = lastSpeed
    lastSpeed = speed || 0
    const dx = x - start?.x,
      dz = z - start?.z
    const distance = Math.hypot(dx, dz)
    if (!(dt > 0 && dt < 0.15 && speed > 0 && distance > 1e-6 && distance <= speed * dt * 1.65 + 1)) {
      reset()
      return
    }
    if (dx * vx + dz * vz <= 0) reset()

    // The displayed position travels along a chord for one server tick.
    // Measuring the change on a single render frame would alternate
    // between a straight track and a sudden turn at each new chord.
    // Look back one tick, interpolating the start even at uneven rates.
    trail.push({ x: start.x, z: start.z, t: age })
    age += dt
    const from = age - interval
    while (trail.length > 1 && trail[1].t <= from) trail.shift()
    const [a, b] = trail
    const w = b ? Math.max(0, (from - a.t) / (b.t - a.t)) : 0
    const tx = x - a.x - (b ? b.x - a.x : 0) * w,
      tz = z - a.z - (b ? b.z - a.z : 0) * w
    const length = Math.hypot(tx, tz)
    if (length < 1e-6) return reset()
    const u = vx,
      v = vz
    vx = (tx * speed) / length
    vz = (tz * speed) / length
    if (!u && !v) return

    // Filter the signed change over one radio interval. A throttle cut
    // must also clear the positive reserve from a previous boost.
    acceleration += ((speed - before) / dt - acceleration) * (1 - Math.exp(-dt / interval))
    const decay = Math.max(0, Math.min(1.35, (before - speed) / (Math.max(speed, 25) * dt)))
    braking += (decay - braking) * (1 - Math.exp(-dt * 16))
    const delta = Math.atan2(u * vz - v * vx, u * vx + v * vz)
    const old = turn
    const gain = 1 - Math.exp(-dt * 12)
    turn += (delta / dt - turn) * gain
    const change = Math.max(-1.25, Math.min(1.25, (turn - old) / dt))
    turnChange += (change - turnChange) * gain
  }
  function ahead(seconds, limit) {
    const decay = seconds * braking
    const coast = decay < 0.0001 ? seconds : (-seconds * Math.expm1(-decay)) / decay
    const speed = Math.max(0.001, Math.hypot(vx, vz))
    const span = Math.min(coast, limit / speed)
    // Wait for two complete direction estimates before projecting a
    // change of rudder. Integrating a turning arc gives the near end
    // more influence (one third of the look-ahead). The measured
    // direction itself is centred half a tick behind the aircraft.
    const confidence = unit((age - 2 * interval) / interval)
    // Stop projecting a change of rudder after one second or eight
    // strips, whichever comes first. During a powered bank the same
    // rudder input turns less as the ship gains speed. Keep some of the
    // straight exit in reach too. A steady orbit keeps its full arc.
    const trend = turnChange * confidence * (interval + Math.min(span, 1, cruiseLead / speed) / 3)
    const bank = unit((Math.abs(turn) - 0.2) / 0.4)
    const factor = 1 - (7 / 16) * unit(acceleration / 32) * bank
    const rate = Math.max(-1.6, Math.min(1.6, turn + trend)) * factor
    const half = rate * span * 0.5
    const gain = Math.abs(half) < 0.0001 ? span : (span * Math.sin(half)) / half
    const angle = half + rate * interval * 0.5
    const x = Math.cos(angle) * gain,
      z = Math.sin(angle) * gain
    return [prev.x + vx * x - vz * z, prev.z + vz * x + vx * z]
  }
  // A speed correction on one frame cannot request kilometres of terrain.
  return { step, ahead, acceleration: () => Math.max(0, Math.min(256, acceleration)) }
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
  // A throttle cut can coincide with a whole batch of late strips.
  // Bound recovery by twice the current travel plus one fine post.
  const travel = Math.max(0, speed || 0) * dt
  const t = Math.min(1, (2 * travel + pitch(0)) / d, ((travel + 38 * dt) * 1.12) / d + 1 - Math.exp(-dt * 5))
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

// Keep a bounded history even when a stalled worker returns more
// strips in one frame. The limit on outstanding requests is separate.
export const flightQueueLimit = 22

function contains(a, b) {
  return a.left <= b.left && a.right >= b.right && a.top <= b.top && a.bottom >= b.bottom
}

export function clipQueue() {
  let latest, active, endpoint
  const waiting = [],
    recent = []
  function reset() {
    latest = active = endpoint = null
    waiting.length = recent.length = 0
  }
  function needed(x, z, queued, first = 0) {
    // A second chart may already have several strips in flight
    // before the first complete height field arrives.
    if (!latest && !queued) return true
    for (let i = first; i < levelCount; i++) {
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
  function next(x, z, gx, gz, posted, guided = false, pending = 0) {
    // A succession of tiny corrections can use up every slot before
    // the next turn. With half the queue full, fold nearby predictions
    // into the last request on the three wide, croppable grids only.
    // Keep all outer sheet transitions and the guided approach intact.
    const merge =
      !guided &&
      posted &&
      latest?.[0]?.compact &&
      pending >= flightQueueLimit / 2 &&
      Math.max(Math.abs(gx - posted.x), Math.abs(gz - posted.z)) < 0.75 * shift * pitch(0)
    if (!needed(gx, gz, posted, merge ? 3 : 0)) return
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
      // A turn can advance one coordinate while pulling the other
      // back across a row. Request the inside corner first so a
      // delayed reply cannot skip the strip between the two tracks.
      if (!guided && needed(gx, end.z, end) && needed(end.x, gz, end)) {
        const backX = Math.abs(u) < Math.abs(end.x - x)
        const backZ = Math.abs(v) < Math.abs(end.z - z)
        if (backX !== backZ) return backX ? [gx, end.z] : [end.x, gz]
      }
    }
    return [gx, gz]
  }
  function push({ changes, x, z }) {
    if (!latest && changes.length !== levelCount) throw Error('Incomplete terrain')
    const layers = latest ? latest.slice() : Array(levelCount)
    for (const v of changes) layers[v.i] = assemble(v, layers[v.i])
    latest = layers
    endpoint = { x: x ?? layers[0].x, z: z ?? layers[0].z }
    waiting.push({ layers, bounds: clipBounds(layers) })
    if (waiting.length > flightQueueLimit) {
      // A course correction can snap back across a corner several
      // times. Protect the near end if a later page covers a whole
      // intermediate rectangle. Its deltas have already been applied.
      let drop = 0
      for (let i = waiting.length - 2; i > 0; i--) {
        if (contains(waiting[i + 1].bounds, waiting[i].bounds)) {
          drop = i
          break
        }
      }
      waiting.splice(drop, 1)
    }
  }
  function take(x, z, actualX = x, actualZ = z, center) {
    let best = -1,
      back = -1,
      dist = active ? miss(active.bounds, x, z) : Infinity
    // While catching up, choose the smallest step towards the ship. The
    // next valid rectangle can be beyond the eased centre after a stall.
    // Never roll back to an older rectangle that is farther from the hull.
    const recovering = active && (actualX !== x || actualZ !== z)
    const gap = recovering ? miss(active.bounds, actualX, actualZ) : 0
    const advance = dist > 0 && gap > 0
    // On a diagonal, moving one axis to a closer rectangle can force
    // the other axis past the next frame. Test halfway through the
    // move as well, including rectangles already covering the ship.
    const u = advance && center ? (center.x + x) / 2 : x
    const v = advance && center ? (center.y + z) / 2 : z
    const current = advance && center ? miss(active.bounds, u, v) : dist
    // At a stop clipFocus advances by at most one post. A gap in the
    // replies can leave only the final rectangle. Permit it when the
    // midpoint is within half a post, or the fine area is exhausted.
    const ease = center && current > (pitch(0) / 2) ** 2 && gap < (morphLo * pitch(0)) ** 2
    if (advance) dist = Infinity
    function eligible(p) {
      if (!recovering) return true
      const d = miss(p.bounds, actualX, actualZ)
      // Spend at most 1/32 of the reduction in squared hull distance
      // on extra squared error at the midpoint.
      if (advance && (d > 0 || ease) && miss(p.bounds, u, v) > current + (gap - d) / 32) return false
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
    // A burst can overshoot a turn and come back on the other axis.
    // Some unshown strips still reach past the new sheet on that turn.
    const batch = best < 0 ? [] : waiting.splice(0, best + 1)
    const p = best < 0 ? recent.splice(back, 1)[0] : batch.pop()
    function remember(q) {
      if (!q) return
      if (!contains(p.bounds, q.bounds)) recent.push(q)
    }
    remember(active)
    for (const q of batch) remember(q)
    if (recent.length > 4) recent.splice(0, recent.length - 4)
    active = p
    return p
  }
  return { reset, needed, next, push, take }
}
