// 5 Hz authoritative poses on a great circle, displayed by an unrelated
// video clock. Include a longitude wrap and a turn through +/- pi.
import assert from 'node:assert/strict'
import { flightBuffer, flightBlend } from '../web/flightbuffer.js'
import { headingDelta } from '../web/crust.js'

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
