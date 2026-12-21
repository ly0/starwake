// Forecast in the same tangent plane as the clipmap. The velocity here
// belongs to the displayed ground track (including wind and sideslip).
// Neither the flight simulation nor the visible camera is extrapolated.
import { clipBounds, clipRadius, levelCount, pitch, snapped, shift, morphLo } from './heightfield.js'
import { assemble, firstSheet } from './landreserve.js'
import { flightTickMs } from './flightbuffer.js'

// Eight strips of 32 posts on the 2 m grid.
const strip = shift * pitch(0)
export const cruiseLead = 8 * strip
export const reserveTime = 1.15
// At five draws per second a frame spans a complete server tick.
const sampleLimit = (1.25 * flightTickMs) / 1000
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
    braking = 0,
    drift = 0,
    reversal = 0
  function reset() {
    trail.length = 0
    age = vx = vz = turn = turnChange = braking = acceleration = drift = reversal = 0
  }
  function step(x, z, dt, speed, side = 0, continuous = false) {
    const start = prev
    prev = { x, z }
    const before = lastSpeed
    lastSpeed = speed || 0
    const dx = x - start?.x,
      dz = z - start?.z
    const distance = Math.hypot(dx, dz)
    const plausible = speed * dt * 1.65 + 1
    // One missed draw can still contain a valid chord. Only follow a
    // continuous foreground flight, and never bridge a cut or a rejoin.
    const span = continuous ? 2 * interval + 1e-6 : sampleLimit
    if (!(dt > 0 && dt <= span && speed > 0 && distance > 1e-6 && distance <= plausible)) {
      reset()
      // Signal a discontinuous fix to the loader, including a stationary
      // pose on a new camera. Never extrapolate across the jump.
      return distance > strip && distance > plausible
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
    // A sideways jet bends the ground track even with the rudder
    // centred. Give it full weight after one fine post of sideways
    // motion per tick. Decay across neutral as the jets reverse.
    const slip = unit((Math.abs(side) * interval) / pitch(0))
    drift = Math.max(slip, drift - dt / interval)
    const decay = Math.max(0, Math.min(1.35, (before - speed) / (Math.max(speed, 25) * dt)))
    braking += (decay - braking) * (1 - Math.exp(-dt * 16))
    const delta = Math.atan2(u * vz - v * vx, u * vx + v * vz)
    const old = turn
    const gain = 1 - Math.exp(-dt * 12)
    turn += (delta / dt - turn) * gain
    // After four ticks we can distinguish a sharp helm input from
    // the first direction estimate. Ease back into the arc over three
    // ticks. A steady bank clears this correction.
    const angularAcceleration = (turn - old) / dt
    const abrupt = age >= 4 * interval ? unit((Math.abs(angularAcceleration) - 2) / 2) : 0
    reversal = Math.max(abrupt, reversal - dt / (3 * interval))
    const change = Math.max(-1.25, Math.min(1.25, angularAcceleration))
    turnChange += (change - turnChange) * gain
  }
  function ahead(seconds, limit, cover = false) {
    const decay = seconds * braking
    const coast = decay < 0.0001 ? seconds : (-seconds * Math.expm1(-decay)) / decay
    const speed = Math.max(0.001, Math.hypot(vx, vz))
    const span = Math.min(coast, limit / speed)
    // Wait for two complete direction estimates before projecting a
    // change of rudder. Integrating a turning arc gives the near end
    // more influence (one third of the look-ahead). The measured
    // direction itself is centred half a tick behind the aircraft.
    const confidence = unit((age - 2 * interval) / interval)
    // A powered turn opens out as the ship picks up speed. Limit
    // the change of turn rate to one second or eight strips.
    const trend = turnChange * confidence * (interval + Math.min(span, 1, cruiseLead / speed) / 3)
    const bank = unit((Math.abs(turn) - 0.2) / 0.4)
    const powered = unit(acceleration / 32)
    const factor = 1 - (7 / 16) * powered * bank

    // Beyond one second the helm can reverse before the first reply.
    // Keep the straight exit in reach as the forecast uses its final
    // cruise strip. Fade out again when a second of travel needs the
    // extended queue. Power and side thrust have their own corrections.
    const longTurn =
      unit((seconds - 1) / (reserveTime - 1)) *
      unit((speed * seconds - cruiseLead + strip) / strip) *
      unit((cruiseLead + strip - speed) / strip) *
      (1 - drift) *
      (1 - powered)
    // The measured velocity already includes the sideways jet. Use
    // the strongest correction to curvature and its derivative once.
    const bend =
      turn * (1 - Math.max(0.4 * reversal, 0.5 * drift, 0.3 * longTurn)) +
      trend * (1 - Math.max(0.7 * reversal, 0.75 * drift, 0.9 * longTurn))
    // Vegetation follows a single predicted point. On a long lead,
    // allow for the pilot releasing the rudder. A neutral helm retains
    // .67 of its yaw rate per tick. Integrate that decaying rate over
    // the arc with more weight on its near end. Keep one quarter of
    // the original rate for a continuous bank.
    // Above ten strips per second a long frame can straddle a
    // rudder reversal. Keep seven eighths of the bend on the wider
    // ground apron. The trees can follow the decaying rate.
    const fast = unit((speed - 10 * strip) / strip) * unit((seconds - 0.7) / 0.35)
    let curvature = cover ? bend : bend * (1 - 0.125 * fast)
    if (cover && speed > 6 * strip && span > 3 * interval) {
      const weight = unit((speed - 6 * strip) / strip) * unit((span - 3 * interval) / (2 * interval))
      const t = (-Math.log(0.67) * span) / interval
      const coast = (2 * (t + Math.expm1(-t))) / (t * t)
      curvature *= 1 - (0.75 - 0.25 * fast) * weight * (1 - coast)
    }
    const rate = Math.max(-1.6, Math.min(1.6, curvature)) * factor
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
  if (!(dt > 0 && dt <= sampleLimit) || d < 0.001 || d > 800) return [x, z]
  // A throttle cut can coincide with a whole batch of late strips.
  // Bound recovery by twice the current travel plus one fine post.
  const travel = Math.max(0, speed || 0) * dt
  const t = Math.min(1, (2 * travel + pitch(0)) / d, ((travel + 38 * dt) * 1.12) / d + 1 - Math.exp(-dt * 5))
  return [center.x + t * dx, center.y + t * dz]
}

// Apply worker deltas in order to complete snapshots. Temporary crops
// of those snapshots never become the basis for the next worker delta.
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

// A turn can pin the eased centre to the edge of a ready strip.
// Choose a reachable overlap before the next sheet would require a
// jump. Only the detail centre moves. The layers stay together.
function crossing(active, chosen, recent, waiting, center, focus, x, z, gap) {
  const nearest = (value, low, high) => Math.min(high, Math.max(low, value))
  const step = Math.hypot(focus[0] - center.x, focus[1] - center.y)
  if (chosen) {
    const b = chosen.bounds
    const u = nearest(focus[0], b.left, b.right)
    const v = nearest(focus[1], b.top, b.bottom)
    if (Math.hypot(u - center.x, v - center.y) <= step) return
  }

  let via,
    cost = Infinity
  for (const p of [...recent, ...waiting]) {
    const b = p.bounds
    const remaining = miss(b, x, z)
    if (remaining >= gap) continue
    const u = nearest(center.x, b.left, b.right)
    const v = nearest(center.y, b.top, b.bottom)
    const dx = u - center.x,
      dz = v - center.y
    const distance = Math.hypot(dx, dz)
    // Prefer a near crossing. Count its approach twice because the
    // ship can be moving away from it on the other axis.
    const score = remaining + 2 * distance ** 2
    if (score >= cost) continue
    if (distance <= step) {
      via = { page: p, u, v }
    } else {
      const across = center.x + (dx * step) / distance
      const along = center.y + (dz * step) / distance
      if (miss(active.bounds, across, along)) continue
      via = { page: active, u: across, v: along }
    }
    cost = score
  }
  if (!via) return
  focus[0] = via.u
  focus[1] = via.v
  return via.page
}

// A bank can skip a whole overlap while both sides of the gap are
// already here. The small grids have spare blocks. A neighbouring
// forecast can supply the wider sheet that was limiting their reach.
// All levels must contain the very same point in this chart. After
// cropping, their centres differ by at most 3 * travel < 2 * shift
// fine posts. On the shared lattice that allows only 0 or one shift.
function bridge(active, recent, waiting, x, z) {
  if (!active.layers[0].compact) return
  const pages = [active, ...recent, ...waiting].filter(
    (p) =>
      p.layers[0].compact &&
      p.layers[0].rolling === active.layers[0].rolling &&
      p.layers[2].shore === active.layers[2].shore,
  )
  const layers = []
  for (let i = 0; i < levelCount; i++) {
    const page = pages.find((p) => {
      const layer = p.layers[i]
      return Math.max(Math.abs(x - layer.x), Math.abs(z - layer.z)) <= clipRadius(layer, pitch(i))
    })
    if (!page) return
    layers.push(page.layers[i])
  }
  return { layers, bounds: clipBounds(layers) }
}

export function clipQueue() {
  let latest, active, endpoint, bounds
  const waiting = [],
    recent = []
  function reset() {
    latest = active = endpoint = bounds = null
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
  function next(x, z, gx, gz, posted, guided = false, pending = 0, margin = 0, tight = false) {
    const end = posted || endpoint
    if (end && !guided) {
      // Holding a cardinal course along a grid edge can put consecutive
      // projections a few nanometres apart on opposite sides. Anchor
      // each quiet axis to the last request, including intermediate
      // strips. Actual flight and the rendered centre keep full precision.
      const tolerance = pitch(0) / 8
      if (Math.abs(gx - end.x) < tolerance) gx = end.x
      if (Math.abs(gz - end.z) < tolerance) gz = end.z
      if (Math.abs(x - end.x) < tolerance) x = end.x
      if (Math.abs(z - end.z) < tolerance) z = end.z

      // At low speed the existing reserve can already cover the turn.
      // Ask for more only when the forecast approaches one of its edges.
      if (margin && latest?.[0]?.compact) {
        const b = posted ? clipBounds(latest, posted) : bounds
        if (Math.min(gx - b.left, b.right - gx, gz - b.top, b.bottom - gz) >= margin) return
      }
    }
    // A succession of tiny corrections can use up every slot before
    // the next turn. With half the queue full, fold nearby predictions
    // into the last request on croppable grids only. Five grids span
    // at least 234 m on each axis, enough to skip 96 m under load.
    // In a tight turn update after five eighths of a strip (40 m).
    // Never merge outer sheet transitions or the guided approach.
    const crowded = pending >= flightQueueLimit / 2
    const room = latest?.[0]?.rolling && crowded
    const merge =
      !guided &&
      posted &&
      latest?.[0]?.compact &&
      crowded &&
      Math.max(Math.abs(gx - posted.x), Math.abs(gz - posted.z)) <
        (tight ? 0.625 : room ? 1.5 : 0.75) * shift * pitch(0)
    if (!needed(gx, gz, posted, merge ? firstSheet(latest[0]) : 0)) return
    if (end) {
      const u = gx - x,
        v = gz - z,
        d2 = u * u + v * v
      const from = Math.max(0, Math.min(1, ((end.x - x) * u + (end.z - z) * v) / Math.max(0.01, d2)))
      const gap = (1 - from) * Math.max(Math.abs(u), Math.abs(v))
      // Guided flight follows a known line. Leave at least one eighth
      // of a strip in reserve, or half a strip in a manual turn.
      const parts = Math.ceil(gap / (pitch(0) * shift * (guided ? 0.875 : room ? 1.5 : 0.5)))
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
    bounds = clipBounds(layers)
    waiting.push({ layers, bounds })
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
  // The optional focus is this frame's mutable detail centre, in the
  // same chart as x and z. Only a manual turn can reroute it.
  function take(x, z, actualX = x, actualZ = z, center, focus) {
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
    // Try a shared crop only if no single forecast reaches this frame.
    // Its source pages stay available to finish the turn or turn back.
    const joined = center && focus && dist > 0 && active && bridge(active, recent, waiting, x, z)
    if (!joined && advance && center && focus && dist > 0) {
      const chosen = best >= 0 ? waiting[best] : recent[back]
      const via = crossing(active, chosen, recent, waiting, center, focus, actualX, actualZ, gap)
      if (via === active) return
      if (via) {
        best = waiting.indexOf(via)
        back = recent.indexOf(via)
      }
    }
    if (!joined && best < 0 && back < 0) return
    // A burst can overshoot a turn and come back on the other axis.
    // Some unshown strips still reach past the new sheet on that turn.
    const batch = joined || best < 0 ? [] : waiting.splice(0, best + 1)
    const p = joined || (best < 0 ? recent.splice(back, 1)[0] : batch.pop())
    function remember(q) {
      if (!q || contains(p.bounds, q.bounds)) return
      // A smaller footprint at exactly the same grid centres replaces a
      // larger one at hover. Do not pin its spare strips in turn history.
      if (
        q.layers[0].rolling &&
        q.layers[0].side > p.layers[0].side &&
        q.layers.every((v, i) => v.x === p.layers[i].x && v.z === p.layers[i].z)
      )
        return
      recent.push(q)
    }
    // Keep the last displayed snapshot after a burst fills the history.
    // One frame later the pilot may cross back through the same corner.
    for (const q of batch) remember(q)
    remember(active)
    // A missed draw can span two pairs of lateral replies. Keep
    // them alongside the four pages from the previous turn.
    const keep = 8
    if (recent.length > keep) recent.splice(0, recent.length - keep)
    active = p
    return p
  }
  function covers(x, z) {
    const has = (p) => !miss(p.bounds, x, z)
    return (active && has(active)) || recent.some(has) || waiting.some(has)
  }
  return { reset, needed, next, push, take, covers }
}
