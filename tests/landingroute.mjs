import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
import { rangeBearing } from '../web/crust.js'
import assert from 'node:assert/strict'
const way = (host) => orbitalAddress(0, host)
const gas = process.argv.includes('--gas')
const address = gas ? 8 : 14
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1360, 834, 0)
    const hot = (key) => p.keyboard.press(key)
    const act = (key) => click('#sw-landing [data-air="' + key + '"]:visible')
    const after = (ms) => p.waitForTimeout(ms)
    await wait(() => messages.self.action === 'idle' && messages.scene.sector.orbit)
    assert.equal(await p.evaluate(() => messages.scene.sector.orbit), way(address))
    await wait(() => document.querySelector('#deep-card [data-act=landingDesk]'))
    const next = p.locator('#deep-card [data-act=landingDesk]')
    assert.match(await next.innerText(), gas ? /无连续固体地表/ : /净空确认后按 F/)
    await hot('Shift+l')
    const visit = p.locator('#planet-desk [data-globe=descent]')
    assert.equal(await visit.innerText(), gas ? '轨道考察' : '行星登陆')
    if (gas) assert.match(await visit.getAttribute('title'), /轨道信号/)
    await click('#planet-desk [data-globe=descent]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    const chart = await p.evaluate(() => messages.descentChart.chart)
    assert.equal(chart.moon, !gas)
    await after(1140)
    await snapshot('standby')
    await act('manual')
    await wait(() => messages.self.descent?.phase === 'orbit', null, 17500)
    await after(540)
    await snapshot('orbit')
    if (gas) {
      assert.equal(await p.locator('#sw-landing [data-air=gear]').count(), 0)
      await hot('h')
      await wait(() => messages.self.descent.message?.includes('没有连续固体地表'))
      await hot('l')
      assert.equal(await p.locator('#sw-landing [data-air=proj-local]').count(), 0)
      await hot('l')
      await hot('c')
      await wait(() => messages.self.descent.log.seen === 1)
      await act('return')
      await wait(() => !messages.self.descent)
      console.log('PASS cloud world sensors, entry disabled by server, return')
      return
    }
    await hot('l')
    await act('proj-flat')
    const plate = p.locator('#sw-landing .da-map canvas')
    const area = await plate.boundingBox()
    const x = area.width * 0.79,
      y = area.height * 0.434
    await plate.click({ position: { x, y } })
    await wait(() => messages.self.descent.target === 20)
    const mark = await p.evaluate(() => messages.self.descent.mark)
    const axis = Math.min(area.width * 0.468, area.height * 0.884)
    const expected = [
      ((area.height / 2 - y) * Math.PI) / axis,
      chart.home[1] + ((x - area.width / 2) * Math.PI) / axis,
    ]
    assert.ok(rangeBearing(mark, expected, chart.radius).range < chart.radius * 0.014)
    await after(440)
    await snapshot('across')
    // A distant free marker remains selected while H uses the ground
    // directly below the ship. Check both map controls during the entry.
    await hot('l')
    await hot('h')
    await wait(() => messages.self.descent.phase === 'entry')
    const vertical = await p.evaluate(() => messages.self.descent)
    assert.ok(!vertical.auto && vertical.target === 20)
    assert.match(await p.locator('.da-focus').innerText(), /星下点下降/)
    assert.match(await p.locator('.da-instruction').innerText(), /正下方/)
    assert.ok(rangeBearing(mark, vertical.at, chart.radius).range > 100000)
    await hot('l')
    await act('proj-local')
    const centered = async (at) => {
      const label = await p.evaluate(async (a) => (await import('./flightcards.js')).position(a, 5), at)
      await wait(
        (s) => document.querySelector('#sw-landing .da-map span')?.textContent.includes(s),
        label,
        3200,
      )
    }
    await centered(vertical.at)
    await act('aim')
    await centered(mark)
    await act('locate')
    await centered(vertical.at)
    await hot('l')
    await wait(() => messages.self.descent.height < 7500, null, 20200)
    await snapshot('vertical')
    const inside = await p.evaluate(() => messages.self.descent)
    assert.equal(inside.target, 20)
    assert.ok(rangeBearing(inside.at, vertical.at, chart.radius).range < 0.3)
    await hot('v')
    await wait(() => messages.self.descent.phase === 'orbit', null, 22500)
    await hot('l')
    await act('plot')
    await wait(() => messages.self.descent.phase === 'entry', null, 24000)
    await after(2900)
    assert.match(await p.locator('.da-focus').innerText(), /引导进近/)
    await snapshot('transfer')
    await wait(() => messages.self.descent.phase === 'air', null, 22500)
    await after(1520)
    const d = await p.evaluate(() => messages.self.descent)
    assert.equal(d.target, 20)
    assert.ok(rangeBearing(d.at, mark, chart.radius).range < 0.3)
    await snapshot('picked')
    await hot('h')
    await wait(() => messages.self.descent.phase === 'orbit', null, 22500)
    await hot('ArrowRight')
    await wait(() => messages.self.descent.target === 0)
    await hot('r')
    await wait(() => messages.self.descent?.phase === 'air', null, 43800)
    await hot('f')
    await wait(() => messages.self.descent?.phase === 'ground')
    await after(1410)
    await snapshot('lunar')
    console.log('PASS moon free fix across longitudes, suborbital flight, lift and land')
  },
  { school: true, states: [{ Orbit: way(address), X: 0, Z: 3 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
