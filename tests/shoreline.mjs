// Independent audit, starting with the released chart and its sha256-pinned
// predecessors. No dependency on the search routines in tools/shoreline.mjs.
import assert from 'node:assert/strict'
import {
  galaxy,
  stars,
  gateDest,
  gateWay,
  gateType,
  edgeLength,
  portList,
  portAt,
  companionGate,
  surveyChart,
} from '../web/galaxy.js'
import { beforeFeeders, beforeHubs } from '../tools/origin-chart.mjs'
import { waypoint, distance, delta, dot, scale, sum } from '../web/orbitalframe.js'
import { berthLayout } from '../web/gridlayout.js'
import { leg, KM_AU, orbitalAltitude } from '../web/astrometry.js'
import { altitudeSearch, sightline } from '../web/altitudeindex.js'
import { previousGate, travelKind, travelEpoch } from '../web/traveldata.js'
import { entries, measureJourney, homeward } from '../web/wayledger.js'
import { linkAxis } from '../web/gateaxis.js'
import { deepRoute } from '../web/midcourse.js'
const prev = beforeFeeders(galaxy),
  older = beforeHubs(galaxy)
const stat = { moved: 0, systems: 0, chords: 0, epochs: 0, addresses: 0, passing: 0 }
const dist = (x, y) => distance(delta(x, y))
const gap = (s, i, j) => dist(waypoint(s.ways[i]), waypoint(s.ways[j]))
const cm = (v) => (Math.round(Math.abs(v) * 100) * Math.sign(v)) / 100
const grid = (a, i) => {
  const [x, y, z] = waypoint(a.ways[i])
  const [u, v] = gateDest(a, i) == null ? berthLayout(a, i, galaxy.anchorages) : [-7.8, 10.4]
  return [x - cm(u), y + cm(v), z]
}
function clearance(c, a, b) {
  const axis = delta(b, a)
  const t = dot(delta(c, a), axis) / dot(axis, axis)
  return dist(c, sum(a, scale(axis, Math.min(1, Math.max(0, t)))))
}
const all = altitudeSearch('新旧门址', 5000)
assert.equal(all.length, 623)
for (const term of ['星门换轨', '迁门', '原门址']) assert.deepEqual(altitudeSearch(term, 5000), all)
let closest = Infinity,
  pair = [-1, -1, -1, -1]
