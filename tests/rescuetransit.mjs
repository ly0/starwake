import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
// The ship's medical manifest belongs to the pilot. It must not be
// transferred to a new incident at a different station or lost in transit.
const gate = gateKey(0, 16),
  way = gateWay(0, 16)
await game(
  async (pilot, errors) => {
    const { p, click, snapshot, wait } = await pilot(1560, 935, 0)
    const desk = () => p.keyboard.press('Alt+k')
    const rx = (name) => '#rescue [data-rx="' + name + '"]'
    const pending = async () => {
      await wait(() => messages.brief?.career?.rescue?.mask === 1, null, 20000)
      assert.equal(await p.evaluate(() => messages.self.credits), 28500)
      assert.equal(await p.evaluate(() => messages.brief.career.rescue.incident), incident)
    }
    await desk()
    await click(rx('answer'))
    await wait(() => messages.scene.rescue)
    const incident = await p.evaluate(() => messages.scene.rescue.id)
    await click(rx('follow'))
    await wait(() => document.querySelector('#rescue [data-slot="0"]:enabled'), null, 44000)
    await click('#rescue [data-slot="0"]')
    await pending()
    await click(rx('close'))
    await click('#rows [data-hop="' + gate + '"]')
    await click('#commands [data-flyto=warp]')
    await wait((i) => messages.scene.sector.orbit === i && messages.self.action === 'idle', way, 42000)
    assert.equal(await p.evaluate(() => messages.scene.rescue), undefined)
    await pending()
    await desk()
    assert(await p.locator(rx('ports')).isVisible())
    assert(!(await p.locator(rx('deliver')).isVisible()))
    await snapshot('rescue-gate')
    await click(rx('close'))
    await click('#rows [data-select="' + gate + '"]')
    await p.keyboard.press('d')
    await wait(() => messages.scene.sector.id === 16 && messages.self.action === 'idle', null, 54000)
    await pending()
    await p.reload()
    await wait(() => messages.scene?.sector.id === 16, null, 18000)
    await pending()
    await click('#modules [data-act=dock]')
    await wait(() => messages.self.docked, null, 76000)
    await pending()
    await click('.dock-rescue')
    await wait(() => document.querySelector('#rescue[data-people="4"][data-stage=arrival]'))
    await snapshot('rescue-foreign')
    await click(rx('deliver'))
    await wait(() => messages.self.credits === 30050 && messages.brief.career.rescue.saved === 4)
    assert.equal(await p.evaluate(() => messages.scene.sector.id), 16)
    await p.reload()
    await wait(() => messages.brief?.career?.rescue?.saved === 4 && messages.self?.credits === 30050)
    assert.equal(await p.locator('.dock-rescue').count(), 0)
    await desk()
    assert(!(await p.locator(rx('answer')).isVisible()))
    assert(!(await p.locator(rx('deliver')).isVisible()))
    assert.deepEqual(errors, [])
    console.log('PASS station to gate to new system, two reconnects, remote hand-off, 1550 CR once and resupply')
  },
  { states: [{}] },
)
