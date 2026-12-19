import assert from 'node:assert/strict'
import { starter, pack } from '../web/fitdata.js'
import { accounts, redemption, issuerJob, stationPrices, factionItems, homeIssuer } from '../web/loyalty.js'
import { loyaltyDesk } from '../web/loyaltydesk.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const ship = pack(starter({ catalog }))
const stack = () => catalog.hardware.map(() => 0)
const career = {
  active: 0,
  task: {},
  chapter: 0,
  ranks: catalog.skills.map(() => 0),
  equipment: { order: 1, ships: [ship], loyalty: Array(6).fill(0) },
}
const offers = [4, 5, 1, 3, 2, 8].map((agent, i) => ({
  agent,
  event: ['deliver', 'deliver', 'mine', 'kill', 'recover', 'surge'][i],
}))
const s = {
  id: 'captain',
  catalog,
  brief: { career, offers },
  self: { class: 0, docked: true, level: 1, credits: 28500, capacity: 120 },
  scene: { sector: { id: 0 } },
  parts: { item: 81, stock: stack(), sector: 0, time: 1000000, order: 1, asks: stack(), bids: stack() },
  features: { partCompare: true, equipmentMarket: true },
}
assert.deepEqual(
  catalog.workshops.map((_, i) => factionItems(s, i + 1).length),
  [3, 3, 3, 3, 2, 2],
)
assert.equal(factionItems(s).length, 16)
assert.equal(homeIssuer(s), 81)
assert.equal(redemption(s, 77, s.parts), null)
for (const [i, corp] of catalog.workshops.entries()) {
  const o = issuerJob(s, i + 1)
  assert.equal(o.job, offers[o.index])
  assert.equal(o.agent.network, corp.name)
  assert.ok(!o.current)
  career.task = o.job
  assert.ok(issuerJob(s, i + 1).current)
  assert.equal(issuerJob(s, i + 1).agent.network, corp.name)
  career.task = {}
}
let cases = 0
for (const id of factionItems(s)) {
  const g = catalog.hardware[id]
  const [skill, rank] = g.requires
  for (const lp of [0, g.lp - 1, g.lp, g.lp * 4, 1000000000]) {
    career.equipment.loyalty.fill(9999)
    career.equipment.loyalty[g.corp - 1] = lp
    for (const cash of [0, g.cost - 1, g.cost, 3 * g.cost, 1e8]) {
      s.self.credits = cash
      for (const level of [0, rank - 1, rank, 5]) {
        career.ranks.fill(0)
        career.ranks[skill] = level
        for (const delta of [null, -700, 0, 701]) {
          s.parts.bids[id] = delta == null ? 0 : g.cost + delta
          s.parts.asks[id] = delta == null ? 0 : g.cost + delta + 113
          const r = redemption(s, id, s.parts)
          assert.equal(r.balance, lp)
          assert.equal(r.short, Math.max(0, g.lp - lp))
          assert.equal(r.funds, Math.max(0, g.cost - cash))
          assert.equal(r.units, Math.min(Math.floor(cash / g.cost), Math.floor(lp / g.lp)))
          assert.equal(r.trained, level >= rank)
          assert.equal(r.resale, delta == null ? null : delta / g.lp)
          assert.equal(r.value, delta == null ? null : (delta + 113) / g.lp)
          cases++
        }
      }
    }
  }
}
career.ranks.fill(1)
career.equipment.loyalty = [0, 150, 150, 0, 0, 0]
s.self.credits = 21199
assert.equal(homeIssuer(s), 99)
s.parts.bids[81] = 0
s.parts.asks[124] = 0
s.parts.bids[118] = 14001
s.parts.asks[99] = 10000
const start = JSON.stringify([s.brief, s.parts, s.self])
let lists = 0
for (const lpBy of ['name', 'cost', 'points', 'short', 'quote', 'compare']) {
  for (const lpDesc of [true, false])
    for (const lpResale of [true, false]) {
      const v = { lpBy, lpDesc, lpResale }
      const m = accounts(s, v)
      assert.equal(m.rows.length, 16)
      assert.equal(m.visible.length, 16)
      assert.equal(m.members.length, 6)
      if (lpBy === 'quote' || lpBy === 'compare') assert.equal(m.visible.at(-1).id, lpResale ? 81 : 124)
      if (lpBy === 'quote' || lpBy === 'compare')
        assert.equal(m.visible[lpDesc ? 14 : 0].id, lpResale ? 118 : 99)
      assert.deepEqual(
        accounts(s, { ...v, lpReady: true })
          .visible.map((r) => r.id)
          .sort((a, b) => a - b),
        [99, 123],
      )
      assert.ok(accounts(s, { ...v, lpSkilled: true }).visible.every((r) => r.g.requires[1] <= 1))
      assert.equal(accounts(s, { ...v, lpQuoted: true }).visible.length, 15)
      assert.doesNotMatch(loyaltyDesk(s, v), /undefined|NaN|Infinity|\[object Object\]/)
      lists++
    }
}
assert.equal(JSON.stringify([s.brief, s.parts, s.self]), start)
for (const [obj, key, value] of [
  [s.parts, 'order', 0],
  [s.parts, 'sector', 1],
  [s.self, 'docked', false],
  [s.features, 'partCompare', false],
]) {
  const old = obj[key]
  obj[key] = value
  assert.equal(stationPrices(s), null)
  assert.ok(accounts(s, {}).rows.every((r) => r.bid == null && r.ask == null))
  obj[key] = old
}
console.log(
  'PASS per-issuer budgets, contacts, skill thresholds, quote signs, missing bids, expired port and sort directions',
  { cases, lists },
)
