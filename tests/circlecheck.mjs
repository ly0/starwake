// Invoked by TestGovernorCircleBench.
import { circleStats } from '../web/governor.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const trials = readFileSync(0, 'utf8')
  .trim()
  .split('\n')
  .map((t) => JSON.parse(t))
const max = { speed: 0, angular: 0, period: 0 }
for (const t of trials) {
  const est = circleStats(t.drive, (t.drive.cruise * t.setting) / 100, t.km)
  for (const [key, v] of Object.entries(est)) {
    const error = Math.abs(v - t[key])
    max[key] = Math.max(error, max[key])
    assert(error < (key === 'period' ? 1e-5 : 1e-6), JSON.stringify({ t, key, v, error }))
  }
}
console.log('PASS cold steady orbit estimates', trials.length, max)
