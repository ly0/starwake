import assert from 'node:assert/strict'
import { arrivalPoint } from '../web/clearray.js'
import { arrivalArchive, recordedField, landingNote } from '../web/landings.js'
import { arrivalSurvey, transmitted } from '../web/arrivalview.js'
import { finalApproach } from '../web/approachplan.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const plan = finalApproach(403, 19, 'u00000000000005e4', catalog)
const sky = arrivalSurvey(plan, 0)
const mark = (km, key = 'w33') => {
  const q = sky.read(key, km)
  return {
    key,
    code: q.code,
    screen: q.screen,
    keep: q.row.keep,
    clearance: q.edge?.clearance,
    stage: 'rim',
  }
}
const snapshot = (p) => ({ x: transmitted(p.x), y: transmitted(p.y) })
const hub = snapshot(plan.hub)
const trip = { id: 403, to: 19, from: 0, key: 'original', rangeKm: 12 }
const a = arrivalArchive()
const spool = { action: 'spool', orbitKm: 12 },
  cross = { ...spool, action: 'cross' }
const begin = (m = mark(12)) => a.set(plan, 0, 12, m)
const at = (n) => snapshot(arrivalPoint(plan, n))
const finish = (t = trip, p = at(12)) => a.land(t, p, hub)

begin()
assert.equal(finish(), null)
begin()
a.observe(spool)
a.cancel()
assert.equal(finish(), null)
begin()
a.observe(spool)
a.observe({ action: 'idle' })
assert.equal(finish(), null)
begin()
a.observe({ ...spool, orbitKm: 11 })
a.observe(cross)
assert.equal(finish(), null)
for (const fields of [{ from: 1 }, { id: 405 }, { to: 33 }, { rangeKm: 11 }, { rangeKm: null }]) {
  begin()
  a.observe(cross)
  assert.equal(finish({ ...trip, ...fields }), null)
  assert.equal(finish(), null)
}
const now = Date.now
try {
  begin()
  Date.now = () => now() + 10000
  a.observe(cross)
  assert.equal(finish(), null)
} finally {
  Date.now = now
}
begin()
a.observe(spool)
assert.equal(finish(trip, { x: 1 }), null)
assert.equal(a.get(trip.key), undefined)

// A delayed first scene is not the exit. Require exact owner, course,
// grid, range, lane, commit tick and endpoint identity for new reports.
const endpoint=arrivalPoint(plan,12)
const marker={...hub,id:'port-19'}
const fix={system:403,from:0,to:19,lane:0,km:12,hub:marker.id,frame:511,
 point:[endpoint.x,endpoint.y,endpoint.z??0].map(x=>Math.round(x*1e6))}
const live={x:endpoint.x+0.08,y:endpoint.y-0.06}
for(const problem of [
 {system:402},{from:7},{to:19.5},{km:11},{lane:1},{hub:'old-port'},
 {frame:528},{frame:527},{frame:510},{frame:NaN},{point:[1,2]},{point:[1,2,null]},
 {point:[NaN,0,0]},{point:[0,.1,0]},{point:[2**53,0,0]}, {point:{}},
]){
 begin()
 a.observe(cross)
 assert.equal(a.land(trip,live,marker,{...fix,...problem},527),null)
 assert.equal(a.land(trip,live,marker,fix,527),null)
}
begin()
a.observe(cross)
assert(a.land(trip,live,marker,fix,527)?.match)
const receipt=a.get(trip.key)
assert.ok(receipt.error<1e-6)
assert.equal(Math.round(receipt.shift*1000),100)
assert.match(landingNote(receipt,'w33'),/退出点实测/)
assert.match(landingNote(receipt,'w33'),/100 m/)
assert.deepEqual(receipt.observed,{...receipt.observed,code:'hidden',screen:'b19'})
// Prove that a true server-side correction is still recorded.
begin()
a.observe(cross)
const moved={...fix,point:[fix.point[0],fix.point[1],30000]}
assert(a.land({...trip,key:'corrected'},live,marker,moved,512))
assert.equal(Math.round(a.get('corrected').error*1000),30)

const p = at(12),
  m = mark(12)
begin(m)
m.code = 'clear'
a.observe({ action: 'idle' })
a.observe(spool)
a.observe(cross)
assert.equal(finish(trip, p).match, true)
const first = a.get(trip.key)
assert.equal(first.error, 0)
assert.equal(first.observed.code, 'hidden')
assert.equal(first.observed.screen, 'b19')
assert.match(landingNote(first, 'w33'), /遮挡 · −100 m/)
p.x = 150
const f = recordedField(first)
assert.deepEqual([f.id, f.way], [403, 19])
assert(Math.abs(f.travel - 12) < 0.01 && Math.abs(f.dx - 10.35) < 1e-6)
assert.equal(f.eye.byKey.get('w33').shadow.disc.key, 'b19')
begin()
a.observe(cross)
assert.equal(finish({ ...trip, key: 'other' }, at(11)).match, false)
const off = a.get('other')
assert.equal(off.observed.code, 'clear')
assert(Math.abs(off.error - 1) < 0.015)
assert.match(landingNote(off, 'w33'), /通畅 · \+240 m/)
assert.equal(a.get(trip.key), first)
for (const [i, row] of sky.targets.entries()) {
  const key = 'body' + i
  begin(mark(12, row.key))
  a.observe(spool)
  assert.equal(finish({ ...trip, key }).match, true)
  assert.equal(a.get(key).observed.name, row.q.name)
}
for (let i = 0; i < 120; i++) {
  begin()
  a.observe(spool)
  assert.equal(finish({ ...trip, key: i }).match, true)
}
assert.equal(a.get(trip.key), undefined)
assert.equal(a.get(0).observed.code, 'hidden')
console.log(
  'PASS launch acknowledgement, cancellations, stale trips, measured offset, disagreement, independent records, all targets and eviction',
)
