import { strict as assert } from 'node:assert'
import { flightPaths } from '../web/motion.js'

const moving = (x, action = 'move', y = 0) =>
  Object.freeze({ kind: 'player', id: 'pilot', x, y, action, docked: action === 'docked' })
function flight(step) {
  const path = flightPaths()
  let frame = 1
  function send(x, t, action, sector = 4, skip = step / 200) {
    const ship = moving(x, action)
    const scene = { sector: { id: sector }, frame, entities: [ship] }
    frame += skip
    path.receive(scene, t)
    const before = path.at(ship, t).x
    path.receive(scene, t + 1)
    assert.equal(before, path.at(ship, t).x)
    return (ms) => path.at(ship, ms).x
  }
  let view = send(0, 0)
  for (let n = 1; n <= 8; n++) {
    const ms = n * step
    const start = view(ms)
    const x = ms * 0.002
    view = send(x, ms)
    assert.ok(Math.abs(start - view(ms)) < 1e-8)
    let prev = start
    for (let d = 0; d <= step; d += 10) {
      const value = view(ms + d)
      assert.ok(value >= prev - 1e-7 && value <= x + 1 && value >= x - 2.01, 'bounded monotone flight')
      if (n > 2 && step <= 1000) assert.ok(Math.abs(value - prev) <= 0.032)
      prev = value
    }
  }
  const end = 8 * step * 0.002
  assert.equal(view(8 * step + 2000), end)
  view = send(end + 0.2, 9 * step, 'idle')
  assert.equal(view(9 * step + 170), end + 0.2)
  assert.equal(view(9 * step + 1800), end + 0.2)
  assert.equal(send(-12, 10 * step, 'move', 8)(10 * step), -12)
  assert.equal(send(32, 11 * step, 'docked', 8)(11 * step), 32)
  assert.equal(send(31, 12 * step, 'move', 8)(12 * step), 31)
  assert.equal(send(5, 12 * step + 4000, 'move', 8)(12 * step + 4000), 5)
  assert.equal(send(-18, 12 * step + 4010, 'move', 8)(12 * step + 4010), -18)
}
for (const step of [200, 400, 1000]) flight(step)
const p = flightPaths()
const gyro = { id: 'g', kind: 'guard', x: 0, y: 5, action: 'patrol' }
p.receive({ sector: { id: 1 }, frame: 1, entities: [gyro] }, 0)
p.receive({ sector: { id: 1 }, frame: 6, entities: [] }, 1000)
assert.equal(p.at(gyro, 1000), gyro)
console.log(
  'PASS visual trajectories at 5, 2.5 and 1 Hz including stops, docking, jumps, stale tracks and respawns',
)

// A coasting pilot must not come to a halt a few frames before each
// packet. The engine is already idle while its velocity is still positive.
for (const period of [200, 400, 1000]) {
  const path = flightPaths()
  const step = period / 200
  let last = -1
  const d = { mass: 1200000, inertia: 1.5 }
  for (let i = 0; i < 7; i++) {
    const ms = i * period
    const x = 3.24 * (1 - Math.exp(-ms / 1800))
    const craft = moving(x, 'idle')
    const owner = { id: craft.id, speed: Math.round(1800 * Math.exp(-ms / 1800)) }
    path.receive({ frame: i * step, sector: { id: 0 }, entities: [craft] }, ms, owner, d)
    for (let dt = 0; dt < period; dt += 10) {
      const p = path.at(craft, ms + dt).x
      if (i >= 1)
        assert.ok(p >= last && (dt < 10 || p > last) && p < 3.24, JSON.stringify({ period, ms, dt, p, last }))
      last = p
    }
  }
}
console.log('PASS uninterrupted glide at 5, 2.5 and 1 Hz')

// An instantaneous velocity can point opposite the most recent position
// delta. Past the interpolation endpoint, follow the measured velocity on
// all axes. A late or mismatched owner cannot steer another pilot's track.
for (const period of [200, 400, 1000]) {
  const d = { inertia: 1.5, mass: 1200000, hotMass: 1700000 }
  for (const local of [true, false]) {
    const path = flightPaths()
    const owner = {
      id: local ? 'pilot' : 'someone',
      speed: 1015,
      action: 'cruise',
      helm: { motion: [-450000, 700000, -580000] },
    }
    const last = moving(0.08, 'cruise')
    const leg = moving(0, 'cruise')
    path.receive({ sector: { id: 0 }, frame: 0, entities: [leg] }, 0, owner, d)
    path.receive({ sector: { id: 0 }, frame: period / 200, entities: [last] }, period, owner, d)
    const at = period + Math.min(610, period * 0.72)
    const p = path.at(last, at + 40)
    if (!local) {
      assert(p.x > 0.08 && !p.z)
      continue
    }
    assert(Math.abs(p.x - (0.08 - 0.018)) < 1e-8)
    assert(Math.abs(p.y - 0.028) < 1e-8)
    assert(Math.abs(p.z + 0.0232) < 1e-8)
  }
  // Hold a 1% command while the public position would be identical for
  // several steps. A new packet must not produce a stop-and-go effect.
  const path = flightPaths()
  let last = -0.01
  for (let i = 0; i < 16; i++) {
    const ms = i * period
    const ship = moving(ms * 18e-6, 'cruise')
    path.receive(
      { sector: { id: 0 }, frame: ms / 200, entities: [ship] },
      ms,
      { id: 'pilot', action: 'cruise', speed: 18, helm: { motion: [18000, 0, 0] } },
      d,
    )
    for (let dt = 0; dt < period; dt += 5) {
      const pos = path.at(ship, ms + dt).x
      if (i >= 2) {
        assert(pos > last, JSON.stringify({ period, i, dt, pos, last }))
        assert(Math.abs(pos - last - 0.00009) < 1e-10)
      }
      last = pos
    }
  }
}
console.log('PASS owner end-vector reversal and constant 18 m/s micro cruise at 5, 2.5 and 1 Hz')

// S3 predates the inertial controller. Test a real owner on successive
// frames with the separate helm absent, then present but one tick late.
for (const legacy of [true, false]) {
  const paths = flightPaths(),
    reference = flightPaths()
  const prior = { id: 'pilot', speed: 0, action: 'idle', helm: { position: [0, 0, 0] } }
  for (let i = 0; i <= 8; i++) {
    const entity = moving(0.12 * i, 'cruise')
    const owner = { id: 'pilot', speed: 600, action: 'cruise' }
    if (!legacy)
      owner.helm = {
        position: [120000 * i, 0, 0],
        motion: [600000, 0, 0],
        percent: 100,
        command: [600000, 0, 0],
      }
    const at = i * 200
    const scene = { frame: i + 1, sector: { id: 0 }, entities: [entity], owner }
    paths.receive(scene, at, legacy || i % 2 === 0 ? null : prior)
    reference.receive(scene, at, owner)
    for (const offset of [0, 80, 175]) {
      const x = paths.at(entity, at + offset).x
      assert(Number.isFinite(x))
      assert.equal(x, reference.at(entity, at + offset).x)
    }
  }
}
console.log('PASS embedded owner without separate helm, legacy and delayed snapshots')
