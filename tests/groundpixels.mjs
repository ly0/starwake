// Screen budgets are independent of CSS hit tests and of the lighting
// backend. Check actual drawing buffers, including the WebGPU copy.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { groundScale } from '../web/displaybudget.js'
import { orbitalAddress } from '../web/reach.js'

for (const [w, h] of [
  [320, 568],
  [390, 844],
  [1728, 1084],
  [1920, 1080],
  [3440, 1440],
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
                ? mode === 'high'
                  ? 12582912
                  : 7077888
                : saver || mode === 'compat'
                  ? 2700000
                  : mode === 'high'
                    ? 8294400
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

// The 4K budget belongs only to the explicit high profile. Automatic,
// compatibility and power saving retain their smaller targets.
assert.equal(groundScale(1920, 1080, 2, 'high'), 2)
assert.equal(groundScale(3440, 1440, 1, 'high'), 1)
assert.equal(groundScale(3440, 1440, 1, 'high', false, true), 1.5)
assert.equal(groundScale(3440, 1440, 1, 'high', true, true), Math.sqrt(2700000 / (3440 * 1440)))
assert.equal(groundScale(3840, 2160, 1, 'high', false, true, 4096), 4096 / 3840)
assert.equal(groundScale(7680, 4320, 2, 'high'), 0.5)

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
    const maps = () =>
      p.evaluate(() => {
        const names = ['chartcache.js', 'flightatlas.js', 'cirques.js', 'mapobjects.js']
        const loaded = performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname)
        return names.filter((name) => loaded.some((path) => path.endsWith('/' + name)))
      })
    assert.deepEqual(await maps(), [])
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    assert.deepEqual(await maps(), ['chartcache.js', 'flightatlas.js', 'cirques.js', 'mapobjects.js'])
    await fly.click()
    await wait(() => messages.self.descent?.phase === 'air', null, 64000)
    await key('0')
    await key('F1')
    await quality.waitFor()
    const measure = async (width, height, scale, enabled, fine = false) => {
      const record = await p.waitForFunction(
        ([w, h, scale, requireFine]) => {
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
          if (requireFine && (!gpu || q('[data-light-status]').dataset.mode !== 'high')) return false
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
        [width, height, scale, fine && process.argv.includes('--require-device')],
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
    // Exercise the real WebGL buffer, WebGPU output and user readout
    // through changes to both CSS viewport and device pixel density.
    await p.setViewportSize({ width: 3440, height: 1440 })
    await measure(3440, 1440, 100, false)
    await toggle.check()
    await measure(5160, 2160, 150, true, true)
    await toggle.uncheck()
    await quality.selectOption('auto')
    await measure(3028, 1267, 88, false)
    const cdp = await p.context().newCDPSession(p)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1728,
      height: 1084,
      deviceScaleFactor: 2,
      mobile: false,
    })
    await measure(2474, 1552, 72, false)
    await quality.selectOption('high')
    await measure(3456, 2168, 100, false, true)
    await toggle.check()
    await measure(4478, 2809, 130, true, true)
    await quality.selectOption('auto')
    await measure(3358, 2107, 97, true)
    await toggle.uncheck()
    await quality.selectOption('high')
    await measure(3456, 2168, 100, false, true)
    await cdp.send('Emulation.clearDeviceMetricsOverride')
    await cdp.detach()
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
