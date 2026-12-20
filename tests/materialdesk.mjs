import assert from 'node:assert/strict'
import { scenario, shot } from './watchbench.mjs'

const measure = async (a) => {
  const overlap = await a.read(() =>
    Array.from(
      document.querySelectorAll(
        '.ct-window .mk-desk, .mk-desk li, .mk-desk .mk-bottom, .mk-dispatch, .mk-caption, .mk-heading, .mk-desk .ct-pads, .mk-bill,.mk-bill .ct-pair',
      ),
    )
      .filter((e) => e.offsetWidth > 0 && e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
  )
  assert.deepEqual(overlap, [])
}
await scenario('materialDesk', async (a) => {
  await a.shortcut('stead', 'o')
  const dest = await a.p.evaluate(() => messages.self.citadel)
  assert.ok(dest)
  await a.wait(() => messages.workshop?.pages?.stead?.current)
  if ((await a.peek()).pages.stead.current.id !== dest) await a.pick('chooseYard', dest)
  await a.hit('postTab', '工业')
  await a.pick('make:select', 6606)
  await a.wait(
    () =>
      messages.workshop?.item === 6606 &&
      messages.workshop?.pages?.stead?.plan?.desk?.picks?.length === 5,
  )
  const m = (await a.peek()).pages.stead.plan
  const card = a.p.locator('.ct-window .mk-desk')
  const draw = async (label, key) => {
    await a.set(label)
    await a.wait((k) => document.querySelector('.ct-window .mk-desk')?.dataset?.route === k, key)
    await measure(a)
  }
  assert.equal(await card.getAttribute('data-route'), 'local')
  assert.ok(await a.qFor('yardBuild').isDisabled())
  const preview = async (n) => {
    await a.input('runs', n)
    await a.hit('refresh', '计算配方')
    await a.wait((n) => messages.workshop?.pages.stead.plan?.batches === n, n)
    await card.waitFor()
  }
  await preview(48)
  const volume = (await a.peek()).pages.stead.plan
  const reduced = Object.keys(volume.unadjusted).filter((k) => volume.inputs[k] < volume.unadjusted[k])
  assert.ok(reduced.length)
  assert.equal(await card.locator('del').count(), reduced.length)
  await card.locator('li').last().scrollIntoViewIfNeeded()
  await measure(a)
  await shot(a, 'savings')
  await preview(1)
  await draw('仅个人仓', 'private')
  assert.ok(await a.qFor('yardBuild').isDisabled())
  await a.set('只看缺料')
  assert.equal(
    await card.locator('li').count(),
    Object.keys(m.desk.picks.find((v) => v.key === 'private').missing).length,
  )
  await shot(a, 'private')
  await a.set('显示全部')
  await draw('仅主站驳运', 'station')
  await draw('委托主站驳运', 'barge')
  await card.locator('[data-cmd=set]').filter({ hasText: '设施个人仓' }).first().click()
  await a.wait(() => document.querySelector('.mk-desk')?.dataset?.target === 'private')
  const batch = m.desk.picks.find((v) => v.key === 'barge')
  assert.ok(!batch.missing && batch.private && batch.port && batch.freight > 0)
  for (const [w, h] of [
    [390, 844],
    [690, 672],
    [1010, 724],
    [1600, 1000],
  ]) {
    await a.p.setViewportSize({ width: w, height: h })
    await a.p.waitForTimeout(145)
    await card.locator('.mk-dispatch').first().scrollIntoViewIfNeeded()
    await measure(a)
    await shot(a, 'load' + w)
  }
  await card.locator('li').last().scrollIntoViewIfNeeded()
  await shot(a, 'split')
  const key = 'yardBuild'
  const b = await a.peek()
  const q = await a.quote(key)
  assert.ok(q.key, q.blocked)
  assert.equal(q.factory.delivery, 'private')
  assert.equal(q.factory.feed, 'barge')
  assert.equal(q.charge, batch.freight + m.fee)
  for (const [id, n] of Object.entries(m.inputs)) {
    assert.equal(-(q.vault[id] || 0) - (q.changes[id] || 0), n)
  }
  await measure(a)
  await shot(a, 'bill')
  const cut = await a.sign(key)
  const j = cut.pages.stead.jobs.at(-1)
  assert.equal(cut.balance, b.balance - q.charge)
  assert.ok(j.private && j.product === 6606)
  assert.equal(j.until - j.since, m.seconds)
  for (const [id, n] of Object.entries(batch.private)) {
    assert.equal(cut.pages.stead.private?.[id] || 0, b.pages.stead.private[id] - n)
  }
  const pick = a.qFor('yardDeliver').filter({ hasText: '交付个人仓' })
  await pick.scrollIntoViewIfNeeded()
  assert.ok(await pick.isDisabled())
  await shot(a, 'queue')
  console.log('waiting for real job', j.until - j.since)
  await a.p.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('button')).some(
        (v) => v.textContent.includes('交付个人仓') && !v.disabled,
      ),
    null,
    { timeout: (m.seconds + 40) * 1000 },
  )
  const collection = await a.quote('yardDeliver', '交付个人仓')
  assert.ok(collection.key, collection.blocked)
  assert.equal(collection.charge, 0)
  assert.equal(collection.vault[6606], j.units)
  await shot(a, 'delivery')
  const result = await a.sign('yardDeliver')
  assert.equal(result.pages.stead.private[6606], (b.pages.stead.private?.[6606] || 0) + j.units)
  assert.equal(result.pages.stead.jobs?.length || 0, 0)
})
