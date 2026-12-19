import { coastDrive, coastTicks, tau } from './propulsion.js'
import { localLimitKM } from './flightbounds.js'

// Camera only. Keep motion in km and ms. All actions, timings and range
// checks are still resolved against the last authoritative sample.
const clamp = (x, low, high) => Math.min(high, Math.max(low, x))
const bound = (x) => clamp(x, -localLimitKM, localLimitKM)
const zero = [0, 0, 0]

// Anchor each new point to the previous *simulation* instant. Building
// a new interpolation window from each packet's arrival interval would
// alternately slow down and speed up a ship on a perfectly straight run.
// Let a genuine latency change gradually move the presentation clock.
function deadline(ms, period, prev) {
  if (!prev) return ms + period
  const stable = prev.end + period
  const error = ms + prev.lag - stable
  const slack = 108
  const correction = error - clamp(error, -slack, slack)
  return ms + clamp(stable - ms + clamp(correction * 0.12, -period * 0.022, period * 0.022), 70, 1230)
}

// Integrate the real command over the display interval. If that interval
// includes several server ticks (or we have an early/late packet), carry
// the small endpoint discrepancies with a cubic position and velocity
// correction. At both ends the curve has the measured position AND slope.
// Unlike a monotonic interpolation this can reverse inside one interval.
function axis(from, v0, to, v1, u, a, b, dt) {
  const order = u ?? v0
  const dv = v0 - order
  return {
    from,
    v0,
    to,
    v1,
    order,
    tail: u ?? v1,
    x: to - from - order * dt - dv * a,
    v: v1 - order - dv * b,
  }
}
function during(c, t, fade, pos, vel) {
  return bound(c.from + c.order * t + (c.v0 - c.order) * fade + c.x * pos + c.v * vel)
}
function after(c, t, fade, weight) {
  return bound(c.to + (c.tail * t + (c.v1 - c.tail) * fade) * weight)
}
function slope(c, b, pos, vel) {
  return c.order + (c.v0 - c.order) * b + c.x * pos + c.v * vel
}
const dtUnit = 1e-9 // mm/s to km/ms
// The last boosted integration step reports zero remaining charge. Its
// command still belongs to the hot envelope. Split any subsequent lead
// at the *remaining* pulse boundary, for both the predicted position
// and the derivative used when the next packet arrives.
function prediction(r, time) {
  const k = r.feather ? clamp((time - r.lead) / r.feather, 0, 1) : 1
  const t = Math.min(time, r.lead) + r.feather * k * (1 - 0.5 * k)
  const hot = Math.min(t, r.boost * 200),
    cold = t - hot
  const h = -Math.expm1(-hot / r.hot),
    c = -Math.expm1(-cold / r.cold)
  const fade = r.hot * h + (1 - h) * r.cold * c
  return {
    t: hot + cold * r.factor + (1 - r.factor) * r.cold * c,
    fade,
    v: (1 - c) * (1 - h) * (1 - k),
    u: ((1 - c) * h + r.factor * c) * (1 - k),
  }
}
// A physical contact is a change in direction inside an update. An
// unconstrained cubic can carry the nose through the wall. Monotone
// interpolation on each side must visit the reported point exactly.
function deflection(start, target, contact, v0, v1, dt, splitAt) {
  const point = contact.map((n) => n * 1e-6)
  const distance = (a, b) => Math.hypot(...a.map((n, i) => n - b[i]))
  const pre = distance(start, point),
    post = distance(point, target)
  const a = pre / Math.max(1e-7, Math.hypot(...v0))
  const b = post / Math.max(1e-7, Math.hypot(...v1))
  const split =
    dt * (Number.isFinite(splitAt) ? clamp(splitAt, 0.0001, 0.9999) : clamp(a / (a + b || 1), 0.01, 0.99))
  const leg = (from, to, duration, speed, d) => ({
    from,
    delta: to.map((n, i) => n - from[i]),
    duration,
    ratio: clamp((speed * duration) / (d || 1), 0, 2),
  })
  return {
    first: leg(start, point, split, Math.hypot(...v0), pre),
    last: leg(point, target, dt - split, Math.hypot(...v1), post),
  }
}
function onContact(path, t, derivative = false) {
  const before = t < path.first.duration
  const leg = before ? path.first : path.last
  const u = clamp((t - (before ? 0 : path.first.duration)) / leg.duration, 0, 1)
  const x = before ? u : 1 - u
  const q = leg.ratio - 1
  if (derivative) return leg.delta.map((dx) => (dx * (1 + q * (1 - 2 * x))) / leg.duration)
  const f = u + (before ? 1 : -1) * q * x * (1 - x)
  return leg.delta.map((dx, i) => leg.from[i] + dx * f)
}
function activeCurve(curve, ms) {
  return curve?.pending?.find((part) => part.end > ms) || curve
}
function velocityAt(track, ms) {
  const r = activeCurve(track?.curve, ms)
  if (!r) return track?.measured || [track?.vx || 0, track?.vy || 0, track?.vz || 0]
  const time = ms - r.end
  if (time < 0) {
    if (r.touch) return onContact(r.touch, r.dt + time, true)
    const f = clamp(1 + time / r.dt, 0, 1)
    const b = Math.exp((-f * r.dt) / r.tau)
    const pos = (6 * f * (1 - f)) / r.dt,
      vel = f * (3 * f - 2)
    return r.axes.map((c) => slope(c, b, pos, vel))
  }
  const { v, u } = prediction(r, time)
  return r.axes.map((c) => c.tail * u + c.v1 * v)
}
export function measured(e, owner) {
  if (
    !owner?.helm?.position ||
    e.id !== owner.id ||
    e.action !== owner.action ||
    e.docked ||
    e.action === 'slip' ||
    e.action === 'cross'
  )
    return
  // A later self-only update may contain a different frame.
  const fix = owner.helm.position
  if (
    Math.max(
      Math.abs(e.x * 1e6 - fix[0]),
      Math.abs(e.y * 1e6 - fix[1]),
      Math.abs((e.z || 0) * 1e6 - fix[2]),
    ) > 0.51
  )
    return
  return (owner.helm.motion || zero).map((v) => v * dtUnit)
}
function span(previous, slot, ms, period, contact) {
  // Forced contact updates may arrive between normal low-rate snapshots.
  // Do not replace the unfinished turn with a new chord across a wall.
  const prior = previous.curve
  const overlap =
    prior?.end > ms && (contact || prior.touch || prior.pending?.some((span) => span.touch && span.end > ms))
  const pending = overlap
    ? [...(prior.pending || []).filter((span) => span.end > ms), { ...prior, pending: undefined }]
    : undefined
  const begin = overlap ? prior.end : ms
  const end = Math.max(begin + 40, deadline(ms, period, prior))
  const dt = end - begin
  const v0 = overlap ? prior.axes.map((c) => c.v1) : velocityAt(previous, ms)
  const start = overlap ? prior.axes.map((c) => c.to) : [slot.sx, slot.sy, slot.sz]
  return { start, v0, pending, dt, end }
}

