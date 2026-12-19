import { strict as assert } from 'node:assert'
import { productionTrace, remaining, readyRecipe, ingredients, batchRoom } from '../web/oreplan.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

// Independent five-step clock. The client predictor may jump over intervals,
// this oracle cannot. An energy shortage can delay the first cycle or turn
// off high power. A short tail can never pay the high rate.
function simulate({ base, peak, recharge, carry, wait, high }, quantity, energy) {
  let ticks = 0,
    spent = 0,
    count = 0,
    fallback = 0,
    accelerated = 0
  const lines = []
  while (count < quantity) {
    ticks++
    carry += recharge
    while (carry >= 5) {
      energy = Math.min(100, energy + 1)
      carry -= 5
    }
    if (--wait > 0 || energy < 3) continue
    let cost = 3,
      taken = Math.min(base, quantity - count)
    if (high && quantity - count > base) {
      if (energy >= 12) {
        cost = 12
        taken = Math.min(peak, quantity - count)
        accelerated++
      } else {
        high = false
        fallback = lines.length + 1
      }
    }
    spent += cost
    energy -= cost
    count += taken
    lines.push({ cost, taken, energy, ticks, count })
    wait = 5
  }
  return { ticks, spent, count, energy, fallback, accelerated, lines }
}
let seed = 0x52038141
const pick = (n) => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return Math.floor((seed * n) / 4294967296)
}
let cuts = 0,
  fell = 0
for (let i = 0; i < 12000; i++) {
  const base = 1 + pick(47),
    peak = base + Math.max(1, base >> 1)
  const profile = { base, peak, recharge: 1 + pick(18), carry: pick(5), wait: pick(11), high: !!pick(2) }
  const energy = pick(101)
  const n = i % 7 === 0 ? base : pick(371)
  const trace = productionTrace(profile, n, energy)
  assert.deepEqual(trace, simulate(profile, n, energy))
  cuts += trace.lines.length
  fell += trace.fallback ? 1 : 0
}
assert.equal(productionTrace({ base: 0, peak: 2 }, 10, 50), null)
assert.equal(productionTrace({ base: 1, peak: 2 }, NaN, 50), null)
assert.deepEqual(remaining(30, 21, 24, 4), { need: 9, reachable: 4, short: false })
assert.deepEqual(remaining(30, 21, 4, 12), { need: 9, reachable: 4, short: true })
assert.deepEqual(remaining(0, 21, 12, 20), { need: 12, reachable: 12, short: false })
assert.deepEqual(remaining(25, 31, 12, 13), { need: 0, reachable: 0, short: false })
assert.ok(readyRecipe(catalog, 0, 25))
for (const bad of [0, 26, -1, 3.14, NaN]) assert.ok(!readyRecipe(catalog, 0, bad))
for (const bad of [-1, 0.5, NaN, catalog.recipes.length]) assert.ok(!readyRecipe(catalog, bad, 1))
assert.deepEqual(
  ingredients(catalog.recipes[0], 3, () => 8),
  [{ item: 0, goal: 60, held: 8, missing: 52 }],
)
console.log('PASS 12000 independent five-step forecasts, holds, deposits, absolute goals, recipes', {
  cuts,
  fell,
})

let capacities = 0
for (const r of catalog.recipes) {
  for (let k = 0; k < 250; k++) {
    const goods = catalog.goods.map(() => pick(75))
    const available = (i) => goods[i]
    const room = pick(170)
    let expect = 0
    for (let n = 1; n <= 25; n++) {
      const demand = ingredients(r, n, available).reduce((sum, p) => sum + p.missing, 0)
      if (demand <= room) expect = n
    }
    assert.equal(batchRoom(r, room, available), expect)
    capacities++
  }
}
console.log('PASS full input capacity with independent 25-batch enumeration', capacities)
