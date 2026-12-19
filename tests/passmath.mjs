import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { components } from '../web/relative.js'
import { resolveDrive } from '../web/propulsion.js'
import {
  straightPass,
  matchOrder,
  surveyPower,
  passingSample,
  constantTrack,
  comparison,
  velocitySample,
} from '../web/passcourse.js'
import { rangeAt, visibleLine } from '../web/passplot.js'
import { hullAxes } from '../web/hullaxes.js'
import { silhouette } from '../web/passoutline.js'

const zeros = { x: 0, y: 0, z: 0 },
  here = { ...zeros, kind: 'player' }
const stopped = { action: 'idle', speed: 0, helm: { position: [0, 0, 0] } }
const craft = { ...here, x: 3, y: 4 }
const origin = constantTrack(here, [0, 0, 0])
const check = (x, y, t = 1e-10) => assert(Math.abs(x - y) < t, [x, y, t])
assert.equal(straightPass(1, components(0, 0, 1, 0, 0, 10)), undefined)
assert.equal(straightPass(1, components(0, 0, 1, 0, 0, 0)), undefined)
assert.equal(straightPass(1, components(0, 0, 1, 0, 0, -10)), undefined)
assert.deepEqual(straightPass(5, components(3, 0, 4, -1000, 0, 0)), { time: 3, range: 4 })
const halfway = passingSample(origin, constantTrack({ ...here, x: 1.1, z: 0.32 }, [-1000, 0, 0]))
check(halfway.near, 1.1)
check(halfway.range, 0.32)
check(halfway.own.z, 0)
check(halfway.other.z, 0.32)
assert.equal(passingSample(origin, constantTrack(here, [0, 100, 0])).near, 0)
assert.equal(velocitySample({ ...craft, action: 'slip' }, null, 200, true), null)
assert.equal(velocitySample(here, null, 200, false), null)
assert.deepEqual(velocitySample(craft, null, 200, true), { v: [0, 0, 0], estimated: false })
assert.deepEqual(velocitySample({ ...craft, wake: [31, 15, -190] }, null, 200, true), {
  v: [3.1, 1.5, -19],
  estimated: false,
})
assert.deepEqual(velocitySample({ ...craft, kind: 'trader' }, { ...craft, x: 2, y: 4, z: 0.1 }, 400, true), {
  v: [2500, 0, -250],
  estimated: true,
})
assert.equal(matchOrder({ cruise: 2000 }, stopped, { v: [0, 0, 0] }), null)
assert.equal(matchOrder({ cruise: 2000 }, stopped, { v: [0, 8, 0] }), null)
assert.equal(matchOrder({ cruise: 2000 }, stopped, { v: [0, 80, 0], estimated: true }), null)
const blocked = matchOrder({ cruise: 1300 }, stopped, { v: [0, 0, 1800] })
assert.equal(blocked.short, true)
assert.equal(blocked.value, 100)

const boosted = { action: 'cruise', target: '40', boostTicks: 29 }
const drive = { cruise: 1800, peak: 8000 }
assert.equal(surveyPower(drive, boosted, { v: [720, 0, 0] }), 40)
assert.equal(surveyPower(drive, boosted, { v: [0, 0, 4800] }), 60)
assert.equal(surveyPower(drive, stopped, { v: [0, 0, 4800] }), 100)
assert.equal(surveyPower(drive, stopped, { v: [0, 0, 0] }), 1)
let seed = 6505
const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647
const v3 = (scale) => Array.from({ length: 3 }, () => Math.round((rand() - 0.5) * 2 * scale))
const unit = (q) => q.map((x) => x / Math.hypot(...q))
const mag = (x, y, z) => Math.hypot(x, y, z)
// Independent closed-form response per axis at most two continuous
// phases, never integrating the 5 Hz recurrence used by the preview.
const { hulls, modules } = JSON.parse(readFileSync('internal/sim/catalog.json'))
let worst = 0,
  samples = 0,
  cutoffs = 0
function analytic(d, m, v, power, time) {
  const precise = (value, i) => (value * 1000 + (m.helm.fine?.[i] || 0)) / 1e6
  const pos = m.helm.position.map(precise),
    motion = m.helm.motion.map((v, i) => precise(v, i + 3))
  const hot = Math.min(time, m.boostTicks * 0.2)
  for (const [sec, mass, limit] of [
    [hot, d.hotMass, d.peak],
    [time - hot, d.mass, d.cruise],
  ]) {
    const k = (mass * d.inertia) / 1e6,
      decay = Math.exp(-sec / k)
    for (let i = 0; i < 3; i++) {
      const u = (limit * v[i] * power) / 100
      pos[i] += sec * u + k * (motion[i] - u) * (1 - decay)
      motion[i] = u + (motion[i] - u) * decay
    }
  }
  return { pos: pos.map((n) => n / 1000), motion }
}

