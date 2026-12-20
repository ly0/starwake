import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
import { localCelestial, surveyAction } from '../web/ephemerides.js'

const orbit = orbitalAddress(0, 10)
const seat = { scene: { sector: { id: 1, orbit } }, self: {}, descent: {} }
assert.equal(localCelestial(seat.scene.sector).code, 'VI')
assert.equal(surveyAction(seat, 10), '行星登陆')
assert.equal(surveyAction(seat, 11), '')
for (const self of [{ docked: true }, ...['spool', 'cross', 'jump', 'slip'].map((action) => ({ action }))])
  assert.equal(surveyAction({ ...seat, self }, 10), '')
seat.scene.sector = { id: 0, orbit: orbitalAddress(0, 8) }
assert.equal(surveyAction(seat, 8), '轨道考察')
seat.scene.sector.orbit = orbitalAddress(0, 4)
assert.equal(surveyAction(seat, 4), '')
seat.scene.sector.orbit = 10
assert.equal(surveyAction(seat, 10), '')
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1512, 944, 0)
    const shot = async (k) => {
      await p.waitForTimeout(330)
      await snapshot(k)
    }
    const briefing = async (area) => {
      await click(area)
      await wait(() => document.querySelector('#sw-landing.da-ready'))
      assert.equal(await p.evaluate(() => !!messages.self.descent), false)
      assert.match(await p.innerText('.da-captioning'), /白鹿径 VI/)
      await click('#sw-landing [data-air=close]')
    }
    await wait(() => document.querySelector('#deep-card [data-act=landingDesk]'))
    assert.match(await p.innerText('#zone'), /VI 临空航标/)
    await click('#tabs [data-filter=system]')
    await click('[data-directory="2"]')
    const row = (n) => p.locator('#rows [data-address="' + n + '"]')
    const menu = '#context [data-flyto=descent]'
    await row(11).click({ button: 'right' })
    assert.equal(await p.locator(menu).count(), 0)
    await p.keyboard.press('Escape')
    await row(10).click({ button: 'right' })
    await p.waitForSelector(menu)
    await shot('row')
    await briefing(menu)
    await row(10).click()
    await briefing('#commands [data-flyto=descent]')
    await click('#sky-index')
    await click('#sky-menu [data-sk-tab=planets]')
    await click('#sky-menu [data-sk-row="10"]')
    assert.match(await p.innerText('#sky-menu .sk-readout'), /临空航标/)
    await shot('sky')
    await briefing('#sky-menu [data-sky-op=descent]')
    await p.keyboard.press('Shift+l')
    await click('#planet-desk [data-globe=focus]')
    await wait(() => document.querySelector('#skywatch').dataset.key === 'b10')
    await p.waitForTimeout(1800)
    const disc = p.locator('#body-tip').filter({ hasText: '白鹿径 VI' })
    for (const [x, y] of [
      [820, 312],
      [690, 325],
      [765, 202],
      [840, 429],
      [911, 479],
      [748, 582],
    ]) {
      await p.mouse.move(x, y)
      if (
        await disc.waitFor({ state: 'visible', timeout: 950 }).then(
          () => true,
          () => false,
        )
      )
        break
    }
    await disc.waitFor({ state: 'visible', timeout: 1250 })
    await p.mouse.down({ button: 'right' })
    await p.mouse.up({ button: 'right' })
    await p.waitForSelector('#body-menu [data-limb=descent]')
    await shot('planet')
    await briefing('#body-menu [data-limb=descent]')
    assert.equal(await p.evaluate(() => messages.self.footprint || null), null)
    console.log('PASS opening the local briefing leaves the charter, flight and log untouched')
  },
  { states: [{ Sector: 1, Orbit: orbit, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
