import assert from 'node:assert/strict'
import { scenario, shot } from './watchbench.mjs'

const fit = async (a) => {
  const wide = await a.read(() =>
    Array.from(
      document.querySelectorAll(
        '.mill-bom,.mill-need,.mill-need span,.mill-need b,.mill-bom .ct-facts,.mill-licence,.mill-need .ct-pads,.ct-productbar',
      ),
    )
      .filter((e) => e.offsetWidth > 0 && e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
  )
  assert.deepEqual(wide, [])
  const text = await a.p.locator('.ct-window').first().innerText()
  assert.doesNotMatch(text, /NaN|undefined|\[object Object\]|scrapLots|salvageParts|crafting\b/)
}
await scenario('reclaimBench', async (a) => {
  await a.shortcut('market', 'r')
  const pick = async (id) => {
    await a.input('match', id)
    await a.click('.ct-lot[data-id="' + id + '"]')
    await a.wait((id) => messages.workshop?.item === id, id)
  }
  await pick(8341)
  await a.set('拆检残骸')
  const el = a.p.locator('.mill-bom')
  await el.waitFor()
  let b = await a.peek()
  assert.ok(b.cutting)
  assert.deepEqual([b.cutting.inPort, b.cutting.inHold, b.cutting.yields[8341]], [24, 3, 60])
  await a.input('scrapLots', 25)
  await a.wait(() => document.querySelector('.mill-bom')?.textContent.includes('还缺 1 份'))
  assert.ok(await a.qFor('salvageCut').isDisabled())
  await a.input('scrapLots', 2)
  await a.set('随舰货舱 ·')
  await fit(a)
  await shot(a, 'cut')
  await a.qFor('salvageCut').evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await shot(a, 'yields')
  const q = await a.quote('salvageCut')
  assert.ok(q.key, q.blocked)
  assert.deepEqual(q.cut, { from: 'hold', before: 3, after: 1 })
  assert.equal(q.changes[8341], 120)
  assert.equal(q.charge, 24)
  await shot(a, 'receipt')
  b = await a.sign('salvageCut')
  assert.equal(b.cutting.inHold, 1)
  assert.equal(b.stock[8341], 120)
  await a.hit('pickLot', '复原 · 寻迹基片')
  await a.p.locator('[data-plan="8360"]').waitFor()
  await a.set('抵扣本站库存')
  await a.wait(() => document.querySelector('[data-line="8341"]')?.innerText.includes('已备齐'))
  await fit(a)
  await shot(a, 'board')
  await pick(5598)
  await a.p.locator('[data-plan="5598"]').waitFor()
  await a.set('展开上游')
  await a.wait(() => document.querySelectorAll('.mill-need').length > 10)
  await a.input('shopRuns', 2)
  await a.wait(() => document.querySelector('[data-line="8385"]')?.innerText.includes('600'))
  for (const [w, h] of [
    [390, 844],
    [716, 734],
    [1120, 736],
    [1600, 1000],
  ]) {
    await a.p.setViewportSize({ width: w, height: h })
    await a.p.waitForTimeout(160)
    await el.locator('.mill-licence').scrollIntoViewIfNeeded()
    await fit(a)
    await shot(a, 'network' + w)
  }
  await el.locator('[data-line="8385"]').evaluate((e) => e.scrollIntoView({ block: 'start' }))
  await shot(a, 'chain', 800)
  await pick(5455)
  await a.p.locator('[data-plan="5455"]').waitFor()
  await el.locator('.mill-licence').scrollIntoViewIfNeeded()
  assert.match(await el.innerText(), /推进科学/)
  await fit(a)
  await el.locator('.mill-licence').evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await shot(a, 'skill', 800)
  await pick(8360)
  await a.p.locator('[data-plan="8360"]').waitFor()
  await a.hit('jump', '前往设施生产')
  await a.wait(() => messages.workshop?.pages?.stead?.plan?.inputs?.[8341] === 80)
  const plan = (await a.peek()).pages.stead.plan
  assert.equal(plan.units, 10)
  assert.ok(!plan.why, plan.why)
  const card = a.p.locator('.mk-desk')
  await card.locator('[data-cmd=set]').filter({ hasText: '设施个人仓' }).first().click()
  await card.scrollIntoViewIfNeeded()
  await shot(a, 'restore')
  const order = await a.quote('yardBuild')
  assert.ok(order.key, order.blocked)
  assert.equal(order.changes[8341], -80)
  assert.equal(order.wait, plan.seconds)
  assert.equal(order.factory.delivery, 'private')
  await shot(a, 'work')
  const nav = await a.sign('yardBuild')
  assert.equal(nav.stock[8341], 40)
  assert.equal(nav.pages.stead.jobs.at(-1).units, 10)
  console.log('Verified physical salvage, upstream bills and fabrication', plan.seconds, 'seconds')
  if (process.argv.includes('--collect')) {
    const collect = a.qFor('yardDeliver').filter({ hasText: '交付个人仓' })
    await collect.scrollIntoViewIfNeeded()
    assert.ok(await collect.isDisabled())
    await shot(a, 'queue')
    await a.p.waitForFunction(
      () =>
        Array.from(document.querySelectorAll('button')).some(
          (v) => v.textContent.includes('交付个人仓') && !v.disabled,
        ),
      null,
      { timeout: (plan.seconds + 45) * 1000 },
    )
    await collect.scrollIntoViewIfNeeded()
    await shot(a, 'finished')
    const claim = await a.quote('yardDeliver', '交付个人仓')
    assert.ok(claim.key, claim.blocked)
    assert.equal(claim.vault[8360], 10)
    await shot(a, 'delivery')
    const end = await a.sign('yardDeliver')
    assert.equal(end.pages.stead.private[8360], 10)
    assert.equal(end.pages.stead.jobs?.length || 0, 0)
    console.log('Delivered 10 parts to personal storage')
  }
  await a.hit('jump', '生产工艺')
  await a.p.locator('[data-plan="8360"]').waitFor()
  await a.input('shopRuns', 2)
  await a.wait(() => document.querySelector('[data-line="8341"]')?.innerText.includes('160'))
  await a.hit('jump', '前往设施生产')
  await a.wait(() => messages.workshop?.pages?.stead?.plan?.batches === 2)
  const pair = (await a.peek()).pages.stead.plan
  assert.equal(pair.unadjusted?.[8341] ?? pair.inputs[8341], 160)
  assert.ok(pair.inputs[8341] > 80 && pair.inputs[8341] <= 160)
  await a.p.locator('[data-material="8341"]').getByText('拆检', { exact: true }).click()
  await a.p.locator('[data-cut="8341"]').waitFor()
  await a.hit('pickLot', '改为主产')
  await a.wait(
    () =>
      document.querySelector('.mill-bom')?.dataset.cut &&
      document.querySelector('.mill-bom').dataset.cut !== '8341',
  )
  await a.p.locator('.mill-bom').getByText('购买残骸零件').click()
  await a.wait(
    () =>
      !document.querySelector('.mill-bom') &&
      document.querySelector('#content').textContent.includes('残骸零件'),
  )
  await shot(a, 'supply')
  console.log('Verified batch count, reverse lookup, byproduct pivot and raw market')
})
