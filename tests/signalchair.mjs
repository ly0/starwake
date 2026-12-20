import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { board, scenario, shot, fire, release, fit } from './watchbench.mjs'
const rack = (a, index) => a.p.locator('[data-bp=rack]').nth(index).click()
const lock = async (a) => {
  await fire(a, 'lock')
  await a.wait(() => messages.self.defenseDeck.contacts.some((t) => t.left === 0), null, 72000)
}
const lit = async (a) => a.wait(() => +document.querySelector('#world').dataset.projections > 0)
await scenario('signalRack', async (a, b) => {
  await board(a)
  assert.equal(await a.p.locator('.phase-codes button').count(), 4)
  await fit(a, 'ready')
  assert.ok(await a.p.locator('[data-bp=once]').isDisabled())
  await lock(a)
  const stage = await a.read(() => messages.self.defenseDeck.contacts.find((t) => t.left === 0))
  assert.equal(stage.channel, 4)
  assert.equal(stage.projections.length, 3)
  await shot(a, 'sweep')
  await a.click('.phase-codes [data-item="8338"]')
  await fire(a, 'load')
  await a.wait(
    () =>
      messages.self.defenseDeck.racks[0].clip.charge === 8338 &&
      !messages.self.defenseDeck.racks[0].loading,
  )
  await a.wait(() => document.querySelector('.phase-eval b').textContent === '100%')
  await shot(a, 'preset')
  await fire(a, 'repeat')
  await a.wait(() => messages.self.defenseDeck.racks[0].beam?.hit)
  await b.wait(() => messages.self.waves?.jammed)
  await Promise.all([lit(a), lit(b)])
  await fit(a, 'jam')
  await shot(a, 'jam')
  await fire(a, 'halt')
  await rack(a, 1)
  await fire(a, 'load')
  await a.wait(
    () =>
      messages.self.defenseDeck.racks[1].clip.charge === 8339 &&
      !messages.self.defenseDeck.racks[1].loading,
  )
  await shot(a, 'focus')
  await fire(a, 'once')
  await b.wait(() => messages.self.waves?.scram && messages.self.waves?.held)
  await rack(a, 2)
  await fire(a, 'once')
  await b.wait(() => messages.self.waves?.web === 75)
  await fit(a, 'clamp')
  await Promise.all([shot(a, 'grip'), shot(b, 'victim')])
  await b.click('#ew-summary')
  await b.wait(() => document.querySelectorAll('#ew-report .ew-row[data-source]').length >= 2)
  await shot(b, 'received')
  await fire(a, 'unlock')
  await b.wait(
    () => !messages.self.waves?.held && !messages.self.waves?.jammed && !messages.self.waves?.web,
  )
  await shot(a, 'wait')
  await release(a)
  await board(a)
  const v = await a.read(() => messages.self.defenseDeck.racks)
  assert.equal(v[1].clip.units, 1)
  assert.ok(v[1].next > 0)
  assert.ok(!v[1].beam)
})
await scenario('signalFocus', async (a, b) => {
  await board(a)
  await lock(a)
  await fire(a, 'repeat')
  await b.wait(() => messages.self.waves?.in?.some((x) => x.effect === 'distort'))
  await shot(a, 'distort')
  await rack(a, 1)
  await fire(a, 'repeat')
  await rack(a, 2)
  await fire(a, 'repeat')
  await b.wait(() => messages.self.waves?.in?.length === 3)
  await fit(a, 'all')
  await b.click('#ew-summary')
  await b.wait(() => document.querySelectorAll('#ew-report .ew-row[data-source]').length === 3)
  assert.match(await b.p.locator('#ew-report').innerText(), /复合武器扰断/)
  assert.match(await b.p.locator('#ew-report').innerText(), /雷达感应强度/)
  await Promise.all([shot(a, 'dampen'), shot(b, 'stack')])
  await release(a)
  await b.wait(() => !messages.self.waves?.in?.length)
})
await scenario('signalReach', async (a, b) => {
  await board(a)
  await b.p.keyboard.press('Alt+f')
  const stat = b.p.locator('.ft-stat[data-key="target"]')
  await stat.waitFor({ state: 'attached' })
  if (!(await stat.getByText('锁定距离', { exact: true }).isVisible()))
    await stat.locator('[data-do=ftFold]').click()
  await stat.getByText('雷达感应强度 · 船体').waitFor({ state: 'visible' })
  assert.match(await stat.innerText(), /41/)
  await stat.scrollIntoViewIfNeeded()
  await shot(b, 'fit')
  await b.close()
  await lock(a)
  await a.wait(() => document.querySelector('.phase-eval b').textContent.includes('30.5%'))
  await shot(a, 'loss')
  await fire(a, 'repeat')
  await a.wait(() => messages.self.defenseDeck.racks[0].beam?.hit)
  await fit(a, 'falloff')
  await rack(a, 1)
  await shot(a, 'bloom')
  await fire(a, 'once')
  await a.wait(() => messages.self.defenseDeck.racks[1].beam?.hit)
  await release(a)
})
await scenario('signalGuard', async (a) => {
  await board(a)
  await lock(a)
  assert.ok(await a.p.locator('[data-bp=once]').isDisabled())
  await shot(a, 'law')
  for (const [width, height] of [
    [1366, 768],
    [986, 740],
    [832, 700],
    [390, 844],
    [684, 397],
  ]) {
    await a.p.setViewportSize({ width, height })
    if (width === 832) await fire(a, 'mag')
    await shot(a, 'viewport' + width)
    await fit(a, 'viewport' + width)
  }
})
if (!process.env.SW_WALL_CASE || process.env.SW_WALL_CASE === 'market') {
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot, 0, 1500, 940)
      await a.shortcut('market', 'r')
      await a.input('match', '港防电子战')
      await a.wait(() => document.querySelector('.ct-lot[data-id="8340"]'))
      assert.equal(await a.p.locator('.ct-lot').count(), 19)
      for (const [id, hint] of [
        [5360, '基础干扰强度'],
        [5352, '导弹飞行时间'],
        [8339, '近距扰频'],
        [8340, '建筑电子系统'],
      ]) {
        await a.click('.ct-lot[data-id="' + id + '"]')
        await a.wait((n) => messages.workshop.item === n, id)
        await a.set('属性')
        const content = await a.p.locator('#content').innerText()
        assert.ok(content.includes(hint), content.slice(-840))
        assert.doesNotMatch(
          content,
          /NaN|undefined|jamPower|scramReachPct|flightPct|recastMS|tune|cutDrive/,
        )
        await shot(a, 'model' + id, id === 5360 ? 2600 : 1050)
      }
      await a.set('买卖')
      await a.wait(() => !!document.querySelector('.ct-orders'))
      await a.input('units', 1)
      await a.trade('dealer')
      await a.wait(() => messages.workshop.stock?.[8340] === 1)
      assert.deepEqual(errors, [])
      console.log('PASS signal equipment sheets and course purchase')
    },
    { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true, Credits: 1000000000 }] },
  )
}
