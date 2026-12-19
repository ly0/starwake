// Equipment industry shares the station's goods IDs. A plan is indexed by
// the physical item it produces. The seven reserved items keep their old
// sources (four starter parts, three special-purpose workshop recipes).
import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const file = new URL('../internal/sim/catalog.json', import.meta.url)
const raw = readFileSync(file, 'utf8')
const { hardware, goods } = JSON.parse(raw)
// Structural, electronics, propulsion and field tools use different inputs.
// The lists are per unit at ME 0 in the order shown below. Row zero is empty.
//                              sand, titanium, ice, salvage, glass, alloy, coolant, chip, iridium
const rows = [
  null,
  [10, 4],
  [6, 4, 2, 0, 1, 1],
  [9, 4, 4, 0, 1],
  [10, 5, 5, 0, 2],
  [13, 7, 0, 0, 0, 1],
  [9, 4, 1, 0, 2, 0, 0, 1],
  [10, 3, 1, 0, 2, 0, 1],
  [6, 4, 1, 0, 1, 0, 0, 1],
  [12, 5, 3, 0, 1, 0, 1],
  [5, 4, 4, 1, 1, 1, 1],
  [7, 6, 2, 0, 1, 1, 0, 1],
  [8, 3, 5, 0, 2, 0, 1, 1],
  [4, 4, 1, 0, 1, 0, 1, 1],
  null,
  null,
  null,
  [10, 3, 2],
  [8, 6, 0, 0, 0, 1],
  [8, 5, 6, 0, 2, 1, 1],
  [12, 4, 3],
  null,
  [8, 4, 3, 0, 3],
  [3, 4, 2, 0, 1, 0, 0, 1],
  [7, 3, 2, 0, 2],
  [8, 7, 1, 2, 1, 0, 0, 1],
  [7, 3, 4, 0, 2, 0, 1],
  null,
  [8, 5, 2, 0, 1],
  [8, 3, 1],
  [7, 2, 1, 0, 2],
  [7, 7, 2, 0, 1, 1, 1, 0, 1],
  null,
  null,
  [6, 2, 4, 0, 1],
  [9, 4, 1, 1, 1],
  [7, 2, 1],
  [6, 3, 1],
  [8, 4, 2],
  [6, 2, 0, 0, 1],
  [7, 2, 3, 0, 2],
  [9, 5, 0, 0, 0, 1],
  [11, 5, 5, 0, 1, 0, 1],
  [7, 3, 1, 0, 1],
  [8, 7, 3, 0, 1, 0, 1, 1],
  [9, 2, 0, 0, 2],
  [7, 3, 1, 0, 1],
]
const rigs = [
  [4, 1, 2, 2],
  [4, 2, 0, 2],
  [3, 1, 2, 2, 1],
  [6, 2, 0, 3],
  [4, 1, 0, 2],
  [3, 1, 2, 2],
  [5, 2, 1, 2, 1],
  [3, 1, 1, 2],
  [6, 3, 1, 3, 1],
  [4, 3, 1, 4, 1, 0, 1],
]
// Eight base series have two re-engineered variants, an advanced model
// and two agency licenses. All non-base designs require a physical base.
const common = [
  [10, 2, 1],
  [10, 5, 0, 0, 0, 1],
  [11, 4, 4, 0, 2],
  [8, 2, 1, 0, 2],
  [9, 5, 1, 0, 1],
  [9, 4, 1],
  [8, 3, 2],
  [7, 2, 1, 0, 1],
]
const extra = [
  [
    [4, 1],
    [2, 1, 1],
    [6, 1, 1, 0, 1, 0, 1],
    [7, 2, 2, 0, 2, 0, 1],
  ],
  [
    [4, 2],
    [4, 3],
    [6, 3, 0, 0, 1, 1, 0, 0, 1],
    [9, 4, 1, 0, 1, 2],
  ],
  [
    [3, 1],
    [4, 1, 1],
    [5, 2, 3, 0, 1, 0, 1],
    [9, 2, 3, 0, 2, 0, 1],
  ],
  [
    [2, 1],
    [4, 1, 1],
    [8, 2, 1, 0, 3, 0, 1],
    [9, 2, 1, 0, 2, 0, 0, 1],
  ],
  [
    [4, 1],
    [6, 1, 1],
    [5, 3, 2, 0, 1, 1, 0, 0, 1],
    [6, 4, 2, 0, 1, 2],
  ],
  [
    [3, 2],
    [4, 2, 1],
    [8, 3, 1, 0, 1, 1],
    [9, 3, 1, 0, 2, 1],
  ],
  [
    [3, 1],
    [6, 1, 1],
    [9, 4, 1, 0, 1, 1, 1, 0, 1],
    [7, 5, 2, 0, 2, 1, 1],
  ],
  [
    [3, 1],
    [3, 2, 1],
    [6, 3, 1, 0, 3, 0, 1],
    [7, 3, 1, 0, 4, 0, 1],
  ],
]
assert.equal(rows.length, 47)
const ids = [0, 1, 2, 4, 6, 7, 8, 9, 3]
const plans = hardware.map((g, k) => {
  if (!g.cost) return null
  if (k >= 125) {
    const ix=k-125
    assert(ix < 3 && g.size === 4 && g.position === 3)
    return { source:'original',lines:[[0,96],[1,40],[2,60],[4,50+ix*4],[6,32]],
      fee:3300+ix*100, seconds:140+10*ix, skill:4, price:150000+ix*15000 }
  }
  const series = Math.floor((k - 77) / 6),
    index = (k - 77) % 6
  const source = k < 77 || !index ? 'original' : g.corp ? 'loyalty' : index === 3 ? 'invention' : 'adaptation'
  const base = source === 'original' ? 0 : k - index
  const ingredients =
    k < 47
      ? rows[k]
      : k < 77
        ? rigs[(k - 47) % 10].map((n) => n * (1 << (g.size - 1)))
        : index
          ? extra[series][Math.min(3, index - 1)]
          : common[series]
  assert.ok(ingredients, k)
  const lines = ingredients.map((n, i) => [ids[i], n]).filter(([, n]) => n)
  const material = lines.reduce((n, [i, j]) => n + goods[i].base * j, 0)
  const fee = Math.max(65, Math.round((g.cost - (base ? hardware[base].cost : 0)) / 210) * 10)
  const seconds = 8 + Math.ceil(g.cost / 650) + (base ? 3 : 0)
  const skill =
    source === 'invention'
      ? 2
      : base
        ? 1
        : (g.size || 1) - 1 + (g.size ? 0 : g.cost > 9000 ? 2 : g.cost > 5500 ? 1 : 0)
  const result = { source, lines, fee, seconds, skill }
  if (base) result.base = base
  if (source === 'original') {
    result.price = Math.ceil((g.cost * 1.32) / 50) * 50
    // Using a source port at the best commodity rate and max research
    // should not make the station buyback a substitute for a real sale.
    const low = lines.reduce(
      (n, [i, j]) => n + Math.max(1, j * 0.9) * (i === 0 ? 113 : Math.floor(goods[i].base * 0.648)),
      0,
    )
    if (low + fee <= g.cost * 0.45) result.fee = Math.ceil(g.cost * 0.46 - low)
    assert.ok(material + result.fee < g.cost && low + result.fee > g.cost * 0.45, k)
  } else if (source === 'loyalty') {
    result.price = Math.ceil((g.cost * 1.2) / 50) * 50
    result.lp = g.lp * 2
    result.runs = 3
  } else result.runs = source === 'invention' ? 10 : 5
  return result
})
const used = plans.filter(Boolean)
const byType = Object.fromEntries(
  ['original', 'adaptation', 'invention', 'loyalty'].map((s) => [
    s,
    used.filter((x) => x.source === s).length,
  ]),
)
assert.deepEqual(Object.values(byType), [80, 16, 8, 16])
const anchor = '  "frames": ['
const idx = raw.indexOf('  "pressPlans": [')
const fresh =
  raw.slice(0, idx >= 0 ? idx : raw.indexOf(anchor)) +
  '  "pressPlans": [\n' +
  plans.map((plan) => '    ' + JSON.stringify(plan,null,2).replaceAll('\n','\n    ')).join(',\n') +
  '\n  ],\n' +
  raw.slice(raw.indexOf(anchor))
if (process.argv.includes('--check'))
  assert(fresh === raw, 'Run node tools/pressplans.mjs to regenerate the production plans')
else writeFileSync(file, fresh)
console.log('PASS', used.length, 'manufacturing plans', byType)
