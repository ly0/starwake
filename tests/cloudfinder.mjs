import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
import { stormCentres, stormOrder } from '../web/weatherplate.js'
import { deckRange } from '../web/cloudfinder.js'
import { canAim } from '../web/gimbal.js'
import { rangeBearing } from '../web/geodesy.js'
import { heading, range } from '../web/flightcards.js'

const parked = { phase: 'orbit', ref: 17 }
assert.equal(canAim(parked), false)
assert.equal(canAim(parked, parked, true), true)
for (const delta of [{ phase: 'coast' }, { legs: [{}] }, { ref: 18 }]) {
  assert.equal(canAim(parked, { ...parked, ...delta }, true), false)
  assert.equal(canAim({ ...parked, ...delta }, parked, true), delta.ref == null)
}
for (const r of [12000000, 60000000, 130000000]) {
  const height = 240000 - 5.18
  const hit = (tilt) => deckRange({ tilt, height }, r)
  const dip = Math.acos(r / (r + height))
  assert.equal(hit(-0.06), null)
  assert.equal(hit(dip - 0.00001), null)
  assert.ok(hit(dip + 0.00001) > height)
  assert.ok(Math.abs(hit(Math.PI / 2) - height) < 1e-6)
}
for (const index of [4, 6]) {
  const orbit = orbitalAddress(0, index + 4)
  await game(
    async (pilot) => {
      const { p, wait, snapshot, click } = await pilot(1512, 944, 0)
      const key = (k) => p.keyboard.press(k)
      const plane = p.locator('#sw-landing')
      const btn = (k) => plane.locator('[data-air="' + k + '"]')
      const label = (k) => plane.locator('[data-read="' + k + '"]').innerText()
      const badge = plane.locator('.da-star-link'),
        list = plane.locator('.da-star-list')
      await wait(
        (id) =>
          messages.scene?.sector.orbit === id && document.querySelector('#deep-card [data-act=landingDesk]'),
        orbit,
      )
      await click('#deep-card [data-act=landingDesk]')
      await wait(() => document.querySelector('#sw-landing.da-ready [data-air=manual]:enabled'))
      const chart = await p.evaluate(() => messages.descentChart.chart)
      const cores = stormCentres(chart)
      await btn('manual').click()
      const stop = async (k) => {
        await wait(
          (q) => messages.self.descent?.phase === 'orbit' && messages.self.descent?.candidate === q,
          k,
          35000,
        )
        await btn('lens').waitFor()
        if (k === 3) await p.waitForTimeout(800)
      }
      await stop(3)
      const capture = (k) => snapshot('observer-' + index + '-' + k)
      async function aim(k, id) {
        const q = await p.evaluate(() => messages.self.descent)
        const [eye] = stormOrder(cores, q.at, chart.radius)
        assert.equal(eye.id, id)
        const r = chart.radius,
          arc = eye.range / r
        const x = r * Math.sin(arc),
          d = q.height - 5.18 + 2 * r * Math.sin(0.5 * arc) ** 2
        const distance = Math.hypot(d, x)
        if (k === 3) {
          await key('b')
          await btn('skyMenu').first().waitFor()
          await key('F3')
        } else {
          // Confirmed parked, while the display buffer may be playing the
          // last frames of the coast. Both inputs can arrive in one frame.
          await plane.evaluate((el) => {
            el.querySelector('[data-air=lens]').click()
            el.querySelector('[data-air=skyMenu]').click()
          })
        }
        for (const tool of ['frame', 'place', 'aperture']) assert.equal(await btn(tool).count(), 0)
        await list.waitFor()
        const name = '气旋 0' + id
        assert.equal(await p.evaluate(() => document.activeElement.dataset.air), 'body/eye-' + id)
        await capture('list-' + id)
        if (index === 6 && k === 3) {
          for (const [width, height] of [
            [810, 488],
            [390, 844],
            [360, 670],
            [1512, 944],
          ]) {
            await p.setViewportSize({ width, height })
            const overflow = await list.evaluate((el) =>
              [el, ...el.querySelectorAll('button,span:last-child')].some(
                (n) => n.scrollWidth > n.clientWidth + 1,
              ),
            )
            assert.equal(overflow, false, 'list overflow ' + width)
            const b = await list.boundingBox()
            assert(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1)
          }
        }
        await key('Enter')
        await list.waitFor({ state: 'hidden' })
        await badge.waitFor()
        await wait(() => document.querySelector('.da-star-link span')?.textContent.includes('斜距'))
        assert.equal(await badge.locator('b').innerText(), name)
        assert.equal(await label('azimuth'), heading(rangeBearing(q.at, eye.at, r).az))
        assert.equal(await label('pitch'), '俯 ' + ((Math.atan2(d, x) * 180) / Math.PI).toFixed(1) + '°')
        assert.equal(await label('slant'), range(distance))
        await capture('wide-' + id)
        const box = await plane.locator('.da-sky').boundingBox()
        const cx = box.x + box.width / 2,
          cy = box.y + box.height / 2
        await p.mouse.move(cx, cy)
        await p.mouse.wheel(0, -1040)
        await p.waitForTimeout(480)
        assert(Number(await btn('lens').getAttribute('data-zoom')) > 1)
        await capture('zoom-' + id)
        await key('u')
        await p.waitForTimeout(260)
        await capture('glass-' + id)
        if (k === 3) {
          for (let z = 0; z < 4; z++) await p.mouse.wheel(0, -780)
          await p.waitForTimeout(360)
          await capture('core-' + id)
        }
        await key('u')
        if (k === 3)
          await wait(() => document.querySelector('#sw-landing [data-air=lens]')?.dataset.zoom === '16.0')
        await p.mouse.down()
        await p.mouse.move(cx + 52, cy - 15, { steps: 8 })
        await p.mouse.up()
        await badge.waitFor({ state: 'hidden' })
        const fix = await p.evaluate(() => messages.self.descent)
        assert.equal(fix.target, k)
        assert.equal(fix.phase, 'orbit')
        assert.equal(fix.log?.seen || 0, 0)
        console.log(chart.name, name, eye.range, distance)
      }
      await aim(3, 2)
      await key('l')
      await click('.da-waylist [data-fix="4"]')
      await wait(() => messages.self.descent.target === 4)
      await key('l')
      await key('r')
      await wait(() => messages.self.descent.phase === 'coast')
      await key('b')
      await plane.locator('.da-optics').waitFor({ state: 'hidden' })
      await stop(4)
      await aim(4, 3)
      await key('b')
      await key('c')
      await wait(() => messages.self.descent.log.seen > 0)
      await btn('return').click()
      await wait(() => !messages.self.descent && messages.self.footprint?.seen === 2, null, 44000)
    },
    { states: [{ Orbit: orbit, X: 0, Z: 3 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
