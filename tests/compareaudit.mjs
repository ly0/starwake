// Include every original item, all hull sizes, both full and entry
// training. The catalogue, preview and current rack stay immutable.
import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { starter, pack, labelOf, unpack } from '../web/fitdata.js'
import { newBench, measurements, sheets, addBench, removeBench, compareValues } from '../web/compareparts.js'
import { warehouse, relation, trial } from '../web/partsdata.js'
import { compareBody } from '../web/compareview.js'
const ships = catalog.frames.map((_, h) => pack(starter({ catalog }, h)))
function pilot(h, trained) {
  const career = {
    active: h,
    ranks: catalog.skills.map(() => trained),
    equipment: { ships: ships.slice(), order: 1 },
  }
  return {
    id: 'audit',
    catalog,
    self: { class: h, credits: 20000, docked: true, level: 1, capacity: 120 },
    brief: { career },
    scene: { sector: { id: 0 } },
    features: { equipment: true, skillbooks: true, equipmentMarket: true },
  }
}
let count = 0,
  compatible = 0,
  blocked = 0
const ranks = Array(6).fill(0)
for (const [h] of catalog.hulls.entries())
  for (const level of [0, 5]) {
    const s = pilot(h, level)
    const box = warehouse(s, {})
    const before = JSON.stringify(s.brief)
    for (let i = 1; i < catalog.hardware.length; i++) {
      const g = catalog.hardware[i]
      const b = newBench(s, i)
      const group = measurements(s, b, box)
      const selected = group.selected
      const st = selected.stats
      assert.ok(b.ids.includes(i))
      assert.equal(b.ids.length, new Set(b.ids).size)
      assert.ok(group.rows.every((r) => r.g.position === b.group))
      assert.equal(group.base.id, i)
      assert.equal(selected.ready, (g.requires?.[1] || 0) <= level)
      assert.equal(st.dealer, g.corp ? null : st.dealer)
      if (selected.fit.plan) {
        compatible++
        const check = trial(s, i)
        const k = group.seat.slot
        assert.ok(labelOf(k))
        assert.equal(check.code, selected.fit.code)
        assert.equal(selected.fit.idx, k)
        assert.equal(unpack(s, selected.fit.code).slots[k], i)
        assert.equal(st.mass, check.after.drive.mass / 1000)
        assert.ok(Math.abs(st.freePG - (check.after.pg - check.after.usedPG)) < 0.0001)
        assert.ok(Math.abs(st.freeCPU - (check.after.cpu - check.after.usedCPU)) < 0.0001)
        assert.equal(st.hull, check.after.hull)
        assert.equal(st.armor, check.after.armor)
        assert.equal(st.frame, check.after.frame)
        assert.equal(st.armor+st.frame,st.hull)
        assert.ok(st.frame>0 && st.armor>0)
        assert.equal(st.ehp,check.after.ehp)
        assert.equal(st.hold, check.after.hold)
        assert.equal(st.shield, check.after.shield)
        assert.equal(st.signature, check.after.receiver.signature)
        assert.equal(!selected.problem, check.after.issues.length === 0)
        for (const k of [
          'mass',
          'cruise',
          'align',
          'orbit',
          'coast',
          'freeCPU',
          'freePG',
          'ehp',
          'room',
          'hold',
          'range',
          'resolve',
          'signature',
        ])
          assert.ok(Number.isFinite(st[k]), [i, h, k, st[k]].join('/'))
        if (level === 5 && i >= 77) {
          const f=catalog.frames[h]
          const unsupported=g.mount&&f[g.mount+'s']===0
          if(!unsupported && st.freePG>=0 && st.freeCPU>=0)assert.equal(selected.problem,'',h+' / '+i)
          else assert.ok(selected.problem,h+' / '+i)
        }
      } else {
        blocked++
        assert.ok(selected.problem)
        assert.equal(st.mass, undefined)
      }
      for (const k of ['cpu', 'pg', 'books', 'time', 'volume'])
        assert.ok(Number.isFinite(st[k]) && st[k] >= 0)
      assert.ok(group.rows.every((r) => r.fit.idx == null || r.fit.idx === group.seat.slot))
      if (!h && level === 0) ranks[g.requires?.[1] || 0]++
      count++
    }
    assert.equal(JSON.stringify(s.brief), before)
  }
