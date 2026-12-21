// 5 Hz authoritative poses on a great circle, displayed by an unrelated
// video clock. Include a longitude wrap and a turn through +/- pi.
import assert from 'node:assert/strict'
import { flightBuffer, flightBlend } from '../web/flightbuffer.js'
import { headingDelta, offsetPoint, rangeBearing } from '../web/crust.js'

const radius = 7964000
const start = Math.PI - 0.00032
const metres = (q) => radius * headingDelta(q.at[1], start)
function packet(tick, ref = 67) {
  const at = [0, headingDelta(start + (tick * 60) / radius, 0)]
  const yaw = headingDelta(3 + tick * 0.024, 0)
  const p = { at, height: 170 + tick, yaw }
  return { ...p, tick, ref, life: [{ ...p, id: 14 }], traffic: [{ ...p, key: 37 }] }
}
function close(x, y, d = 1e-6) {
  assert.ok(Math.abs(x - y) < d, x + ' != ' + y)
}
const middle = flightBlend(packet(5), packet(6), 0.5)
close(metres(middle.life[0]), 330)
close(metres(middle.traffic[0]), 330)
close(headingDelta(middle.yaw, 3 + 0.024 * 5.5), 0)
const duplicate = packet(0)
const once = flightBuffer()
assert.equal(once.pose(0), undefined)
once.record(duplicate, 0)
once.record({ ...duplicate, phase: 'ground' }, 188)
assert.equal(once.pose(209).phase, 'ground')
once.record(packet(1), 200)
close(metres(once.pose(342)), 30)
close(metres(once.pose(1242)), 60)
once.record(packet(14), 2800)
close(metres(once.pose(2800)), 840)
once.record(packet(0, 99), 2820)
assert.equal(once.pose(2820).ref, 99)
close(metres(once.pose(2821)), 0)
once.clear()
assert.equal(once.pose(2844), undefined)

function replay(hz, drop = false) {
  const track = flightBuffer()
  const jitter = [0, 27, -14, 18, -31, 24, -20, 8, 5, -7, 30, -25]
  const deliveries = []
  for (let i = 0; i < 160; i++) {
    if (drop && [31, 48, 49, 83].includes(i)) continue
    deliveries.push({
      p: packet(i),
      time: i * 200 + jitter[i % jitter.length] + (drop && i === 95 ? 135 : 0),
    })
  }
  let a,
    b,
    prev,
    v0,
    fastest = 0,
    oldPeak = 0,
    slowest = Infinity,
    pauses = 0,
    n = 0,
    drift = 0
  for (let i = 0; i <= hz * 30; i++) {
    const t = (i * 1000) / hz
    while (deliveries.length && t >= deliveries[0].time) {
      a = b
      b = deliveries.shift()
      track.record(b.p, b.time)
      if (b.p.tick % 8 === 7) track.record({ ...b.p }, b.time + 0.125)
    }
    const p = track.pose(t)
    const x = metres(p)
    assert.ok(x <= metres(b.p) + 1e-6 && x >= -1e-6)
    close(headingDelta(p.yaw, 3 + (x / 60) * 0.024), 0)
    close(metres(p.life[0]), x)
    close(metres(p.traffic[0]), x)
    const prior = a ? metres(flightBlend(a.p, b.p, Math.min((t - b.time) / 200, 1))) : 0
    if (t > 500) {
      const speed = (x - prev) * hz
      fastest = Math.max(speed, fastest)
      slowest = Math.min(speed, slowest)
      oldPeak = Math.max((prior - v0) * hz, oldPeak)
      if (speed < 1) pauses++
      drift += Math.abs(x - (t - 242) * 0.3)
      n++
    }
    prev = x
    v0 = prior
  }
  assert.ok(slowest >= -1e-5 && fastest <= 366.001)
  if (!drop) {
    assert.equal(pauses, 0)
    assert.ok(slowest > 280 && fastest < 320 && oldPeak > fastest * 1.6 && drift / n < 1)
  } else {
    assert.ok(pauses > 0 && pauses < hz * 1.4)
    close(prev, (30000 - 242) * 0.3, 2)
  }
  return [hz, drop, +slowest.toFixed(2), +fastest.toFixed(2), +oldPeak.toFixed(2), pauses]
}
console.log('Hz, loss, minimum, maximum, earlier maximum (m/s), held frames')
for (const hz of [30, 60, 90, 120, 144]) {
  console.log(replay(hz), replay(hz, true))
}

