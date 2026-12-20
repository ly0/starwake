import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { board, scenario, shot, fire, release, fit } from './watchbench.mjs'

const rack = (a, index) => a.p.locator('[data-bp=rack]').nth(index).click()
await scenario('arcChain', async (a, b) => {
  await board(a)
  await a.wait(() => messages.self.defenseDeck?.spec.arcCount === 10)
  assert.equal(await a.p.locator('[data-bp=repeat]').count(), 0)
  await fit(a, 'ready')
  await shot(a, 'ready', 600)
  await fire(a, 'lock')
  await a.wait(() => messages.self.defenseDeck.contacts.some((t) => t.arc?.length === 5), null, 30000)
  await shot(a, 'path')
  await a.p.keyboard.press('Shift+F1')
  assert.equal(await a.read(() => document.querySelector('#gun-relief').open), false)
  await fire(a, 'once')
  await a.wait(() => document.querySelectorAll('#gun-relief[open] [data-watchlist] li').length === 5)
  await shot(a, 'consent')
  await a.p.keyboard.press('Escape')
  const energy = await a.read(() => messages.self.defenseDeck.spec.energy)
  await a.p.keyboard.press('F1')
  await a.click('#gun-relief [data-bp=authorize]')
  await a.wait(
    () =>
      document.querySelector('#world').dataset.bombs === 'fortArc' &&
      messages.self.defenseDeck.racks[0].next > 0,
  )
  await b.wait(() =>
    document.querySelector('#battery-warning:not([hidden])')?.innerText.includes('首击'),
  )
  assert.ok(energy - (await a.read(() => messages.self.defenseDeck.spec.energy)) > 150000)
  const warning = await b.read(() => messages.scene.hazards.find((h) => h.shape === 'fortArc'))
  assert.equal(warning.arc.length, 5)
  assert.ok(warning.fuseMS > 0 && warning.fuseMS <= 13750)
  await Promise.all([shot(a, 'warmup', 500), shot(b, 'threat', 600)])
  await a.p.keyboard.press('x')
  await a.wait(() => document.querySelector('#world').dataset.bombs === 'arcHit', null, 35000)
  await shot(a, 'discharge', 20)
  await b.wait(() => messages.self.class === 214, null, 35000)
  await b.wait(() => document.querySelector('#battery-warning').hidden)
  await a.wait(() => !messages.self.defenseDeck.contacts.some((t) => t.capital))
  await Promise.all([shot(a, 'cooling'), shot(b, 'pod')])
  await release(a)
  await board(a)
  assert.ok(await a.read(() => messages.self.defenseDeck.racks[0].next > 450000))
  await fit(a, 'reclaim')
})
await scenario('arcBasic', async (a) => {
  await board(a)
  await fire(a, 'lock')
  await a.wait(() => messages.self.defenseDeck.contacts.some((t) => t.arc?.length === 1), null, 30000)
  assert.equal(await a.read(() => messages.self.defenseDeck.spec.arcCount), 5)
  for (const [width, height] of [
    [1366, 768],
    [986, 740],
    [832, 700],
    [390, 844],
    [684, 397],
  ]) {
    await a.p.setViewportSize({ width, height })
    if (width === 832) await fire(a, 'mag')
    await shot(a, 'basic' + width)
    await fit(a, 'basic' + width)
  }
})
await scenario('arcLaw', async (a) => {
  await board(a)
  assert.match(await a.read(() => messages.self.defenseDeck.racks[0].block), /高安/)
  assert.ok(await a.p.locator('[data-bp=once]').isDisabled())
  await shot(a, 'protected')
})
await scenario('arcCivil', async (a) => {
  await board(a)
  await fire(a, 'lock')
  await a.wait(() => messages.self.defenseDeck.contacts.some((t) => t.left === 0), null, 45000)
  await shot(a, 'civil')
  assert.ok(await a.p.locator('[data-bp=once]').isDisabled())
  assert.match(await a.p.locator('.bp-permit').innerText(), /旗舰/)
  await rack(a, 1)
  await fire(a, 'once')
  await a.wait(() => document.querySelector('#gun-relief[open] [data-watchlist] li'))
  assert.match(await a.p.locator('#gun-relief').innerText(), /24\.6/)
  await shot(a, 'field')
})

if (!process.env.SW_WALL_CASE || process.env.SW_WALL_CASE === 'market') {
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot, 0, 1500, 940)
      await a.shortcut('market', 'r')
      await a.input('match', '天弧')
      await a.wait(() => document.querySelector('.ct-lot[data-id="8334"]'))
      assert.equal(await a.p.locator('.ct-lot').count(), 4)
      for (const [id, hint] of [
        [5399, '13.75 秒'],
        [5468, '+600%'],
        [5485, '+500%'],
        [8334, '建筑毁灭武器操控'],
      ]) {
        await a.click('.ct-lot[data-id="' + id + '"]')
        await a.wait((n) => messages.workshop.item === n, id)
        await a.set('属性')
        const content = await a.p.locator('#content').innerText()
        assert.ok(content.includes(hint), content.slice(-840))
        assert.doesNotMatch(content, /NaN|undefined|jumpExtra|flakReachPct|primeMS/)
        await shot(a, 'model' + id, id === 5399 ? 2600 : 1050)
      }
      await a.set('买卖')
      await a.wait(() => !!document.querySelector('.ct-orders'))
      await a.input('units', 1)
      await a.trade('dealer')
      await a.wait(() => messages.workshop.stock?.[8334] === 1)
      assert.deepEqual(errors, [])
      console.log('PASS arc equipment sheets and course purchase')
    },
    { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true, Credits: 1000000000 }] },
  )
}