let gateMin = Infinity
for (const a of stars) {
  const { id } = a,
    b = prev.stars[id]
  const moved = a.feederSurvey
  assert.deepEqual(surveyChart(id, 'feeder').ways, b.ways)
  assert.deepEqual(surveyChart(id, 'beforeHub').ways, older.stars[id].ways)
  if (!moved) continue
  stat.systems++
  for (const i of moved) {
    stat.moved++
    const point = waypoint(a.ways[i]),
      planet = a.ways[i][2]
    const world = a.bodies[planet - 1],
      radius = world[3]
    const dest = stars[gateDest(a, i)]
    assert.equal(gateType(a, dest), 0)
    assert.equal(b.ways[i][2], 0)
    assert.ok(planet > 0 && planet <= a.planets && all.some((r) => r.id === id && r.way === i))
    assert.ok(dist(point, world) >= 3 * radius && dist(point, world) <= 3.71 * radius)
    for (const [k] of a.belts) assert.ok(dist(point, waypoint(a.ways[k])) >= (k === 2 ? 12001 : 100001))
    for (const v of a.bodies) assert.ok(dist(point, v) >= v[3] + 3200)
    let relay = 0
    for (const j of portList(id)) {
      assert.notEqual(a.ways[j][2], planet)
      const au = leg(id, j, i).au
      assert.ok(au >= 1.3)
      const prior = gap(b, i, j) / KM_AU
      if (prior >= 30 && prior <= 42) relay++
      gateMin = Math.min(gateMin, au)
    }
    assert.equal(relay, 0)
    const companion = companionGate(a, i)
    if (companion >= 0) {
      const mate = waypoint(a.ways[companion])
      const chord = clearance(world.slice(0, 3), point, mate)
      assert.ok(chord >= radius * 1.25 && dist(mate, point) >= 12000)
      for (const v of a.bodies) assert.ok(clearance(v.slice(0, 3), point, mate) >= v[3] + 200)
      stat.passing++
    }
    const live = sightline(id, i),
      past = sightline(id, i, 'feeder', 0)
    assert.equal(live.alt.altitude, orbitalAltitude(a, i).altitude)
    assert.ok(!past.alt && past.near.km > 1e6)
    assert.equal(past.other.find((e) => !e.way).km, gap(b, 0, i))
    assert.equal(live.other.find((e) => !e.way).km, gap(a, 0, i))
    for (const ref of a.formerHub ? [prev, older] : [prev]) {
      const s = ref.stars[id]
      const sites = s.ways.map((_, k) => grid(s, k))
      for (let j = 1; j < sites.length; j++)
        for (let k = 0; k < j; k++) {
          const d = clearance(point, sites[k], sites[j])
          if (d < closest) {
            closest = d
            pair = [id, i, k, j]
          }
          assert.ok(d > 3000)
          stat.chords++
        }
      const old = {
        from: id,
        to: portAt(id, i),
        at: 800,
        au: gap(s, 0, i) / KM_AU,
        currentHub: ref === prev && !!s.formerHub,
      }
      assert.ok(previousGate(old))
      assert.equal(travelKind(old), 2)
      assert.equal(travelEpoch(old), ref === prev ? 'feeder' : 'beforeHub')
      const to = portAt(dest.id, gateWay(dest.id, id)),
        ly = edgeLength(a, dest)
      const jump = { from: old.to, to, at: 900, ly }
      const modern = {
        ...old,
        from: old.to,
        to: id,
        currentGate: true,
        currentHub: !!a.formerHub,
        au: gap(a, 0, i) / KM_AU,
        at: 1000,
      }
      assert.equal(travelKind(modern), 1)
      assert.equal(travelEpoch(modern), false)
      const rows = entries({ legs: [jump, old] })
      assert.equal(rows.length, 2)
      const trip = measureJourney(rows)
      assert.ok(trip && Math.abs(trip.gateKm - linkAxis(id, i, 'feeder').km) < 0.04)
      assert.equal(trip.au, old.au)
      assert.equal(trip.start.old, ref === older)
      assert.ok(trip.rows[0].end.old)
      assert.equal(homeward(trip, dest.id, gateWay(dest.id, id)).item, id)
      // The numeric grid key survives relocation. Row continuity does not.
      const history = entries({ legs: [modern, old] })
      assert.equal(history.length, 2)
      assert.equal(measureJourney(history), null)
      assert.ok(
        measureJourney(entries({ legs: [{ ...modern, from: id, to: old.to, at: 1300 }, modern] })),
      )
      stat.epochs++
    }
    assert.equal(travelKind({ from: id, to: portAt(id, i) }), 1)
    for (let j = 0; j < a.ways.length; j++) {
      if (j === i) continue
      const k = Math.min(i, j),
        l = Math.max(i, j)
      const address = (x, y, h, t) => 2 ** 25 + (x * 64 + y) * 8192 + h * 1024 + t
      const undated = { ...a }
      delete undated.formerHub
      delete undated.feederSurvey
      const recent = { ...b }
      delete recent.formerHub
      for (let h = 0; h < 8; h++) {
        const tick = ((i * 17 + j * 11 + h * 31) % 32) + 1
        for (const [s, chart, code] of [
          [undated, galaxy, address(l, k, h, tick)],
          [older.stars[id], older, address(k, l, h, tick)],
          ...(!k && a.formerHub ? [[recent, prev, address(63, l, h, tick)]] : []),
        ]) {
          const control = deepRoute(s, address(k, l, h, tick), chart)
          const fresh = deepRoute(a, code, galaxy)
          assert.equal(!!fresh, !!control)
          if (!control) continue
          assert.equal(control.u, fresh.u)
          assert.deepEqual(control.point, fresh.point)
          assert.equal(fresh.feeder, chart !== galaxy)
          assert.equal(fresh.historic, chart === older && !k && !!a.formerHub)
          stat.addresses++
        }
      }
    }
  }
  assert.equal(deepRoute(a, 2 ** 25 + 64 * 8192, galaxy), undefined)
}
assert.equal(stat.systems, 484)
assert.equal(stat.moved, 623)
assert.equal(stat.passing, 300)
console.log('PASS all local reassignments, dated optics, itinerary and old/new flight chords', {
  ...stat,
  gateMin,
  closest,
  pair,
})