// The simulation continues while a blocked renderer accumulates packets.
// Display the old fix once on wake, then drain the entire socket backlog.
// The clock must rejoin the current two fixes, not replay a sliding queue.
function backlog(count, spacing, split) {
  const track = flightBuffer()
  const first = 8
  for (let i = 0; i <= first; i++) {
    track.record(packet(i), i * 200)
    track.pose(i * 200)
  }
  const last = first + count
  const wake = last * 200
  close(metres(track.pose(wake - 1)), first * 60)
  for (let i = first + 1; i <= last; i++) {
    const received = wake + (i - first - 1) * spacing
    track.record(packet(i), received)
    if (split && i < last && (i - first) % 4 === 0) {
      const x = metres(track.pose(received))
      assert.ok(x <= i * 60 + 1e-6)
    }
  }
  const end = wake + (count - 1) * spacing
  let prev = metres(track.pose(end))
  close(prev, (last - 1.21) * 60)
  for (let j = 1; j <= 60; j++) {
    const t = end + (j * 1000) / 60
    if (j % 12 === 0) track.record(packet(last + j / 12), t)
    const q = track.pose(t)
    const x = metres(q)
    close(x - prev, 5)
    close(metres(q.life[0]), x)
    close(metres(q.traffic[0]), x)
    prev = x
  }
  return (last * 60 + 300 - prev) / 0.3
}
for (const count of [8, 19, 38, 150])
  for (const step of [0, 0.25, 1]) for (const split of [false, true]) close(backlog(count, step, split), 242)

// A steady great-circle course through either pole changes the compass
// heading by half a turn without changing the direction of the aircraft.
function meridian(from, dx, dy, r) {
  const destination = offsetPoint(from, 900 * dx, 900 * dy, r)
  const packet = (tick) => {
    const at = offsetPoint(from, tick * dx * 24, tick * dy * 24, r)
    const yaw = rangeBearing(at, destination, r).az
    return { at, yaw, tick, ref: 7, phase: 'air', bank: 0, pitch: 0, height: 114 }
  }
  const motion = flightBuffer()
  let worst = 0,
    legacy = 0
  const packets = Array.from({ length: 18 }, (_, i) => packet(i))
  for (let frame = 0; frame < 16 * 24; frame++) {
    const tick = Math.floor(frame / 24)
    if (!frame) motion.record(packets[0], 0)
    if (frame % 24 === 0) motion.record(packets[tick + 1], (tick + 1) * 200)
    const pose = motion.pose(242 + (frame * 1000) / 120)
    const direct = flightBlend(packets[tick], packets[tick + 1], (frame % 24) / 24)
    const course = rangeBearing(pose.at, destination, r).az
    worst = Math.max(worst, Math.abs(headingDelta(pose.yaw, course)))
    legacy = Math.max(legacy, Math.abs(headingDelta(direct.yaw, course)))
  }
  assert.ok(worst < 1e-7, String(worst))
  return legacy
}
for (const r of [64000, 9663000, 82000000]) {
  for (const sign of [-1, 1]) {
    const pole = [sign * (Math.PI / 2 - 132 / r), Math.PI - 0.000001]
    assert.ok(meridian(pole, 0, sign, r) > 1.3)
    meridian(pole, 0.01, sign, r)
    meridian([0.73, sign * (Math.PI - 0.000001)], sign, 0.3, r)
  }
}

