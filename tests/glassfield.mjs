import assert from 'node:assert/strict'
import { stars } from '../web/galaxy.js'
import { KM_AU, separation } from '../web/astrometry.js'
import { fieldAt } from '../web/parallax.js'
import {
  glassIndex,
  glassPoint,
  glassClusters,
  compareGlass,
  flyLabel,
  rimPoint,
} from '../web/glassfield.js'

const xyz = (w) => [w[0], w[6], w[1]]
const delta = (a, b) => b.map((v, j) => v - a[j])
const kmBetween = (a, b) => Math.hypot(...delta(a, b))
const near = (x, y, eps = 1e-5) => assert(Math.abs(x - y) <= eps, x + ' != ' + y)
let charts = 0,
  sites = 0,
  matches = 0,
  covered = 0,
  pairs = 0
const sweep = process.argv.includes('--sweep')
for (let id = 0; id < stars.length; id++) {
  const star = stars[id],
    coords = star.ways.map(xyz)
  const targets = star.ways.flatMap((w, i) => (w[5] || star.gates.includes(i) ? [i] : []))
  for (let j = 0; j < coords.length; j++) {
    charts++
    const index = glassIndex(id, j)
    assert(index.all.length && index[index.preferred].length)
    assert.equal(index.all.length, targets.length - Number(targets.includes(j)))
    assert.equal(index.byWay.size, index.all.length)
    assert(!index.byWay.has(j))
    assert.equal(index.preferred, star.gates.includes(j) ? 'ports' : 'gates')
    const real = sweep || j === 0 ? fieldAt(id, j) : null
    if (real) assert.equal(real.markers.length, index.all.length)
    let prev = 0
    for (const v of index.all) {
      const d = kmBetween(coords[j], coords[v.i])
      near(v.au * KM_AU, d, 0.00005)
      assert(v.au >= prev && v.au > 0 && v.time > 0)
      assert(targets.includes(v.i))
      assert.equal(v.port, !!star.ways[v.i][5])
      assert(v.name && v.site)
      assert.equal(separation(d / KM_AU), v.distance)
      prev = v.au
      sites++
      if (!real) continue
      const q = real.byKey.get('w' + v.i)
      const point = glassPoint(q, ([dx, dy, cosine]) => ({ dx, dy, cosine }))
      near(point.km, d)
      if (point.covered) covered++
      assert.equal(point.covered, q.shadow?.full ? q.shadow.disc.name : '')
      near(
        point.angle,
        (Math.acos(Math.max(-1, Math.min(1, (coords[v.i][2] - coords[j][2]) / d))) * 180) / Math.PI,
      )
      matches++
    }
    if (!real || j !== 0) continue
    const from = index.gates[0]
    const comparison = compareGlass(real, index, from.i, [...targets, from.i, j, 999])
    assert.equal(comparison.rows.length, index.all.length - 1)
    for (const r of comparison.rows) {
      near(kmBetween(coords[from.i], coords[r.i]), r.au * KM_AU, 0.00005)
      pairs++
    }
  }
}
console.log({ charts, sites, matches, covered, pairs })
assert.equal(charts, 115712)
assert.equal(!!covered, true)
const rect = { left: 20, right: 580, top: 15, bottom: 255 }
for (let n = 0; n < 360; n++) {
  const a = (n * Math.PI) / 180,
    dx = Math.cos(a),
    dy = Math.sin(a)
  for (const back of [false, true]) {
    const pin = rimPoint({ x: 300 + dx * 500, y: 150 + dy * 500, dx, dy, back }, rect, 600, 300)
    const x = pin.x - 300,
      y = pin.y - 150
    near(x * dy - y * dx, 0)
    assert(x * dx + y * dy > 0)
    near(Math.min(pin.x - 20, 580 - pin.x, pin.y - 15, 255 - pin.y), 0)
  }
}
const sample = [0, 22, 42].map((x, i) => ({ x: 125 + x, y: 120, i, km: 120 + i }))
assert.equal(rimPoint(sample[0], rect, 600, 300), null)
assert.equal(glassClusters(sample, 0, rect).length, 2)
assert.equal(glassClusters(sample, 1, rect).length, 1)
const labels = []
for (const { head } of glassClusters(sample, 0, rect)) {
  const place = flyLabel({ head }, labels, rect, 110, 40)
  assert(place)
}
assert.equal(labels.length, 2)
assert.notDeepEqual(labels[0], labels[1])
for (const [id, addresses, expected] of [
  [986, [20, 16, 8], '4.82 AU'],
  [160, [19, 20], '16,511 km'],
]) {
  const index = glassIndex(id, 0)
  const reference = fieldAt(id, 0),
    origin = reference.origin.slice()
  origin[0] += 12
  const ship = fieldAt(id, 0, origin)
  const a = compareGlass(reference, index, addresses[0], addresses)
  const b = compareGlass(ship, index, addresses[0], addresses)
  assert.equal(a.largest, expected)
  assert.equal(b.largest, expected)
  assert.notEqual(a.rows[0].offset, b.rows[0].offset)
  assert.equal(a.rows[0].au, b.rows[0].au)
  assert.equal(compareGlass(reference, glassIndex(id, addresses[0]), addresses[1], addresses), null)
  console.log(
    id,
    a.rows.map((r) => [r.i, r.range, r.angle, r.span]),
  )
}
console.log('PASS co-projection, eye and fixed endpoints, forward and rear bearings')
