// Replay forecast replies separately from the display clock. The browser
// tests render real data. Here small markers stand in for each unchanged
// vertex array so we can cover thousands of turns and nearly tied edges.
import assert from 'node:assert/strict'
import {
  flightLead,
  flightQueueLimit,
  clipQueue,
  clipFocus,
  flareLead,
  approachRange,
  finalApproach,
} from '../web/flightlead.js'
import { pitch, snapped, levelCount, shift } from '../web/heightfield.js'

const motion = flightLead()
motion.step(100, 200, 0, 250)
assert.deepEqual(motion.ahead(0.12, 70), [100, 200])
motion.step(103, 196, 0.02, 250)
assert.deepEqual(motion.ahead(0.12, 70), [121, 172])
assert.deepEqual(motion.ahead(1, 25), [118, 176])
motion.step(100, 200, 0.02, 250)
assert.deepEqual(motion.ahead(0.12, 70), [82, 224])
for (const dt of [0, 0.04, 1]) {
  motion.step(1100, 200, dt, 100)
  assert.deepEqual(motion.ahead(0.12, 70), [1100, 200])
}
// A missed foreground draw can span two server ticks. The same sample
// after a cut, a longer pause or a jump must clear the forecast.
for (const [dt, continuous, x, ahead] of [
  [0.3, true, 60, 100],
  [0.4, true, 80, 120],
  [0.4, false, 80, 80],
  [0.41, true, 82, 82],
  [0.4, true, 600, 600],
]) {
  const path = flightLead()
  path.step(0, 0, 0, 200)
  path.step(x, 0, dt, 200, 0, continuous)
  assert.deepEqual(path.ahead(0.2, 100), [ahead, 0])
}
// Integrate a one-second exponential stop instead of projecting the
// instantaneous velocity all the way through the intended turn.
const stop = flightLead()
let distance = 0
for (let i = 0; i <= 120; i++) {
  const speed = 420 * Math.exp(-i / 60)
  distance += speed / 60
  stop.step(distance, 0, i ? 1 / 60 : 0, speed)
}
const coast = stop.ahead(0.65, 600)[0] - distance
assert.ok(Math.abs(coast - 420 * Math.exp(-2) * (1 - Math.exp(-0.65))) < 1.2)

// Acceleration should be independent of the frame rate. A held pose
// must clear it, even when the instruments still show a high speed.
for (const hz of [24, 60, 120]) {
  const engine = flightLead()
  for (let i = 0; i <= 2 * hz; i++) {
    const t = i / hz
    engine.step(200 * t + 25 * t * t, 0, 1 / hz, 200 + 50 * t)
  }
  assert.ok(Math.abs(engine.acceleration() - 50) < 0.01)
  engine.step(500, 0, 1 / hz, 300)
  assert.equal(engine.acceleration(), 0)
  assert.deepEqual(engine.ahead(1, 500), [500, 0])
}

// Two identical tracks can be a steady bank or a turn helped by a
// lateral jet. Extrapolate less rotation until the jet dies away.
for (const hz of [24, 60, 120]) {
  const bank = flightLead(),
    left = flightLead(),
    right = flightLead()
  for (let i = 0; i <= 3 * hz; i++) {
    const t = i / hz - 2
    const step = [300 * Math.sin(t), 300 * (1 - Math.cos(t)), 1 / hz, 300]
    const side = t <= 0 ? 30 : 0
    bank.step(...step)
    left.step(...step, -side)
    right.step(...step, side)
    if (t === 0) {
      const [x, z] = bank.ahead(1, 400)
      const slip = left.ahead(1, 400)
      assert.ok(Math.hypot(x - 300 * Math.sin(1), z - 300 * (1 - Math.cos(1))) < 1)
      assert.ok(slip[0] > x && slip[1] > 0 && slip[1] < 0.6 * z)
      assert.deepEqual(right.ahead(1, 400), slip)
    }
  }
  assert.deepEqual(left.ahead(1, 400), bank.ahead(1, 400))
  assert.deepEqual(right.ahead(1, 400), bank.ahead(1, 400))
}

// With 1.3 seconds of lead, keep more of the straight exit within
// reach at cruise. Check the bearing in radians after a uniform bank
// of 0.6 rad/s. One second, low speed, boost and jets all have their
// own forecasts. A short stall must not change those tracks.
for (const hz of [24, 60, 120]) {
  function bearing(speed, seconds, side = 0) {
    const pilot = flightLead()
    for (let i = -3 * hz; i <= 0; i++) {
      const angle = (0.6 * i) / hz
      pilot.step((speed * Math.sin(angle)) / 0.6, (speed * (1 - Math.cos(angle))) / 0.6, 1 / hz, speed, side)
    }
    const [x, z] = pilot.ahead(seconds, 920)
    return Math.atan2(z, x)
  }
  assert.ok(Math.abs(bearing(510, 1) - 0.3) < 0.002)
  assert.ok(Math.abs(bearing(300, 1.3) - 0.39) < 0.002)
  assert.ok(Math.abs(bearing(620, 1.3) - 0.39) < 0.002)
  assert.ok(Math.abs(bearing(510, 1.3) - 0.255) < 0.002)
  assert.ok(Math.abs(bearing(510, 1.3, 32) - 0.165) < 0.002)
  assert.equal(bearing(510, 1.3, -32), bearing(510, 1.3, 32))
}

