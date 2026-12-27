// Screen budgets are independent of CSS hit tests and of the lighting
// backend. Check actual drawing buffers, including the WebGPU copy.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { groundScale } from '../web/displaybudget.js'
import { orbitalAddress } from '../web/reach.js'

for (const [w, h] of [
  [320, 568],
  [390, 844],
  [1920, 1080],
  [2610, 1189],
  [2560, 1440],
  [3840, 2160],
  [16384, 512],
]) {
  for (const d of [NaN, 0, 0.75, 1, 1.25, 2, 3])
    for (const mode of ['auto', 'high', 'compat'])
      for (const saver of [false, true])
        for (const crisp of [false, true]) {
          const r = groundScale(w, h, d, mode, saver, crisp, 4096)
          assert(r > 0 && r <= (saver ? 1 : crisp ? 3 : 2))
          assert(
            w * h * r * r <=
              (crisp && !saver
                ? 7077888
                : saver || mode === 'compat'
                  ? 2700000
                  : mode === 'high'
                    ? 4150000
                    : 3840000) +
                1,
          )
          assert(r * Math.max(w, h) <= 4096.00001)
          if (!saver && crisp) assert(r >= groundScale(w, h, d, mode, false, false, 4096))
        }
}
assert.equal(groundScale(2560, 1440, 1, 'auto'), 1)
assert.equal(groundScale(2610, 1189, 1, 'auto', false, true), 1.5)
assert.equal(groundScale(960, 540, 2, 'auto'), 2)

const way = orbitalAddress(0, 10)
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(2610, 1189, 0)
    const root = p.locator('#sw-landing')
    const fly = root.locator('[data-air=launch]')
    const toggle = root.locator('[data-land-crisp]')
    const quality = root.locator('.da-manual [data-land-light]')
    const key = (k) => p.keyboard.press(k)
    await wait(
      (w) =>
        messages.scene?.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    await fly.click()
    await wait(() => messages.self.descent?.phase === 'air', null, 64000)
    await key('0')
    await key('F1')
    await quality.waitFor()
    const measure = async (width, height, scale, enabled) => {
      const record = await p.waitForFunction(
        ([w, h, scale]) => {
          const q = (s) => document.querySelector('#sw-landing ' + s)
          const gl = q('.da-sky'),
            gpu = q('.da-uplight:not([hidden])')
          const readout = q('[data-ground-pixels]')
          if (
            !gl ||
            gl.clientWidth !== innerWidth ||
            gl.clientHeight !== innerHeight ||
            gl.width !== w ||
            gl.height !== h ||
            !readout?.textContent.includes(w + ' × ' + h + ' · ' + scale + '%')
          )
            return false
          if (gpu && (gpu.width !== w || gpu.height !== h)) return false
          const row = q('.da-manual'),
            button = q('[data-land-crisp]').getBoundingClientRect()
          return {
            mode: q('[data-light-status]').dataset.mode,
            buffer: [gl.width, gl.height],
            fits:
              row.scrollWidth <= row.clientWidth + 1 &&
              button.left > 0 &&
              button.right <= innerWidth &&
              button.bottom <= innerHeight &&
              button.width >= 14,
          }
        },
        [width, height, scale],
      )
      const result = await record.jsonValue()
      await record.dispose()
      assert(result.fits, JSON.stringify(result))
      assert.equal(await toggle.isChecked(), enabled)
      console.log(result)
    }
    await measure(2610, 1189, 100, false)
    await snapshot('native')
    await toggle.check()
    await measure(3915, 1783, 150, true)
    assert.deepEqual(await p.evaluate(() => [localStorage.swSupersample, localStorage.swSaver]), [
      'true',
      'false',
    ])
    await snapshot('supersample')
    await key('F1')
    await toggle.waitFor({ state: 'hidden' })
    await snapshot('approach')
    await key('F1')
    await toggle.waitFor()
    assert(await toggle.isChecked())
    await toggle.focus()
    await key('Space')
    await measure(2610, 1189, 100, false)
    await quality.selectOption('compat')
    await measure(2434, 1109, 93, false)
    await quality.selectOption('high')
    await measure(2610, 1189, 100, false)
    for (const [w, h] of [
      [390, 844],
      [568, 320],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width: w, height: h })
      await measure(w, h, 100, false)
      await toggle.check()
      await measure(w * 1.5, h * 1.5, 150, true)
      await snapshot('samples-' + w)
      await toggle.uncheck()
    }
    assert.equal(await p.evaluate(() => localStorage.swSupersample), 'false')
    await key('Escape')
    await toggle.waitFor({ state: 'hidden' })
    assert.equal(await p.evaluate(() => messages.self.descent.phase), 'air')
    assert.deepEqual(errors, [])
    console.log(
      'PASS native buffer, supersampling, lighting budget, guidance, hot switching and small screens',
    )
  },
  { states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