export function pilotCurve(previous, slot, ms, period, m, d) {
  const motion = slot.measured
  if (!motion || !d || !previous || !Number.isFinite(period)) return
  const ballast = !!m.helm.ballast
  d = coastDrive(d, m)
  const boost = coastTicks(m)
  const lastHot = ballast || boost > 0 || (!previous.curve?.ballast && previous.curve?.boost >= period / 200)
  const cold = 1000 * tau(d),
    hot = d.hotMass ? 1000 * tau(d, true) : cold
  const tauMS = lastHot ? hot : cold
  if (!(tauMS > 0 && Number.isFinite(tauMS))) return
  const contact = m.helm.contact || (m.helm.keel && zero)
  const { start, v0, pending, dt, end } = span(previous, slot, ms, period, contact)
  const b = Math.exp(-dt / tauMS),
    a = tauMS * -Math.expm1(-dt / tauMS)
  const e = slot.entity
  const target = [e.x, e.y, e.z || 0]
  const order = m.action === 'idle' ? zero : m.helm.percent ? m.helm.command || zero : null
  const axes = start.map((v, i) =>
    axis(v, v0[i], target[i], motion[i], order ? order[i] * dtUnit : null, a, b, dt),
  )
  const factor = order && !ballast && lastHot && d.peak > 0 && d.cruise > 0 ? d.cruise / d.peak : 1
  // A steady manual or dead-stick order can bridge four missed 5 Hz
  // frames. A pursuit vector can change on every turn of the target.
  let lead = ['idle', 'cruise'].includes(m.action) ? 1060 : clamp(period * 0.65, 196, 650)
  let feather = 120
  const first = m.helm.strike?.first
  if (first) {
    const distance = Math.hypot(...first.map((x, i) => x - m.helm.position[i]))
    const bound = Math.max(1, ...[m.helm.command || zero, m.helm.motion || zero].map((v) => Math.hypot(...v)))
    const time = (1000 * distance) / bound
    if (time < lead + 60) {
      feather = Math.min(120, time)
      lead = time - 0.5 * feather
    }
  }
  // The owner gets the first impact instant within the last 200 ms of a
  // possibly longer network interval. Use a distance estimate for walls.
  const impulse = m.helm.keel
  const splitAt =
    impulse && period >= 200 && impulse.at >= 0 && impulse.at <= 200000
      ? (period - 200 + impulse.at * 0.001) / period
      : undefined
  const touch = contact && deflection(start, target, contact, v0, motion, dt, splitAt)
  return {
    axes,
    end,
    dt,
    tau: tauMS,
    lag: previous.curve?.lag || period,
    lead,
    feather,
    touch,
    pending,
    ballast,
    boost,
    cold,
    hot,
    factor,
  }
}
export function plotPilot(slot, ms) {
  const { point } = slot
  const r = activeCurve(slot.curve, ms)
  const [x, y, z] = r.axes
  const since = ms - r.end
  let h
  if (since < 0 && r.touch) {
    const a = onContact(r.touch, r.dt + since)
    point.x = a[0]
    point.y = a[1]
    h = a[2]
  } else if (since < 0) {
    const t = Math.max(0, r.dt + since),
      f = t / r.dt
    const fade = -r.tau * Math.expm1(-t / r.tau)
    const pos = f * f * (3 - 2 * f),
      vel = (f - 1) * f * t
    point.x = during(x, t, fade, pos, vel)
    point.y = during(y, t, fade, pos, vel)
    h = during(z, t, fade, pos, vel)
  } else {
    // Bound prediction during a network stall and settle back on the
    // supplied position. Never run an unconfirmed order indefinitely.
    const { t, fade } = prediction(r, since)
    const q = clamp((ms - slot.start - 1350) / 450, 0, 1)
    const w = 1 - q * q * (3 - 2 * q)
    point.x = after(x, t, fade, w)
    point.y = after(y, t, fade, w)
    h = after(z, t, fade, w)
    if (r.anchor && w < 1) {
      point.x += (r.anchor[0] - x.to) * (1 - w)
      point.y += (r.anchor[1] - y.to) * (1 - w)
      h += (r.anchor[2] - z.to) * (1 - w)
    }
  }
  if (h) point.z = h
  else if (point.z !== undefined) delete point.z
  return point
}

// No private mass, fit, throttle or flight target is needed to render a
// nearby hull. Hermite interpolation shares the same presentation clock
// as the local pilot but uses only public end velocities and 10 m cells.
export function echoCurve(previous, slot, ms, period, impact) {
  const prior = previous.curve
  const { start, v0, pending, dt, end } = span(previous, slot, ms, period, impact)
  const corner = impact && (slot.entity.touch || zero).map((n) => n * 10000)
  const touch = impact && deflection(start, slot.echo, corner, v0, slot.measured, dt)
  const axes = start.map((s, i) => axis(s, v0[i], slot.echo[i], slot.measured[i], null, 0, 0, dt))
  return {
    axes,
    end,
    dt,
    lag: prior?.lag || period,
    touch,
    pending,
    anchor: slot.anchor,
    tau: 1000,
    hot: 1000,
    cold: 1000,
    boost: 0,
    factor: 1,
    lead: impact ? 0 : clamp(period * 0.66, 152, 540),
    feather: impact ? 0 : 100,
  }
}
