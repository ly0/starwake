import assert from 'node:assert/strict'
import { Crust, unitPoint } from '../web/crust.js'
import { chartworld } from './chartworld.mjs'
const worlds = await chartworld('graniteProof')
let samples = 0,
  changed = 0,
  shore = 0,
  peak = 0,
  largest = 0
function agree(a, b) {
  const d = Math.abs(a - b)
  if (!(d < 0.0001)) assert.fail([samples, a, b, d].join(' '))
  peak = Math.max(d, peak)
}
for (const [chart, rows] of worlds) {
  const c = new Crust(chart)
  assert.equal(c.terrain, 7)
  assert.equal(rows.length, 8064)
  for (const [p, h, level, before, stage] of rows) {
    const q = unitPoint(p, c.R)
    const raw = c.height(...q)
    const hit = c.surface(p)
    agree(raw, h)
    agree(hit.h, h)
    agree(level, c.levelXYZ(...q))
    agree(stage, hit.water)
    if (h !== before) {
      assert(raw < before + 0.0001)
      assert(raw > stage + 35.999)
      changed++
    }
    if (before < stage + 36) {
      assert.equal(h, before)
      shore++
    }
    largest = Math.max(largest, before - h)
    samples++
  }
}
assert(worlds.length >= 3 && changed > 2000 && shore > 100)
console.log({ worlds: worlds.length, samples, changed, shore, peak, largest })
