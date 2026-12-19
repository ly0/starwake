// Receives results from TestGovernorDriftParity.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { coastEnd } from '../web/coast.js'
const trials = readFileSync(0, 'utf8')
  .trim()
  .split('\n')
  .map((x) => JSON.parse(x))
let walls = 0,
  multi = 0,
  cold = 0,
  hot = 0,
  rest = 0,
  worst = 0,
  off = 0
for (const t of trials) {
  const [x, y, z] = t.position
  const got = coastEnd(t.d, { x, y, z }, t.motion, t.hot, t.limit)
  if (!t.steps) {
    assert.equal(got, null)
    rest++
    continue
  }
  const p = got.end
  const distance = Math.hypot(p.x - t.end[0], p.y - t.end[1], p.z - t.end[2]) * 1000
  const path = Math.abs(got.metres - t.metres)
  worst = Math.max(distance, path, worst)
  off = Math.max(Math.abs(got.time - t.steps / 5), off)
  assert(
    got.boundary === t.hits > 0 && distance < 1e-6 && path < 1e-6 && Math.round(got.time * 5) === t.steps,
    JSON.stringify({ t, got, distance, path }),
  )
  if (t.hits) walls++
  if (t.hits > 1) multi++
  if (t.hot && t.steps > t.hot) hot++
  if (!t.hot) cold++
}
assert(walls > 1100 && hot > 1800 && multi > 500 && cold > 800 && rest >= 8)
console.log('PASS stop positions, path and time', {
  trials: trials.length,
  walls,
  multi,
  cold,
  hot,
  rest,
  worstMetres: worst,
  seconds: off,
})
