// Compare the published numeric samples retained by the project against
// simulator data. This does not require a live account or distribute the SDE.
// Exact equality below refers only to fields explicitly projected here.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const read = (f) => JSON.parse(readFileSync(new URL('../../' + f + '.json', import.meta.url)))
const src = (key) => read('tools/territory/' + key)
const book = read('internal/sim/territory')
const samples = src('measures'),
  flight = src('controls'),
  lunar = src('crescent'),
  posts = src('pier'),
  frames = src('recovery')
assert.equal(book.source, '20261216T110833Z')
assert.equal(book.build, 3851707)
assert.equal(samples.v, book.source)
assert.equal(samples.build, book.build)
assert.equal(frames.release, book.source)
const role = (id) => book.articles[id - 5000]
// The broad assay of mining rigs uses a single generic bonus. The
// subsequent dedicated pass provides tier, amount, timers and spread.
const lunarKeys = ['rockYield', 'crackTime', 'beltSpan', 'spreadCut']
const ringMap = [5430, 5425, 5431, 5424, 5435, 5429]
const pumpFields = {
  cpu: 'cpu',
  mw: 'mw',
  startup: 'primeBlocks',
  fuel: 'autoFuel',
  hour: 'wellCycle',
  purity: 'purity',
  reagent: 'gasUse',
  store: 'wellCap',
}
const sizes = {},
  changed = new Set()
let serial = 5000,
  parts = 0,
  entries = 0,
  air = 0,
  aux = 0
for (const [kind, list] of Object.entries(samples.assays)) {
  for (const [amount, name, level, bay, volume, need, attrs, risks] of list) {
    parts++
    for (let i = 0; i < amount; i++) {
      const a = role(serial)
      const expected = { ...attrs }
      const slot = ringMap.indexOf(serial)
      let tier = level,
        requires = need
      if (a.group === 'drone') Object.assign(expected, flight[air++])
      if (slot >= 0) {
        assert.equal(a.role, 'lunar')
        delete expected.bonus
        lunar.rigs[slot].forEach((n, j) => {
          if (n) expected[lunarKeys[j]] = n
        })
        tier = 1 + (slot % 2)
        changed.add(serial)
      }
      if (serial === 5348) {
        assert.equal(a.role, 'derrick')
        delete expected.rate
        for (const [s, d] of Object.entries(pumpFields)) expected[d] = lunar.drill[s]
        changed.add(serial)
      }
      if ([5034, 5035].includes(serial)) {
        assert.equal(a.role, 'proxy')
        requires = [[118, 1]]
        expected.absorb = posts.absorb[serial - 5034]
        expected.rechargeMs = 86400000
        changed.add(serial)
      }
      assert.deepEqual(
        [a.id, a.branch, a.role, a.tier, a.slot || 0, a.volume, a.need || [], a.risk || {}],
        [serial, kind, name, tier, bay || 0, volume, requires, risks || {}],
        String(serial),
      )
      for (const [key, num] of Object.entries(expected)) {
        entries++
        assert.equal(a.stats?.[key], num, '#' + serial + ' ' + key)
      }
      sizes[a.group] = (sizes[a.group] || 0) + 1
      if (a.stats?.aux) aux++
      serial++
    }
  }
}
assert.deepEqual(sizes, { base: 350, module: 74, rig: 175, neural: 987, drone: 239, planet: 10 })
assert.deepEqual([serial, parts, air, aux, changed.size], [6835, 1552, 239, 17, 9])
assert.equal(book.courses[118].item, 7163)
assert.equal(role(7175).price, lunar.core[0])
assert.equal(role(7175).volume, lunar.core[1])
assert.deepEqual(book.lunar, lunar.materials)
assert.deepEqual(book.dispatch, posts.impacts)
for (const [i, row] of samples.training.entries()) {
  const t = book.courses[i]
  assert.deepEqual([t.factor, t.primary, t.secondary, t.need || []], row)
}
assert.equal(samples.training.length, 108)
assert.equal(book.recipes.length, 68)
const raw = book.articles.find((a) => a.role === 'product').id
assert.deepEqual(
  book.recipes,
  samples.plant.map(([item, seconds, units, bill]) => ({
    item: raw + item,
    seconds,
    units,
    need: bill.map(([k, v]) => [k + raw, v]),
  })),
)
assert.deepEqual(book.passages, samples.passages)
assert.equal(book.passages.length, 57)
assert.equal(
  book.passages.reduce((a, h) => a + h[5], 0),
  89,
)
for (let i = 0; i < 4; i++) {
  const unit = role(7332 + i),
    tool = role(7336 + i)
  assert.deepEqual([unit.price, unit.volume], frames.base[i])
  const { cpu, mw, reach, draw, cycle, recoverChance } = tool.stats
  assert.deepEqual(
    [tool.price, tool.volume, cpu, mw, reach, draw, cycle, tool.need[0][1], recoverChance],
    frames.tools[i],
  )
}
console.log('Numeric projection verified', {
  sizes,
  parts,
  entries,
  aux,
  air,
  overrides: [...changed],
  recipes: book.recipes.length,
  passages: book.passages.length,
})
