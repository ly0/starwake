// Generate a standalone worksheet using the same public catalogue, fitting
// formulas, drive model and starter configurations as the pilot's client.
import { readFileSync, writeFileSync, statSync } from 'node:fs'
import assert from 'node:assert/strict'
import catalog from '../../internal/sim/catalog.json' with { type: 'json' }
import prices from './port.json' with { type: 'json' }
import { starter, pack, labelOf, slots } from '../../web/fitdata.js'
import { trial, training, relation } from '../../web/partsdata.js'
import { cast } from '../../web/fitmedia.js'
const dataPath = (path) => new URL(path, import.meta.url)
const text = (path) => readFileSync(dataPath(path), 'utf8')
const s = {
  catalog,
  id: 'guide',
  scene: { sector: { id: 0, orbit: 0 } },
  self: { docked: true, cargo: 0, credits: 28500, capacity: 120, class: 0, level: 1 },
  brief: {
    career: {
      equipment: { order: 1, ships: catalog.hulls.map((_, i) => pack(starter({ catalog }, i))) },
      ranks: [],
    },
  },
  features: { equipment: true, skillbooks: true, equipmentMarket: true, industryPrints: true },
}
function meters(d) {
  const r = [
    d.cpu - d.usedCPU,
    d.pg - d.usedPG,
    d.drive.mass / 1000,
    d.drive.hotMass / 1000,
    d.align,
    d.drive.cruise,
    d.drive.peak,
    d.hold,
  ]
  assert.ok(r.every(Number.isFinite))
  return r
}
let fits = 0,
  rows = 0,
  usable = 0
function inspect(id, h, rank) {
  s.self.class = h
  s.brief.career.ranks = catalog.skills.map(() => rank)
  const r = trial(s, id)
  rows++
  if (!r.plan) return { warning: r.reason }
  const available = r.after.issues.length === 0
  if (rank === 5) {
    fits++
    if (available) usable++
  }
  const prev =
    r.previous === id ? '已装配' : r.previous ? '替换' + catalog.hardware[r.previous].name : '空槽试装'
  return {
    label: labelOf(r.idx),
    prev,
    before: meters(r.before),
    after: meters(r.after),
    warning: [...new Set(r.after.issues.map((x) => x.text))].join(' · '),
  }
}
const products = {}
for (const [id, r] of catalog.pressPlans.entries()) {
  if (!r) continue
  const g = catalog.hardware[id],
    art = cast(id)
  for (const path of [art.whole, art.open]) assert.ok(statSync(dataPath('../../web/' + path)).size)
  for (const [k] of r.lines) assert.ok(prices[k].ask > 0)
  const variants = relation(s, id).filter((n) => catalog.pressPlans[n])
  const corp = g.corp ? catalog.workshops[g.corp - 1].name : ''
  const fit = catalog.hulls.map((_, h) => [inspect(id, h, 0), inspect(id, h, 5)])
  products[id] = {
    id,
    art,
    edition: g.edition || '',
    name: g.name,
    category: g.category,
    slot: slots[g.position],
    cc: g.cpu,
    pg: g.pg,
    cal: g.calibration || 0,
    volume: g.volume,
    train: training(s, g),
    corp,
    lp: g.lp || 0,
    price: g.cost || 0,
    variants,
    plan: r,
    fit,
  }
}
assert.equal(Object.keys(products).length, 117)
assert.equal(rows, 1872)
assert.deepEqual(products[87].fit[0][0].after.slice(2, 5), [1515, 2015, 3.2])
assert.deepEqual(products[83].fit[0][0].after.slice(2, 5), [1560, 2060, 3.4])
assert.equal(products[77].train, '喷注调校 I')
const goods = prices.map(({ ask, stock }, i) => ({ name: catalog.goods[i].name, price: ask, stock }))
assert.equal(goods[0].price * 20 + goods[1].price * 4 + goods[2].price * 2, 4460)
const hulls = catalog.hulls.map((h) => h.name)
const chapters = JSON.parse(text('chapters.json'))
assert.equal(chapters.length, 8)
const captions = text('../first-order-141.vtt')
const json = JSON.stringify({ products, hulls, goods, chapters, captions }).replaceAll('<', '\\u003c')
const page = text('source.html')
  .replace('@STYLE@', () => text('order.css'))
  .replace('@DATA@', () => json)
  .replace('@CLIENT@', () => text('order.js'))
writeFileSync(dataPath('../first-order-141.html'), page)
console.log('PASS', { rows, fits, usable, bytes: Buffer.byteLength(page) })