for (const h of hulls) {
  for (const fit of [[], [5], [17], [18], [19], [20], [18, 17], [19, 20]]) {
    for (const rank of [0, 3, 5]) {
      const ranks = Array(14).fill(0)
      ranks[12] = rank
      ranks[13] = rank
      const d = resolveDrive(h.drive, h.speed, fit, modules, ranks)
      for (const boostTicks of [0, 1, 8, 19, 29, 30]) {
        const sample = { v: v3(2300), estimated: false }
        const cmd = v3(1e6)
        const owner = {
          action: 'cruise',
          boostTicks,
          target: String(1 + Math.floor(rand() * 100)),
          helm: { command: cmd, motion: v3(1300000), position: v3(7210000) },
        }
        const fine = boostTicks % 2 ? [491, -428, 309, -443, 205, 499, 437, -387, -260] : undefined
        if (fine) owner.helm.fine = fine
        const q = comparison(d, owner, here, craft, sample)
        assert(q && q.order && q.matched)
        for (const [profile, axis, power] of [
          [q.current, unit(cmd.map((x, i) => 1000 * x + (fine?.[i + 6] || 0))), +owner.target],
          [q.matched, unit(sample.v), q.order.value],
          [q.brake, [1, 0, 0], 0],
        ]) {
          assert.equal(profile.gaps.length, 31)
          for (let i = 0; i < 31; i++) {
            const t = i / 5,
              expected = analytic(d, owner, axis, power, t)
            // If movement drops under the server's half-metre threshold,
            // freeze the integrated position at the first qualifying tick.
            if (power === 0 && mag(...expected.motion) < 0.5) {
              let j = i
              while (j > 1 && mag(...analytic(d, owner, axis, power, (j - 1) / 5).motion) < 0.5) j--
              expected.pos = analytic(d, owner, axis, power, j / 5).pos
              cutoffs++
            }
            const peer = [craft.x, craft.y, craft.z].map((v, k) => v + sample.v[k] * 0.001 * t)
            const r = mag(...expected.pos.map((v, k) => v - peer[k]))
            const onChart = rangeAt(profile, q.target, t)
            const err = Math.max(Math.abs(profile.gaps[i] - r), Math.abs(onChart - r))
            worst = Math.max(worst, err)
            samples++
            check(err, 0, 2e-10)
          }
          check(rangeAt(profile, q.target, profile.near), profile.range, 1e-9)
        }
      }
    }
  }
}
const motor = resolveDrive(hulls[0].drive, hulls[0].speed, [], modules, [])
const side = { v: [700, 0, 0] }
const guided = {
  ...stopped,
  action: 'orbit',
  helm: { position: [-3214500, 200000, 0], motion: [95000, 4000, -70000] },
}
const forecast = comparison(motor, guided, here, craft, side)
assert.equal(forecast.mode, 'straight')
check(forecast.current.path.course[30].x, -3.2145 + 6 * 0.095)
check(forecast.current.path.course[30].y, 0.2 + 6 * 0.004)
check(forecast.current.path.course[30].z, -0.42)
const strike = comparison(motor, stopped, here, craft, side, () => [0.3, 0, 0])
assert.equal(strike.matched.end, 0)
assert.equal(strike.matched.cut, '擦碰')
const wall = comparison(motor, stopped, here, { ...here, x: 0.995 }, side, undefined, 1)
assert.equal(wall.current.end, 0)
assert.equal(wall.current.cut, '触边')
console.log('PASS', samples, 'separations, max absolute error (km)', worst, 'drift floor samples', cutoffs)

// Mirrored clipping and independent perspective-projection checks.
const view = { left: 7, top: 11, right: 1100, bottom: 735 }
let tests = 0,
  discarded = 0
for (let i = 0; i < 16000; i++) {
  const vertex = () => ({ x: 3000 * (rand() - 0.3), y: 2000 * (rand() - 0.36), depth: rand() * 3 - 1 })
  const a = vertex(),
    b = vertex()
  const ab = visibleLine(a, b, view),
    ba = visibleLine(b, a, view)
  if (!ab) {
    assert(!ba)
    discarded++
    continue
  }
  assert(ba)
  for (let k = 0; k < 4; k++) check(ab[k], ba[(k + 2) % 4], 1e-5)
  for (const j of [0, 2]) {
    assert(ab[j] >= view.left - 1e-6 && ab[j] <= view.right + 1e-6)
    assert(ab[j + 1] >= view.top - 1e-6 && ab[j + 1] <= view.bottom + 1e-6)
  }
  tests++
}
assert(tests > 2100)
assert(discarded > 1200)
let enclosed = 0
for (const [id, pts] of hullAxes.entries()) {
  for (const degrees of [0, 15, 60, 90, 165, 220, 280, 305]) {
    const yaw = (degrees * Math.PI) / 180,
      c = Math.cos(yaw),
      s = Math.sin(yaw)
    const m = [c * 0.088, s * 0.11, 0, 0.02, -s * 0.088, c * 0.11, 0, 0, 0.013, 0.022, 0, 0.01, 0, 0, 0, 1]
    const shape = silhouette(id, m, 1200, 750)
    assert(shape.length > 3)
    for (let i = 0; i < pts.length; i += 3) {
      const [u, v, w] = pts.slice(i, i + 3).map((n) => n * 1e-7)
      const d = 1 + 0.02 * u + 0.01 * w
      const x = 600 + (600 * (0.088 * (u * c - v * s) + w * 0.013)) / d
      const y = 375 - (375 * (0.11 * (u * s + v * c) + w * 0.022)) / d
      for (const [j, p] of shape.entries()) {
        const a = shape[(j + 1) % shape.length]
        const distance =
          ((a.x - p.x) * (y - p.y) - (a.y - p.y) * (x - p.x)) / Math.hypot(a.x - p.x, a.y - p.y)
        assert(distance >= 4 - 1e-6, [id, i, distance])
      }
      enclosed++
    }
  }
}
console.log(
  'PASS projected chords',
  tests,
  'outside',
  discarded,
  'all',
  hullAxes.length,
  'mesh outlines with 4px padding, checked',
  enclosed,
  'vertices',
)
