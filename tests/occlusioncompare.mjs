// Independent segment/sphere tests in kilometres. Compare every view
// at the original harbours, after reberthing and after the feeder survey.
import assert from 'node:assert/strict'
import { stars, portList } from '../web/galaxy.js'
import { fieldAt } from '../web/parallax.js'
import { opticalSite } from '../web/angularsite.js'
import { focusPair } from '../web/focalrule.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const box = { left: 308, right: 1348, top: 258, bottom: 854 }
const focal = 990 / (2 * Math.tan((51 * Math.PI) / 360))
const sub = (x, y) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]]
function intersects(c, rad, v, delta = [0, 0, 0]) {
  const x = v[0] + delta[0],
    y = v[1] + delta[1],
    z = v[2] + delta[2]
  const t = Math.min(1, Math.max(0, (c[0] * x + c[1] * y + c[2] * z) / (x * x + y * y + z * z)))
  const dx = c[0] - t * x,
    dy = c[1] - t * y,
    dz = c[2] - t * z
  return dx * dx + dy * dy + dz * dz < rad * rad
}
function sight(field, i) {
  const q = field.byKey.get('w' + i)
  const site = opticalSite(field, q, catalog)
  let closed = false
  for (const body of field.discs) {
    const c = sub(body.xyz, field.origin)
    if (!intersects(c, body.radius + site.radius, site.body)) continue
    if (site.vertices.every((v) => intersects(c, body.radius, site.body, v))) {
      closed = true
      break
    }
  }
  assert.equal(!!site.dark, closed, 'visibility ' + field.id + '/' + field.way + '/' + i)
  const parent = field.byKey.get(q.parent)
  const fit = !!focusPair(field, site, box, focal)
  if (fit) assert.ok(parent && !parent.shadow?.full && (!closed || site.dark === parent))
  return { fit, closed }
}
let total = 0
const gateCounts = { fit: [0, 0, 0, 0], closed: [0, 0, 0, 0] }
const counts = { fit: [0, 0, 0, 0], closed: [0, 0, 0, 0] }
for (const star of stars)
  for (const p of portList(star.id)) {
    const past = fieldAt(star.id, p, undefined, 'beforeHub')
    const live = fieldAt(star.id, p, undefined, 'feeder')
    const current = fieldAt(star.id, p)
    for (const g of star.gates) {
      const old = sight(past, g),
        now = sight(live, g)
      if (!star.formerHub || p !== 0) assert.deepEqual(now, old)
      for (const k of ['fit', 'closed']) counts[k][Number(old[k]) * 2 + Number(now[k])]++
      const recent = sight(current, g)
      for (const k of ['fit', 'closed']) gateCounts[k][Number(now[k]) * 2 + Number(recent[k])]++
      total++
    }
  }
console.log('before and after gate relocation', gateCounts)
console.log('old/new flags [00,01,10,11]', counts, total)
assert.deepEqual(gateCounts, { fit: [20290, 1905, 0, 20795], closed: [30663, 476, 245, 11606] })
assert.equal(total, 42990)
assert.deepEqual(counts.fit, [21723, 4, 472, 20791])
assert.deepEqual(counts.closed, [31134, 571, 5, 11280])
assert.equal(counts.fit[2] + counts.fit[3], 21263)
assert.equal(counts.fit[1] + counts.fit[3], 20795)
assert.equal(counts.closed[2] + counts.closed[3], 11285)
assert.equal(counts.closed[1] + counts.closed[3], 11851)
console.log('PASS archived sightlines and current segment controls')