// The forecast is rotating around the aircraft. The two endpoints
// snap to (256,320) and (320,256). Stage (256,256) in between.
const corner = clipQueue()
const elbow = corner.next(30, 42, 295, 285, { x: 258, z: 299 })
assert.deepEqual(elbow, [258, 285])
assert.deepEqual(corner.next(30, 42, 295, 285, { x: elbow[0], z: elbow[1] }), [295, 285])
assert.deepEqual(corner.next(42, 30, 285, 295, { x: 299, z: 258 }), [285, 258])
assert.deepEqual(corner.next(30, 42, 295, 285, { x: 258, z: 299 }, true), [295, 285])

const queue = clipQueue()
assert.ok(queue.needed(0, 0))
assert.equal(queue.needed(30, 0, { x: 0, z: 0 }), false)
assert.equal(queue.needed(33, 0, { x: 0, z: 0 }), true)
assert.throws(() => queue.push({ changes: [] }), /Incomplete/)
let latest = []
let transfers = 0
function snapshot(x, z) {
  const changes = []
  for (let i = 0; i < levelCount; i++) {
    const d = pitch(i),
      u = snapped(x, d),
      v = snapped(z, d),
      previous = latest[i]
    if (u === previous?.x && v === previous?.z) continue
    latest[i] = { x: u, z: v, i }
    changes.push(latest[i])
  }
  assert.ok(changes.length)
  transfers += changes.length
  return { changes, x, z }
}
queue.push(snapshot(0, 0))
const opening = queue.take(0, 0)
assert.equal(opening.layers.length, levelCount)
// The same correction can wait if a wide block is already on its way.
// Still deliver the first regular sheet beyond the three wide grids.
const pressure = clipQueue()
pressure.push({ changes: opening.layers.map((v) => ({ ...v, compact: v.i < 3 })) })
const before = { x: 31, z: 0 }
assert.ok(queue.next(0, 0, 34, 0, before, false, flightQueueLimit))
assert.ok(pressure.next(0, 0, 34, 0, before))
assert.equal(pressure.next(0, 0, 34, 0, before, false, flightQueueLimit), undefined)
assert.ok(pressure.next(0, 0, 34, 0, before, true, flightQueueLimit))
assert.ok(pressure.next(0, 0, 258, 0, { x: 255, z: 0 }, false, flightQueueLimit))

// In a fast turn the remaining lateral overlap can be less than
// one full 64 m strip. Keep the boundary at 40 m for this request.
{
  const turn = clipQueue()
  turn.push({ changes: opening.layers.map((v) => ({ ...v, compact: v.i < 6, rolling: v.i < 6, side: 20 })) })
  const probe = (x, tight) => turn.next(0, 0, x, 0, { x: 0, z: 0 }, false, flightQueueLimit, 0, tight)
  assert.equal(probe(39, true), undefined)
  assert.deepEqual(probe(40, true), [40, 0])
  assert.equal(probe(95, false), undefined)
  assert.deepEqual(probe(96, false), [96, 0])
}

// Opposite round-off errors on a straight course must leave an outer
// sheet alone, including when the other axis needs an intermediate strip.
for (const x of [512, -512]) {
  const line = { x: x - 1e-8, z: 0 }
  assert.equal(queue.next(x, 0, x + 1e-8, 0, line), undefined)
  const [along, across] = queue.next(x, 0, x + 1e-8, 70, line)
  assert.equal(along, line.x)
  assert.ok(across > 32 && across < 70)
  assert.ok(queue.next(x, 0, x + 0.5, 0, line))
  assert.ok(queue.next(x, 0, x + 1e-8, 0, line, true))
}

