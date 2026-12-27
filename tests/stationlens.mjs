import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { Crust, rangeBearing } from '../web/crust.js'
import { framedTarget } from '../web/overlook.js'
import { pointLens } from '../web/gimbal.js'

export async function checkStationLens(chart, views, sector, way, port, controls) {
  const R = chart.radius
  const ground = new Crust(chart)
  await game(
    async (pilot, errors) => {
      const { p, wait, click, snapshot } = await pilot(1512, 944, 0)
      const key = (k) => p.keyboard.press(k)
      const hud = p.locator('#sw-landing')
      const btn = (id) => hud.locator('[data-air="' + id + '"]:visible').first()
      await wait(
        (w) =>
          messages.scene.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
        way,
      )
      await click('#deep-card [data-act=landingDesk]')
      await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
      if (port != null) {
        const base = hud.locator('.da-prep .da-way[data-fix="' + port + '"]')
        await base.click()
        assert.equal(await base.getAttribute('aria-current'), 'true')
      }
      await btn('launch').click()
      await wait(() => messages.self.descent?.phase === 'air', null, 56000)
      await key('x')
      await wait(() => !messages.self.descent.auto && messages.self.descent.groundSpeed < 1)
      await key('l')
      const atlas = hud.locator('.da-atlas')
      await atlas.waitFor()
      await snapshot('stations')
      const current = () => p.evaluate(() => messages.self.descent)
      for (const [i, v] of views.entries()) {
        await btn(v.key).click()
        await wait(
          (k) => document.querySelector('#sw-landing [data-air="' + k + '"][aria-pressed=true]'),
          v.key,
        )
        const st = await current()
        assert.equal(st.target, 20)
        assert(!st.auto)
        assert(rangeBearing(v.at, st.focus.at, R).range < 0.05)
        assert(!/NaN|水深/.test(await hud.locator('.da-sights').innerText()))
        await snapshot(v.key)
      }
      for (const [width, height] of [
        [1280, 720],
        [844, 390],
        [390, 844],
        [1512, 944],
      ]) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(250)
        const mark = (await current()).focus.at
        await btn('portview').click()
        await wait(() => document.querySelector('#sw-landing [data-air=proj-local][aria-current=true]'))
        const after = await current()
        assert.equal(after.target, 20)
        assert(!after.auto)
        assert(rangeBearing(mark, after.focus.at, R).range < 0.05)
        const clearance = await atlas.evaluate((node) => {
          const tape = node.querySelector('.da-tape')
          const groups = [...tape.children].map((el) => el.getBoundingClientRect())
          return Math.min(tape.clientWidth - tape.scrollWidth, groups[1].left - groups[0].right)
        })
        assert(clearance >= -1, 'Port view toolbar at ' + width + ': ' + clearance)
        const rect = await atlas.evaluate((node) => {
          const box = node.querySelector('.da-map').getBoundingClientRect()
          return [...node.querySelectorAll('.da-sights button,.da-sights output')].map((b) => {
            const q = b.getBoundingClientRect()
            return [
              q.left - box.left,
              q.top - box.top,
              box.right - q.right,
              box.bottom - q.bottom,
              q.width,
              q.height,
            ]
          })
        })
        console.log(width, height, rect.length, Math.min(...rect.flat()))
        await snapshot('size' + width)
        assert.equal(rect.length, controls)
        assert(Math.min(...rect.flat()) >= -1)
      }
      const sight = views[0]
      await btn(sight.key).click()
      await wait(
        (k) => document.querySelector('#sw-landing [data-air="' + k + '"][aria-pressed=true]'),
        sight.key,
      )
      await key('r')
      await wait(() => messages.self.descent.auto)
      await atlas.waitFor({ state: 'hidden' })
      await wait(() => !messages.self.descent.auto && messages.self.descent.distance < 20, null, 47000)
      await key('b')
      await btn('frame').waitFor()
      await key('t')
      const held = () => btn('frame').getAttribute('aria-pressed')
      await wait(() => document.querySelector('#sw-landing [data-air=frame][aria-pressed=true]'))
      await p.waitForTimeout(680)
      await snapshot(port == null ? 'at-lake' : 'at-coast')
      const reached = await current()
      const lens = pointLens({ yaw: 0 }, framedTarget(chart, reached, ground), reached.height - 5.18, R)
      assert(lens)
      const text = await hud.locator('.da-optics [data-read=azimuth]').innerText()
      let err = Math.abs(parseFloat(text) - ((lens.yaw + reached.yaw) * 180) / Math.PI)
      err = Math.min(err % 360, 360 - (err % 360))
      console.log('view', reached.distance, text, err)
      assert(err < 1.3)
      await key('t')
      await wait(() => document.querySelector('#sw-landing [data-air=frame][aria-pressed=false]'))
      await btn('frame').click()
      await wait(() => document.querySelector('#sw-landing [data-air=frame][aria-pressed=true]'))
      await p.mouse.move(760, 459)
      await p.mouse.down()
      await p.mouse.move(870, 521, { steps: 6 })
      await p.mouse.up()
      await p.waitForTimeout(300)
      assert.equal(await held(), 'false')
      assert.equal((await current()).target, 20)
      assert.deepEqual(errors, [])
    },
    {
      school: true, states: [{ Sector: sector, Orbit: way, X: 1, Y: 0, Z: 0 }],
      serverBinary: process.env.SW_SYSTEM_SERVER,
    },
  )
}
