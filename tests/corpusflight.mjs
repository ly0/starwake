import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { selectedProbe } from '../web/signalroom.js'
import { instruments } from '../web/sciencerack.js'
import { badge, preflight, dataSheet } from '../web/batchcard.js'
import { originOf } from '../web/provenance.js'
const read = (path) => JSON.parse(readFileSync(new URL('../internal/sim/' + path + '.json', import.meta.url)))
const s = { products: read('territory'), catalog: read('catalog') }
const rows = s.products.articles
const payload = Object.fromEntries(rows.map((a) => [a.id, 8]))
const expected = rows.filter((a) => a.role === 'probe' || a.role === 'tracker').map((a) => a.id)
const choices = selectedProbe(s, {}, { payload, probe: 7065 })
assert.equal(choices.a.id, 7065)
assert.deepEqual(
  choices.stock.map((x) => x.a.id),
  expected,
)
assert.equal(expected.length, 8)
const bare = rows.filter((x) => !x.stats)
assert(bare.some((x) => x.id === 7076))
assert.equal(
  selectedProbe(s, {}, { payload: Object.fromEntries(bare.map((a) => [a.id, 1])) }).stock.length,
  0,
)
const b = {
  docked: true,
  ranks: s.products.courses.map((c) => c.initial || 0),
  pages: {
    instruments: {
      width: [3, 3],
      base: [],
      slots: [],
      fitted: true,
      hull: 0,
      cpu: 20,
      pg: 30,
      total: 2,
      usedCPU: 0,
      usedPG: 0,
      turrets: 0,
    },
  },
}

let fitted = 0
for (const a of rows) {
  const source = originOf(s.products, a)
  const html = [badge(s, a), dataSheet(s, a), preflight(s, b, a), source.headline, source.hint].join(' ')
  const bad = html.match(/.{0,34}(undefined|NaN|Infinity).{0,22}/)
  assert(!bad, [a.id, a.name, bad?.[0]].join(' '))
  if (a.branch !== 'kit' || !a.stats?.rack) continue
  fitted++
  const face = instruments(s, { product: a.id }, b)
  assert(face.includes(a.name))
  assert(!face.includes('undefined'), a.id + ' invalid instrument')
  if (a.field) {
    assert(face.includes('查询玩家卖单') && !face.includes('购买并安装') && !face.includes('港务供货价'))
    const owned = instruments(s, { product: a.id }, { ...b, stock: { [a.id]: 1 } })
    assert(owned.includes('从机库安装') && !owned.includes('购买并安装'))
  } else assert(face.includes('购买并安装'), a.id + ' no offer')
}
console.log(
  'PASS all inventory cards',
  rows.length,
  'without optional stats',
  bare.length,
  'compatible probes',
  expected.length,
  'instrument sheets',
  fitted,
)
