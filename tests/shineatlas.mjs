import { strict as assert } from 'node:assert'
import { stars, gateDest, portList } from '../web/galaxy.js'
import { KM_AU, separation } from '../web/astrometry.js'
import { illuminated, fieldAt } from '../web/parallax.js'
import {
  lightButton,
  lightComparison,
  comparisonPanel,
  outline,
  ratioText,
} from '../web/shineview.js'

const all = process.argv.includes('--all')
const raw = (w) => [w[0], w[1], w[6]]
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const equal = (a, b) => assert(Math.abs(a - b) < 1e-12 * Math.max(a, b), [a, b])
let maxArea = 0
// Shoelace area against an independent polar integration. Compare
// silhouette geometry for nearby as well as effectively remote spheres.
for (const radius of [1e-8, 0.01, 0.06, 0.25, 0.5, 0.72, 0.91, 0.99]) {
  for (let i = 0; i <= 80; i++) {
    const phase = i / 40 - 1
    const path = outline({ phase, radius, distance: 1 })
    let area = 0
    if (path) {
      const points = path
        .slice(1, -1)
        .split('L')
        .map((q) => q.split(',').map(Number))
      for (let j = 0; j < points.length; j++) {
        const [x, y] = points[j],
          [z, d] = points[(j + 1) % points.length]
        area += x * d - z * y
      }
    }
    const expected = illuminated(Math.asin(radius), phase)
    maxArea = Math.max(maxArea, Math.abs(expected - area / (2 * Math.PI)))
  }
}
console.log('largest area error', maxArea)
assert(maxArea < 0.001)
let count = 0,
  gates = 0,
  samples = 0,
  dark = 0,
  hidden = 0,
  panels = 0
for (const a of stars) {
  if (!all && a.id % 71 && ![0, 15, 224, 297, 2011, 3082].includes(a.id)) continue
  const ports = portList(a.id)
  for (const way of ports.concat(a.gates)) {
    const f = fieldAt(a.id, way),
      gate = gateDest(a, way) != null
    const q = f.byKey.get(f.home === 'sun' ? 'b5' : f.home)
    const pair = lightComparison(f, q)
    const ends = gate ? ports : a.gates
    assert.equal(pair.options.first, gate ? 'ports' : 'gates')
    const steps = pair.options[pair.options.first]
    assert.equal(steps.length, ends.length)
    const origin = raw(a.ways[way])
    assert.equal(pair.other, steps[0].other)
    let prev = 0
    for (const { other, au } of steps) {
      assert(ends.includes(other))
      const actual = dist(origin, raw(a.ways[other])) / KM_AU
      equal(au, actual)
      assert(au >= prev)
      assert(au > 1)
      prev = au
      if (!gate) gates++
    }
    const [first, second] = [pair.read(way), pair.read(pair.other)]
    const b = a.bodies[q.way - 5]
    for (const site of [first, second]) {
      const d = dist(raw(a.ways[site.way]), b)
      assert.equal(site.centre, separation(d / KM_AU))
      equal(site.scale, b[3] / Math.sqrt((d - b[3]) * (d + b[3])))
      assert.equal(site.body.key, q.key)
      assert(!/(undefined|NaN|Infinity|e[+-])/.test(ratioText(site.flux)))
      if (a.star === 5) {
        dark++
        assert.equal(site.flux, 0)
      }
      if (site.body.shadow?.full) {
        hidden++
        assert.equal(site.flux, 0)
      }
      samples++
    }
    if (count % 29 === 0 || a.id === 0) {
      const { bar, details, foot } = comparisonPanel(pair, f)
      assert(foot.includes(separation(steps[0].au)))
      assert(!/undefined|NaN|Infinity/.test(details + bar + foot))
      assert(details.includes(first.span) && details.includes(second.span))
      assert.equal(details.split('data-sh-pick=').length, ports.length + a.gates.length)
      const starButton = lightButton(f, f.light)
      assert(starButton.includes('data-opt="shine"'))
      assert(!starButton.includes('data-reflect') && !starButton.includes('反照光'))
      const source = lightComparison(f, f.light)
      const stellar = comparisonPanel(source, f).details
      assert(stellar.includes('data-solar-read') && !stellar.includes('反照光'))
      const reflection = lightButton(f, q)
      assert(reflection.includes('data-opt="shine"') && reflection.includes('data-reflect'))
      panels++
    }
    count++
  }
}
console.log({ count, gates, samples, dark, hidden, panels })
if (all) {
  assert.equal(count, 26294)
  assert.equal(gates, 42990)
  assert(dark && hidden)
}
console.log(
  'PASS lens geometry, site choice, ordered station-gate distances and paired measurements',
)