function between(x, y, z) {
  assert.ok(y >= Math.min(x, z) - 1e-9 && y <= Math.max(x, z) + 1e-9, JSON.stringify([x, y, z]))
}
// Start with a real 5 Hz steering response, reverse the rudder under
// thrust, then include instant stops and very short residual turns.
function reversing(hz) {
  const motion = flightBuffer()
  const frames = [],
    ticks = 136
  let velocity = 0,
    yaw = Math.PI - 0.14,
    bank = 0
  for (let tick = 0; tick <= ticks; tick++) {
    const turn = tick < 6 || tick > 115 ? 0 : tick % 18 < 9 ? 1 : -1
    velocity += (turn * 1.16 - velocity) * 0.33
    yaw = headingDelta(yaw + (tick < 125 ? velocity * 0.2 : tick % 3 === 1 ? 1e-9 : 0), 0)
    bank += (-0.45 * velocity - bank) * 0.25
    frames.push(
      Object.freeze({
        ...packet(tick),
        phase: 'air',
        yaw,
        bank,
        pitch: Math.sin(tick * 0.37) * 0.23,
        height: 135 + Math.sin(tick * 0.124) * 39,
        speed: Math.max(0, Math.min(300, (124 - tick) * 30)),
        groundSpeed: tick < 115 ? 300 : 0,
      }),
    )
  }
  let last,
    priorSpeed,
    priorLinear,
    peak = 0,
    before = 0,
    lastTurn
  let updates = 0
  for (let j = 0; j < (ticks * hz) / 5; j++) {
    const step = (j * 5) / hz
    const tick = Math.floor(step)
    const t = step - tick
    const a = frames[tick],
      b = frames[tick + 1]
    if (!j) motion.record(a, 0)
    if (!t) {
      motion.record(b, 200 * b.tick)
      if (tick % 7 === 3) motion.record({ ...b }, 200 * b.tick + 6)
    }
    const q = motion.pose(242 + (j * 1000) / hz)
    const line = flightBlend(a, b, t)
    const angle = headingDelta(q.yaw, a.yaw)
    const complete = headingDelta(b.yaw, a.yaw)
    between(0, angle, complete)
    for (const key of ['pitch', 'bank']) between(a[key], q[key], b[key])
    for (const key of ['speed', 'groundSpeed', 'height']) close(line[key], q[key])
    close(metres(q), metres(line))
    close(metres(q.life[0]), metres(line.life[0]))
    close(metres(q.traffic[0]), metres(line.traffic[0]))
    if (!t) {
      close(angle, 0)
      close(q.pitch, a.pitch)
      close(q.bank, a.bank)
      lastTurn = 0
    }
    between(lastTurn, angle, complete)
    lastTurn = angle
    if (last) {
      const speed = headingDelta(q.yaw, last.q.yaw) * hz
      const linear = headingDelta(line.yaw, last.line.yaw) * hz
      if (priorSpeed != null) {
        peak = Math.max(peak, Math.abs(speed - priorSpeed))
        before = Math.max(before, Math.abs(linear - priorLinear))
      }
      priorSpeed = speed
      priorLinear = linear
    }
    last = { q, line }
    updates++
  }
  assert.ok(peak < before * (0.18 + 15 / hz), JSON.stringify({ hz, peak, before }))
  return { hz, updates, peak, before }
}
console.log('Continuous turns', [30, 60, 90, 120, 240].map(reversing))

// A gap, a pilot change and a new flight must not replay old angular rates.
const air = (tick, yaw, ref = 8) => ({ ...packet(tick, ref), phase: 'air', yaw })
const skipped = flightBuffer()
for (const [tick, yaw] of [
  [0, 0],
  [1, 0.3],
  [2, 0.36],
  [4, 0.49],
  [5, 0.7],
]) {
  skipped.record(air(tick, yaw), tick * 200)
}
close(skipped.pose(842).yaw, 0.425)
close(skipped.pose(1142).yaw, 0.595)
skipped.record(air(0, 2.6, 77), 1500)
skipped.record(air(1, 2.75, 77), 1700)
close(skipped.pose(1842).yaw, 2.675)
skipped.clear()
skipped.record({ ...air(4, 0), phase: 'lift' }, 800)
skipped.record(air(5, 0.2), 1000)
skipped.record(air(6, -0.1), 1200)
close(skipped.pose(1342).yaw, 0.05)
