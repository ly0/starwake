import assert from 'node:assert/strict'
import { flyby } from '../web/pinframe.js'
import { canSlipTo } from '../web/mooring.js'
const gate = { id: 0, orbit: 34 }
const s = {
  features: { markSlip: true },
  me: { x: 0, y: 0, z: -100 },
  scene: { sector: gate },
  self: { action: 'idle' },
}
for (const [z, expected] of [
  [100, true],
  [50, true],
  [49.98, false],
  [1, false],
]) {
  const q = { ...gate, x: 0, y: 0, z }
  assert.equal(canSlipTo(s, q), expected)
  for (const other of [
    { features: {} },
    { self: { docked: true } },
    { self: { action: 'slip' } },
    { self: { action: 'cross' } },
  ])
    assert.equal(canSlipTo({ ...s, ...other }, q), false)
  assert.equal(canSlipTo(s, { ...q, id: 16 }), false)
  assert.equal(canSlipTo(s, { ...q, orbit: 1 }), false)
}
const up = flyby([0, 0, -100], [0, 0, 100])
assert.equal(up.length, 200)
assert.equal(up.km, 0)
assert.equal(up.align, 2.6)
assert.ok(up.duration > 3.4 && up.t > up.align && up.t < up.align + up.duration / 2)
assert.ok(Math.abs(up.path(up.t)[2]) < 1e-10)
assert.equal(up.flight.exit, 100)
assert.deepEqual(up.path(0), [0, 0, -100])
assert.deepEqual(up.path(up.total), [0, 0, 100])
assert.equal(flyby([0, 0, 0], [0, 0, 0]), null)
let worst = 0
for (let j = 0; j < 20000; j++) {
  const a = [90 * Math.sin(j), 120 * Math.cos(j * 0.32), -180 + 50 * Math.sin(j * 0.7)]
  const b = [125 * Math.sin(j * 0.1), 86 * Math.sin(j * 0.2), 183 * Math.cos(j)]
  const forward = flyby(a, b),
    back = flyby(b, a)
  assert(Math.abs(forward.km - back.km) < 1e-8 && forward.total === back.total)
  const closest = forward.path(forward.t)
  worst = Math.max(worst, Math.abs(Math.hypot(...closest) - forward.km))
  for (let t = 0; t <= Math.ceil(forward.duration * 5); t++) {
    const distance = Math.hypot(...forward.path(forward.align + 0.2 * t))
    assert(distance >= forward.km - 1e-7)
  }
}
assert(worst < 1e-8)
console.log('PASS closest point and time for 20,000 chords in both directions', { worst })
