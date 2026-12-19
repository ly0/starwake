import assert from 'node:assert/strict'
import { KM_LY, stars, gateDest, gateWay, portList, portAt } from '../web/galaxy.js'
import { gateSpanLY, location, relativeTo } from '../web/lightyear.js'
import { entries, reviewState, bracket, homeward, measureJourney } from '../web/wayledger.js'
import { runPlane } from '../web/runmap.js'
import { travelBook, passage, jump, trip, moon, lines } from './trips.mjs'
import { route, via } from '../web/graph.js'
const tally = { rounds: 0, poses: 0, links: 0, ports: 0, km: 0, baseline: 0, local: 0 }
const verify = (book, view = {}, full = true) => {
  const state = reviewState(book, view)
  const t = state.trip
  assert.ok(t.length + 1 >= t.direct && t.stellar + 1e-8 >= t.straight)
  assert.equal(t.folds + t.jumps, t.rows.length)
  const direct = Math.hypot(
    ...relativeTo(location(t.start.star.id, t.start.way), location(t.end.star.id, t.end.way)),
  )
  const gates = t.rows.reduce(
    (s, e) => s + (e.jump ? gateSpanLY(e.start.star.id, e.start.way, e.end.star.id) : 0),
    0,
  )
  assert.ok(Math.abs(gates - t.gateKm / KM_LY) < 1e-12)
  tally.km = Math.max(tally.km, Math.abs(direct - t.direct))
  tally.rounds++
  if (full)
    for (const [w, h] of [
      [278, 176],
      [618, 390],
      [1070, 544],
    ])
      for (const side of [true, false]) {
        const c = runPlane(t, w, h, side),
          p = c.points
        assert.ok(c.k > 0 && Number.isFinite(c.k))
        const baseline = t.jumps ? t.straight * KM_LY : t.direct
        const projected = Math.hypot(p[0].x - p.at(-1).x, p[0].y - p.at(-1).y)
        assert.equal(c.loop, baseline === 0)
        tally.baseline = Math.max(tally.baseline, Math.abs(projected - baseline * c.k))
        for (const pt of p) {
          assert.ok(pt.x >= 18 && pt.x <= w - 18 && pt.y >= 20 && pt.y <= h - 24)
          tally.poses++
        }
      }
  return state
}
for (const a of stars)
  for (const g of a.gates) {
    const b = gateDest(a, g)
    const j = jump(a.id, b)
    for (const port of portList(a.id)) {
      const m = verify(travelBook([passage(a.id, port, g), j]), {}, port === 0)
      assert.equal(m.trip.jumps, 1)
      assert.equal(m.trip.folds, 1)
      assert.equal(m.trip.start.way, port)
      const plan = homeward(m.trip, b, gateWay(b, a.id))
      assert.equal(plan.arrival, port)
      assert.deepEqual(plan.retrace, [])
      tally.ports++
    }
    tally.links++
  }
for (const a of stars) {
  const p = route(a.id, (a.id * 3473 + 101) % stars.length)
  const rows = lines(a.id, 0, p.slice(0, 9))
  if (!rows.length) continue
  const { trip: t } = verify(travelBook(rows))
  const back = homeward(t, t.end.star.id, t.end.way)
  assert.deepEqual(
    via(t.end.star.id, [...back.retrace, back.item]),
    t.systems.slice(0, -1).reverse(),
  )
  const near = [0, ...a.gates, 0].slice(0, 17)
  const segments = near.slice(1).map((n, i) => passage(a.id, near[i], n))
  const v = verify(travelBook(segments))
  assert.equal(v.trip.jumps, 0)
  tally.local++
}
assert.equal(tally.ports, 42990)
assert.equal(tally.links, 11088)
assert.ok(tally.km < 0.01)
assert.ok(tally.baseline < 1e-5)
const old = travelBook([...trip, ...moon])
const r = verify(old)
assert.equal(r.trip.rows.length, moon.length)
assert.equal(measureJourney(r.rows), null)
assert.equal(measureJourney([]), null)
const take = (idx, op, m = r) => verify(old, bracket(m, m.rows[idx].key, op))
const sub = take(5, 'start')
assert.equal(sub.trip.rows.length, 3)
const subset = take(5, 'end', sub)
assert.equal(subset.trip.rows.length, 1)
const broken = take(10, 'end', subset)
assert.equal(broken.trip.rows.length, 3)
assert.ok(!homeward(subset.trip, 0, 0).arrival)
assert.ok(homeward(subset.trip, 0, 0).reason)
assert.equal(bracket(r, 'missing', 'start'), null)
assert.equal(reviewState({ legs: [] }), null)
const tail = verify(travelBook([...trip, ...moon, ...moon, ...moon]), {
  reviewStart: sub.rows[0].key,
})
assert.ok(tail.moved)
assert.equal(tail.trip.start.star.id, 0)
const corrupt = [...trip]
corrupt[3] = { ...corrupt[3], ly: 1 }
assert.equal(entries(travelBook(corrupt)).length, 7)
assert.equal(verify(travelBook(corrupt)).trip.rows.length, 4)
const privatePoint = 2 ** 25 + 34 * 8192
const privateLog = travelBook([passage(0, privatePoint, 34), jump(0, 16)])
const secret = verify(privateLog)
assert.ok(homeward(secret.trip, 16, 28).reason.includes('深空'))
const loop = verify(travelBook([...trip, ...lines(240, 30, [208, 32, 64, 0]), passage(0, 33, 0)]))
assert.equal(loop.trip.direct, 0)
assert.equal(loop.trip.au.toFixed(2), '230.15')
console.log(
  'PASS trip timing, disjoint records, stale endpoints, reversals, projection, private sites',
  tally,
)
