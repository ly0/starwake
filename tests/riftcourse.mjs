// Independent two-stage analytic solution. First integrate the still-live
// boost interval, then integrate cruise. Distances in metres.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { resolveDrive } from '../web/propulsion.js'
import { flightOut, pulseTrial, turnOut } from '../web/pulsecourse.js'
import { crossRadius } from '../web/spatial.js'
const game = JSON.parse(fs.readFileSync(new URL('../internal/sim/catalog.json', import.meta.url)))
const fits = [[], [5], [17], [18], [19], [20], [5, 17], [17, 18, 19]]
const roles = ['idle', 'cruise', 'hold', 'approach', 'orbit', 'attack']
let seed = 0x6165cc81
const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const vec = (scale) => [0, 1, 2].map(() => Math.round(scale * (next() * 2 - 1)))
let checks = 0,
  maxError = 0,
  maxEnd = 0
// Evolve three scalars: coefficient of the initial velocity, fraction of
// it carried across the transition, and the independently reachable radius.
function coastRegion(d, ticks, boostTicks) {
  let keep = 1,
    carry = 0,
    stretch = 0,
    powered = 0
  const active = Math.min(ticks, boostTicks)
  for (const [n, kg, u] of [
    [active, d.hotMass, d.peak],
    [ticks - active, d.mass, d.cruise],
  ]) {
    if (!n) continue
    const k = (kg / 1e6) * d.inertia,
      t = n / 5,
      decay = Math.exp(-t / k),
      factor = k * (1 - decay)
    carry += keep * factor
    keep *= decay
    stretch += powered * factor + u * (t - factor)
    powered = powered * decay + u * (1 - decay)
  }
  return { carry, stretch }
}
for (const hull of game.hulls) {
  const spans = []
  for (const fit of fits) {
    const ranks = []
    ranks[12] = fit.length === 3 ? 4 : 0
    ranks[13] = fit.length === 3 ? 3 : 0
    const d = resolveDrive(hull.drive, hull.speed, fit, game.modules, ranks)
    for (let level = 1; level <= 3; level++) {
      const study = pulseTrial(d, level)
      assert.equal(study.radius, 4100 + level * 600)
      for (const [thrust, s] of [
        [0, study.free],
        [30, study.boost],
      ]) {
        const { stretch } = coastRegion(d, 21, thrust)
        assert(Math.abs(stretch - study.radius - s.margin) < 1e-8)
      }
      if (!fit.length) spans.push([level, Math.round(study.free.margin), Math.round(study.boost.margin)])
      for (let pulse = 1; pulse <= 21; pulse++) {
        for (const burst of [0, 1, Math.max(0, pulse - 1), pulse, pulse + 1, 30]) {
          const helm = { position: vec(30000000), motion: vec(5000000) }
          const fine = checks % 2 ? [-319, 440, -318, 83, -469, -446, 437, -387, -260] : Array(9).fill(0)
          if (checks % 2) helm.fine = fine
          const m = {
            action: roles[checks % roles.length],
            helm,
            boostTicks: burst,
            speed: Math.round(Math.hypot(...helm.motion) * 0.001),
          }
          const at = helm.position.map((v, i) => (v * 1000 + fine[i]) / 1e6)
          const delta = vec(8000)
          const [x, y, z] = at.map((v, i) => (v - delta[i]) * 0.001)
          const r = { x, y, z, radius: study.radius / 1000, pulse }
          const result = flightOut(d, m, {}, r)
          assert(result?.axis && Number.isFinite(result.margin))
          const { carry, stretch } = coastRegion(d, pulse, burst)
          const a = helm.motion.map((v, i) => delta[i] + ((v * 1000 + fine[i + 3]) / 1e6) * carry)
          const length = Math.hypot(...a)
          const farthest = length + stretch - study.radius
          maxError = Math.max(maxError, Math.abs(farthest - result.margin))
          const end = [result.end.x, result.end.y, result.end.z]
          maxEnd = Math.max(
            maxEnd,
            Math.hypot(...a.map((v, i) => 1000 * (end[i] - [x, y, z][i]) - v * (1 + stretch / length))),
          )
          assert(Math.abs(Math.hypot(...result.axis) - 1) < 1e-12)
          assert(Math.abs(result.now - Math.hypot(...delta) + study.radius) < 1e-8)
          checks++
        }
      }
    }
  }
  console.log(hull.name, JSON.stringify(spans))
}
assert(maxError < 1e-7 && maxEnd < 1e-7)
const k = game.hulls[0],
  basic = resolveDrive(k.drive, k.speed, [], game.modules, [])
const me = { x: 0, y: 0 },
  r = { ...me, radius: 4.7, pulse: 21 },
  idle = { action: 'idle' }
assert.equal(Math.round(pulseTrial(basic, 1).free.margin), -66)
assert.equal(Math.round(pulseTrial(basic, 1).boost.margin), 3090)
assert.equal(pulseTrial(basic, 4), null)
assert.equal(flightOut(basic, idle, me, { ...r, pulse: 0 }), null)
assert.equal(flightOut(basic, { action: 'slip' }, me, r), null)
assert.equal(flightOut(basic, { ...idle, speed: 50 }, me, r), null)
assert.equal(flightOut(basic, { ...idle, docked: true }, me, r), null)
const home = flightOut(basic, idle, me, { ...r, x: 0.004, y: -0.004, z: -0.004 })
assert.deepEqual(home.axis, [0, 1, 0])
assert.deepEqual(flightOut(basic, idle, { x: 0, y: 0, z: 5 }, r).axis, [0, 0, 1])
assert.equal(flightOut(basic, idle, { x: 0, y: 0, z: 5 }, r).now, 300)
assert.equal(crossRadius(4.7, 5), null)
assert.equal(crossRadius(4.7, 4.7), 0)
assert.equal(crossRadius(5, -4), 3)
const f = flightOut(basic, idle, { x: 190, y: 0 }, r)
assert.equal(f.cut, '触边')
assert(!f.axis)
const hit = flightOut(basic, idle, me, r, () => [0, 0, 0])
assert.equal(hit.cut, '擦碰')
let orders = []
const s = {
  scene: { rift: r },
  me,
  features: { inertia: true },
  brief: { stats: { drive: basic } },
  self: idle,
  throttle: { inspect: () => ({}), parallel: (...v) => orders.push(v) },
}
turnOut(s, () => {})
assert.deepEqual(orders, [[[0, 1, 0], 100]])
s.scene.rift.pulse = 0
turnOut(s, () => {})
assert.equal(orders.length, 1)
console.log('PASS pulse volumes', JSON.stringify({ checks, maxError, maxEnd }))
