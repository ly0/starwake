import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { apertureBasis } from '../web/pierwindow.js'
import { intercept, measureGlass } from '../web/glassray.js'
import { pier } from '../web/pier.js'
import { fieldAt } from '../web/parallax.js'
import { KM_UNIT, KM_LY, stars, portList } from '../web/galaxy.js'
import { KM_AU } from '../web/astrometry.js'

const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
let count = 0,
  arc = 0,
  ring = 0,
  horizon = 0,
  behind = 0
for (const a of stars)
  for (const w of portList(a.id)) {
    const site = pier(a.id, w, catalog)
    const eye = fieldAt(a.id, w)
    const host = eye.byKey.get(eye.home)
    const rotation = apertureBasis(host, site.roll)
    const forward = new Vector3(0, 0, -1).applyMatrix3(rotation)
    const n = forward.toArray()
    const x = measureGlass(site, eye, eye.discs, n)
    // Rebuild the front surface in Cartesian coordinates, then take
    // an independent Euclidean distance from the selected body centre.
    assert.ok(x.hit)
    const { km, q } = x.hit
    if (x.hit.ring) ring++
    else {
      const position = eye.origin.map((v, i) => v + n[i] * km)
      const radial = position.map((v, i) => v - q.xyz[i])
      assert.ok(Math.abs(Math.hypot(...radial) - q.radius) < 0.00001)
      assert.ok(radial.reduce((v, x, i) => v + x * n[i], 0) <= 0)
      if (q === host) assert.ok(km >= site.altitude - 0.00001)
    }
    const pole = intercept(host.n, [host], a.id)
    if (!pole.ring) assert.ok(Math.abs(pole.km - site.altitude) < 0.00001)
    const p = a.ways[w]
    const lengths = a.gates.map((k) => {
      const t = a.ways[k]
      return Math.hypot(t[0] - p[0], t[1] - p[1], t[6] - p[6])
    })
    const min = Math.min(...lengths)
    assert.ok(min > KM_AU)
    assert.equal(x.gate.range, (min / KM_AU).toFixed(2) + ' AU')
    const b = stars[a.links[lengths.indexOf(min)]]
    assert.equal(b.id, x.exit)
    const vector = [
      (b.x - a.x) * KM_UNIT - p[0],
      (b.z - a.z) * KM_UNIT - p[6],
      (b.y - a.y) * KM_UNIT - p[1],
    ]
    assert.equal(x.star.range, (Math.hypot(...vector) / KM_LY).toFixed(4) + ' 光年')
    assert.equal(
      x.star.angle,
      ((forward.angleTo(new Vector3(...vector)) * 180) / Math.PI).toFixed(1) + '°',
    )
    const gate = eye.byKey.get(x.gate.key)
    assert.equal(
      x.gate.angle,
      ((forward.angleTo(new Vector3(...gate.n)) * 180) / Math.PI).toFixed(1) + '°',
    )
    if (x.gate.blocked) horizon++
    if (x.star.blocked) behind++
    arc += Math.abs(parseFloat(x.gate.angle) - parseFloat(x.star.angle)) > 0.5 ? 1 : 0
    count++
  }
assert.equal(count, 15206)
assert.ok(arc > 12000 && horizon > 0 && behind > 0)
// Hit a band, its gap, a masked ring behind the sphere, and empty space.
const q = { terrain: 1, type: 'planet', n: [0, 0, -1], radius: 10, distance: 100, way: 6, host: 11 }
const theta = 0.4 * Math.cos(q.host * 73 + q.way * 51)
const ray = (r) =>
  new Vector3(r * Math.cos(theta), -r * Math.sin(theta), -100).normalize().toArray()
// Use an off-plane observer for a non-degenerate opening angle.
q.n = new Vector3(
  -Math.sin(theta) * 0.45,
  -Math.cos(theta) * 0.45,
  -Math.sqrt(1 - 0.45 ** 2),
).toArray()
function toBand(r) {
  const v = new Vector3(...q.n).multiplyScalar(100)
  return v
    .add(new Vector3(r * Math.cos(theta), -r * Math.sin(theta), 0))
    .normalize()
    .toArray()
}
assert.equal(intercept(toBand(14), [q], 0).ring, true)
const medium = intercept(toBand(17.1), [q], 0)
const thin = intercept(toBand(19.9), [q], 0)
assert.ok(medium.through > 0 && medium.through < thin.through && thin.through < 1)
assert.equal(intercept(toBand(21.6), [q], 0), null)
assert.equal(intercept(toBand(21.7), [q], 0), null)
assert.equal(intercept(toBand(20.8), [q], 0).ring, true)
assert.equal(intercept(toBand(0), [q], 0).ring, false)
assert.equal(intercept(ray(111), [q], 0), null)
console.log('PASS every port, first forward surface, nearest local gate and target star', {
  count,
  arc,
  ring,
  horizon,
  behind,
})
