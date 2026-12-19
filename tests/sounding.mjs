import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
import { seaAddress } from '../web/reach.js'
await game(
  async (pilot) => {
    const a = await charter(pilot, 0),
      { p, click, wait, open, hit, read, shortcut, arrive, set, stable, snapshot } = a
    await wait(() => messages.scene?.sector.family?.bodies.length > 0)
    const family = await read(() => messages.scene.sector.family)
    const n = 1 + family.bodies.findIndex((b) => b[2] > 0)
    assert.ok(n >= 1)
    const go = async (j) => {
      await a.pick('seaPick', seaAddress(n, j))
      await stable('chosen' + j)
      await hit('signal', j ? '跃迁至卫星' : '跃迁至行星')
      await wait((k) => messages.scene.sector.orbit === k, seaAddress(n, j), 62000)
      await wait(() => messages.self.action === 'idle', null, 27000)
      await p.waitForTimeout(590)
      await snapshot('around' + j)
    }
    await shortcut('survey', 'x')
    await wait(() => messages.survey.hole?.return)
    assert.equal((await read(() => messages.survey.passages))[0].trips, 1)
    await hit('signal', '记录返程')
    await wait(() => messages.brief?.career?.markers?.some((r) => r.orbit === messages.scene.sector.orbit))
    await hit('jump', '虫洞航图')
    await a.arrive('soundchart')
    await wait(() => document.querySelector('#sea-display')?.width > 200)
    await stable('system')
    await set('通行记录')
    await wait(() => document.querySelectorAll('.ct-chartend').length === 2)
    await stable('chart')
    await set('本地星图')
    await p
      .locator('.ct-tracklist button')
      .nth(n - 1)
      .click()
    await go(0)
    await open('map')
    await wait(() => document.querySelector('#sea-display')?.height > 150)
    await set('卫星群')
    await go(1)
    await p.keyboard.press(';')
    await wait(() => document.querySelector('#sea-display'))
    for (const width of [320, 580, 1024, 1440]) {
      await p.setViewportSize({ width, height: 821 })
      await p.waitForTimeout(300)
      await stable('map' + width)
    }
    assert.equal(await p.locator('#rows [data-hop]').count(), 0)
    console.log('outer chart, passage history, planet and satellite warp ok')
  },
  await chartworld('night'),
)
