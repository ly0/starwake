// Closed-form in two segments, independent of the tick integrator.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolveDrive } from '../web/propulsion.js'
import { speedForecast } from '../web/speedforecast.js'
const { hulls, modules } = JSON.parse(readFileSync('internal/sim/catalog.json'))
const zero = { x: 0, y: 0, z: 0, face: [9000, 0] }
let n = 0,
  worst = 0,
  drop = 0,
  brakes = 0
function scalar(v, d, pct, hot, t) {
  const max = hot ? d.peak : d.cruise
  const tau = ((hot ? d.hotMass : d.mass) * d.inertia) / 1e6
  return v.map((u, i) => {
    const a = ([0.6, 0, 0.8][i] * max * pct) / 100
    return a + (u - a) * Math.exp(-t / tau)
  })
}
for (const h of hulls) {
  for (const fit of [[], [5], [17], [18], [19], [20], [18, 17]]) {
    for (const level of [0, 3, 5]) {
      const ranks = Array(14).fill(0)
      ranks[12] = level
      ranks[13] = level
      const d = resolveDrive(h.drive, h.speed, fit, modules, ranks)
      for (const v of [
        [0, 0, 0],
        [640000, 0, 480000],
        [-852000, 0, -1136000],
        [0, -1943000, 0],
        [1356000, 19410, 1808000],
      ]) {
        for (const boostTicks of [0, 1, 8, 19, 29, 30]) {
          for (const pct of [0, 1, 25, 50, 75, 100]) {
            const owner = {
              action: 'cruise',
              boostTicks,
              speed: Math.round(Math.hypot(...v) / 1000),
              helm: { motion: v, position: [0, 0, 0], command: [3, 0, 4] },
            }
            const before = JSON.stringify(owner)
            const plan = speedForecast(d, owner, zero, pct)
            assert.equal(plan.speeds.length, 31)
            assert.equal(plan.cut, '')
            assert.equal(plan.remaining, boostTicks)
            const start = v.map((e) => e / 1000)
            const transition = scalar(start, d, pct, true, boostTicks / 5)
            for (const [tick, value] of plan.speeds.entries()) {
              const vector =
                tick <= boostTicks
                  ? scalar(start, d, pct, true, tick / 5)
                  : scalar(transition, d, pct, false, (tick - boostTicks) / 5)
              const speed = Math.hypot(...vector)
              const err = Math.abs(value - (!pct && speed < 0.5 ? 0 : speed))
              assert.ok(err < 1e-6, [tick, pct, boostTicks, fit, value, speed])
              worst = Math.max(err, worst)
              n++
            }
            drop += +(
              boostTicks > 0 &&
              boostTicks < 30 &&
              plan.speeds[boostTicks] > d.cruise &&
              plan.speeds[boostTicks + 1] > d.cruise
            )
            brakes += +(
              pct > 0 && Math.min(...plan.speeds) < Math.min(plan.speeds[0], plan.speeds.at(-1)) * 0.5
            )
            assert.equal(JSON.stringify(owner), before)
          }
        }
      }
    }
  }
}
assert.ok(drop > 200 && brakes > 200)
const starter = hulls[0]
const d = resolveDrive(starter.drive, starter.speed, [], modules, [])
const idle = { action: 'idle' }
const moving = {
  action: 'cruise',
  speed: 1800,
  helm: { command: [1, 0, 0], motion: [1800000, 0, 0], strike: { until: 3 } },
}
assert.equal(speedForecast(d, moving, zero, 0).cut, '擦碰')
assert.equal(speedForecast(d, moving, zero, 0).speeds.length, 3)
assert.equal(speedForecast(d, moving, zero, 25).cut, '')
const fromEdge = { ...zero, x: 191.3 }
assert.equal(speedForecast(d, moving, fromEdge, 100).cut, '触边')
assert.equal(speedForecast(d, moving, fromEdge, 100).at, 2)
assert.equal(speedForecast(d, moving, { ...zero, x: 47.3 }, 100, 48).at, 2)
assert.equal(
  speedForecast(d, { ...moving, helm: { ...moving.helm, position: [191300000, 0, 0] } }, zero, 100).at,
  2,
)
assert.equal(Math.round(speedForecast(d, idle, zero, 100).speeds.at(-1)), 1736)
for (const owner of [
  { action: 'approach' },
  { action: 'orbit' },
  { ...idle, docked: true },
  { ...moving, helm: {} },
  { ...idle, speed: 880 },
])
  assert.equal(speedForecast(d, owner, zero, 100), null)
console.log(
  'PASS 3D free-flight forecast, pulse expiry, reverse, drift, clip, observer and manual mode guards',
  { n, drop, brakes, worst },
)
