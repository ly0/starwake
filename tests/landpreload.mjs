// Exercise the pilot preferences and the in-flight setting in Chrome. The
// WebGL check uses an independent view so the server clock never stops.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'

const way = orbitalAddress(0, 10)
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot, close } = await pilot(1440, 900, 0)
    const air = '#sw-landing'
    const setting = p.locator('#content select[data-land-preload]')
    const manual = p.locator(air + ' .da-manual select[data-land-preload]')
    const key = (k) => p.keyboard.press(k)
    const stored = () => p.evaluate(() => localStorage.swLandPreload)
    const nearby = () =>
      wait(
        (w) =>
          messages.scene?.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
        way,
      )
    await nearby()
    await click('[data-page=settings]')
    assert.equal(await setting.inputValue(), 'auto')
    await setting.selectOption('wide')
    assert.equal(await stored(), 'wide')
    await snapshot('preload-settings')
    await close()
    await p.reload()
    await nearby()
    await click('[data-page=settings]')
    assert.equal(await setting.inputValue(), 'wide')
    await close()
    await click('#deep-card [data-act=landingDesk]')
    await wait(
      () =>
        document.querySelector('#sw-landing.da-ready [data-air=manual]:enabled') &&
        messages.descentChart?.chart,
    )
    const chart = await p.evaluate(() => messages.descentChart.chart)
    await click(air + ' [data-air=close]')
    const sizes = await p.evaluate(stationary, chart)
    console.log({ sizes })
    assert.equal(sizes.workers, 3)
    const standard = [12, 0, 0],
      expanded = [16, 80, 128],
      rapid = [20, 320, 192]
    assert.deepEqual(sizes.widths, [
      standard,
      expanded,
      standard,
      expanded,
      standard,
      expanded,
      expanded,
      rapid,
      rapid,
      expanded,
      standard,
      standard,
    ])
    assert.ok(sizes.contrast > 32 && sizes.peak < 16)
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=manual]:enabled'))
    await click(air + ' [data-air=manual]')
    await wait(() => messages.self.descent?.phase === 'orbit', null, 32000)
    const target = () => p.evaluate(() => messages.self.descent?.target)
    const fix = await target()
    await key('F1')
    await manual.waitFor()
    assert.equal(await manual.inputValue(), 'wide')
    await manual.focus()
    // Native menus commit arrow navigation differently across platforms.
    // Keep both arrows available to the control and out of flight input.
    for (const code of ['ArrowUp', 'ArrowDown']) {
      const available = await manual.evaluate(
        (el, code) =>
          el.dispatchEvent(
            new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }),
          ),
        code,
      )
      assert.ok(available)
    }
    await manual.selectOption('auto')
    assert.equal(await stored(), 'auto')
    await manual.selectOption('wide')
    assert.equal(await stored(), 'wide')
    assert.equal(await target(), fix)
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
      [568, 320],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(250)
      await snapshot('preload-' + width)
      const inView = await manual.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const sheet = el.closest('.da-manual')
        const list = sheet.querySelector('ol')
        return (
          r.width > 90 &&
          r.height > 16 &&
          r.top >= 0 &&
          r.left >= 0 &&
          r.right <= innerWidth &&
          r.bottom <= innerHeight &&
          sheet.scrollWidth <= sheet.clientWidth + 1 &&
          list.clientHeight > 30 &&
          r.bottom <= list.getBoundingClientRect().top + 1
        )
      })
      assert.ok(inView, 'preload control at ' + width)
    }
    await manual.selectOption('auto')
    assert.equal(await stored(), 'auto')
    await key('Escape')
    await manual.waitFor({ state: 'hidden' })
    await key('F1')
    await manual.waitFor()
    assert.equal(await manual.inputValue(), 'auto')
    await key('F1')
    await manual.waitFor({ state: 'hidden' })
    assert.equal(await target(), fix)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

