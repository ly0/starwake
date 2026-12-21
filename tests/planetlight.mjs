// Run against a disposable pilot and the planet renderer used by the game.
// With --require-device an unavailable physical adapter is a test failure.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
import { verifyPacking, verifyBridge } from './planetbridge.mjs'

verifyPacking()
const way = orbitalAddress(0, 10)
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot, close } = await pilot(1440, 900, 0)
    const air = '#sw-landing'
    const stored = () => p.evaluate(() => localStorage.swLandLight)
    const settings = p.locator('#content [data-land-light]')
    const quality = p.locator(air + ' .da-manual [data-land-light]')
    const status = p.locator(air + ' [data-light-status]')
    const ready = () =>
      wait(
        (w) =>
          messages.scene?.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
        way,
      )
    const rendered = async (next) => {
      await p.waitForSelector(air + ' [data-light-status][data-mode="' + next + '"]')
      const gpu = next === 'balanced' || next === 'high'
      assert.equal(await p.locator(air + ' .da-uplight:visible').count(), Number(gpu))
      assert.ok(await p.locator(air + ' .da-sky').isVisible())
      assert.match(await status.textContent(), gpu ? /WebGPU/ : /WebGL/)
      assert.equal(await p.evaluate(() => messages.self.descent.phase), 'air')
      console.log('planet light', next)
    }
    const change = async (mode) => {
      await quality.selectOption(mode)
      assert.equal(await stored(), mode)
    }
    await ready()
    const packed = await p.evaluate(verifyBridge)
    if (process.argv.includes('--require-device')) assert.ok(packed, 'WebGPU device required')
    if (packed) {
      console.log('log depth', packed)
      assert.ok(packed.reads === 12 && packed.largest < 2e-7)
    }
    await click('[data-page=settings]')
    assert.equal(await settings.inputValue(), 'auto')
    await settings.selectOption('high')
    assert.equal(await stored(), 'high')
    await close()
    await p.reload()
    await ready()
    await click('[data-page=settings]')
    assert.equal(await settings.inputValue(), 'high')
    await close()
    await p.evaluate(() => {
      if (!navigator.gpu) return
      window.requests = 0
      const request = GPUAdapter.prototype.requestDevice
      GPUAdapter.prototype.requestDevice = async function (...args) {
        const d = await request.apply(this, args)
        window.requests++
        if (window.delayed) {
          window.delayed = false
          await new Promise((resolve) => {
            window.resumeGPU = resolve
          })
        }
        window.flightDevice = d
        return d
      }
    })
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    await click(air + ' [data-air=launch]')
    await wait(() => messages.self.descent?.phase === 'air', null, 56000)
    await p.keyboard.press('F1')
    await quality.waitFor()
    assert.equal(await quality.inputValue(), 'high')
    const start = await p.evaluate(() => messages.self.descent.tick)
    if (packed) {
      await rendered('high')
      for (const [width, height] of [
        [390, 844],
        [568, 320],
        [1440, 900],
      ]) {
        await p.setViewportSize({ width, height })
        await wait(() => {
          const gl = document.querySelector('#sw-landing .da-sky')
          const canvas = document.querySelector('#sw-landing .da-uplight')
          return (
            canvas &&
            gl.width === canvas.width &&
            gl.height === canvas.height &&
            gl.clientWidth === innerWidth
          )
        })
        assert.ok(
          await quality.evaluate((el) => {
            const r = el.getBoundingClientRect(),
              sheet = el.closest('.da-manual')
            return (
              r.left >= 0 &&
              r.width > 84 &&
              r.right <= innerWidth &&
              r.top >= 0 &&
              r.bottom <= innerHeight &&
              sheet.scrollWidth <= sheet.clientWidth + 1 &&
              sheet.querySelector('ol').clientHeight > 30
            )
          }),
        )
        await snapshot('planet-light-' + width)
      }
      await change('auto')
      await rendered('balanced')
      await p.evaluate(() => window.flightDevice.destroy())
      await rendered('lost')
      await change('compat')
      await rendered('compat')
      // Switching sampling resolution during compilation should reuse
      // the pending device, and come up at the last requested quality.
      await p.evaluate(() => {
        window.delayed = true
      })
      await change('auto')
      await wait(() => window.resumeGPU)
      await change('high')
      await wait(
        (tick) => messages.self.descent.tick > tick + 1,
        await p.evaluate(() => messages.self.descent.tick),
      )
      await p.evaluate(() => window.resumeGPU())
      await rendered('high')
      assert.equal(await p.evaluate(() => window.requests), 2)
    } else await rendered('unavailable')
    await quality.focus()
    for (const code of ['ArrowDown', 'ArrowUp'])
      assert.ok(
        await quality.evaluate(
          (el, code) =>
            el.dispatchEvent(
              new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }),
            ),
          code,
        ),
      )
    await change('compat')
    await rendered('compat')
    assert.equal(await p.locator(air + ' .da-uplight').count(), 0)
    await p.evaluate(() => {
      Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true })
    })
    await change('auto')
    await rendered('unavailable')
    await p.keyboard.press('Escape')
    await quality.waitFor({ state: 'hidden' })
    await wait((t) => messages.self.descent.tick > t + 4, start)
    await snapshot('planet-light-fallback')
    await p.evaluate(() => {
      delete navigator.gpu
    })
    if (packed) {
      await p.keyboard.press('F1')
      await change('high')
      await rendered('high')
      await p.keyboard.press('F1')
      await quality.waitFor({ state: 'hidden' })
      await snapshot('planet-light-resumed')
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
