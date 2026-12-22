import { headingDelta, interpolatePoint, mix } from './geodesy.js'
import { transportBearing } from './flightbearing.js'

// Allow the tracking camera to settle during a dwell. Evaluate on
// both server frames so reversing the timer at departure never steps.
export function waitingEase(v) {
  if (!Number.isFinite(v?.ticks)) return 0
  // Descend only as the bus approaches the kerb, anticipate the next
  // canopy as the doors close. Both legs reach 1 on the arrival tick.
  const r = Math.min(1, Math.max(0, v.ticks < 0 ? -v.ticks / 14 : (25 - v.ticks) / 12))
  return r * r * (3 - 2 * r)
}
// Blend through the station clock's +1 / -36 change at arrival.
export function platformView(vehicle, bay, riders) {
  if (!vehicle?.flow) return 0
  const call = vehicle.flow[bay]
  const left = vehicle.boards[bay]
  // On the 465 tick service the departure clock flips from -1 to
  // 429. Follow a seated traveller through the window for the next
  // three seconds, even when the new call is a different reservation.
  const away = left > 414 && riders?.some((p) => p.bay === -1)
  if (!call && !away) return 0
  const v = away ? (left - 414) / 15 : left > 0 ? (47 - left) / 16 : call > 0 ? 1 : -left / 12
  const s = Math.max(0, Math.min(1, v))
  return s * s * (3 - 2 * s)
}
// A foot remains on the planet when the body turns. Interpolate in
// metres before applying the inverse body yaw in the leg solver. During
// a swing, ease the tip at both ends while the torso keeps moving.
function swingBetween(a, b, t, d = b.speed * flightTickMs, heading = b.yaw) {
  const dx = d * Math.sin(heading),
    dz = -d * Math.cos(heading)
  const dh = (b.height - a.height) * 1000
  const feet = b.feet.map((next, i) => {
    const old = a.feet[i]
    if (!old) return next
    const p = old[4] < 1000 ? old[4] * 0.001 : 0,
      q = next[4] * 0.001
    const f = mix(p, q, t)
    const cubic = (x) => x * x * (3 - 2 * x)
    const k = q > p ? (cubic(f) - cubic(p)) / (cubic(q) - cubic(p)) : t
    const travel = k - t
    return [
      mix(old[0], next[0], k) + dx * travel,
      mix(old[1], next[1], k) + dh * travel,
      mix(old[2], next[2], k) + dz * travel,
      old[3] + headingDelta(0.001 * next[3], 0.001 * old[3]) * 1000 * k,
      f * 1000,
      next[5],
    ]
  })
  // A forefoot leaving the ground and a hind foot coming down on
  // the same side do not necessarily have the same easing curve.
  // Preserve the server's diagonal passing order between contacts.
  const span = (a.small ? 0.59 : 1) * 557
  const yaw = a.yaw + headingDelta(b.yaw, a.yaw) * t
  const x = Math.cos(yaw),
    z = Math.sin(yaw)
  const free = (f) => {
    const p = f[4] * 0.001
    return p * p * (1 - p) * (1 - p)
  }
  for (let i = 0; i < 2; i++) {
    const head = feet[i],
      rear = feet[i + 2]
    const f = free(head),
      r = free(rear)
    if (f + r < 1e-8) continue
    const sign = i === 0 ? -0.805 : 0.805
    const dx = x * sign - 0.593 * z,
      dz = z * sign + 0.593 * x
    const room = dx * (rear[0] - head[0]) + dz * (rear[2] - head[2])
    if (room >= span) continue
    const shift = (span - room) / (f + r)
    head[0] -= dx * f * shift
    head[2] -= dz * f * shift
    rear[0] += dx * r * shift
    rear[2] += dz * r * shift
  }
  return feet
}
// Each confirmed air interval is a great-circle segment with a linear
// climb. Ground speed and climb rate in the *second* report describe the
// distance covered during that interval. Change only the time parameter.
// In particular the camera cannot cut across an untested bank in a turn.
function transit(a, b, t, prior) {
  if (a.phase !== 'air' || b.phase !== 'air' || b.tick !== a.tick + 1) return t
  const step = Math.hypot(b.groundSpeed, b.vs)
  const last = Math.hypot(a.groundSpeed, a.vs)
  // A contact correction, a missing telemetry channel or a different
  // simulation step does not describe a free-flight velocity segment.
  if (
    !(step > 0.001) ||
    !Number.isFinite(step + last) ||
    Math.abs(b.height - a.height - 0.001 * flightTickMs * b.vs) > 0.002
  )
    return t
  const older = Number.isFinite(prior) ? prior : last
  return Math.max(0, Math.min(1, sweep(step, last, older, t, true) / step))
}
export function flightBlend(a, b, t, prior) {
  if (!a || a.ref !== b.ref || t >= 1) return { ...b }
  const i = { ...b }
  const along = transit(a, b, t, prior)
  for (const key of [
    'height',
    'speed',
    'side',
    'vs',
    'groundSpeed',
    'gear',
    'tilt',
    'pitch',
    'bank',
    'curl',
    'power',
    'thrust',
    'lift',
    'throttle',
    'skids',
  ]) {
    if (Number.isFinite(a[key]) && Number.isFinite(b[key]))
      i[key] = mix(a[key], b[key], key === 'height' || key === 'skids' ? along : t)
  }
  // Smooth only successive acknowledgements of a single scan. No
  // free-running phase when the server interrupts or finishes a read.
  if (b.reading && a.reading === b.reading && (b.pulse || 0) > (a.pulse || 0))
    i.pulse = mix(a.pulse || 0, b.pulse, t)
  i.at = interpolatePoint(a.at, b.at, along)
  i.yaw = a.yaw + headingDelta(b.yaw, a.yaw) * t
  if (Number.isFinite(a.stroke) && Number.isFinite(b.stroke))
    i.stroke = a.stroke + headingDelta(b.stroke, a.stroke) * t
  if (a.feet && b.feet) {
    if (b.halfStep) {
      // The server places the paws twice in a single position
      // interval. Both halves translate along the committed track,
      // while the body is free to turn over the planted feet.
      const mid = {
        height: mix(a.height, b.height, 0.5),
        feet: b.halfStep,
        yaw: a.yaw + 0.5 * headingDelta(b.yaw, a.yaw),
      }
      const d = b.speed * flightTickMs * 0.5
      i.feet = t < 0.5 ? swingBetween(a, mid, t * 2, d, b.yaw) : swingBetween(mid, b, t * 2 - 1, d, b.yaw)
      i.power = mix(a.power || 0, b.power || 0, t)
      i.curl = mix(a.curl || 0, b.curl || 0, t)
    } else i.feet = swingBetween(a, b, t)
    if (a.graze || b.graze) i.graze = mix(a.graze || 0, b.graze || 0, t)
    if (a.stroke != null || b.stroke != null)
      i.stroke = (a.stroke || 0) + headingDelta(b.stroke || 0, a.stroke || 0) * t
  }
  if (Number.isFinite(a.breath) && Number.isFinite(b.breath))
    i.breath = a.breath + headingDelta(b.breath, a.breath) * t
  // The airfield clock is shared. Interpolate only the same vehicle at
  // the same pad. A door must not move until its wheels come to rest.
  if (b.service && a.service) {
    i.service = b.service.map((next) => {
      const prev = a.service.find((v) => v.id === next.id)
      if (!prev || next.travel < prev.travel || next.travel - prev.travel > 4.8) return next
      const q = { ...next }
      q.x = mix(prev.x, next.x, t)
      q.z = mix(prev.z, next.z, t)
      q.turn = prev.turn + headingDelta(next.turn, prev.turn) * t
      q.travel = mix(prev.travel, next.travel, t)
      q.rest = mix(waitingEase(prev), waitingEase(next), t)
      if (next.flow && next.id % 2)
        q.platform = next.flow.map((_, i) =>
          mix(platformView(prev, i, a.riders), platformView(next, i, b.riders), t),
        )
      q.speed = mix(prev.speed, next.speed, t)
      q.open = q.speed === 0 ? mix(prev.open || 0, next.open || 0, t) : 0
      return q
    })
  }
  for (const key of ['crew', 'riders']) {
    if (!b[key] || !a[key]) continue
    i[key] = b[key].map((next) => {
      const prev = a[key].find((v) => v.id === next.id)
      if (!prev || Math.abs(headingDelta(next.phase, prev.phase)) > 0.12) return next
      const q = { ...next }
      for (const k of ['turn', 'phase']) q[k] = prev[k] + headingDelta(next[k], prev[k]) * t
      if (prev.pivot || next.pivot) {
        const a = prev.pivot || [prev.turn, prev.turn, 0],
          b = next.pivot || [next.turn, next.turn, 0]
        q.pivot = [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
      }
      if (key === 'riders') {
        // Never drag a planted boot when the animation changes support.
        // Finish the previous arc exactly at the new footprint. A missing
        // intermediate update cannot be reconstructed from just one arc.
        if (Math.abs(headingDelta(next.phase, prev.phase)) > 0.014) return next
        for (const k of ['x', 'y', 'check', 'sit']) q[k] = mix(prev[k] || 0, next[k] || 0, t)
        const p = prev.step,
          n = next.step
        if (p) {
          const held = n && n.leg === p.leg && n.from[0] === p.from[0] && n.to[0] === p.to[0]
          q.step = { ...p, u: mix(p.u, held ? n.u : 1, t) }
        }
        return q
      }
      for (const k of ['x', 'z', 'guide', 'clear', 'check', 'stride']) {
        const v = prev[k] || 0,
          w = next[k] || 0
        // The last footprint and the first share the same standing
        // pose. Do not replay the entire walk at the idle wrap.
        q[k] = k === 'stride' && Math.abs(v - w) > 4 ? w : mix(v, w, t)
      }
      return q
    })
  }
  if (b.life && a.life)
    i.life = b.life.map((q) =>
      flightBlend(
        a.life.find((v) => v.id === q.id),
        q,
        t,
      ),
    )
  if (b.traffic && a.traffic)
    i.traffic = b.traffic.map((q) =>
      flightBlend(
        a.traffic.find((v) => v.key === q.key),
        q,
        t,
      ),
    )
  return i
}

function turn(a, b) {
  return headingDelta(b.yaw, a.yaw + transportBearing(a.at, b.at))
}

// A step is an angle or a length per server tick. Estimate the rate
// at its end from the two preceding intervals. Keep a small positive
// fraction when slowing so that the view cannot stop early or rewind.
function endRate(step, prior) {
  return step === 0 ? 0 : step * Math.min(1.5, Math.max(0.1, 1.5 - (0.5 * prior) / step))
}
function sweep(step, prior, older, t, translating = false) {
  if (Math.abs(step) < 1e-10 || !Number.isFinite(prior + older)) return step * t
  const start = Math.max(0, endRate(prior, older) / step)
  const end = endRate(step, prior) / step
  // A hard brake can leave too little angle for a monotone cubic.
  // Integrate a linear slowdown then coast at the end rate. The area
  // under both pieces is exactly one interval, with no overshoot.
  if (start > 2.5) {
    const duration = (2 * (1 - end)) / (start - end)
    const brake = Math.min(t / duration, 1)
    return step * (end * t + (1 - end) * brake * (2 - brake))
  }
  // Ease sudden changes of acceleration during a climb. This quartic
  // keeps both endpoint velocities and vanishes on constant acceleration.
  // The derivative is affine in the two rates. For increasing speed
  // they are in [0,1.5] x [0.1,1.5], for braking [0,2.5] x [0.1,1].
  // In either rectangle it is nonnegative at all four corners.
  const arc = t * (1 - t)
  const arcBias = translating ? 0.375 * arc * (start + end - 2) : 0
  return step * (t + arc * ((1 - t) * (start - 1) - t * (end - 1) + arcBias))
}
function attitude(view, prev, old, a, b, t) {
  if (a.phase !== 'air' || b.phase !== 'air') return
  const origin = a.yaw + transportBearing(a.at, view.at)
  const delta = turn(a, b)
  if (!prev || b.tick !== a.tick + 1) {
    view.yaw = origin + delta * t
    return
  }
  view.yaw = origin + sweep(delta, prev.yaw, old.yaw, t)
  for (const key of ['pitch', 'bank']) {
    if (!Number.isFinite(a[key]) || !Number.isFinite(b[key])) continue
    view[key] = a[key] + sweep(b[key] - a[key], prev[key], old[key], t)
  }
}

// The grid advances every 200 ms. Anchor playback to the simulation
// tick, then absorb small variations in the time each packet arrives.
// Every pose is bounded by two received samples. Commands and touchdown
// permission still go straight to the server, outside this visual clock.
export const flightTickMs = 200
const reserve = 42
export function flightBuffer() {
  const frames = []
  let origin, lastPacket, shown, cursor, previousTurn, olderTurn
  function clear() {
    frames.length = 0
    cursor = shown = origin = lastPacket = undefined
    previousTurn = olderTurn = undefined
  }
  // Keep two rotations and the preceding speed. Never wait for an
  // extra sample, and never smooth across a missed tick or a landing.
  function advance() {
    const a = frames.shift()
    const b = frames[0]
    olderTurn = previousTurn
    previousTurn =
      a.phase === 'air' && b.phase === 'air' && b.tick === a.tick + 1
        ? {
            yaw: turn(a, b),
            pitch: b.pitch - a.pitch,
            bank: b.bank - a.bank,
            approach: Math.hypot(a.groundSpeed, a.vs),
          }
        : undefined
  }
  function record(sample, time) {
    const tail = frames.at(-1)
    if (tail && tail.ref === sample.ref && tail.tick === sample.tick) {
      frames[frames.length - 1] = sample
      return
    }
    const elapsed = sample.tick - tail?.tick
    if (!tail || tail.ref !== sample.ref || elapsed < 1 || elapsed > 4 || time - lastPacket > 1200) clear()
    const zero = time - sample.tick * flightTickMs
    // After the whole tab stops, the first queued fix can be seconds
    // old. If another full interval arrives inside the jitter reserve,
    // that fix was a poor clock anchor. Follow the last received tick
    // instead of spending hundreds of frames replaying the backlog.
    if (origin == null || origin - zero > flightTickMs - reserve) {
      origin = zero
      shown = undefined
    } else origin += Math.min(4, Math.max(-4, (zero - origin) * 0.09))
    lastPacket = time
    frames.push(sample)
    if (frames.length > 7) {
      advance()
      if (cursor < frames[0].tick) shown = undefined
    }
  }
  function pose(now) {
    if (!frames.length) return
    const latest = frames.at(-1)
    const target = (now - origin - reserve) / flightTickMs - 1
    const step = (now - shown) / flightTickMs
    if (shown == null || step > 2.5 || step < 0) cursor = Math.min(latest.tick, target)
    else {
      // When a packet is late, wait at the last verified position. Ease
      // back to the regular delay without jumping through the next pose.
      const drift = target - cursor - step
      const rate = 1 + Math.max(-0.14, Math.min(0.22, drift * 0.56))
      cursor = Math.min(latest.tick, cursor + step * rate)
    }
    shown = now
    while (frames.length > 1 && cursor >= frames[1].tick) advance()
    const [a, b] = frames
    if (!b || cursor <= a.tick) return a
    const t = (cursor - a.tick) / (b.tick - a.tick)
    const view = flightBlend(a, b, t, previousTurn?.approach)
    attitude(view, previousTurn, olderTurn || previousTurn, a, b, t)
    return view
  }
  return { clear, record, pose }
}