assert.equal(count, catalog.hulls.length * (catalog.hardware.length - 1) * 2)
assert.ok(ranks.every((n) => n > 0))
const s = pilot(0, 0)
const box = warehouse(s, {})
for (const id of [1, 5, 17, 30, 32, 49, 62, 68, 77, 81, 85, 94, 114, 124]) {
  const b = newBench(s, id),
    raw = b.ids.slice()
  assert.ok(!addBench(s, b, 0))
  assert.ok(!addBench(s, b, 500))
  assert.ok(addBench(s, b, id, true))
  assert.deepEqual(b.ids, raw)
  for (const tab of Object.keys(sheets)) {
    b.tab = tab
    const html = compareBody(s, { bench: b }, box)
    assert.doesNotMatch(html, /undefined|NaN|\bnull\b|Infinity/)
    assert.equal((html.match(/data-part=/g) || []).length, b.ids.length)
    for (const col of sheets[tab].slice(1)) {
      b.by = col
      for (const reverse of [true, false]) {
        b.reverse = reverse
        const data = measurements(s, b, box).shown.map((r) => r.stats[col])
        let empty = false
        for (let k = 0; k < data.length; k++) {
          if (data[k] == null) empty = true
          if (empty) assert.equal(data[k] == null, true)
          if (k) assert.ok(compareValues(data[k - 1], data[k], reverse) <= 0)
        }
      }
    }
  }
  for (const k of raw) removeBench(b, k)
  assert.equal(b.ids.length, 1)
  assert.equal(b.focus, b.base)
  assert.equal(b.focus, b.ids[0])
}
const b = newBench(s, 80)
const model = () => measurements(s, b, warehouse(s, {})).selected
const seconds = catalog.skills[13].seconds
assert.equal(model().stats.time, seconds * 30)
assert.equal(model().stats.books, Math.ceil(catalog.skills[13].price * 1.3))
const c = s.brief.career
c.books = { depots: { 0: { 13: 1 } }, progress: { 13: 12 } }
assert.equal(model().stats.books, 0)
assert.equal(model().stats.time, seconds * 30 - 12)
s.self.docked = false
assert.ok(model().stats.books > 0)
c.books.hold = { 13: 1 }
assert.equal(model().stats.books, 0)
c.ranks[13] = 1
c.books.progress = {}
c.study = [
  { skill: 13, rank: 2 },
  { skill: 13, rank: 3 },
]
assert.equal(model().stats.time, seconds * 16)
assert.equal(model().ready, false)
c.study.push({ skill: 13, rank: 4, end: 2340 }, { skill: 3, rank: 1, end: 2420 })
assert.equal(model().queued.end, 2340)
assert.equal(model().stats.time, 0)
assert.equal(model().stats.state, '已排队')
assert.equal(model().ready, false)
c.ranks[13] = 4
c.study = []
assert.equal(model().ready, true)
const simulated = starter(s)
simulated.slots[17] = 85
const code = pack(simulated)
const card = newBench(s, 77, 8, code)
const prior = measurements(s, card, box)
assert.equal(prior.selected.stats.mass, 1410)
assert.equal(prior.selected.stats.burnMass, 1910)
assert.equal(prior.selected.stats.align, 3)
assert.equal(prior.selected.stats.orbit, 1455)
assert.equal(pack(prior.seat.ship), code)
assert.equal(s.brief.career.equipment.ships[0], ships[0])
assert.equal(relation(s, 81).length, 7)
assert.equal(addBench(s, card, 85), false)
console.log(
  'PASS comparison, physical hull / training / mutable book locations and queue, non-mutating alternate draft',
  { count, compatible, blocked, ranks },
)
