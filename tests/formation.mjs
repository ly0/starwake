import assert from 'node:assert/strict'
import { formationLeg, formationRange } from '../web/formation.js'
import { edgeLength, stars, gateWay, portList } from '../web/galaxy.js'
import { leg, separation } from '../web/astrometry.js'
const s = { scene: { sector: { id: 0 }, frame: 0 }, self: { action: 'idle' }, fleetFrame: 0 }
const remote = (sector, orbit = 0) => formationRange(s, { sector, orbit })
assert.equal(remote(0, 18).value, '179,311 km')
assert.equal(remote(0, 34).value, '11.55 AU')
assert.equal(remote(16).value, '0.8939 光年')
assert.equal(remote(0, -1).value, '位置未公开')
assert.equal(remote(-1).value, '—')
assert.equal(formationLeg(s, { moving: true }), null)
const counts = [0, 0, 0]
let gates = 0,
  pairs = 0,
  readings = 0
for (const a of stars) {
  s.scene.sector.id = a.id
  for (const id of a.links) {
    const b = stars[id],
      tier = a.region !== b.region ? 2 : a.group !== b.group ? 1 : 0
    const target = gateWay(a.id, b.id)
    counts[tier]++
    gates++
    assert.equal(remote(b.id).label, ['同星座', '跨星座', '跨星域'][tier] + ' · 主星直距')
    assert.equal(remote(b.id).value, edgeLength(a, b).toFixed(4) + ' 光年')
    for (const from of portList(a.id)) {
      s.scene.sector.orbit = from
      const hull = pairs % 8,
        path = leg(a.id, from, target, hull)
      const frames = Math.round(5 * (path.time - 2.6))
      const member = {
        sector: a.id,
        moving: true,
        orbit: -1,
        leg: { from, to: target, class: hull, frames, elapsed: 0 },
      }
      assert.equal(remote(a.id, target).value, separation(path.au))
      let prior = Infinity
      for (const k of [
        0,
        1,
        2,
        Math.round(0.25 * frames),
        Math.round(0.5 * frames),
        frames - 2,
        frames - 1,
        frames,
      ]) {
        s.fleetFrame = frames * 2
        s.scene.frame = s.fleetFrame + Math.min(k, 2)
        member.leg.elapsed = Math.max(0, k - 2)
        const r = formationLeg(s, member)
        assert.equal(r.at, k)
        assert.equal(r.waiting, k === frames)
        assert.ok(r.left >= 0 && r.left <= prior + 1e-12)
        assert.ok(Math.abs(r.left / path.au + r.fraction - 1) < 1e-9)
        prior = r.left
        readings++
      }
      s.scene.frame = s.fleetFrame + 30
      member.leg.elapsed = 0
      assert.ok(formationLeg(s, member).waiting)
      pairs++
    }
  }
}
assert.equal(gates, 11088)
assert.equal(pairs, 42990)
console.log(
  'PASS all public port-gate legs, silent private destinations, stale samples, grouping and units',
  { pairs, readings, counts },
)
