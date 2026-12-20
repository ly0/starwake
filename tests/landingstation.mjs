import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { orbitalAddress } from '../web/reach.js'
const address = orbitalAddress(0, 10)
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1512, 944, 0)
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
    await shot('above', 950)
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready'))
    await act('close')
    await p.keyboard.press('Shift+l')
    await wait(() => document.querySelector('#planet-desk[open] [data-globe=descent]')?.hidden === false)
    await shot('access', 1030)
    await click('#planet-desk [data-globe=descent]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    assert.equal(await p.evaluate(() => messages.descentChart.chart.terrain), 7)
    assert.ok((await p.locator('.da-captioning').innerText()).includes('白鹿径 VI'))
    await shot('brief', 1620)
    await act('launch')
    await wait(() => messages.self.descent?.phase === 'entry', null, 29000)
    await shot('entry', 4320)
    await shot('veil', 2880)
    await wait(() => messages.self.descent.phase === 'air', null, 20500)
    await shot('hold', 1950)
    await p.keyboard.press('f')
    await wait(() => messages.self.descent.phase === 'settle')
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
    await p.keyboard.press('o')
    await wait(() => document.querySelector('.da-watching'))
    await shot('life', 1040)
    await p.keyboard.press('Escape')
    await act('return')
    await wait(() => !messages.self.descent && !document.querySelector('#sw-landing[open]'), null, 40000)
    await wait(() => document.querySelector('#deep-card [data-act=landingDesk]'))
    await shot('return', 870)
    console.log('PASS station orbit VI, two access routes, assisted landing, sample handoff')
  },
  { states: [{ Sector: 1, Orbit: address, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
