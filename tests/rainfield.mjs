// No change to flight physics, time or live saves. Spatial and time
// continuity use the chart sent to an ordinary client. Cabin sound is
// rendered offline, without changing the system output.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { precipitationMap } from './sleetflight.mjs'
import { orbitalAddress } from '../web/reach.js'
import { offsetPoint } from '../web/geodesy.js'
import { groundWeather, hasRain, localOutlook, localWeather, rainfallLabel } from '../web/rainfield.js'

function sample(chart) {
  for (const bad of [{ terrain: 1 }, { broken: true }, { air: 0 }, { terrain: 5 }]) {
    assert.equal(localWeather({ ...chart, ...bad })(chart.home, 10, { seconds: 30 }), null)
  }
  for (const terrain of [0, 7]) assert.equal(hasRain({ ...chart, terrain }), true)
  const fresh = localWeather(chart)
  assert.equal(fresh(chart.home, 10), null)
  const start = 1797924600
  const weather = (at, age) => groundWeather(chart, at, start + age)
  let high = 0,
    dry = 0,
    residual = 0,
    delta = 0
  for (const { at } of chart.sites) {
    for (let j = 0; j < 86400; j += 5) {
      const w = weather(at, j)
      const nearby = weather(offsetPoint(at, 0.04, -0.03, chart.radius), j + 0.02)
      for (const k of ['strength', 'cloud', 'wet']) {
        assert.ok(w[k] >= 0 && w[k] <= 1)
        delta = Math.max(delta, Math.abs(w[k] - nearby[k]))
      }
      if (w.strength > 0.78) high++
      if (w.strength < 0.01) {
        dry++
        if (w.wet > 0.65) residual++
      }
    }
    const end = fresh(at, 130, { seconds: start + 4014 })
    const other = localWeather(chart)
    other(at, 255, { seconds: start })
    other(chart.home, 151, { seconds: start + 631 })
    assert.deepEqual(end, other(at, 130, { seconds: start + 4014 }))
    assert.match(localOutlook(end), /原地/)
    assert.equal(other(at, 4200, { seconds: start + 4100, preset: 'squall' }).falling, 0)
  }
  assert.ok(high > 1000 && dry > 1000 && residual > 500 && delta < 0.0035)
  for (const lat of [-Math.PI / 2, 0, 0.4, Math.PI / 2]) {
    const a = weather([lat, Math.PI], 5)
    const b = weather([lat, Math.abs(lat) === Math.PI / 2 ? 0.23 : -Math.PI], 5)
    for (const key of ['strength', 'cloud', 'wet']) assert.ok(Math.abs(a[key] - b[key]) < 1e-7)
  }
  const at = chart.sites[0].at
  let peak = 0,
    last
  for (const [i, preset] of ['clear', 'drizzle', 'squall', 'auto', 'clear'].entries()) {
    for (let j = 0; j < 250; j++) {
      const scene = fresh(at, 3, { seconds: start + 5000 + (i * 250 + j) / 60, preset })
      if (last) peak = Math.max(peak, Math.abs(last.falling - scene.falling))
      last = scene
    }
    if (preset !== 'auto') assert.match(localOutlook(last), /地表/)
    if (preset === 'squall') assert.equal(rainfallLabel(last.falling, last.dim), '骤雨')
    if (preset === 'drizzle') assert.equal(rainfallLabel(last.falling, last.dim), '细雨')
    if (preset === 'clear') assert.equal(last.wet + last.falling + last.dim, 0)
  }
  assert.ok(peak < 0.009)
  console.log('Daily weather at three sites', { high, dry, residual, delta, peak })
}

async function acoustics() {
  const { synth } = await import('./score.js')
  async function test(rain, volume, docked = false) {
    const rate = 32000,
      ctx = new OfflineAudioContext(2, rate * 3, rate)
    const sound = synth(ctx, false)
    sound.master.gain.value = 0.9
    sound.volume(0, volume)
    sound.update({ rain, docked, speed: 0, maxSpeed: 300, load: 0, action: 'idle' }, false)
    const buffer = await ctx.startRendering()
    const a = buffer.getChannelData(0),
      b = buffer.getChannelData(1)
    // In this otherwise quiet cockpit, the engines are centered.
    let max = 0,
      sum = 0
    for (let i = rate; i < a.length; i++) {
      max = Math.max(max, Math.abs(a[i]), Math.abs(b[i]))
      sum += (a[i] - b[i]) ** 2
    }
    return { max, side: Math.sqrt(sum / (a.length - rate)) }
  }
  return {
    dry: await test(0, 1),
    light: await test(0.28, 1),
    wet: await test(0.97, 1),
    muted: await test(0.97, 0),
    docked: await test(0.97, 1, true),
  }
}

