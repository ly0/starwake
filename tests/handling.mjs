// Run by TestHandlingParity. Read only synthetic simulator samples.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { compareProfiles } from '../web/drivebench.js'
import { simulate } from '../web/workshop.js'
import { thresholdTime, glide, interceptTime, rendezvousTime, speedAt } from '../web/propulsion.js'
const catalog = JSON.parse(readFileSync(new URL('../internal/sim/catalog.json', import.meta.url)))
const rows = readFileSync(0, 'utf8')
  .trim()
  .split('\n')
  .map((x) => JSON.parse(x))
let checks = 0
let worst = 0
for (const r of rows) {
  const ranks = Array(14).fill(0)
  ranks[0] = ranks[12] = r.rank
  ranks[13] = 5 - r.rank
  const s = { catalog, self: { fit: 0, level: r.level }, brief: { career: { ranks } } }
  const { drive: d } = simulate(s, r.class, r.slots)
  const near = (a, b) => assert(Math.abs(a - b) < 1e-8, JSON.stringify({ r, a, b }))
  for (const k of Object.keys(d)) near(d[k], r.drive[k])
  near(thresholdTime(d), r.alignment / 5)
  near(speedAt(d, 6, 6), r.hot)
  near(interceptTime(d, 5300), r.dock / 5)
  near(rendezvousTime(d, r.km * 1000), r.move / 5)
  const stop = glide(d, r.speed, r.pulse / 5)
  near(stop.time, r.stop / 5)
  near(stop.metres, r.coast)
  for (const [mode, trace] of Object.entries(r.trials || {})) {
    const run = compareProfiles(d, d, mode).traces[1]
    assert.equal(run.at.t, (trace.length - 21) / 5, mode)
    const n = Math.min(trace.length, run.points.length)
    for (let i = 0; i < n; i++) {
      const p = run.points[i],
        q = trace[i]
      const err = Math.max(...[p.x, p.y, p.vx, p.vy].map((v, j) => Math.abs(v - q[j] * 1000)))
      if (err > 1e-7) assert.fail(JSON.stringify({ d, mode, i, p, q, err }))
      worst = Math.max(worst, err)
      checks++
    }
  }
}
console.log('PASS workshop trials vs simulator, all 5 modes', { checks, worst })
console.log('PASS preview vs server for', rows.length, 'powered fits, 75%, pulse, gate, exact stop and glide')
