import assert from 'node:assert/strict'
import { flightBuffer, flightBlend, flightTickMs } from '../web/flightbuffer.js'
import { offsetPoint, rangeBearing, interpolatePoint } from '../web/geodesy.js'
import { chartworld } from './chartworld.mjs'

const dt = flightTickMs / 1000
let count = 0,
  fixes = 0,
  overshoot = 0,
  surface = 0,
  altitude = 0
const report = (p, q, r) => Math.hypot(rangeBearing(p.at, q.at, r).range, p.height - q.height)
function measure({ chart, routes }, hz, limit = routes.length) {
  const r = chart.radius,
    frames = hz * dt
  let before = 0,
    after = 0,
    breaks = 0,
    oldPeak = 0,
    peak = 0,
    ratio = 0
  for (const row of routes.slice(0, limit)) {
    const move = flightBuffer()
    let prev, speed
    const time = (q) => flightTickMs * (q.tick - row[0].tick)
    move.record(row[0], 0)
    for (let i = 1; i < row.length; i++) {
      const p = row[i - 1],
        q = row[i]
      const distance = rangeBearing(p.at, q.at, r).range
      const climb = q.height - p.height
      const v = Math.hypot(distance, climb) / dt
      const prior = i > 1 ? report(row[i - 2], p, r) / dt : 0
      move.record(q, time(q))
      let travelled = 0
      for (let j = 0; j < frames; j++) {
        const t = j / frames
        const pose = move.pose(time(p) + 242 + (1000 * j) / hz)
        const s = rangeBearing(p.at, pose.at, r).range
        const f =
          distance > 1e-5 ? s / distance : Math.abs(climb) > 1e-5 ? (pose.height - p.height) / climb : t
        overshoot = Math.max(overshoot, travelled - s, s - distance)
        travelled = s
        altitude = Math.max(altitude, Math.abs(pose.height - p.height - climb * f))
        const expected = interpolatePoint(p.at, q.at, Math.max(0, Math.min(1, f)))
        surface = Math.max(surface, rangeBearing(pose.at, expected, r).range)
        assert.ok(f >= -1e-4 && f <= 1.0001)
        if (j === 0) {
          assert.ok(report(pose, p, r) < 1e-5)
          fixes++
        }
        if (prev) {
          const next = report(prev, pose, r) * hz
          if (j === 1 && i > 1 && prior > 0.05 && v > 0.05 && prev.phase === 'air') {
            const gap = Math.abs(next - speed)
            const diff = Math.abs(v - prior)
            before += diff
            after += gap
            breaks++
            oldPeak = Math.max(oldPeak, diff)
            peak = Math.max(peak, gap)
          }
          if (v >= 0.05) ratio = Math.max(ratio, next / v)
          speed = next
        }
        prev = pose
        count++
      }
    }
    assert.ok(report(move.pose(time(row.at(-1)) + 242), row.at(-1), r) < 1e-5)
  }
  console.log({ hz, breaks, before: before / breaks, after: after / breaks, oldPeak, peak, ratio })
  assert.ok(breaks >= limit * 56 && before / breaks > 1)
  assert.ok(after < (before * 6) / hz)
  assert.ok(peak < (oldPeak * 9) / hz)
  assert.ok(ratio < 1.65)
}

const rows = await chartworld('cameraProof')
if (process.argv.includes('--sweep')) {
  measure(rows, 120)
  for (const name of [
    'redsalt',
    'lava',
    'ice',
    'blueice',
    'iceShelf',
    'cinder',
    'mare',
    'coral',
    'valley',
    'ocean',
    'rock',
    'coast',
  ]) {
    console.log(name)
    measure(await chartworld('cameraProof/' + name), 120)
  }
} else {
  for (const hz of [30, 60, 120, 240]) measure(rows, hz, hz === 60 ? rows.routes.length : 20)
}
console.log({ count, fixes, overshoot, altitude, surface })

assert.ok(count > 200000 && fixes >= 15000)
assert.ok(overshoot < 1e-5 && altitude < 0.0001 && surface < 0.0001)

// A rapidly closing leg may need a short braking arc to avoid reversing.
// Include a vertical leg, a longitude wrap and flight through a pole.
const r = 2540000
const ramp = [0, 0, 23, 37, 112, 225, 320, 340, 11, 1, 0.08, 0, 0, 69, 230, 34, 1, 0]
let checks = 0
for (const [start, dx, dz] of [
  [[0, Math.PI - 4 / r], 1, 0],
  [[Math.PI / 2 - 13 / r, -2.227], 0, 1],
  [[-0.34, 1.491], 0, 0],
]) {
  let a = {
    at: start,
    phase: 'air',
    ref: 1,
    yaw: 0.2,
    pitch: 0.3,
    bank: 0,
    skids: 92,
    height: 164,
    vs: 0,
    groundSpeed: 0,
    tick: 1,
  }
  const lift = dx || dz ? 0.51 : 1
  const line = flightBuffer()
  line.record(a, 0)
  for (const [j, speed] of ramp.entries()) {
    const distance = speed * dt,
      climb = lift * distance
    const b = {
      ...a,
      at: offsetPoint(a.at, dx * distance, dz * distance, r),
      tick: a.tick + 1,
      height: a.height + climb,
      skids: a.skids + climb,
      vs: speed * lift,
      groundSpeed: speed * Math.hypot(dx, dz),
    }
    line.record(b, flightTickMs * (j + 1))
    const size = report(a, b, r)
    let last = -1
    for (let i = 0; i < 200; i++) {
      const x = line.pose(j * flightTickMs + 242 + i)
      const along = report(a, x, r)
      assert.ok(along + 0.00001 >= last && along <= size + 0.00001)
      assert.ok(
        Math.abs(along + report(x, b, r) - size) < 1e-5,
        JSON.stringify([start, j, i, speed, along, report(x, b, r), size, x.at, x.height - a.height]),
      )
      assert.ok(Math.abs(x.height - x.skids - 72) < 1e-8)
      last = along
      checks++
    }
    a = b
  }
  assert.ok(report(line.pose(20000), a, r) < 1e-5)
}
console.log({ checks })

// Never retime traffic, station clocks or telemetry across a missed
// tick, and do not leak the speed profile into a touchdown correction.
const base = { ref: 12, at: [0, 0], height: 30, phase: 'air', tick: 73, groundSpeed: 100, vs: 0, yaw: 0 }
const step = { ...base, at: offsetPoint(base.at, 48, 0, r), tick: 74, groundSpeed: 240 }
const t = 0.33
for (const change of [{ tick: 75 }, { phase: 'ground' }, { vs: 99 }]) {
  const q = flightBlend(base, { ...step, ...change }, t, 20)
  assert.ok(Math.abs(rangeBearing(base.at, q.at, r).range - 48 * t) < 1e-6)
}
const traffic = [{ key: 6, at: base.at, height: 30, yaw: 0 }]
const plane = flightBlend({ ...base, traffic }, { ...step, traffic: [{ ...traffic[0], at: step.at }] }, t, 20)
assert.ok(rangeBearing(base.at, plane.at, r).range < 48 * t - 2)
assert.ok(Math.abs(rangeBearing(base.at, plane.traffic[0].at, r).range - 48 * t) < 1e-6)
