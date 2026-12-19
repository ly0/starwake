// Compare the physical drop used by Go with the desk's independent
// preview. The exhaustive ideal directions remain covered by radials.mjs.
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { finalApproach } from '../web/approachplan.js'
import { arrivalPoint, servicePlan } from '../web/clearray.js'
const data = readFileSync(0)
const fitted = process.argv.includes('--fitted')
const size = fitted ? 36 : 32
const classes = new Set()
assert.equal(data.byteLength % size, 0)
let total = 0,
  changed = 0,
  worst = 0
for (let i = 0; i < data.length; i += size) {
  const read = (j) => data.readInt32LE(i + j * 4)
  const vessel = fitted ? Math.ceil((catalog.hulls[read(8)].radiusMM || 0) / 1000) / 1000 : 0
  if (fitted) classes.add(read(8))
  const plan = finalApproach(read(0), read(2), 'North', catalog, read(1), read(4), vessel)
  const km = read(3)
  const actual = arrivalPoint(plan, km)
  const miss = Math.hypot(actual.x * 1e6 - read(5), actual.y * 1e6 - read(6), (actual.z || 0) * 1e6 - read(7))
  if (miss > 1)
    throw Error(
      JSON.stringify({
        id: plan.id,
        vessel,
        way: plan.to,
        lane: plan.lane,
        km,
        miss,
        actual,
        expected: [read(5), read(6), read(7)],
      }),
    )
  worst = Math.max(worst, miss)
  const p = servicePlan(plan, km)
  if (p.adjusted) {
    changed++
    assert.deepEqual(p.point(km), actual)
    assert.deepEqual(arrivalPoint(p, km), actual)
    assert.deepEqual(servicePlan(p, km).point(km), actual)
    // A 10 km point can still lie inside a larger station. Editing the
    // range again must recompute from the original, unbent bearing.
    assert.deepEqual(servicePlan(p, 10).point(10), arrivalPoint(plan, 10))
    assert.deepEqual(servicePlan(servicePlan(p,10), km).point(km), actual)
  }
  assert(Math.abs(p.dz * (km + p.rim) - (actual.z || 0)) < 1e-8)
  assert(Math.abs(p.run * (km + p.rim) - Math.hypot(actual.x - p.hub.x, actual.y - p.hub.y)) < 1e-8)
  total++
}
if (fitted) {
  assert.equal(classes.size, catalog.hulls.length)
  assert(total >= catalog.hulls.length * 15 * 15)
} else assert.equal(total, 262940)
assert(changed > 0)
console.log('PASS', total, 'rays,', changed, 'redirected, largest rounding difference', worst, 'mm')
