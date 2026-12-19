import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { lightPlan, lightForecast, hasPassed } from '../web/lightplan.js'
let n = 0,
  worst = 0,
  steps = 0
for (const line of readFileSync(0, 'utf8').trim().split('\n')) {
  const [d, plan, x, v, pct, elapsed] = JSON.parse(line)
  const id = plan.index,
    hot = id === 2 ? Math.max(0, 30 - elapsed) : 0
  assert.deepEqual(lightPlan(d, id), plan)
  const info = lightForecast({ ...plan, at: x * 1000, stage: 'power' }, d, v, pct, hot)
  const after = (ticks) => {
    let s = v,
      p = x
    for (let k = 0; k < ticks || s >= 0.5; k++) {
      const tau = ((k < hot ? d.hotMass : d.mass) * d.inertia) / 1e6
      const target = k >= ticks ? 0 : (pct * (k < hot ? d.peak : d.cruise)) / 100
      const slow = Math.exp(-0.2 / tau)
      p += target * 0.2 + tau * (s - target) * (1 - slow)
      s = target + (s - target) * slow
      steps++
      assert.ok(k < 2e6)
    }
    return p
  }
  const err = Math.abs(after(0) - info.point)
  const diff = Math.abs(after(info.left) - info.closest)
  worst = Math.max(worst, err, diff)
  assert.ok(Number.isInteger(info.left) && info.left >= 0)
  assert.ok(worst < 0.0001, 'drift ' + worst + ' ' + line)
  for (let tick = Math.max(0, info.left - 1); tick <= info.left + 1; tick++) {
    assert.ok(Math.abs(after(tick) - plan.target) + 0.00002 >= Math.abs(info.closest - plan.target))
  }
  n++
}
assert.equal(n, 214 * 4 * 64 * 3)
assert.equal(hasPassed({ min: 450, max: 510 }, 510), true)
assert.equal(hasPassed({ min: 450, max: 510 }, 449), false)
console.log('PASS cockpit courses, projected stops, nearest step', { n, worst, steps })
