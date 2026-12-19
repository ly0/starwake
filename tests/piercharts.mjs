import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { stars, gateDest, portList, portName } from '../web/galaxy.js'
import { fieldAt } from '../web/parallax.js'
import { KM_AU } from '../web/astrometry.js'
import { pier, cradle } from '../web/pier.js'
import { apertureBasis } from '../web/pierwindow.js'
import { arrivalLabel, departures } from '../web/yardboard.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const roles = new Array(7).fill(0)
let far = 0,
  near = Infinity,
  minimum = Infinity,
  maximum = 0
let pairs = 0,
  tight = Infinity,
  largest = 0,
  n = 0
function close(a, b, e = 1e-10) {
  assert.ok(Math.abs(a - b) < e, a + ' vs ' + b)
}
for (const a of stars) {
  const ports = portList(a.id)
  const names = new Set()
  const hub = pier(a.id, 0, catalog)
  for (const id of a.links) {
    const name = arrivalLabel(hub.slot, id)
    assert.equal(name, stars[id].name)
    names.add(name)
  }
  for (const [i, w] of a.ways.entries()) {
    if (!w[5]) {
      assert.equal(pier(a.id, i, catalog), null)
      continue
    }
    const site = pier(a.id, i, catalog)
    assert.equal(site.role, w[5])
    assert.equal(site.station, portName(site.slot))
    assert.equal(site.model >= 0 && site.model < 5, true)
    assert.equal(site.parent.length > 0, true)
    assert.notEqual(site.port, site.starboard)
    roles[site.role]++
    if (i) names.add(arrivalLabel(hub.slot, site.slot))
    const sky = fieldAt(a.id, i)
    const q = sky.byKey.get(sky.home)
    assert.equal(q.way, site.host)
    assert.equal(q.radius, site.radius)
    assert.equal(q.terrain, site.terrain)
    assert.equal(q.type, w[3] ? 'moon' : 'planet')
    const [x, y, z, r] = a.bodies[q.way - 5]
    const rho = Math.hypot(x - w[0], y - w[1], z - w[6])
    const alt = rho - r
    assert.ok(alt > 0)
    close(alt, site.altitude, 1e-6)
    close(q.distance, rho, 1e-6)
    close(site.half, Math.asin(r / rho))
    close(q.half, site.half)
    const basis = apertureBasis(q, site.roll)
    close(basis.determinant(), 1)
    basis
      .clone()
      .transpose()
      .multiply(basis)
      .elements.forEach((v, i) => close(v, Number(i % 4 === 0)))
    const axis = new T.Vector3(0, 0, -1).applyMatrix3(basis)
    close(axis.angleTo(new T.Vector3(...q.n)), q.half - Math.min(0.036, 0.15 * q.half))
    minimum = Math.min(minimum, alt)
    maximum = Math.max(maximum, alt)
    near = Math.min(near, (q.half * 360) / Math.PI)
    far = Math.max(far, (q.half * 360) / Math.PI)
    let nearest = Infinity,
      which
    for (const k of a.gates) {
      const v = a.ways[k]
      const au = Math.hypot(v[0] - w[0], v[1] - w[1], v[6] - w[6]) / KM_AU
      assert.ok(au > 0.5)
      if (au < nearest) {
        nearest = au
        which = k
      }
      pairs++
    }
    assert.equal(site.nearest.way, which)
    assert.equal(site.nearest.exit, gateDest(a, which))
    close(site.nearest.au, nearest)
    tight = Math.min(tight, nearest)
    largest = Math.max(largest, nearest)
    n++
  }
  assert.equal(names.size, a.links.length + ports.length - 1, 'departure labels at ' + a.id)
}
console.log({ n, pairs, roles, minimum, maximum, near, far, tight, largest })
assert.equal(n, 15206)
assert.equal(pairs, 42990)
assert.deepEqual(roles, [0, 4096, 4096, 3610, 2264, 811, 329])
for (let i = 0; i < catalog.hulls.length; i++) {
  const { metres, capacity, scale, length } = cradle(i, catalog)
  assert.equal(length, catalog.hulls[i].length, catalog.hulls[i].name)
  assert.ok(capacity >= length && capacity < length * 1.5, [i, length, capacity])
  close(10 * scale * metres, length)
}
console.log('PASS sightline and nearest gate for every station, including moons and black hole systems')
// Synthetic timetable with the exact boundaries of a two-ended service.
// Keeping the clock in ticks here protects the one-second cut-off.
const seed = { code: 'T004D', a: 0, b: 16, epoch: 21, span: [40, 30, 111, 26, 36, 32, 30] }
seed.duration = seed.span.reduce((n, v) => n + v, 0)
for (const d of [-3, 0, 1, 14, 235334500]) {
  for (const from of [0, 16]) {
    const first = seed.epoch + seed.duration * (2 * d + Number(from === seed.b)),
      next = first + 40
    const row = (tick, step, delay) => {
      const list = departures([seed], from, tick)
      assert.equal(list.length, 1)
      assert.equal(list[0].state, step)
      assert.equal(list[0].left, delay)
      assert.equal(list[0].due, tick + delay)
    }
    row(first - 31, '在途', 71)
    row(first - 30, '进港', 70)
    row(first - 1, '进港', 41)
    row(first, '装卸', 40)
    row(next - 5, '装卸', 5)
    row(next - 4, '封舱', 4)
    row(next - 1, '封舱', 1)
    row(next, '离港', 2 * seed.duration)
    row(next + 30, '在途', 2 * seed.duration - 30)
  }
}
console.log('PASS departure labels, all five phases and exact booking cut-off')
