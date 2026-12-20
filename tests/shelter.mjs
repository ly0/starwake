import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
import { shelters, realmOf } from '../web/reach.js'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    const { p, stable, wait, read, open, snapshot } = a
    await wait(() => messages.scene?.sector?.name === '沉舟海')
    await open('map')
    await a.set('深空港')
    await wait(() => document.querySelectorAll('[data-shelter]').length === 4)
    await stable('ports')
    const anchor = await read(() => messages.scene.sector.id)
    for (const [width, height] of [
      [390, 844],
      [320, 640],
      [820, 570],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height })
      await stable('harbor' + width)
    }
    const n = +(process.env.SW_PIER || 1),
      site = shelters[n]
    assert.equal(realmOf(anchor, site.way), 6694)
    await p
      .locator('[data-shelter="' + n + '"] [data-cmd="signal"]')
      .filter({ hasText: '停靠' })
      .click()
    await wait(() => !document.querySelector('#dialog[open]'))
    await wait((i) => messages.scene?.sector?.orbit === i, site.way, 130000)
    await wait(() => messages.self?.docked, null, 70000)
    await p.waitForTimeout(1400)
    await snapshot('docked')
    await open('map')
    await a.set('深空港')
    await stable('berthed')
    await a.hit('jump', '本地市场')
    await a.arrive('market')
    await a.wait(() => messages.workshop?.item === 7017)
    await stable('boards')
    const x = await a.peek()
    assert.equal(x.port, anchor + site.way * 4096)
    assert.ok(x.port > 2 ** 32)
    assert.equal(x.orders.length, 1)
    assert.equal(x.orders[0].sector, anchor + shelters[0].way * 4096)
    await a.trade('dealer')
    await a.close()
    await wait(() => !messages.self.portClock?.hold)
    await p.keyboard.press('d')
    await wait(() => !messages.self?.docked)
    await p.waitForTimeout(2150)
    await snapshot('outside')
    await wait(() => !messages.self.portClock?.hold)
    await a.click('#deep-card [data-act=dock]')
    await wait(() => messages.self?.docked, null, 35000)
    assert.deepEqual(errors, [])
    console.log('sea port', n, x.port, x.orders[0], 'PASS')
  },
  await chartworld('shelter'),
)
