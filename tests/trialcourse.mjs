import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { compareProfiles, scenarios } from '../web/drivebench.js'
import { resolveDrive } from '../web/propulsion.js'
import { trialCourse } from '../web/trialcourse.js'
const { hulls, modules } = JSON.parse(readFileSync('internal/sim/catalog.json'))
let checks = 0,
  within = 0,
  pairs = 0
let worst = 0
function near(a, b) {
  const e = Math.abs(a - b)
  if (e > worst) worst = e
  assert(e < 1e-6, [a, b])
}
for (const h of hulls) {
  const setup = (slots) => resolveDrive(h.drive, h.speed, slots, modules, [])
  for (const slots of [[5], [17], [18], [19], [20], [3]]) {
    const current = setup([]),
      trial = setup(slots)
    for (const mode of Object.keys(scenarios)) {
      const plan = compareProfiles(current, trial, mode)
      const steady = mode === 'coast'
      for (const trace of plan.traces) {
        const { d, points } = trace
        const model = trialCourse(mode, trace)
        for (const [n, q] of points.entries()) {
          const moment = model.pose(n / 5)
          for (const key of ['vx', 'vy', 'speed', 'x', 'y', 'walk']) near(moment[key], q[key])
          assert(Number.isFinite(moment.yaw) && Math.abs(moment.bank) < 0.55)
          checks++
          if (n === points.length - 1) continue
          const heat = mode === 'surge' && n < 30
          const tau = ((heat ? d.hotMass : d.mass) * d.inertia) / 1e6
          for (const part of [0.001, 0.05, 0.1, 0.187, 0.199]) {
            const state = model.pose(n / 5 + part)
            const cap = heat ? d.peak : d.cruise
            const fx = mode === 'corner' || steady ? 0 : mode === 'reverse' ? -cap : cap
            const fy = mode === 'corner' ? cap : 0
            for (const [v, pos, u] of [
              ['vx', 'x', fx],
              ['vy', 'y', fy],
            ]) {
              const end = u + (q[v] - u) * Math.exp(-part / tau)
              near(state[v], end)
              near(state[pos], q[pos] + u * part + tau * (q[v] - end))
            }
            within++
          }
        }
        for (let i = points.length - 1; i >= 0; i -= 11) {
          const a = model.pose(i / 5)
          model.pose(plan.end)
          model.pose(0)
          assert.deepEqual(model.pose(i / 5), a)
        }
      }
      pairs++
    }
  }
}
console.log('PASS twin cameras, exact clock and order-independent seek', { pairs, checks, within, worst })