// The first three compact layers have a reserve in both directions.
// A queued delta moves that footprint before the reply can be inspected.
const shelter = clipQueue()
shelter.push({
  x: 0,
  z: 0,
  changes: opening.layers.map((v) => ({ ...v, compact: v.i < 3, border: [96, 64, 32][v.i] || 0 })),
})
assert.equal(shelter.next(0, 0, 140, 0, undefined, false, 0, 64), undefined)
assert.ok(shelter.next(0, 0, 171, 0, undefined, false, 0, 64))
assert.ok(shelter.next(0, 0, 140, -171, undefined, false, 0, 64))
assert.ok(shelter.next(0, 0, 140, 0, undefined, true, 0, 64))
assert.equal(shelter.next(14, 0, 200, 0, { x: 128, z: 0 }, false, 1, 64), undefined)
assert.ok(shelter.next(14, 0, -44, 0, { x: 128, z: 0 }, false, 1, 64))
assert.ok(queue.next(0, 0, 140, 0, undefined, false, 0, 64))

const post = { x: 55, z: 0 }
assert.equal(queue.needed(0, 0, post), true)
assert.equal(queue.needed(59, 0, post), false)
queue.push(snapshot(post.x, post.z))
assert.equal(queue.take(10, 0), undefined)
queue.push(snapshot(99, 0))
assert.equal(queue.take(20, 0), undefined)
assert.equal(queue.take(33, 0).layers[0].x, 64)
assert.equal(queue.take(34, 0), undefined)
// Turn away while the outer ring is waiting. Returning a one-ring
// delta must restore every parent hole, even if a forecast is skipped.
queue.push(snapshot(65, 0))
const back = queue.take(51, 0)
assert.deepEqual(back.layers, latest)
assert.equal(back.layers[1].x, 128)
assert.equal(opening.layers[1].x, 0)
queue.push(snapshot(0, 0))
assert.deepEqual(queue.take(0, 0).layers, opening.layers)
queue.reset()
assert.ok(queue.needed(0, 0))
assert.equal(queue.take(0, 0), undefined)

// The outer 16 m sheet flips at 256 m without changing the safe
// rectangle of the inner three. Those late deltas must be assembled,
// but a full queue must not evict the sole page under the pilot.
latest = []
queue.push(snapshot(0, 0))
for (let i = 0; i < flightQueueLimit; i++) queue.push(snapshot(i % 2 ? 257 : 255, 0))
assert.equal(queue.take(0, 0).layers[0].x, 0)
assert.deepEqual(queue.take(256, 0).layers, latest)
queue.reset()
assert.deepEqual(clipFocus(180, 0, { x: 0, y: 0 }, 0, 1 / 60), [pitch(0), 0])

// Both replies cover the current position. The latest goes north,
// but the unshown eastern strip is the only one that covers the turn.
latest = []
queue.push(snapshot(0, 0))
queue.take(0, 0)
queue.push(snapshot(44, 0))
queue.push(snapshot(0, 44))
assert.equal(queue.take(32, 32).layers[0].z, 64)
assert.equal(queue.take(72, 0).layers[0].x, 64)
queue.reset()

// upload() runs twice in one frame. Once a strip wins the race to the
// aircraft it cannot be replaced by a rectangle behind the eased centre.
latest = []
queue.push(snapshot(0, 0))
queue.take(0, 0)
queue.push(snapshot(140, 0))
assert.equal(queue.take(49, 0, 130, 0).layers[0].x, 128)
assert.equal(queue.take(49, 0, 130, 0), undefined)
queue.reset()

// A held focus arrives at an edge with no intermediate reply. When
// the pilot stops here the first strip under the ship must be usable.
latest = []
queue.push(snapshot(0, 0))
const old = queue.take(0, 0)
queue.push(snapshot(140, 0))
const edge = { x: old.bounds.right, y: 0 }
const next = clipFocus(130, 0, edge, 0, 1 / 60)
assert.equal(queue.take(...next, 130, 0, edge).layers[0].x, 128)

// The next strip is 22 m to one side. The far strip reaches the ship
// but cannot be reached from the current centre in one 8 m step.
queue.reset()
latest = []
queue.push(snapshot(0, 0))
const shelf = queue.take(0, 0)
assert.equal(shelf.bounds.right, 42)
queue.push(snapshot(50, 50))
queue.push(snapshot(120, 0))
for (const z of [0, 8, 16]) {
  const focus = [50, z]
  const landed = queue.take(...focus, 144, 0, { x: 42, y: z }, focus)
  assert.deepEqual(focus, [42, Math.min(z + 8, 22)])
  if (z < 16) assert.equal(landed, undefined)
  else {
    assert.equal(landed.bounds.top, 22)
    assert.equal(landed.bounds.right, 84)
  }
}
queue.reset()

