// Every direction of every gate pair, including pilot-dependent approach
// lanes. Changing systems alone must never trigger a crossing animation.
import assert from 'node:assert/strict'
import { stars, gateKey, gateWay, gateType } from '../web/galaxy.js'
import { passageCue, activePassage, echoSeconds } from '../web/passagecue.js'
import { finalApproach } from '../web/approachplan.js'
import { transmitted } from '../web/arrivalview.js'
import { reception } from '../web/fastest.js'
import { leg, KM_LY, KM_UNIT } from '../web/astrometry.js'
import { gateReceipt } from '../web/gatebook.js'
const catalog = { sectors: [{ portClass: 0 }] }
const tiers = [0, 0, 0]
let max = 0,
  count = 0
function check(a, j) {
  const i = a.id,
    pilot = 'u' + (count + 1).toString(16).padStart(16, '0')
  const back = gateWay(j, i),
    way = gateWay(i, j)
  const key = gateKey(j, i)
  const t = 100
  const plan = finalApproach(j, back, pilot, catalog)
  const hub = {
    id: key,
    kind: 'gate',
    rimM: plan.hub.rimM,
    x: transmitted(plan.hub.x),
    y: transmitted(plan.hub.y),
    variant: i + 1,
  }
  const p = plan.point(reception)
  const ship = { id: pilot, x: transmitted(p.x), y: transmitted(p.y), kind: 'player' }
  const prior = { sector: { id: i, orbit: way } }
  const next = {
    sector: { id: j, orbit: back },
    entities: [hub, ship],
    reception: { [pilot]: 174 },
  }
  const q = passageCue(prior, next, pilot, t)
  const tier = gateType(a, stars[j])
  assert.equal(q.tier, tier)
  assert.ok(Math.abs(q.radius - reception - plan.rim) < .008)
  assert.equal(q.exit, way)
  assert.equal(q.gate, key)
  assert.equal(q.entry, back)
  assert.ok(q.ly > 0)
  const pass = gateReceipt(q)
  const xyz = (a, j) => [
    a.x * KM_UNIT + a.ways[j][0],
    a.y * KM_UNIT + a.ways[j][1],
    a.z * KM_UNIT + a.ways[j][6],
  ]
  const pa = xyz(a, way),
    pb = xyz(stars[j], back)
  const other = Math.hypot(...pa.map((v, k) => v - pb[k])) / KM_LY
  assert.ok(Math.abs(other - pass.gap) < 1e-10)
  for (const end of pass.endpoints) {
    const w = stars[end.system].ways
    assert.ok(w[end.way][5])
    assert.equal(leg(end.system, end.anchor, end.way).au, end.au)
    for (let k = 0; k < w.length; k++)
      if (w[k][5]) assert.ok(leg(end.system, end.anchor, k).au >= end.au)
  }
  max = Math.max(max, Math.abs(q.km - reception))
  assert.equal(q.x, ship.x)
  assert.equal(q.y, ship.y)
  const s = { passage: q, scene: next, self: ship, id: pilot }
  assert.equal(activePassage(s, t + 0.11), q)
  assert.equal(activePassage(s, t + echoSeconds + 0.001), null)
  for (const prop of [
    { id: 'other' },
    { saver: true },
    { tactical: true },
    { self: { action: 'cross' } },
    { self: { docked: true } },
    { scene: prior },
  ])
    assert.equal(activePassage({ ...s, ...prop }, t + 0.4), null)
  // Station arrival, login, same-sector correction, unconfirmed switch,
  // wrong receiver, normal warp to the beacon, distant ship.
  for (const before of [null, { sector: { id: i, orbit: 0 } }, next])
    assert.equal(passageCue(before, next, pilot, t), null)
  for (const after of [
    { reception: null },
    { entities: [ship] },
    { sector: { id: j, orbit: 0 } },
    { entities: [ship, { ...hub, variant: j + 1 }] },
    { entities: [hub, { ...ship, ...plan.point(7.8) }] },
    { entities: [hub, { ...ship, x: 50 }] },
  ])
    assert.equal(passageCue(prior, { ...next, ...after }, pilot, t), null)
  assert.ok(leg(j, back, 0).au > 0.5)
  tiers[tier]++
  count++
}
for (const a of stars) for (const j of a.links) check(a, j)
assert.deepEqual(count, 11088)
assert.ok(max < 0.008)
console.log('PASS paired receivers, pilot lanes, quantised separation and suppressed replays', {
  count,
  tiers,
  max,
})
