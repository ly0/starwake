import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { orbitalAddress } from '../web/reach.js'
const address = orbitalAddress(0, 10)
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1512, 944, 0)
    let lodes = false
    p.on('response', (response) => {
      if (new URL(response.url()).pathname.endsWith('/media/descent/lodes.bin') && response.ok()) lodes = true
    })
    const shot = async (name, ms = 370) => {
      await p.waitForTimeout(ms)
      await snapshot(name)
    }
    const act = (key) => click('#sw-landing [data-air="' + key + '"]:visible')
    await wait(
      (way) =>
        messages.self &&
        messages.scene?.sector.orbit === way &&
        document.querySelector('#deep-card [data-act=landingDesk]'),
      address,
    )
    assert.match(await p.innerText('#deep-card'), /白鹿径 VI/)
    assert.match(await p.innerText('#deep-card'), /7,964 km/)
    assert.match(await p.innerText('#deep-card'), /净空确认后按 F/)
    await shot('above', 950)
    assert(await p.isVisible('#ls-mode'))
    await click('#ls-size')
    await wait(() => document.querySelector('#ls-detail:not([hidden])'))
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready'))
    await act('close')
    await p.keyboard.press('Shift+l')
    await wait(() => document.querySelector('#planet-desk[open] [data-globe=descent]')?.hidden === false)
    assert.match(await p.innerText('.pd-note'), /母舰留在太空/)
    assert.equal(await p.locator('.pd-offset').isVisible(), false)
    await shot('access', 1030)
    await click('#planet-desk [data-globe=descent]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    assert.equal(await p.evaluate(() => messages.descentChart.chart.terrain), 7)
    assert.ok((await p.locator('.da-captioning').innerText()).includes('白鹿径 VI'))
    assert(await p.isVisible('#sw-landing .da-approach-note'))
    assert.match(await p.innerText('.da-approach-note'), /F/)
    await shot('brief', 1620)
    const focus = p.locator('#sw-landing .da-focus')
    const command = (key) => focus.locator('[data-air="' + key + '"]')
    await act('launch')
    await wait(() => messages.self.descent?.phase === 'depart')
    assert.match(await focus.innerText(), /脱离母舰/)
    assert.equal(await focus.locator('button:visible').count(), 0)
    await p.keyboard.press('x')
    assert.match(await p.locator('#sw-landing .da-notice').innerText(), /等待交接/)
    await wait(() => messages.self.descent?.phase === 'coast')
    assert.match(await focus.innerText(), /自动下降/)
    assert.equal(await focus.locator('button:visible').count(), 1)
    assert(await command('brake').isEnabled())
    await wait(() => messages.self.descent?.phase === 'entry', null, 29000)
    await wait(() => document.querySelector('#sw-landing .da-rail')?.getAttribute('aria-valuenow') > 0)
    assert.match(await focus.innerText(), /引导进近[\s\S]*低空悬停[\s\S]*8\.1 km/)
    assert(!/W S|调速/.test(await focus.innerText()))
    assert(await command('gear').isHidden())
    assert(await command('orbit').isVisible())
    assert(await command('brake').isVisible())
    assert.equal(await focus.locator('button:visible').count(), 2)
    await shot('entry', 4110)
    await shot('veil', 2880)
    await p.keyboard.press('m')
    assert(await p.locator('#sw-landing .da-touch').isHidden())
    await p.keyboard.press('m')
    await act('map')
    assert(await p.locator('#sw-landing .da-auto [data-air=plot]').isDisabled())
    await act('hide')
    await p.keyboard.press('f')
    assert.match(await p.locator('#sw-landing .da-notice').innerText(), /净空确认/)
    // An input held during approach must not open the throttle on handover.
    await p.keyboard.down('w')
    await p.keyboard.down('Shift')
    await wait(() => messages.self.descent.phase === 'air', null, 20500)
    await p.waitForTimeout(990)
    const motion = await p.evaluate(() => {
      const { throttle, groundSpeed, boost } = messages.self.descent
      return [throttle, groundSpeed, !!boost]
    })
    assert.deepEqual(motion, [0, 0, false])
    const products = await p.evaluate(() => messages.descentChart.supplies.map((q) => q.id))
    assert.deepEqual(products, [6934, 6936, 6940, 6941, 6942])
    assert.ok(lodes)
    await p.keyboard.up('w')
    await p.keyboard.up('Shift')
    assert(await p.locator('#sw-landing .da-notice').isHidden())
    assert(await command('gear').isVisible())
    assert.match(await focus.innerText(), /净空确认/)
    await shot('hold', 900)
    assert(await p.isHidden('#ls-panel'))
    assert.equal(await p.locator('#local-scope [data-select]').count(), 0)
    assert.equal(await p.locator('#radar').getAttribute('data-range'), null)
    await p.keyboard.press('f')
    await wait(() => messages.self.descent.phase === 'settle')
    assert.match(await focus.innerText(), /中止着陆/)
    await shot('skids', 1740)
    await wait(() => messages.self.descent.phase === 'ground')
    await shot('deck', 1690)
    await act('map')
    await wait(() => document.querySelector('.da-waylist [data-fix="8"]'))
    await shot('map', 1180)
    await click('.da-waylist [data-fix="8"]')
    await wait(() => messages.self.descent.target === 8)
    await act('hide')
    await p.keyboard.press('c')
    await wait(() => messages.self.descent.reading === 8)
    await shot('survey', 1040)
    await wait(() => messages.self.descent.log.seen & 32)
    await act('book')
    await wait(() => messages.fieldDirectory?.visits === 1)
    await shot('book')
    await p.keyboard.press('j')
    const readout = p.locator('.da-bio')
    await p.keyboard.press('o')
    await wait(() => document.querySelector('.da-watching .da-sample'))
    assert.match(await readout.innerText(), /光藻簇/)
    assert.match(await readout.innerText(), /已封存/)
    assert(await readout.locator('[data-air=scan]').isDisabled())
    await shot('specimen', 1660)
    assert.deepEqual(
      await p.evaluate(() => {
        const d = messages.self.descent
        return [d.target, d.phase, d.groundSpeed]
      }),
      [8, 'ground', 0],
    )
    await p.keyboard.press('Escape')
    await wait(() => !document.querySelector('.da-watching'))
    await p.keyboard.press('y')
    await wait(() => messages.self.descent.target >= 13 && messages.self.descent.target < 19)
    await p.keyboard.press('o')
    await wait(() => document.querySelector('.da-watching .da-bio:not(.da-sample)'))
    assert.match(await readout.innerText(), /生态观测阵列/)
    await shot('life', 1040)
    await p.keyboard.press('Escape')
    await act('return')
    await wait(() => messages.self.descent.phase === 'lift')
    assert.match(await focus.innerText(), /自动升轨并返舰/)
    await wait(() => messages.self.descent.phase === 'climb')
    assert.match(await focus.innerText(), /中止返舰/)
    await shot('outbound', 3910)
    await wait(() => messages.self.descent.phase === 'board', null, 33500)
    assert.match(await focus.innerText(), /交接完成后入舱/)
    assert.equal(await focus.locator('button:visible').count(), 0)
    await shot('meeting', 1800)
    await wait(() => !messages.self.descent && !document.querySelector('#sw-landing[open]'), null, 40000)
    await wait(() => document.querySelector('#deep-card [data-act=landingDesk]'))
    await wait((way) => messages.self.footprint?.way === way && messages.self.footprint.handed & 32, address)
    assert.deepEqual(await p.evaluate(() => messages.self.footprint), {
      way: address,
      visits: 1,
      ports: 1,
      seen: 32,
      handed: 32,
    })
    await wait(() => document.querySelector('#deep-card .dg-note')?.innerText.includes('已交接'))
    await shot('return', 870)
    assert(await p.isVisible('#ls-mode'))
    assert(await p.isHidden('#ls-detail'))
    await p.reload()
    await wait(
      () =>
        messages.self?.footprint?.handed === 32 &&
        document.querySelector('#deep-card .dg-note')?.innerText.includes('着陆 1 次'),
    )
    assert.equal(await p.locator('#sw-landing[open]').count(), 0)
    console.log('PASS station orbit VI, two access routes, assisted landing, sample handoff')
  },
  { school: true, states: [{ Sector: 1, Orbit: address, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
