import assert from 'node:assert/strict'
import { scenario, shot } from './watchbench.mjs'

async function bounds(a, selector) {
  const bad = await a.p
    .locator(selector)
    .evaluateAll((els) =>
      els
        .filter((e) => e.offsetWidth && e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
    )
  assert.deepEqual(bad, [])
}
await scenario('deckWorks', async (a) => {
  await a.shortcut('stead', 'o')
  await a.wait(() => messages.workshop?.pages?.stead?.current?.admin)
  await a.hit('postTab', '装配')
  const card = a.p.locator('.depot-desk')
  await card.waitFor()
  assert.equal(await card.locator('[data-grade]').count(), 5)
  await a.input('blocks', 50)
  await card.locator('[data-grade="8414"] button').click()
  assert.ok(await a.qFor('yardDrain').isDisabled())
  assert.ok(await a.qFor('yardFuel').isDisabled())
  await card.locator('[data-grade="8415"] button').click()
  await a.input('blocks', 25)
  for (const [width, height] of [
    [390, 844],
    [320, 746],
    [1040, 720],
    [1600, 1000],
  ]) {
    await a.p.setViewportSize({ width, height })
    await a.p.waitForTimeout(225)
    await card.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await bounds(a, '.depot-bin,.depot-desk,.depot-bin span,.depot-legend')
    await shot(a, 'port' + width)
  }
  const fill = await a.quote('yardFuel')
  assert.equal(fill.changes[8415], -25)
  assert.match(fill.warning, /36 → 61/)
  await shot(a, 'fill')
  let b = await a.sign('yardFuel')
  assert.deepEqual(b.pages.stead.settings.fuelMix, [24, 61, 48, 64])
  assert.equal(b.pages.stead.settings.fuel, 228)
  assert.equal(b.stock[8415], 100)
  await a.input('blocks', 5)
  const out = await a.quote('yardDrain')
  assert.equal(out.changes[8415], 5)
  b = await a.sign('yardDrain')
  assert.equal(b.stock[8415], 105)
  assert.deepEqual(b.pages.stead.settings.fuelMix, [24, 56, 48, 64])
  await card.locator('[data-grade="8414"] button').click()
  await a.hit('jump', '查看燃料工艺')
  const plan = a.p.locator('[data-plan="8414"]')
  await plan.waitFor()
  assert.equal(await plan.locator('[data-line]').count(), 9)
  await shot(a, 'hydrogen', 800)
  await a.hit('jump', '前往设施生产')
  await a.wait(() => messages.workshop?.pages?.stead?.plan?.units === 40)
  const m = (await a.peek()).pages.stead.plan
  assert.equal(m.unadjusted[7112], 450)
  assert.equal(m.unadjusted[7688], 350)
  assert.ok(!m.why, m.why)
  const order = await a.quote('yardBuild')
  assert.ok(order.key, order.blocked)
  await shot(a, 'bill')
  const start = await a.sign('yardBuild')
  const j = start.pages.stead.jobs.at(-1)
  assert.equal(j.product, 8414)
  assert.equal(j.until - j.since, m.seconds)
  console.log('Fuel line in progress', m.seconds, j.units)
  if (process.argv.includes('--deliver')) {
    const pick = a.qFor('yardDeliver').first()
    await pick.scrollIntoViewIfNeeded()
    assert.ok(await pick.isDisabled())
    await shot(a, 'job')
    await a.p.waitForFunction(
      () =>
        Array.from(document.querySelectorAll('[data-cmd="quote"]')).some(
          (q) => q.dataset.meta?.includes('yardDeliver') && !q.disabled,
        ),
      null,
      { timeout: (m.seconds + 45) * 1000 },
    )
    const claim = await a.quote('yardDeliver')
    assert.ok(claim.key, claim.blocked)
    assert.equal(claim.changes[8414], 40)
    await shot(a, 'delivered')
    const stock = await a.sign('yardDeliver')
    assert.equal(stock.stock[8414], 80)
    await a.hit('postTab', '装配')
    await card.locator('[data-grade="8414"] button').click()
    await a.input('blocks', 40)
    const filled = await a.trade('yardFuel')
    assert.equal(filled.stock[8414], 40)
    assert.equal(filled.pages.stead.settings.fuelMix[0], 64)
    await card.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await shot(a, 'reserve', 520)
    console.log('Manufactured and loaded 40 blocks')
  }
})