async function shower({ chart, state }) {
  const { landscape } = await import('./landscape.js')
  const canvas = document.createElement('canvas')
  const v = await landscape(canvas, chart, undefined, 'auto')
  const gpu = await navigator.gpu?.requestAdapter()
  const rows = []
  try {
    v.resize(908, 562, 1)
    await new Promise((done) =>
      v.startAtlas((_, n) => {
        if (n === 512) done()
      }, 512),
    )
    const gl = v.gl.getContext()
    for (let j = 0; j < 400 && v.lightStatus() === 'warming'; j++) await new Promise(requestAnimationFrame)
    let tick = 4900
    for (const quality of gpu ? ['high', 'auto', 'compat'] : ['compat']) {
      for (const preset of ['clear', 'squall', 'drizzle']) {
        tick += 5
        for (let i = 0; i < 4; i++) {
          const seconds = tick + (i === 0 ? -4 : i * 0.05)
          v.render(state, seconds, { quality, weather: { seconds, preset }, force: true, cut: i === 0 })
          if (gl.getError()) throw Error('Precipitation draw failed')
        }
        const calls = v.gl.info.render.calls
        const sky = v.conditions()
        const pixels = new Uint8Array(64 * 64 * 4)
        gl.readPixels(421, 403, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        const luma = pixels.reduce((s, p, k) => (k % 4 === 3 ? s : s + p), 0) / (64 * 64 * 3)
        rows.push({ quality, preset, calls, falling: sky.falling, luma, light: v.lightStatus() })
        await new Promise(requestAnimationFrame)
      }
    }
    // Keep the aircraft on the freezing line while the lens moves
    // either side of it. Only the visible particles should change.
    const { snowLine } = await import('./rainfield.js')
    const series = []
    const capture = (h, offset, preset, seconds) => {
      v.render({ ...state, height: h }, seconds, {
        quality: 'high',
        weather: { seconds, preset },
        camera: [0, offset, 34],
        force: true,
        cut: true,
      })
      if (gl.getError()) throw Error('Flurries draw failed')
      const { rain, snow, falling, cold } = v.conditions()
      return { rain, snow, falling, cold, calls: v.gl.info.render.calls }
    }
    const seconds = tick + 30
    const freeze = snowLine(chart, state.at[0], seconds)
    capture(freeze, 0, 'squall', seconds - 4)
    for (const offset of [-172, 0, 172, 0]) series.push(capture(freeze, offset, 'squall', seconds))
    capture(state.height, 0, 'flurry', seconds + 1)
    series.push(capture(state.height, 0, 'flurry', seconds + 5))
    series.push(capture(4300, 0, 'flurry', seconds + 5.6))
    return { rows, series, device: !!gpu }
  } finally {
    v.dispose()
  }
}
const way = orbitalAddress(0, 10)
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1440, 900, 0)
    await wait(
      (w) =>
        messages.scene?.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    const report = await p.evaluate(acoustics)
    console.log('Glass rain', report)
    assert.ok(report.muted.max < 1e-6 && report.docked.max < 1e-6 && report.dry.side < 1e-6)
    assert.ok(report.light.side > 0.0001 && report.wet.side > report.light.side * 1.6 && report.wet.max < 0.2)
    // Even a saved exercise setting must not affect an ordinary pilot.
    await p.evaluate(() => {
      sessionStorage.swTrialSky = 'squall'
    })
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    const { chart, weatherMS } = await p.evaluate(() => messages.descentChart)
    assert.ok(Number.isSafeInteger(weatherMS) && Math.abs(weatherMS - Date.now()) < 15000)
    sample(chart)
    await click('#sw-landing [data-air=launch]')
    await wait(() => messages.self.descent?.phase === 'air', null, 60000)
    await p.keyboard.press('x')
    await wait(() => !messages.self.descent.auto && messages.self.descent.groundSpeed < 1)
    await p.keyboard.press('F1')
    await wait(() => document.querySelector('#sw-landing [data-air-forecast]')?.textContent.includes('原地'))
    assert.equal(await p.locator('[data-land-sky]').count(), 0)
    await snapshot('weather')
    await p.keyboard.press('Escape')
    const state = await p.evaluate(() => messages.self.descent)
    const samples = await p.evaluate(precipitationMap, chart)
    console.log('Precipitation history', samples)
    assert.equal(samples.count, 5292)
    assert.ok(samples.worst < 0.0022 && samples.dry > 0 && samples.damp > 0)
    assert.equal(samples.buffers, 0)
    const { rows, series, device } = await p.evaluate(shower, { chart, state })
    for (const point of series.slice(0, 4)) {
      assert.equal(point.rain, point.snow)
      assert.equal(point.cold, 0.5)
    }
    console.log('Camera at -172, 0, 172, 0 m relative to freezing', series)
    assert.deepEqual(
      series.slice(0, 5).map((v) => v.calls),
      [3, 6, 3, 6, 3],
    )
    assert.ok(series[4].snow > 0.85 && series[4].rain === 0)
    assert.equal(series[5].falling, 0)
    console.log('Precipitation draws', rows)
    if (process.argv.includes('--require-device')) assert.ok(device)
    for (const [i, r] of rows.entries()) {
      assert.equal(r.light, { auto: 'balanced', high: 'high', compat: 'compat' }[r.quality])
      assert.ok(r.luma > 1 && r.luma < 254)
      if (i % 3 === 0) assert.equal(r.falling, 0)
      else {
        assert.equal(r.calls, 3)
        assert.ok(r.falling > (i % 3 === 1 ? 0.95 : 0.26))
        assert.ok(Math.abs(rows[i - (i % 3)].luma - r.luma) > 1)
      }
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
