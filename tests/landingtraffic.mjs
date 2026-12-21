import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { orbitalAddress } from '../web/reach.js'
const way = orbitalAddress(0, 7)
await game(
  async (pilot) => {
    const a = await pilot(1380, 888, 0)
    const b = await pilot(1220, 786, 1)
    const start = async (seat) => {
      const { p, wait, click } = seat
      await wait(() => messages.self?.action === 'idle' && messages.scene?.sector && !messages.self.docked)
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit), way)
      await click('#planet-call')
      await click('#planet-desk [data-globe=descent]')
      await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
      await click('#sw-landing [data-air=launch]')
      await wait(() => messages.self.descent?.phase === 'air', null, 46500)
    }
    await start(a)
    await a.p.keyboard.press('f')
    await a.wait(() => messages.self.descent?.phase === 'ground')
    await a.snapshot('harbour')
    await start(b)
    await b.wait(
      () => messages.self.descent.traffic?.length === 1 && messages.self.descent.risk?.includes('占用'),
    )
    await a.wait(() => messages.self.descent.traffic?.[0].phase === 'air')
    const check = await Promise.all(
      [a, b].map(({ p }) =>
        p.evaluate(() => {
          const d = messages.self.descent
          return { id: d.ref, other: d.traffic[0].key, visits: d.log.visits || 0 }
        }),
      ),
    )
    assert.equal(check[0].id, check[1].other)
    assert.equal(check[0].other, check[1].id)
    assert.equal(check[0].visits, 1)
    assert.equal(check[1].visits, 0)
    const signal = ({ p }) =>
      p.evaluate(async () => {
        const { deckSignal } = await import('./approachlights.js')
        const { Crust } = await import('./crust.js')
        const d = messages.self.descent
        const c = new Crust(messages.descentChart.chart)
        return deckSignal(c, 0, d, d.at)
      })
    assert.equal(await signal(a), 'parked')
    assert.equal(await signal(b), 'hold')
    const review = b.p.locator('.da-keyline [data-air=gear]')
    assert.match(await review.getAttribute('aria-label'), /占用/)
    assert.match(await review.innerText(), /复核/)
    assert(await review.isEnabled())
    await b.p.keyboard.press('f')
    await b.wait(() => messages.self.descent?.message?.includes('拒绝着陆'))
    await b.p.waitForTimeout(420)
    await b.snapshot('occupied')
    await a.p.keyboard.press('Y')
    await a.wait(() => messages.self.descent.target >= 13 && messages.self.descent.target < 16)
    await a.p.keyboard.press('o')
    await a.wait(() => document.querySelector('.da-watching'))
    await a.p.waitForTimeout(500)
    await a.snapshot('observation')
    await a.p.keyboard.press('Escape')
    await a.p.keyboard.press('f')
    await a.wait(() => messages.self.descent.phase === 'air')
    await a.p.keyboard.down('w')
    await a.wait(() => messages.self.descent.distance > 190)
    await a.p.keyboard.up('w')
    await a.p.keyboard.press('x')
    await b.wait(() => !messages.self.descent.risk)
    assert.equal(await review.getAttribute('aria-label'), '着陆')
    assert.equal(await signal(b), 'clear')
    await b.p.keyboard.press('f')
    await b.wait(() => messages.self.descent?.phase === 'ground')
    assert.equal(await signal(b), 'parked')
    await b.snapshot('cleared')
    console.log('PASS shared arrival, mutual transponders, protected pad, release, separate log')
  },
  {
    states: [
      { Orbit: way, X: 0, Z: 1 },
      { Orbit: way, X: 19, Z: 23 },
    ],
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)
