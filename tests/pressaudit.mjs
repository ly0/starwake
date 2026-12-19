import { strict as assert } from 'node:assert'
import { starter, pack, unpack } from '../web/fitdata.js'
import { ingredients, decide, clearPress, samePressRequest } from '../web/pressdata.js'
import { herePort } from '../web/galaxy.js'
import { trial } from '../web/partsdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const ships = catalog.hulls.map((_, h) => pack(starter({ catalog }, h)))
const s = {
  catalog,
  id: 'tester',
  scene: { sector: { id: 0, orbit: 0 } },
  self: { cargo: 0, docked: true, credits: 1000000, capacity: 120, level: 1, class: 0 },
  brief: { career: { equipment: { order: 1, ships }, ranks: catalog.skills.map(() => 5) } },
  features: { equipment: true, skillbooks: true, equipmentMarket: true, industryPrints: true },
}
const port = herePort(s)
const facade = (blueprints = [], jobs = [], offers = []) => {
  s.press = { port, docked: true, ledger: { ref: 1, blueprints, jobs }, offers }
}
const sheet = (id, item, runs = 0, me = 0, te = 0) => ({ port, id, item, runs, me, te })
let designs = 0,
  rounding = 0,
  attempts = 0,
  compatible = 0,
  conditions = 0
for (const [id, r] of catalog.pressPlans.entries()) {
  if (!r) continue
  designs++
  const v = clearPress(id)
  facade()
  const start = decide(s, v)
  const expected = { original: 'buy', adaptation: 'adapt', invention: 'invent', loyalty: 'redeem' }[r.source]
  assert.equal(start.mode, expected)
  assert.ok(start.sheet == null)
  if (r.base) {
    const original = sheet(9, r.base)
    const research = sheet(10, r.base, 7, 10, 20)
    const cheap = sheet(11, r.base, 2)
    const locked = sheet(12, r.base, 1)
    const remote = { ...sheet(13, r.base, 1), port: 4 }
    const escrow = { ...sheet(14, r.base, 1), offer: 123 }
    facade(
      [original, research, locked, remote, escrow, cheap],
      [{ id: 63, item: r.base, mode: 'make', plate: locked.id }],
    )
    if (r.source !== 'loyalty') {
      const auto = decide(s, v)
      assert.deepEqual(
        auto.sources.map((b) => b.id),
        [11, 10],
      )
      assert.equal(auto.request.plate, 11)
      assert.equal(decide(s, { ...v, inputChoice: 10 }).request.plate, 10)
      assert.equal(decide(s, { ...v, inputChoice: 12 }).request.plate, undefined)
    }
  }
  const runs = r.runs || 0
  const me = r.source === 'original' ? 10 : r.source === 'invention' ? 2 : 0
  const te = 2 * me
  const b = sheet(22, id, runs, me, te)
  facade([b])
  const make = decide(s, { ...v, batch: 75 })
  assert.equal(make.request.count, runs || 25)
  assert.equal(make.mode, 'make')
  assert.equal(make.request.plate, b.id)
  assert.equal(decide(s, { ...v, newSheet: true }).mode, expected)
  assert.ok(samePressRequest(make.request, { ...make.request, purchase: false }))
  for (const [k, x] of Object.entries({
    item: 0,
    action: 'copy',
    plate: 17,
    count: 0,
    offer: 1,
    job: 2,
    price: 3,
    cargo: false,
    purchase: true,
    stabilize: true,
  })) {
    assert.ok(!samePressRequest(make.request, { ...make.request, [k]: x }))
  }
  for (let n = 1; n <= (runs || 25); n++) {
    for (let d = 0; d <= me; d++) {
      const rows = ingredients(s, id, n, d)
      assert.equal(rows.length, r.lines.length + Number(!!r.base))
      for (const input of rows) {
        const raw = r.lines.find(([k]) => k === input.item)?.[1] || 1
        assert.equal(input.full, n * raw)
        assert.equal(input.need, Math.max(n, input.full - Math.floor((input.full * d) / 100)))
        assert.ok(input.need >= n)
        rounding++
      }
    }
  }
  facade([b], [{ id: 81, item: id, mode: 'make', plate: b.id }])
  assert.equal(decide(s, v).request.job, 81)
  facade([{ ...b, offer: 92 }])
  assert.equal(decide(s, v).request.action, 'cancel')
  facade([{ ...b, port: -1 }])
  assert.equal(decide(s, v).request.action, 'store')
  facade([], [], [{ ...b, offer: 92, ask: 100 }])
  assert.equal(decide(s, { ...v, contract: 92 }).request.action, 'acquire')
  for (let h = 0; h < ships.length; h++) {
    s.self.class = h
    s.brief.career.active = h
    const view = trial(s, id)
    attempts++
    if (!view.plan) {
      assert.ok(view.reason)
      continue
    }
    assert.equal(view.plan.slots[view.idx], id)
    assert.deepEqual(unpack(s, view.code), view.plan)
    if (!view.after.issues.length) compatible++
    for (const set of [view.before, view.after]) {
      for (const x of [
        set.drive.mass,
        set.drive.hotMass,
        set.drive.peak,
        set.align,
        set.cpu,
        set.usedCPU,
        set.pg,
        set.usedPG,
        set.calibration,
        set.hold,
      ]) {
        assert.ok(Number.isFinite(x), id + ' / ' + h)
        conditions++
      }
    }
  }
}
assert.equal(designs, 120)
assert.equal(attempts, 120 * catalog.hulls.length)
assert.ok(compatible > 0)
console.log(
  'PASS candidate copies, full research levels, same quantities, fitting resources, all original hulls',
  { designs, rounding, attempts, compatible, conditions },
)
