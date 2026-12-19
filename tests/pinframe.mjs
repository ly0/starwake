// Check the reference transform independently in each system. A 10 m
// displacement at a distant gate must never round to a different point.
import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { stars, portList, gateWay } from '../web/galaxy.js'
import { KM_UNIT } from '../web/astrometry.js'
import { localPin, pinSeparation, silhouetteOf, siteFrame } from '../web/pinframe.js'
import { validArrival, orbitCommand } from '../web/destination.js'
import { pinDestination, markTime, onMark, sameFix } from '../web/mooring.js'
import { courseReport } from '../web/graph.js'
import { flightCost, compareFlights } from '../web/fastest.js'
import { installation } from '../web/installation.js'

function approx(a, b, epsilon = 1e-8) {
  assert(Math.abs(a - b) < epsilon, a + ' ≠ ' + b)
}
const captain = 'u0000000000000591'
// Maximum diagonal spans two corner coordinates. A raw range above
// 180 km is valid on the expanded grid, independently of the entry leg.
const farPin = pinDestination(
  { id: 0, orbit: 34, x: -192, y: -192, z: -192, name: '极远点' },
  0,
  captain,
  { x: 192, y: 192, z: 192 },
)
assert(validArrival(0, farPin))
approx(farPin.localKm, 384 * Math.sqrt(3))
assert(!validArrival(0, { ...farPin, localKm: farPin.localKm + 0.01 }))
assert(!validArrival(0, { ...farPin, entryKm: Infinity }))
const speed = 1800
// Go math.Round is symmetric around zero, including at half steps.
const snapshot = (v) => (Math.sign(v) * Math.floor(Math.abs(v) * 100 + 0.5)) / 100
let stations = 0,
  gates = 0,
  observations = 0
for (const a of stars) {
  const id = a.id
  function create(orbit, x = 0, y = 0, z = 0) {
    const p = installation(a, orbit, catalog)
    const fix = { id, orbit, x: snapshot(p.x) + x, y: snapshot(p.y) + y, z, name: '点' + orbit }
    return localPin(fix, catalog)
  }
  const ref = create(0)
  assert.equal(ref.km, 0)
  const entries = [...portList(id), ...a.gates]
  for (const way of entries) {
    const offset = create(way, 3, -4, 12)
    assert(offset.port || offset.gate)
    const anchor = installation(a, way, catalog)
    assert.equal(offset.halo, offset.gate ? 2.5 + anchor.rimM / 1000 : 1)
    approx(offset.run, 5)
    approx(offset.km, 13)
    approx(offset.bearing, 143.13010235415598)
    approx(offset.pitch, 67.38013505195957)
    const pole = create(way, 0, 0, 8)
    assert.equal(pole.bearing, null)
    approx(pole.pitch, 90)
    const shift = create(way, 3, -4, 12.01)
    approx(pinSeparation(offset, shift), 0.01)
    const opposite = create(way, 0, 0, -8)
    approx(pinSeparation(pole, opposite), 16)
    assert.equal(onMark(pole.fix, opposite.fix), false)
    assert.equal(sameFix(pole.fix, { ...pole.fix }), true)
    assert.equal(onMark(shift.fix, offset.fix), false)
    assert(!sameFix(offset.fix, shift.fix))
    const m = a.ways[way],
      p = a.ways[0]
    approx(
      pinSeparation(ref, offset),
      Math.hypot(m[0] - p[0] + 3, m[1] - p[1] + 4, m[6] - p[6] + 12),
      1e-5,
    )
    const profile = id % 71 === 0 ? silhouetteOf(offset, catalog) : []
    const dims = id % 2 ? [280, 266] : [866, 520]
    for (const mode of ['section', 'top', 'globe']) {
      const b = siteFrame(offset, { mode }, ...dims, profile, [opposite.n])
      const projected = Math.hypot(b.pin.x - b.x, b.pin.y - b.y) / b.k
      const other = b.position(opposite.n)
      assert(b.k > 0 && Number.isFinite(b.k))
      for (const q of [other, b.pin, b.zero, { x: b.x, y: b.y }])
        assert(q.x > 0 && q.y > 0 && q.x < dims[0] && q.y < dims[1])
      if (mode === 'section') {
        approx(projected, 13)
        approx((b.y - b.pin.y) / b.k, 12)
      }
      if (mode === 'top') approx(projected, 5)
      assert(projected <= 13 + 1e-7)
      observations++
    }
    const q = pinDestination(pole.fix, 0, captain, opposite.fix)
    assert(validArrival(id, q))
    assert(!validArrival(id, { ...q, rangeKm: 3 }))
    assert(!validArrival(id, { ...q, bookmark: 32 }))
    assert(!validArrival(id, { ...q, fix: { ...q.fix, z: 193 } }))
    assert(!validArrival(id, { ...q, fix: { ...q.fix, id: id + 1 } }))
    const [op, fields] = orbitCommand(id, 0, q)
    assert.equal(op, 'returnMark')
    assert.equal(fields.z, 8)
    assert.equal(fields.slot, way)
    const local = courseReport(id, way, [], 0, q)
    approx(local.landing.localKm, 16)
    assert.equal(flightCost(local, speed).drift, 9)
    if (offset.port) {
      stations++
      continue
    }
    gates++
    const host = a.links[a.gates.indexOf(way)]
    const back = gateWay(host, id)
    const receive = courseReport(host, back, [id], 0, q)
    approx(q.entryKm, Math.hypot(12, 8))
    approx(receive.landing.localKm, q.entryKm)
    assert.equal(receive.landing.time, 0)
    assert.equal(flightCost(receive, speed).drift, 8.2)
    const remote = localPin({ ...pole.fix, id: host, orbit: back }, catalog)
    const b = stars[host],
      r = b.ways[back]
    const physical = Math.hypot(
      (b.x - a.x) * KM_UNIT + (r[0] - m[0]),
      (b.y - a.y) * KM_UNIT + (r[1] - m[1]),
      (b.z - a.z) * KM_UNIT + (r[6] - m[6]),
    )
    approx(pinSeparation(remote, pole), physical, 0.1)
    if (id % 151 === 0) {
      const trip = compareFlights(host, back, [id], { speed, arrival: q })
      assert.equal(trip.short.report.landing.localKm, q.entryKm)
      assert.equal(trip.quick.time.drift, markTime(q.entryKm, speed))
      assert.equal(trip.quick.time.docking, 0)
    }
  }
}
// Launch from the port and a direct inbound arrival already on the pin.
const pier = { id: 0, x: -7, y: 5, name: '港口' }
const berth = pinDestination(pier, 0, captain, pier, true)
approx(berth.localKm, Math.SQRT2)
assert.equal(flightCost(courseReport(0, 0, [], 0, berth), speed).drift, 0.8)
assert.equal(pinDestination(pier, 0, captain, pier).localKm, 0)
assert.equal(stations, 15206)
assert.equal(gates, 11088)
console.log(
  'PASS local points, true vertical heights and distances across every installed gate and station, inbound thrust',
  { stations, gates, observations },
)
