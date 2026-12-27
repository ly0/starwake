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
    const note = p.locator(air + ' [data-preload-note]')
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
    await setting.selectOption('max')
    assert.equal(await stored(), 'max')
    await snapshot('preload-settings')
    await close()
    await p.reload()
    await nearby()
    await click('[data-page=settings]')
    assert.equal(await setting.inputValue(), 'max')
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
    const [gap, trees, grass] = sizes.resumed
    assert.ok(gap < 1 && trees < 160 && grass < 80)
    const standard = [12, 0, 0],
      expanded = [16, 80, 128],
      rapid = [22, 320, 192]
    assert.deepEqual(sizes.widths, [
      standard,
      rapid,
      expanded,
      rapid,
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
      expanded,
      rapid,
      rapid,
      standard,
      expanded,
      expanded,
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
    assert.equal(await p.locator(air + ' [data-ground-span]').isVisible(), false)
    assert.equal(await manual.inputValue(), 'max')
    assert.match(await note.textContent(), /1,408/)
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
    assert.match(await note.textContent(), /768/)
    await manual.selectOption('wide')
    assert.match(await note.textContent(), /1,024/)
    assert.equal(await stored(), 'wide')
    await manual.selectOption('max')
    assert.equal(await stored(), 'max')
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
    await p.setViewportSize({ width: 366, height: 803 })
    assert.deepEqual(await p.evaluate(recoveryLabel), {
      early: ['低空飞行', true, '000°'],
      alert: ['飞行中 · 地表更新', true, '090°'],
      clear: true,
      observing: ['观察区 · 地表更新', true, '090°'],
      returning: ['返回本舰 · 地表更新', true, '090°'],
      ready: ['低空飞行', false, '090°'],
    })
    assert.deepEqual(errors, [])
  },
  { school: true, states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

// Use a separate set of instruments. A short wait must not flash a notice.
// The compass remains usable on a narrow screen when the notice does appear.
async function recoveryLabel() {
  const { landingHUD, controls } = await import('./landinghud.js')
  const plan = messages.descentChart
  const panel = document.createElement('div')
  panel.className = 'da-instruments'
  panel.innerHTML = controls(plan)
  document.querySelector('#sw-landing').append(panel)
  const hud = landingHUD(panel, plan)
  try {
    const state = { ...messages.self.descent, phase: 'air', height: 300, groundSpeed: 0, yaw: 0 }
    const view = { c: { R: plan.chart.radius, chart: plan.chart }, project: () => null }
    const rect = (sel) => panel.querySelector(sel).getBoundingClientRect()
    const status = () => [
      panel.querySelector('[data-read=phase]').textContent,
      panel.querySelector('.da-scope').hidden,
      panel.querySelector('[data-read=heading]').textContent,
    ]
    hud.update(state)
    hud.draw(state, view, 1, false, 100)
    const early = status()
    state.yaw = Math.PI / 2
    hud.draw(state, view, 1.2, false, 300)
    hud.update(state)
    const alert = status()
    const place = rect('.da-place')
    const rose = rect('.da-bearing')
    const clear =
      place.width > 0 && rose.width > 0 && place.bottom <= rose.top && place.right <= rect('.da-actions').left
    hud.draw(state, view, 1.3, 1, 220)
    const observing = status()
    view.observed = () => 1
    hud.draw(state, view, 1.4, false, 320)
    const returning = status()
    hud.draw(state, view, 1.5, false)
    return { early, alert, clear, observing, returning, ready: status() }
  } finally {
    hud.dispose()
    panel.remove()
  }
}

// Keep time, position, sun and camera fixed. Changing the radius must
// never blank the old view or move the selected grid under a hovering ship.
async function stationary(chart) {
  const { landscape } = await import('./landscape.js')
  const { pitch, shift } = await import('./heightfield.js')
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
      if (active.has(this)) requests.push([Number(message.trees), message.wide, message.rapid])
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
    resumeJobs,
    resumed,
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
    if (view.groundSpan() !== reserve.ground * shift * pitch(0)) throw Error('Incorrect loaded ground span')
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
      if (s?.join() === (rapid ? '22,320,192' : wide ? '16,80,128' : '12,0,0')) {
        widths.push(s)
        return
      }
      if (performance.now() > until) throw Error('No resize at rest ' + [preload, s])
    } while (true)
  }
  try {
    await view.prepare(state)
    await settle('auto', false)
    await settle('max', true, true)
    await settle('wide', true)
    await settle('max', true, true)
    await settle(false)
    await settle(true)
    await settle(false)
    // The intermediate replies can still be in transit on a quick reversal.
    paint('max')
    paint('auto')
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
    // Widen on the first moving boost fix. Keep the largest tier
    // through a powered climb, release it at rest in either mode.
    for (const [speed, boost, preload, wide, rapid] of [
      [15, true, false, true],
      [523, true, false, true, true],
      [160, true, false, true, true],
      [0, true, false, false],
      [24, true, true, true],
      [0, false, true, true],
      [0, false, false, false],
    ]) {
      state.groundSpeed = state.speed = speed
      state.boost = boost
      await settle(preload, wide, rapid)
    }
    // The departure and entry views prefetch an entire destination.
    // They must carry the preference but must not start predicting a
    // flight through the ground at orbital speed.
    const { flightLevel } = await import('./crust.js')
    const high = { ...state, height: flightLevel, speed: 0, groundSpeed: 0 }
    for (const phase of ['depart', 'entry']) {
      const highState = { ...high, phase }
      for (const [preload, expanded, largest] of [
        [true, true, false],
        ['max', true, true],
        ['wide', true, false],
        ['auto', false, false],
      ]) {
        requests.length = 0
        view.render(highState, 91, { preload, cut: true })
        const end = performance.now() + 6000
        let reserve
        do {
          await new Promise(requestAnimationFrame)
          view.render(highState, 91, { preload })
          reserve = view.terrainStatus().reserve
          if (performance.now() > end) throw Error('Missing destination reserve ' + [phase, preload])
        } while (
          reserve.ground !== (largest ? 22 : expanded ? 16 : 12) ||
          reserve.trees !== (largest ? 320 : expanded ? 80 : 0)
        )
        if (
          requests.some(([, wide, rapid]) => wide !== expanded || rapid !== largest) ||
          !requests.some(([i]) => i === 0) ||
          !requests.some(([i]) => i === 1)
        )
          throw Error('Wrong destination reserve ' + phase)
      }
    }
    // Stop rendering, keep the server's 5 Hz fix stream and resume on the
    // first visible frame. No camera, GPU or survey state may move early.
    const { offsetPoint } = await import('./crust.js')
    const { gridBasis, planePoint } = await import('./heightfield.js')
    const { flightTickMs } = await import('./flightbuffer.js')
    const fix = (tick, distance = (tick * flightTickMs * 290) / 1000) => ({
      ...state,
      tick,
      at: offsetPoint(at, 0, distance, view.c.R),
      speed: 290,
      groundSpeed: 290,
    })
    const first = fix(0)
    view.render(first, 92, { cut: true, preload: true })
    const saved = JSON.stringify(view.terrainStatus())
    const survey = view.soundings()
    const frame = view.gl.info.render.frame
    requests.length = 0
    view.prefetch(fix(0, 850), true)
    view.prefetch(fix(1, 0), true)
    view.prefetch(fix(2, 23), true)
    view.prefetch({ ...fix(3), phase: 'orbit' }, true)
    view.prefetch({ ...fix(4), height: 8100 }, true)
    view.observe(1)
    view.prefetch(fix(5), true)
    view.observe(0)
    if (requests.length) throw Error('Idle or excluded fix posted a terrain job')
    for (let i = 1; i <= 19; i++) {
      view.prefetch(fix(i), true)
      const count = requests.length
      view.prefetch(fix(i, 2300), true)
      if (requests.length !== count) throw Error('Duplicate radio tick')
      await new Promise((done) => setTimeout(done, flightTickMs))
    }
    if (
      saved !== JSON.stringify(view.terrainStatus()) ||
      survey !== view.soundings() ||
      view.getAnchor() !== first ||
      frame !== view.gl.info.render.frame
    )
      throw Error('Updated the hidden view')
    resumeJobs = [0, 1, 2].map((k) => requests.filter(([i]) => k === i).length)
    if (!resumeJobs.every((n) => n > 0) || requests.some(([, wide]) => !wide))
      throw Error('Missing hidden prefetch')
    const cursor = fix(19)
    view.render(cursor, 92 + (19 * flightTickMs) / 1000, { preload: true })
    const v = view.terrainStatus()
    const [x, z] = planePoint(gridBasis(v.origin), view.c.R, cursor.at)
    const distance = (p) => Math.hypot(x - p[0], z - p[1])
    resumed = [distance(v.center), distance(v.trees), distance(v.grass)]
    if (!view.groundReady() || !view.soundings() || gl.getError() || gl.isContextLost())
      throw Error('Lost terrain on resume')
    // Block delivery by keeping this test in a single JavaScript task.
    // The first post-stall frame can still display an old packet. Even
    // on the following short frame a distant fix needs new coverage.
    const distant = fix(60)
    const start = 104
    view.render(cursor, start - 1 / 60, { preload: true })
    const held = view.gl.info.render.frame
    for (const t of [0, 0.017, 0.2, 0.65, 1.49]) {
      if (
        view.render(distant, start + t, { preload: true }) !== false ||
        view.getAnchor() !== cursor ||
        view.gl.info.render.frame !== held
      )
        throw Error('Projected stale terrain after a packet backlog')
    }
    if (
      view.render(distant, start + 1.51, { preload: true }) === false ||
      view.getAnchor() !== distant ||
      view.gl.info.render.frame === held
    )
      throw Error('Unbounded wait on an unresponsive worker')
    // Resume delivery. Once the new ground arrives it should cover the
    // current position without a long slide through the skipped route.
    const until = performance.now() + 10000
    for (let i = 0; ; i++) {
      await new Promise(requestAnimationFrame)
      view.render(distant, start + 1.53 + i / 60, { preload: true })
      const { center, origin } = view.terrainStatus()
      const [x, z] = planePoint(gridBasis(origin), view.c.R, distant.at)
      const delta = Math.hypot(x - center[0], z - center[1])
      if (delta < 0.01) break
      if (delta < 1000 || performance.now() > until) throw Error('Stale ground drift ' + delta)
    }
  } finally {
    window.Worker = Native
    view.dispose()
  }
  if (active.size) throw Error('Leaked ground worker')
  return { workers, widths, contrast, peak, resumeJobs, resumed }
}
