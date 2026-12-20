import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { originOf, plantPlan } from '../web/provenance.js'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const book = JSON.parse(await readFile('internal/sim/territory.json', 'utf-8'))
const lookup = (k) => book.articles[k - 5000]
let verified = 0
for (const a of book.articles) {
  const d = originOf(book, a)
  if (a.field) {
    assert.notEqual(d.headline, '港务采购')
    verified++
  }
  const prerequisites = (id, stack = []) => {
    assert(!stack.includes(id), 'cyclic material request ' + id)
    const source = lookup(id)
    assert(source)
    const row = originOf(book, source)
    assert(row.headline && row.hint)
    if (source.field) {
      assert.notEqual(row.headline, '港务采购')
      for (const id2 of row.kit) prerequisites(id2, [...stack, id])
    }
  }
  for (const id of d.kit) prerequisites(id, [a.id])
  if (a.role === 'product') {
    for (const qty of [1, 2, 11, 10000]) {
      const work = plantPlan(book, a.id, qty, { 6945: 30200, 6964: 10, 6989: 3 })
      const used = new Map([[a.id, qty]])
      for (const x of work) {
        assert.equal(x.target, used.get(x.id))
        assert.equal(x.target, x.lack + x.available)
        const r = book.recipes.find((c) => c.item === x.id)
        if (!r) continue
        assert.equal(x.steps * r.units, x.lack + x.extra)
        for (const [k, n] of r.need) if (x.steps) used.set(k, (used.get(k) || 0) + x.steps * n)
      }
      assert.equal(used.size, work.length)
    }
  }
}
// The far-harbour, lunar ore and research releases each add distinct
// sources. Check exact counts and missing/extra branches independently.
assert.equal(verified, 769)
for(const generator of book.articles.filter(a=>a.role==='movingField')){
  const supply=originOf(book,generator)
  assert.deepEqual(supply.kit,[book.courses[283].item])
  assert.deepEqual(supply.next,[8306,8307])
  for(const id of supply.next)assert(originOf(book,lookup(id)).kit.includes(generator.id))
}
assert.deepEqual(originOf(book,lookup(7689)).next,book.articles.filter(a=>a.stats?.fuelItem===7689).map(a=>a.id))
for (const a of book.articles.filter(a=>a.role==='ringPulse')){
  const route=originOf(book,a)
  assert.deepEqual(route.kit,[book.courses[154].item])
  assert.equal(!!a.field,a.stats.pulseOrigin!==0)
  assert.match(route.headline,/震波器/)
}
for (const id of [5335,5336,5337,5338,5339]) {
  assert(lookup(id).field&&!lookup(id).batch)
  assert.match(originOf(book,lookup(id)).headline,/旧港改建/)
}
assert(lookup(5340).field&&lookup(5340).batch)
assert.deepEqual(originOf(book,lookup(5340)).kit,[5343,5405,8404,8405,8418])
// The nine new specialty manuals are market stock. Verify that each SKU
// opens its matching course and remains available for direct purchase.
const manuals = book.articles.filter((a) => a.id >= 8099 && a.id <= 8107)
assert.equal(manuals.length, 9)
for (const [i, a] of manuals.entries()) {
  const course = book.courses[267 + i]
  assert.equal(a.id, 8099 + i)
  assert.equal(a.role, 'manual')
  assert.equal(a.group, 'study')
  assert.equal(a.stats.course, 267 + i)
  assert(!a.field && a.price > 0)
  assert.equal(course.item, a.id)
  assert.equal(a.name, '教材 · ' + course.name)
}
assert.equal(book.articles.length - verified - manuals.length, 2937)
const sourceCounts = Object.create(null)
for (const a of book.articles) {
  if (a.field) sourceCounts[a.branch] = (sourceCounts[a.branch] || 0) + 1
}
assert.deepEqual(
  { ...sourceCounts },
  {
    haven: 6,
    reactant: 82,
    recipe: 32,
    dose: 32,
    lunarFeed: 60,
    lunarPress: 60,
    filament: 25,
    compound: 24,
    advanced: 21,
    salts: 19,
    raw: 15,
    primary: 15,
    prize: 14,
    system: 8,
    crystal: 8,
    partial: 8,
    seal: 6,
    kit: 8,
    cosmos: 4,
    stores: 3,
    phaseOre: 8,
    dispatch: 2,
    mandate: 4,
    radialPulse: 101,
    refraction: 36,
    limiter: 6,
    partsShop: 45,
    salvageParts: 45,
    districtParts: 22,
    cloudGas: 50,
  },
)
for (const a of book.articles.slice(2619)) {
  const d = originOf(book, a)
  if (a.branch === 'cloudGas') {
    const b = lookup(a.stats.twin)
    assert.equal(b.stats.twin, a.id)
    if(a.role === 'compactCloud'){
      assert.equal(b.volume,10*a.volume)
      assert.ok(d.kit.includes(b.id))
      assert.equal(d.kit.filter(k=>lookup(k).role==='pressGas').length,3)
    }else{
      assert.ok(d.next.includes(b.id))
      assert.ok(d.kit.includes(7070))
    }
  }
  if (a.role === 'denseGoods') {
    const role = a.id === 7712 ? 'pressGas' : a.id === 7710 ? 'pressIce' : 'pressRock'
    assert.equal(d.kit.filter((k) => lookup(k).role === role).length, a.id === 7710 ? 2 : 3)
    if (a.id === 7712) assert(d.hint.includes('损耗'))
  }
  if (a.stats?.fuelItem) assert(d.kit.includes(a.stats.fuelItem))
  if (a.branch === 'orderAmmo') assert.equal(d.kit.length, 1)
  if (a.branch === 'commandHead' || a.branch === 'millHead') assert(d.kit.length > 0)
  if (a.branch === 'millHead') {
    const matching = book.articles.filter(x=>x.group==='capital' && x.role==='core' &&
      x.flight.ships.some(h=>a.flight.ships.includes(h)))
    assert.ok(matching.length)
    assert.deepEqual(d.kit.filter(k=>lookup(k).role==='core'),matching.map(q=>q.id))
  }
}
const d = await chartworld('yard')
d.universe.markets.investors[d.pilotIds[0]].vaults[0].kits[6992] = 12
await game(async (pilot) => {
  const a = await charter(pilot)
  await a.shortcut('market', 'r')
  const see = async (id) =>
    a.wait(
      (id) =>
        messages.workshop?.item === id &&
        !!document.querySelector('.ct-origin[data-stock-source="' + id + '"]'),
      id,
    )
  const look = async (id) => {
    await a.input('match', id)
    await a.click('.ct-lot[data-id="' + id + '"]')
    await see(id)
  }
  await look(7016)
  await a.input('units', 2)
  await a.set('生产清单')
  await a.wait(() => document.querySelectorAll('[data-mat]').length === 31)
  await a.stable('bill')
  const cell = (id, j) =>
    a.p
      .locator('[data-mat="' + id + '"] td')
      .nth(j)
      .textContent()
  assert.equal(await cell(6946, 4), '96,000')
  assert.equal(await cell(6992, 4), '12')
  await a.set('抵扣本站库存')
  await a.wait(() => document.querySelector('[data-mat="6992"] td:nth-child(5)').textContent === '0')
  assert.equal(await cell(6992, 3), '12')
  assert.equal((await a.peek()).stock[6992], 12)
  await a.stable('after')
  for (const width of [1000, 600, 320]) {
    await a.p.setViewportSize({ width, height: 850 })
    await a.stable('stock' + width)
  }
  await a.p.setViewportSize({ width: 1440, height: 900 })
  await a.p.locator('.ct-origin [data-mat="6992"] button').click()
  await see(6992)
  await a.set('生产清单')
  const raw = await a.p.locator('.ct-origin [data-mat]').last().getAttribute('data-mat')
  await a.p.locator('.ct-origin [data-mat="' + raw + '"] button').click()
  await see(Number(raw))
  await a.set('获取详情')
  await a.wait(() => document.querySelector('.ct-origin').textContent.includes('匹配指挥中心'))
  await a.stable('raw')
  for (const id of [7082, 7083, 7084, 7018, 7057, 7074, 7077, 7079, 7315, 7316, 7322, 7328]) {
    await look(id)
    await a.set('获取详情')
    await a.wait(
      (name) => document.querySelector('.ct-origin').textContent.includes(name),
      originOf(book, lookup(id)).hint,
    )
  }
  await a.stable('survey')
  await look(7081)
  await a.wait(() => messages.workshop?.assay?.port > 0)
  const offer = await a.peek()
  assert.equal(offer.reclaim || 0, 0)
  assert.equal(offer.assay.port, 6 * 4096)
  assert.equal(offer.assay.hops, 0)
  assert.equal(offer.assay.price, lookup(7081).price)
  assert.equal(0, await a.qFor('redeem').count())
  await a.set('获取详情')
  await a.wait(() => document.querySelector('.ct-orders')?.innerText.includes('轨道学宫收购'))
  await a.stable('broker')
  console.log('PASS regional stock sheet and', verified, 'source hints, 83 materials × 4 plans')
}, d)

