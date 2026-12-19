import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot),
      b = await charter(pilot, 1)
    const tab = async (c, name) =>
      c.p.locator('.ct-posttabs button').filter({ hasText: name }).first().click()
    await a.shortcut('stead', 'o')
    await a.wait(() => messages.workshop?.pages.stead?.current?.admin)
    await tab(a, '部署')
    await a.pick('base:select', 5024)
    await a.input('naming', '彗尾 · 深空共同勘测')
    await a.stable('checkin')
    await a.trade('yardDeploy', '组装存证柜')
    await a.wait(() => messages.workshop?.pages.stead?.current?.indoor)
    const cabin = (await a.peek()).pages.stead.current
    assert.equal(cabin.ref, '')
    assert.equal(cabin.policy, 'private')
    await tab(a, '仓库')
    await a.click('[data-key=w6606]')
    await a.input('storeLots', 9)
    await a.trade('yardKeep')
    assert.equal((await a.peek()).pages.stead.settings.seals[6606], 9)
    await a.input('storeLots', 3)
    await a.trade('yardFree')
    await a.stable('sealed')
    await tab(a, '管理')
    await a.input('permit', 'ub222222222222222')
    await a.trade('yardGuest', '允许访问')
    await a.stable('permissions')
    await b.shortcut('stead', 'o')
    await b.wait(() => messages.workshop?.pages.stead?.list?.some((x) => x.indoor))
    if ((await b.peek()).pages.stead.current?.id !== cabin.id) await b.pick('chooseYard', cabin.id)
    await b.wait(() => messages.workshop?.pages.stead?.current?.indoor)
    assert.equal((await b.peek()).pages.stead.settings.register, undefined)
    assert.equal(await b.p.locator('.ct-record').count(), 0)
    await tab(b, '仓库')
    await b.input('storeLots', 4)
    assert.ok(await b.qFor('yardTake').isDisabled())
    await b.input('storeLots', 3)
    await b.trade('yardTake')
    assert.equal((await b.peek()).stock[6606], 3)
    await b.stable('guest')
    await tab(a, '存证')
    await a.wait(() => messages.workshop?.pages.stead?.settings?.register?.at(-1)?.key === 'yardTake')
    await a.stable('history')
    await a.input('historyFind', 'ub222222222222222')
    assert.equal(await a.p.locator('.ct-record li').count(), 2)
    await a.pick('historyType', 'yardTake')
    assert.equal(await a.p.locator('.ct-record li').count(), 1)
    for (const [width, height] of [
      [390, 844],
      [320, 628],
      [800, 580],
    ]) {
      await a.p.setViewportSize({ width, height })
      await a.stable('log' + width)
    }
    assert.deepEqual(errors, [])
    console.log('station consent and sealed inventory PASS')
  },
  await chartworld('cabinet'),
)