// Keep time, position, sun and camera fixed. Changing the radius must
// never blank the old view or move the selected grid under a hovering ship.
async function stationary(chart) {
  const { landscape } = await import('./landscape.js')
  const Native = window.Worker
  const view = await landscape(document.createElement('canvas'), chart)
  const width = 720,
    height = 432
  view.resize(width, height, 1)
  await new Promise((resolve) => view.startAtlas(resolve, 512))
  view.craft.node.visible = false
  let workers = 0
  const active = new Set()
  const requests = []
  window.Worker = class extends Native {
    constructor(url, opts) {
      super(url, opts)
      if (String(url).endsWith('/landworker.js')) {
        workers++
        active.add(this)
      }
    }
    postMessage(message, ...transfer) {
      if (active.has(this)) requests.push([Number(message.trees), message.wide])
      super.postMessage(message, ...transfer)
    }
    terminate() {
      active.delete(this)
      super.terminate()
    }
  }
  const at = chart.sites[0].at
  const state = {
    at,
    phase: 'air',
    height: view.c.level(at) + 103,
    yaw: 0,
    pitch: 0,
    bank: 0,
    speed: 0,
    groundSpeed: 0,
    thrust: 0,
    gear: 0,
    lift: 0.37,
    tilt: 0,
  }
  const pixels = new Uint8Array(width * height * 4)
  const gl = view.gl.getContext()
  const widths = []
  let reference,
    grid,
    peak = 0,
    contrast = 0
  function paint(preload) {
    view.render(state, 90, { preload, camera: [0, 72, 102], target: [0, 0, 0] })
    const { reserve, anchor, center, trees, grass } = view.terrainStatus()
    if (!view.groundReady() || !trees || !grass) {
      if (reference) throw Error('Lost the previous ground')
      return
    }
    const key = JSON.stringify({ anchor, center, trees, grass })
    if (grid && grid !== key) throw Error('Moved the ground during resize')
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    if (gl.getError() || gl.isContextLost()) throw Error('Missing ground image')
    if (reference) {
      let changed = 0
      for (let i = 0; i < pixels.length; i += 4)
        if (
          Math.max(
            Math.abs(pixels[i] - reference[i]),
            Math.abs(pixels[i + 1] - reference[i + 1]),
            Math.abs(pixels[i + 2] - reference[i + 2]),
          ) > 12
        )
          changed++
      peak = Math.max(peak, changed)
    } else {
      let lo = 255,
        hi = 0
      for (let i = 1; i < pixels.length; i += 4) {
        lo = Math.min(lo, pixels[i])
        hi = Math.max(hi, pixels[i])
      }
      contrast = hi - lo
      reference = pixels.slice()
      grid = key
    }
    return [reserve.ground, reserve.trees, reserve.grass]
  }
  async function settle(preload, wide = preload, rapid = false) {
    const until = performance.now() + 10000
    do {
      await new Promise(requestAnimationFrame)
      const s = paint(preload)
      if (s?.join() === (rapid ? '20,320,192' : wide ? '16,80,128' : '12,0,0')) {
        widths.push(s)
        return
      }
      if (performance.now() > until) throw Error('No resize at rest ' + [preload, s])
    } while (true)
  }
  try {
    await view.prepare(state)
    await settle(false)
    await settle(true)
    await settle(false)
    // The intermediate replies can still be in transit on a quick reversal.
    paint(true)
    paint(false)
    await settle(true)
    await settle(false)
    // Hold the camera still while replaying a coast past the two speed
    // thresholds. A small change of speed should keep the current size.
    for (const [speed, wide, rapid] of [
      [280, true],
      [245, true],
      [512, true, true],
      [480, true, true],
      [447, true],
      [178, false],
      [245, false],
    ]) {
      state.groundSpeed = state.speed = speed
      await settle(false, wide, rapid)
    }
    // The departure and entry views prefetch an entire destination.
    // They must carry the preference but must not start predicting a
    // flight through the ground at orbital speed.
    const { flightLevel } = await import('./crust.js')
    const high = { ...state, height: flightLevel, speed: 0, groundSpeed: 0 }
    for (const phase of ['depart', 'entry']) {
      const highState = { ...high, phase }
      for (const preload of [true, false]) {
        requests.length = 0
        view.render(highState, 91, { preload, cut: true })
        const end = performance.now() + 6000
        let reserve
        do {
          await new Promise(requestAnimationFrame)
          view.render(highState, 91, { preload })
          reserve = view.terrainStatus().reserve
          if (performance.now() > end) throw Error('Missing destination reserve ' + [phase, preload])
        } while (reserve.ground !== (preload ? 16 : 12) || reserve.trees !== (preload ? 80 : 0))
        if (
          requests.some(([, wide]) => wide !== preload) ||
          !requests.some(([i]) => i === 0) ||
          !requests.some(([i]) => i === 1)
        )
          throw Error('Wrong destination reserve ' + phase)
      }
    }
  } finally {
    window.Worker = Native
    view.dispose()
  }
  if (active.size) throw Error('Leaked ground worker')
  return { workers, widths, contrast, peak }
}
