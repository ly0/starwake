import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  workVolume,
  rangeSample,
  readings,
  rangeView,
  fitRadius,
  interval,
  spanText,
} from '../web/rangeframe.js'
import { resolveDrive } from '../web/propulsion.js'
import { range3 } from '../web/spatial.js'

const near = (x, y, e = 1e-6) => assert.ok(Math.abs(x - y) < e, JSON.stringify({ x, y, e }))
const home = { x: 0, y: 0, z: 1 }
const end = { x: 0, y: 0, z: 0 }
for (const [kind, radius] of Object.entries({
  asteroid: 2,
  station: 1,
  gate: 2.5,
  wreck: 1.65,
  echo: 1.65,
  siphon: 2,
  breach: 1.65,
  landmark: 2,
})) {
  const target = { kind, variant: 1 }
  assert.equal(workVolume(target).radius, radius)
  for (let i = -135; i <= 135; i++) {
    const z = (radius * i) / 100
    const q = readings(home, target, { x: 0.25, y: -0.1, z: z + 1 }, { end })
    if (Math.abs(z) > radius + 1e-8) assert.equal(q.footprint, null)
    else near(Math.hypot(q.footprint, z), radius)
    near(q.stopRange, Math.hypot(0.25, 0.1, z + 1))
    near(q.range, Math.hypot(0.25, 0.1, z))
  }
}
assert.equal(workVolume({ kind: 'landmark', variant: 3 }), null)
assert.equal(readings(home, null, null), null)
const pole = readings(home, { kind: 'player' }, end, { end })
assert.equal(pole.aim, null)
assert.equal(pole.stopRange, null)
assert.equal(pole.z, -1)
assert.equal(spanText(0), '0 m')
assert.equal(spanText(0.002), '2 m')
assert.equal(spanText(1.65), '1.65 km')
assert.equal(spanText(null), '—')
let n = 0
const { hulls, modules } = JSON.parse(readFileSync('internal/sim/catalog.json'))
for (const h of hulls) {
  for (const slots of [[], [5], [17], [17, 17]]) {
    const drive = resolveDrive(h.drive, h.speed, slots, modules, [])
    for (const hot of [0, 18]) {
      const sample = rangeSample()
      for (const motion of [
        [0, 0, 0],
        [2000, 0, -500],
        [-1200000, 0, 0],
        [80000, 57000, 26000],
        [0, 0, 4500000],
      ]) {
        const origin = { x: 2.00002, y: 1.5, z: -6.334002 }
        const position = [2000020, 1500000, -6334002]
        const owner = { helm: { motion, position }, boostTicks: hot }
        const s = {
          self: owner,
          brief: { stats: { drive, receiver: { range: 64 } } },
          selected: 'rock',
          me: { x: 2, y: 1, z: -6 },
        }
        const rock = { id: 'rock', kind: 'asteroid' }
        const point = { e: rock, plot: home }
        const initial = sample(s, s.me, [point])
        assert.equal(initial.receiver, 64)
        assert.equal(initial.contact.target, rock)
        const { drift } = initial
        if (motion.every((x) => x === 0)) assert.equal(drift, null)
        else {
          near(range3(drift.end, origin) * 1000, drift.metres)
          near(range3(home, drift.end), initial.contact.stopRange)
          assert.deepEqual(sample(s, s.me, []).contact, null)
          assert.equal(sample(s, s.me, [point]).drift, drift)
          s.self = {
            ...owner,
            helm: {
              ...owner.helm,
              strike: {
                first: [3100000, 2000000, 0],
                end: [1500, 4400, 5300],
                steps: 130,
                until: 11,
                distance: 449057,
              },
            },
          }
          const strike = sample(s, s.me, [point]).drift
          assert(strike.contact)
          near(strike.end.y, 0.0044)
          near(strike.until, 2.2)
          near(strike.metres, 449.057)
        }
        n++
      }
    }
  }
}
for (let i = 0; i < 8000; i++) {
  const size = 0.5 + i * 0.1
  const step = interval(size)
  assert(step > 0 && size / step <= 5.00001 && size / step > 1.88)
  if (i < 6600) assert(fitRadius(size) >= size)
}
for (const fps of [12, 20, 30, 60, 90, 120, 240]) {
  const v = rangeView()
  assert.equal(v.frame(0.03, 1, false), null)
  v.start(12)
  let prior = 0
  for (let i = 0; i < fps * 2; i++) {
    const q = v.frame(1 / fps, 2.37 + i * 0.003, false)
    assert(q.ease >= prior && q.ease <= 1)
    near(q.yaw, 2.37)
    prior = q.ease
  }
  near(prior, 1)
  v.wheel(-5200)
  v.drag(800, 1500)
  for (let i = 0; i < fps * 2; i++) {
    const q = v.frame(1 / fps, -0.65, false)
    assert(q.pitch >= 0.72 && q.pitch <= 1.550001)
    assert(q.radius > 0)
  }
  near(v.radius(), 12 / Math.E)
  v.finish()
  const q = v.frame(1 / fps, 1, false)
  v.start(33)
  const second = v.frame(1 / fps, 1, false)
  assert(second.ease >= q.ease)
  v.finish()
  for (let i = 0; i < fps; i++) v.frame(1 / fps, 0, false)
  assert.equal(v.frame(0.01, 0, false), null)
  v.start(90)
  const instant = v.frame(0.01, 1, true)
  near(instant.ease, 1)
  near(instant.radius, 90)
  v.finish(true)
  assert.equal(v.frame(0.02, 1, true), null)
}
console.log(
  'PASS 2168 vertical slices,',
  n,
  'drive/readout combinations, 8000 scales and 7 frame rates',
)
