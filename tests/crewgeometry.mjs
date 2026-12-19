// Independent checks in the catalogue's raw km coordinates. A public
// rendezvous, a local range reading and an orbital projection are different.
import assert from 'node:assert/strict'
import { stars, portList } from '../web/galaxy.js'
import { leg, separation, KM_AU } from '../web/astrometry.js'
import { observer, sideView } from '../web/orbitalframe.js'
import { crewReports, crewReport } from '../web/crewplot.js'
import { atDistance, crewPosition, interpolated, crewProjection } from '../web/chartships.js'
import { viewKind } from '../web/watchframe.js'
const sector = { id: 0, orbit: 0 }
const s = {
  id: 'self',
  me: { id: 'self', x: 1, y: 2, z: 3 },
  self: { action: 'idle' },
  scene: { frame: 300, sector },
  fleetFrame: 300,
  entities: [],
}
const member = { name: 'peer', id: 'p', sector: 0, orbit: 34 }
const raw = (a, i) => [a.ways[i][0], a.ways[i][1], a.ways[i][6]]
const space = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
const equal = (x, y) => assert.ok(Math.abs(x - y) < 0.0001, `${x} != ${y}`)
const row = (m = member) => crewPosition(s, crewReport(s, m))
let pairs = 0,
  samples = 0,
  dots = 0
const view = observer(-0.28, 0.88)
for (const a of stars) {
  member.sector = sector.id = a.id
  const ports = portList(a.id)
  for (const to of a.gates) {
    const q = raw(a, to)
    member.orbit = to
    const nearest = Math.min(...ports.map((p) => space(raw(a, p), q)))
    for (const from of ports) {
      sector.orbit = from
      const p = raw(a, from)
      const km = space(p, q)
      const fix = row()
      assert.ok(fix.duo && !fix.actual && !fix.flow)
      assert.equal(fix.from, from)
      assert.equal(fix.to, to)
      assert.equal(viewKind(fix, 'auto'), 'leg')
      equal(km, fix.km)
      equal(km, atDistance(fix, from))
      equal(nearest, space(raw(a, fix.supply.way), q))
      assert.equal(fix.range.value, separation(km / KM_AU))
      const f = crewProjection(fix, view)
      equal(Math.hypot(f.flat, f.depth), km)
      const side = crewProjection(fix, sideView(p, q))
      equal(side.flat, km)
      equal(side.depth, 0)
      if (nearest < km - 1) dots++
      const hull = pairs++ % 8
      const frames = Math.round((leg(a.id, from, to, hull).time - 2.6) * 5)
      const at = (elapsed) =>
        row({ ...member, moving: true, orbit: -1, leg: { from, to, frames, elapsed, class: hull } })
      let last = at(0)
      assert.equal(interpolated(fix, last, 0.5), fix)
      for (const n of [0.25, 0.5, 0.75, 1]) {
        const curr = at(Math.round(frames * n))
        const middle = interpolated(curr, last, 0.5)
        for (const ship of [middle, curr]) {
          assert.ok(ship.flow && ship.source === 'estimate' && !ship.actual)
          assert.ok(ship.progress >= last.progress && ship.progress <= curr.progress)
          equal(atDistance(ship, from), km * ship.progress)
          equal(atDistance(ship, from) + atDistance(ship, to), km)
          equal(ship.left, ship.scheduled)
          samples++
        }
        last = curr
      }
      assert.equal(last.waiting, true)
    }
  }
}
assert.equal(pairs, 42990)
assert.ok(dots > 0)
sector.id = member.sector = sector.orbit = member.orbit = 0
assert.ok(row().waiting)
assert.ok(!row().duo)
for (const m of [
  { id: s.id },
  { moving: true },
  { orbit: 33832974 },
  { orbit: -1 },
  { orbit: 0.5 },
  { sector: 9999 },
])
  assert.equal(crewReport(s, { ...member, ...m }), null)
s.scene.frame += 17
assert.equal(crewReport(s, member), null)
s.scene.frame = s.fleetFrame - 1
assert.equal(crewReport(s, member), null)
const ship = {
  id: 'p',
  kind: 'player',
  x: 4,
  y: 2,
  z: 7,
  class: 6,
  face: [9000, 3000],
  livery: 2,
  fit: 3,
}
s.entities = [s.me, ship]
s.fleet = { members: [member] }
assert.deepEqual(crewReports(s), [])
s.fleet.code = 'only-this-fleet'
const [local] = crewReports(s)
assert.equal(local.range.value, '5.0 km')
assert.equal(local.source, 'local')
assert.equal(local.hull, 6)
assert.equal(local.livery, 2)
assert.equal(local.fit, 3)
equal(local.bow[0], Math.sqrt(0.75))
equal(local.bow[1], 0)
equal(local.bow[2], 0.5)
ship.action = 'cross'
assert.deepEqual(crewReports(s), [])
console.log(
  'PASS',
  pairs,
  'station/gate pairs,',
  dots,
  'non-nearest ports,',
  samples,
  'moving fixes. Side projection, expiry, local three-axis fix and privacy',
)
