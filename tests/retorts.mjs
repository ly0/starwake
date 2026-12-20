import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { procurement } from '../web/yardlist.js'
import { scenario } from './watchbench.mjs'

const catalog = JSON.parse(await readFile(new URL('../internal/sim/territory.json', import.meta.url)))
const product = (id) => catalog.articles[id - 5000]
const reaction = catalog.articles.filter((a) => a.fabrication?.formula)
assert.equal(reaction.length, 119)
for (const a of reaction) {
  const r = a.fabrication
  assert.equal(product(r.formula).stats.reaction, a.id)
  const list = procurement(catalog, a, a.batch[3], {}, true, true)
  const wheel = list.find((x) => x.id === r.formula)
  assert.equal(wheel.want, 1)
  assert.ok(wheel.reusable)
  assert.ok(list.filter((x) => x.reusable).every((v) => v.want === 1 && v.orders === 0))
}
const held = procurement(catalog, product(6540), 2, { 8571: 26 }, true)
assert.equal(
  held.some((x) => x.reusable),
  false,
)
const chain = procurement(catalog, product(6540), 2, {}, true)
assert.equal(chain.find((x) => x.id === 8571).lots, 3)
assert.equal(chain.filter((x) => x.reusable).length, 3)

async function framed(
  a,
  loc,
  name,
  dimensions = [
    [390, 844],
    [925, 715],
    [1600, 1000],
  ],
) {
  for (const [width, height] of dimensions) {
    await a.p.setViewportSize({ width, height })
    await a.p.waitForTimeout(195)
    await loc.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await a.stable(name + width)
    const bad = await a.read(() =>
      [...document.querySelectorAll('.rx-formula,.rx-board,.mk-desk,.rx-cost,.mill-part,.ct-grading')]
        .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
        .map((el) => [el.className, el.clientWidth, el.scrollWidth]),
    )
    assert.deepEqual(bad, [])
  }
}
const getPlan = async (a, id, runs = 1) => {
  await a.wait(
    ([k, n]) => messages.workshop?.item === k && messages.workshop?.pages?.stead?.plan?.batches === n,
    [id, runs],
  )
  const m = (await a.peek()).pages.stead.plan
  assert.ok(!m.why, m.why)
  return m
}
const open = async (a) => {
  await a.shortcut('stead', 'o')
  await a.wait(() => messages.workshop?.pages?.stead?.current?.item === 5345)
  await a.hit('postTab', '工业')
  await a.p.locator('.rx-board').waitFor()
}
await scenario('retorts', async (a, b) => {
  await open(b)
  await b.hit('postTab', '混合 ·')
  await b.pick('reactor:select', 7401)
  await getPlan(b, 7401)
  await b.input('runs', 2)
  const m = await getPlan(b, 7401, 2)
  assert.equal(m.reactor.jumps, 6)
  assert.ok(m.reactor.remote)
  assert.equal(m.reactor.limit, 25)
  assert.equal(m.reactor.slots, 11)
  assert.equal(m.seconds, 12960)
  assert.equal(m.desk.picks.length, 1)
  assert.equal(m.inputs[8481], 400)
  assert.equal(m.inputs[8482], 200)
  assert.equal(m.inputs[m.reactor.formula], 1)
  assert.equal(await b.p.locator('.mk-desk').getAttribute('data-target'), 'private')
  await framed(b, b.p.locator('.rx-board'), 'remote', [
    [385, 815],
    [1366, 920],
  ])
  const initial = (await b.peek()).stock
  const quote = await b.quote('yardBuild')
  assert.ok(quote.key, quote.blocked)
  assert.equal(quote.factory.feed, 'private')
  assert.equal(quote.factory.delivery, 'private')
  assert.equal(quote.factory.freight, 0)
  assert.equal(quote.vault[m.reactor.formula], -1)
  assert.equal(quote.charge, m.fee)
  await b.stable('confirm')
  const out = await b.sign('yardBuild')
  assert.deepEqual(initial, out.stock)
  assert.equal(out.pages.stead.jobs.at(-1).service, 'polymer')
  assert.equal(out.pages.stead.jobs.at(-1).units, m.units)
  await b.hit('refresh')
  await b.wait(() => messages.workshop?.pages.stead.console.busy === 1)
  await b.p.locator('.rx-cost').scrollIntoViewIfNeeded()
  await b.stable('receipt')
  await open(a)
  const y = (await a.peek()).pages.stead
  assert.equal(y.console.busy, 0)
  assert.equal(y.console.index, 10000)
  assert.equal(y.jobs[0].private, undefined)
  await a.hit('postTab', '生化 ·')
  await a.pick('reactor:select', 8570)
  const dose = await getPlan(a, 8570)
  assert.equal(dose.service, 'serum')
  assert.equal(dose.units, 15)
  await framed(a, a.p.locator('.rx-board'), 'serum')
  await a.hit('postTab', '复合 ·')
  await a.pick('reactor:select', 8553)
  assert.equal((await getPlan(a, 8553)).seconds, 12960)
  await a.hit('postTab', '加工')
  await a.pick('feed:select', 8553)
  await a.wait(() => messages.workshop?.item === 8553 && messages.workshop?.mill?.bloom)
  await a.input('millLots', 10)
  await a.wait(() => document.querySelector('.ct-grading')?.textContent.includes('401'))
  await framed(a, a.p.locator('.ct-grading'), 'recovery')
  const c = await a.quote('refineBatch')
  assert.equal(c.changes[8542], 401)
  assert.equal(c.changes[7187], 951)
  const stock = (await a.peek()).stock
  const got = await a.sign('refineBatch')
  assert.equal(got.stock[7187], stock[7187] + 951)
  assert.equal(got.stock[8553], 7)
  await a.shortcut('market', 'r')
  await a.input('match', 6540)
  await a.click('.ct-lot[data-id="6540"]')
  await a.wait(() => messages.workshop?.item === 6540)
  await a.set('生产工艺')
  await a.set('展开上游')
  await a.input('shopRuns', 2)
  await a.wait(() => document.querySelector('.mill-bom [data-line="8682"]')?.textContent.includes('配方返还'))
  assert.equal(await a.p.locator('[data-line="8682"]').count(), 1)
  await framed(a, a.p.locator('[data-line="8682"]'), 'cascade')
  await a.p.locator('[data-line="8571"]').getByText('工艺', { exact: true }).first().click()
  await a.p.locator('[data-formula="8682"]').waitFor()
  await a.stable('spec')
  await a.hit('jump', '前往设施生产')
  await a.wait(() => messages.workshop?.item === 8571 && messages.workshop?.pages?.stead?.plan?.reactor)
  assert.equal((await a.peek()).pages.stead.plan.batches, 3)
  await a.p.locator('.rx-board').getByText('远程反应', { exact: false }).first().click()
  await a.p.locator('.ct-card.ct-course').filter({ hasText: '最多 25 跳' }).waitFor()
  await a.stable('remote-lesson')
  await a.shortcut('market', 'r')
  await a.input('match', 8682)
  await a.click('.ct-lot[data-id="8682"]')
  await a.wait(() => messages.workshop?.item === 8682)
  await a.set('属性')
  await a.p.locator('.rx-return').filter({ hasText: '可复用配方' }).waitFor()
  await a.stable('plate')
  await a.hit('jump', '看完整投料')
  await a.p.locator('[data-plan="8571"]').waitFor()
  console.log('Remote/onsite refinery, alchemy return, shared intermediate lots, trained drug chain PASS')
})