assert.deepEqual(flareLead(0, 0, { to: [0, 0], range: 0 }, 800, 0.3, 140), [0, 0])
assert.deepEqual(flareLead(4, 7, { to: [10, 27], range: 21 }, 0, 0.3, 140), [4, 7])
assert.deepEqual(flareLead(2, 1, { to: [-28, 41], range: 50 }, 1000, 0.41, 140), [-28, 41])
const far = flareLead(0, 0, { to: [480, -640], range: 800 }, 1000, 0.41, 140)
assert.equal(Math.hypot(...far), 140)
const [a, b] = flareLead(0, 0, { to: [30, 40], range: 50 }, 85, 0.3, 140)
assert.ok(a / b === 0.75 && Math.hypot(a, b) < 85 * 0.3 && a > 0)

for (let d = 1; d <= finalApproach + 500; d++) {
  const delta = approachRange(d) - approachRange(d - 1)
  assert.ok(delta >= 0 && delta <= 1)
  const [remaining] = flareLead(approachRange(d), 0, { to: [0, 0], range: d }, 1800, 0.32, 600)
  assert.ok(remaining >= 0 && remaining <= approachRange(d))
}
assert.equal(approachRange(1200), 1200)
assert.equal(approachRange(122000), 2400)

function track(look) {
  queue.reset()
  latest = []
  queue.push(snapshot(0, 0))
  let view = queue.take(0, 0)
  let peak = 0,
    held = 0,
    transmitted = 0
  const pending = []
  for (let f = 0; f < 2400; f++) {
    const t = (1200 - Math.abs(f - 1200)) / 60
    const x = t * 358,
      z = Math.sin(0.75 * t) * 106
    motion.step(x, z, f ? 1 / 60 : 0, 368)
    while (pending[0]?.due <= f) queue.push(pending.shift().message)
    view = queue.take(x, z) || view
    const { left, right, top, bottom } = view.bounds
    const gap = Math.hypot(Math.max(0, left - x, x - right), Math.max(0, top - z, z - bottom))
    if (gap > 0) held++
    peak = Math.max(peak, gap)
    for (let i = 1; i < levelCount; i++) {
      const a = view.layers[i - 1],
        b = view.layers[i]
      for (const axis of ['x', 'z']) {
        const d = Math.abs(a[axis] - b[axis]) / pitch(i)
        assert.ok(d === 0 || d === shift / 2)
      }
    }
    const [u, v] = motion.ahead(look, 70)
    if (pending.length < 2 && queue.needed(u, v, pending.at(-1))) {
      const due = f + (transmitted++ % 7 === 3 ? 9 : 5)
      pending.push({ x: u, z: v, due, message: snapshot(u, v) })
    }
  }
  return { peak, held, transmitted }
}
const short = track(0.023),
  early = track(0.16)
console.log({ short, early, transfers })
assert.ok(early.held < short.held * 0.15 && early.peak < short.peak * 0.55)
assert.ok(early.transmitted < short.transmitted * 1.2)

// Stream straight across the field, reverse at full speed and fly a
// sustained turn. A response can arrive ahead of an older delta.
function boost(turning) {
  queue.reset()
  latest = []
  const pending = []
  let center = { x: 0, y: 0 },
    active,
    maxStep = 0,
    maxError = 0,
    lag = 0,
    n = 0,
    held = 0
  const dt = 1 / 60
  for (let j = 0; j < 1440; j++) {
    const t = turning ? j * dt : Math.min(j, 1440 - j) * dt
    const x = turning ? 500 * Math.sin(t) : 500 * t
    const z = turning ? 500 * (1 - Math.cos(t)) : 106 * Math.sin(t * 0.75)
    if (j === 0) queue.push(snapshot(x, z))
    motion.step(x, z, j ? dt : 0, 508)
    for (const p of pending) if (p.due === j) lag = Math.max(lag * 0.989, p.wait * dt)
    while (pending[0]?.due <= j) queue.push(pending.shift().message)
    const [cx, cz] = clipFocus(x, z, center, 508, dt)
    active = queue.take(cx, cz, x, z) || active
    const { left, right, top, bottom } = active.bounds
    const u = Math.max(left, Math.min(cx, right)),
      v = Math.max(top, Math.min(cz, bottom))
    const gap = Math.hypot(u - x, v - z)
    maxStep = Math.max(maxStep, Math.hypot(u - center.x, v - center.y))
    if (gap > 1) held++
    maxError = Math.max(maxError, gap)
    center = { x: u, y: v }
    const look = Math.min(0.41, lag * 1.035 + 0.052)
    const request = queue.next(x, z, ...motion.ahead(look, 226), pending.at(-1))
    if (request && pending.length < 7) {
      const [x, z] = request
      const wait = n++ % 7 === 3 ? 17 : 9
      pending.push({ x, z, due: j + wait, wait, message: snapshot(x, z) })
    }
  }
  console.log({ turning, maxStep, maxError, held, requests: n })
  assert.ok(n > 350 && n < 560 && maxStep <= 19 && maxError < 70 && held < 90)
}
boost(false)
boost(true)
