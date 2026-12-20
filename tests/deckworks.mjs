import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { procurement } from '../web/yardlist.js'
import { scenario, shot } from './watchbench.mjs'

const catalog = JSON.parse(await readFile(new URL('../internal/sim/territory.json', import.meta.url)))
const product = (id) => catalog.articles[id - 5000]
const recipe = (id, count, stock = {}, buy = []) =>
  procurement(catalog, product(id), count, stock, true, true, buy)
const amount = (r, id) => r.find((q) => q.id === id)
const baseline = recipe(5332, 1)
assert.equal(baseline.length, 98)
assert.equal(amount(baseline, 7138).want, 9500000)
assert.equal(amount(baseline, 6934).want, 10242000)
assert.equal(amount(baseline, 7009).want, 79)
assert.equal(
  baseline.filter((q) => q.planet).reduce((n, q) => n + q.lots, 0),
  51918,
)
const ordered = recipe(5332, 1, { 8396: 3, 7138: 183 }, [8396])
assert.equal(amount(ordered, 8396).lack, 1)
assert.equal(amount(ordered, 8396).lots, 0)
assert.equal(amount(ordered, 7138).lack, 3499817)
assert.equal(amount(recipe(5332, 1, { 8396: 3, 7138: 183 }), 7138).lack, 4999817)
assert.equal(amount(recipe(5340, 1), 7138).want, 1092000000028)
const craftAll = catalog.articles.filter((a) => a.fabrication)
for (const a of craftAll) {
  for (const n of [1, a.batch[3]]) {
    const r = recipe(a.id, n)
    assert.equal(new Set(r.map((q) => q.id)).size, r.length)
    for (const q of r) {
      const units = q.planet ? catalog.recipes.find((p) => p.item === q.id).units : product(q.id).batch?.[1]
      if (q.make) assert.equal(units * q.lots, q.lack + q.extra)
      if (q.extra) assert.ok(q.extra < units)
      assert.ok(Number.isSafeInteger(q.want * product(q.id).volume))
    }
    const paid = recipe(a.id, n, {
      ...Object.fromEntries(Object.entries(a.fabrication.inputs).map(([k, v]) => [k, v * n])),
      ...(a.fabrication.formula ? { [a.fabrication.formula]: 1 } : {}),
    })
    assert.ok(paid.every((q) => q.lack === 0 && q.orders === 0))
  }
}
console.log('Checked shop plans', craftAll.length)
const on = (a) => a.p.locator('.mill-bom')
const inspect = async (a, id) => {
  await a.input('match', id)
  await a.click('.ct-lot[data-id="' + id + '"]')
  await a.wait((id) => messages.workshop?.item === id, id)
}
const center = (el) => el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
const filter = async (a, v, n) => {
  await a.input('billFilter', v)
  await a.wait((n) => document.querySelectorAll('.mill-part').length === n, n)
}
await scenario('deckWorks', async (a) => {
  await a.shortcut('market', 'r')
  await inspect(a, 5332)
  await a.set('生产工艺')
  await on(a).waitFor()
  assert.equal(await on(a).locator('[data-line]').count(), 8)
  assert.match(await on(a).innerText(), /空港建造 I/)
  await a.set('展开上游')
  await a.set('展开行星加工')
  await a.wait(() => document.querySelectorAll('.mill-part').length === 98)
  const furnace = on(a).locator('[data-line="8396"]')
  await center(furnace)
  await shot(a, 'list')
  await furnace.getByText('外购', { exact: true }).click()
  await a.wait(() => document.querySelector('[data-line="7138"]')?.textContent.includes('3,500,000'))
  await filter(a, '8396', 1)
  await center(furnace)
  await shot(a, 'buy')
  const [download] = await Promise.all([a.p.waitForEvent('download'), a.hit('downloadPlan')])
  assert.equal(download.suggestedFilename(), 'starwake-5332-x1.csv')
  const csv = await readFile(await download.path(), 'utf8')
  assert.match(csv, /外购",8396,/)
  assert.match(csv, /7138,"纤铁",3500000,0,3500000,/)
  assert.equal(csv.trim().split(/\r?\n/).length, recipe(5332, 1, {}, [8396]).length + 1)
  await download.delete()
  await furnace.getByText('自制', { exact: true }).click()
  await filter(a, '纤铁', 1)
  await a.wait(() => document.querySelector('[data-line="7138"]')?.textContent.includes('9,500,000'))
  await center(on(a).locator('[data-line="7138"]'))
  await shot(a, 'stock')
  await filter(a, '', 98)
  assert.match(await on(a).innerText(), /51,918 次加工/)
  await inspect(a, 5340)
  await a.wait(() => document.querySelectorAll('.mill-part').length === 128)
  assert.match(await on(a).innerText(), /巨构船台/)
  const gate = on(a).locator('[data-line="8396"]')
  for (const [width, height] of [
    [320, 745],
    [390, 842],
    [882, 680],
    [1350, 800],
    [1600, 1000],
  ]) {
    await a.p.setViewportSize({ width, height })
    await a.p.waitForTimeout(140)
    await center(gate)
    const bad = await a.read(() =>
      Array.from(
        document.querySelectorAll(
          '.mill-bom,.mill-need,.mill-need span,.mill-need b,.mill-filter,.mill-need .ct-pads',
        ),
      )
        .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
    )
    assert.deepEqual(bad.slice(0, 4), [])
    await shot(a, 'star' + width)
  }
  await filter(a, '旧港', 1)
  await center(on(a).locator('[data-line="8405"]'))
  await shot(a, 'log')
  await filter(a, '8396', 1)
  await gate.getByText('工艺', { exact: true }).click()
  await a.p.locator('[data-plan="8396"]').waitFor()
  assert.equal(await a.ct('shopRuns').inputValue(), '7')
  assert.match(await on(a).innerText(), /57,143 张工单/)
  await center(on(a).locator('.mill-licence'))
  await shot(a, 'limit')
  await a.hit('jump', '前往设施生产')
  await a.wait(() => messages.workshop?.pages?.stead?.plan?.batches === 7)
  assert.equal((await a.peek()).pages.stead.plan.unadjusted[7138], 10500000)
  console.log('Verified 128 lines, 68 PI recipes, split order, CSV and 5 window sizes')
})
