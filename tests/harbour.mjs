import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    const a = await charter(pilot, 0)
    const b = await charter(pilot, 1)
    const start = async (c) => {
      await c.shortcut('stead', 'o')
      await c.wait(
        () =>
          messages.workshop?.pages?.stead?.current?.id && !!document.querySelector('.ct-posthome .ct-gauge'),
      )
    }
    const current = async (c) => (await c.peek()).pages.stead
    const tab = async (c, k) =>
      c.p.locator('.ct-posttabs [data-cmd="postTab"]').filter({ hasText: k }).click()
    const refresh = async (c) => {
      const old = (await c.peek()).request.sequence
      await c.hit('refresh')
      await c.wait((i) => messages.workshop?.request.sequence > i, old)
    }
    await start(a)
    await a.stable('port')
    assert.equal((await current(a)).current.admin, true)
    await tab(a, '装配')
    await a.stable('bays')
    await a.input('blocks', 5)
    await a.trade('yardFuel')
    await a.pick('part:select', 5370)
    await a.trade('yardFit', '装配')
    await a.trade('yardDisable', 2)
    await a.trade('yardEnable')
    await a.trade('yardRemove', 2)
    await a.pick('part:select', 5462)
    await a.trade('yardFit', '装配')
    const q = await a.quote('yardRemove', 2)
    assert.ok(q.warning?.includes('损毁'))
    await a.hit('abort')
    await a.stable('rig')
    await tab(a, '仓库')
    await a.click('[data-key=w6606]')
    await a.input('storeLots', 9)
    await a.trade('yardKeep')
    await a.stable('locker')
    assert.equal((await current(a)).private[6606], 9)
    await tab(a, '交易')
    await a.input('askPrice', 619)
    await a.input('sellLots', 7)
    await a.trade('yardList')
    await a.stable('seller')
    await start(b)
    assert.equal((await current(b)).current.admin, false)
    assert.equal((await current(b)).locker, undefined)
    assert.equal(await b.p.locator('.ct-posttabs button').filter({ hasText: '管理' }).count(), 0)
    await tab(b, '交易')
    const o = (await current(b)).settings.stalls[0]
    await b.input('buy' + o.ref, 4)
    const money = (await b.peek()).balance
    await b.stable('buyer')
    await b.trade('yardDeal')
    assert.equal((await b.peek()).balance, money - 4 * 619)
    assert.equal((await current(b)).private[6606], 4)
    await refresh(a)
    await a.trade('yardCancel')
    assert.equal((await current(a)).private[6606], 5)
    await tab(a, '管理')
    await a.input('permit', 'ub222222222222222')
    await a.trade('yardGuest', '拒绝')
    await refresh(b)
    assert.equal((await current(b)).current.allowed, false)
    await tab(b, '仓库')
    await b.input('storeLots', 4)
    await b.trade('yardTake')
    assert.equal((await b.peek()).stock[6606], 4)
    await a.trade('yardGuest', '移除')
    await tab(a, '工业')
    await a.pick('make:select', 6606)
    await a.wait(
      () => messages.workshop?.pages?.stead?.plan?.service === 'forge' && messages.workshop.item === 6606,
    )
    await a.stable('job')
    for (let i = 0; i < 15; i++) {
      if (!(await a.qFor('dealer').filter({ hasText: '补齐' }).count())) break
      await a.trade('dealer', '补齐')
    }
    await a.trade('yardBuild')
    assert.ok((await current(a)).jobs.some((j) => j.product === 6606 && j.units > 0))
    await a.stable('industry')
    for (const [width, height] of [
      [320, 640],
      [768, 710],
      [1280, 830],
    ]) {
      await a.p.setViewportSize({ width, height })
      for (const k of ['总览', '装配', '部署', '管理', '交易', '仓库', '工业', '资产转移']) {
        await tab(a, k)
        await a.p.waitForTimeout(110)
        await a.stable(k + width)
      }
    }
    console.log('harbour passed')
  },
  await chartworld('yard'),
)
