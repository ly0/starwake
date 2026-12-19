import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { shelters } from '../web/reach.js'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    const { p, stable, set, shortcut, peek, trade, wait, quote, sign } = a
    await wait(() => messages.self?.docked)
    const enter = async () => {
      await shortcut('clinic', 'n')
      await set('医疗母港')
      await wait(() => document.querySelector('[data-ward-home]'))
      return (await peek()).pages.ward
    }
    const initial = await enter(),
      at = (await peek()).port
    assert.equal(Math.floor(initial.home / 4096), shelters[3].way)
    assert.equal(Math.floor(at / 4096), shelters[1].way)
    assert.equal(initial.kept[0].craft, 2)
    assert.equal(initial.kept[0].port, 0)
    await stable('home')
    const q = await quote('ward', '登记本站')
    assert.match(q.warning, /没有星门/)
    await stable('confirm')
    await sign('ward')
    assert.equal((await peek()).pages.ward.home, at)
    await trade('ward', '恢复学院母港')
    assert.equal((await peek()).pages.ward.home, initial.school)
    await trade('ward', '远程登记')
    assert.equal((await peek()).pages.ward.home, 0)
    await trade('ward', '登记本站')
    const w = (await peek()).pages.ward
    assert.ok(w.cooldown > (await peek()).time + 364 * 86400)
    assert.equal((await peek()).pages.academic.file.cooldown || 0, 0)
    for (const [width, height] of [
      [320, 642],
      [390, 860],
      [820, 585],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height })
      await stable('medical' + width)
    }
    await p.reload()
    await wait(() => messages.self?.docked && document.querySelector('#services [data-act=seaDocks]'))
    assert.deepEqual(await enter(), w)
    assert.deepEqual(errors, [])
    console.log('home port', w, 'PASS')
  },
  await chartworld('clinicward'),
)
