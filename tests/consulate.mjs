import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import { exchangeDocks } from '../web/reach.js'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    const { p, wait, click, stable, snapshot, trade, hit, set, arrive, close } = a
    p.on('pageerror', (e) => console.error(e.stack?.slice(0, 460)))
    const hud = async () => {
      await wait(() => document.querySelector('#deep-card [data-act="barterVisit"]'))
    }
    const enter = async () => {
      await hud()
      await click('#deep-card [data-act="barterVisit"]')
      await arrive('consulate')
    }
    await hud()
    await p.waitForTimeout(1900)
    await wait(() =>
      performance.getEntriesByType('resource').find((r) => r.name.endsWith('/soundings/7604.bin')),
    )
    await snapshot('gallery')
    await p.keyboard.press('Shift+F10')
    await wait(() => document.querySelector('#sky-menu [data-sky-op="consulate"]'))
    await snapshot('index')
    await click('#sky-menu [data-sky-op="consulate"]')
    await arrive('consulate')
    await wait(() => messages.workshop?.pages.consulate?.ready)
    assert.equal(await p.locator('.ct-contract-line').count(), 10)
    for (const [width, height] of [
      [320, 606],
      [390, 844],
      [768, 620],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(500)
      await stable('barter-' + width)
    }
    await hit('pilot', '跟随镜头')
    await p.waitForTimeout(2350)
    await snapshot('customs')
    await enter()
    const one = await trade('barter')
    assert.equal(one.cargo[7316], 1)
    assert.equal(one.cargo[7164], undefined)
    assert.equal(one.cargo[7315], 255)
    await set('考古馆')
    await set('风候')
    await hit('signal', '跃迁至考古馆')
    await close()
    await wait((next) => messages.scene?.sector?.orbit === next, exchangeDocks[1].way, 95000)
    await p.waitForTimeout(2500)
    await snapshot('archive')
    await wait(() =>
      performance.getEntriesByType('resource').find((r) => r.name.endsWith('/soundings/7605.bin')),
    )
    await enter()
    const desk = (await a.peek()).pages.consulate
    console.log('arrival', desk)
    assert(Math.abs(desk.km - 7) < 0.1 && !desk.ready, 'range ' + desk.km)
    if (desk.km > 5) {
      await hit('pilot', '接近交易馆')
      await wait(() => messages.self?.action === 'approach')
      await enter()
    }
    await wait(() => messages.workshop?.pages.consulate?.ready, null, 110000)
    const reached = (await a.peek()).pages.consulate
    assert(reached.ready && reached.km <= 5)
    console.log('in reach', reached.km)
    await hit('pilot', '跟随镜头')
    await p.waitForTimeout(2000)
    await snapshot('library')
    await enter()
    await set('风候')
    const two = await trade('barter')
    assert.equal(two.cargo[7317], 1)
    assert.equal(two.cargo[7315], 230)
    await set('回波分辨')
    const item = await trade('barter')
    assert.equal(item.cargo[7328], 1)
    assert.equal(item.cargo[7315], undefined)
    await stable('special')
    await hit('jump', '检查先修技能')
    await arrive('course')
    await wait(() => messages.workshop?.item === 7328)
    await stable('study')
    const learned = await trade('inject')
    assert.equal(learned.cargo[7328], undefined)
    assert.equal(learned.cargo[7317], 1)
    assert.deepEqual(errors, [])
    console.log('PASS consulate', item.cargo)
  },
  await chartworld('consulate'),
)
