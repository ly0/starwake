// Server/renderer contract. An angular disagreement of a few microradians
// can put a three-storey rock on an apparently level landing field.
import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { Crust, scatter, rangeBearing, offsetPoint } from '../web/crust.js'
const rows = await chartworld('terrainProof')
const worlds = new Set()
let spots = 0,
  props = 0,
  worst = 0
function agree(a, b, eps = 1e-4) {
  const diff = Math.abs(a - b)
  worst = Math.max(worst, diff)
  assert.ok(diff <= eps, a + ' differs from ' + b + ' by ' + diff)
}
const bySalt = (a, b) => a.kind - b.kind || a.salt - b.salt
for (const [chart, samples] of rows) {
  const c = new Crust(chart)
  worlds.add(c.terrain)
  for (const [pos, h, y, r, features] of samples) {
    agree(c.at(pos), h)
    agree(c.level(pos), y)
    for (const { at } of chart.sites) {
      const { range, az } = rangeBearing(pos, at, c.R)
      agree(rangeBearing(offsetPoint(pos, range * Math.sin(az), range * Math.cos(az), c.R), at, c.R).range, 0)
    }
    spots++
    if (!r) continue
    const actual = []
    scatter(c, pos, r, (it) => actual.push(it))
    actual.sort(bySalt)
    const expected = (features || []).sort(bySalt)
    assert.equal(actual.length, expected.length)
    for (const [i, v] of actual.entries()) {
      const b = expected[i]
      for (const k of ['kind', 'salt']) assert.equal(v[k], b[k])
      for (const k of ['h', 'rise', 'width']) agree(v[k], b[k])
      agree(rangeBearing(v.at, b.at, c.R).range, 0)
      props++
    }
  }
}
assert.equal(worlds.size, 6)
assert.ok(spots > 1000 && props > 1000)
console.log({ bodies: rows.length, spots, props, worst })