// A new pilot buys and injects each manual through the regional market.
const manualCredits = 1e9
await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    await a.shortcut('market', 'r')
    let total = 0
    for (let k = 267; k < 276; k++) {
      const c = book.courses[k],
        id = c.item
      assert.equal(id, 8099 + k - 267)
      await a.input('match', id)
      await a.click('.ct-lot[data-id="' + id + '"]')
      await a.wait((id) => messages.workshop?.item === id && !!document.querySelector('.ct-orders'), id)
      const before = await a.peek()
      assert.equal(before.balance, manualCredits - total)
      assert.equal(before.stock?.[id] || 0, 0)
      const sale = await a.quote('dealer')
      assert.ok(
        sale.key && !sale.blocked && sale.charge > 0 && sale.changes[id] === 1,
        id + ' ' + sale.blocked,
      )
      total += sale.charge
      const result = await a.sign('dealer')
      assert.equal(result.balance, manualCredits - total)
      assert.equal(result.stock[id], 1)
      assert(!result.pages.academic.file.injected[k])
      await a.snapshot('study-' + id)
      const taken = await a.trade('inject')
      assert(taken.pages.academic.file.injected[k])
      assert.equal(taken.stock?.[id] || 0, 0)
      assert.equal(taken.balance, manualCredits - total)
      console.log('PASS manual', id, k, c.name, sale.charge)
    }
    await a.close()
    await a.shortcut('course', 'k')
    await a.wait(() =>
      Array.from({ length: 9 }, (_, i) => messages.workshop.pages.academic.file.injected[267 + i]).every(
        Boolean,
      ),
    )
    assert.deepEqual(errors, [])
    console.log('PASS 9 purchased, delivered and injected once', total, manualCredits - total)
  },
  { states: [{ Docked: true, Credits: manualCredits }] },
)
