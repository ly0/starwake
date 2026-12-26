import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'
import { Crust } from '../web/crust.js'
import { overlooks } from '../web/overlook.js'
import { hasWaterFilm } from '../web/polarizer.js'
import { orbitalAddress } from '../web/reach.js'

const { chart, routes } = await chartworld('cameraProof/coral')
const forest = await chartworld('cameraProof')
const ice = await chartworld('cameraProof/ice')
const guide = overlooks(chart, chart.sites[2].at, new Crust(chart))[2]
for (let terrain = 0; terrain < 9; terrain++) {
  assert.equal(hasWaterFilm({ terrain }), terrain === 0 || terrain === 7)
  assert(!hasWaterFilm({ terrain, broken: true }))
}
const way = orbitalAddress(0, 7)
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1512, 944, 0)
    const input = { chart, at: guide.at, ship: routes[9][10] }
    const check = async (probe) => {
      const result = await p.evaluate(inspect, probe)
      console.log(probe.chart.terrain, probe.grade ?? 'high', probe.weather ?? 'clear', result)
      const { gl, bright, pixels, repeat, removed, stable, returned } = result
      assert.equal(gl, 0)
      assert(stable && returned)
      if (probe.land) {
        assert.equal(result.changed, 0, 'bare ground must be independent of the analyzer')
        return result.quality
      }
      // On the compatibility path or during rain the whole image can be
      // below 190. Check both polarizations on the same facets regardless.
      if (['high', 'balanced'].includes(result.quality) && !probe.weather) {
        assert(bright[0] > pixels * 0.003)
        assert(bright[1] < bright[0] * 0.49 && bright[2] > bright[0] * 1.2)
      }
      assert(result.added > pixels * 0.01 && result.paired > pixels * 0.007)
      assert(repeat < removed * 0.02 && removed > pixels * 0.01)
      return result.quality
    }
    const quality = await check(input)
    if (process.argv.includes('--require-device')) assert.equal(quality, 'high')

    // An inland lake and a dry ridge use the same chart and sun.
    const view = (key) => overlooks(forest.chart).find((item) => item.key === key).at
    const inland = { chart: forest.chart, at: view('lakeview'), ship: forest.routes[9][10] }
    const auto = await check({ ...inland, grade: 'auto' })
    if (quality === 'high') {
      assert.equal(auto, 'balanced')
      assert.equal(await check({ ...inland, weather: 'drizzle' }), 'high')
    }
    await check({ ...inland, at: view('rimview'), land: true })
    assert.equal(await check({ ...inland, grade: 'compat' }), 'compat')
    const frozen = await p.evaluate(inspect, {
      chart: ice.chart,
      at: ice.chart.sites[0].at,
      ship: ice.routes[0][10],
      dry: true,
    })
    assert.deepEqual(frozen, { inactive: true, changed: false, setting: 0 })
    console.log('PASS inland water, dry ground and ice controls')

    const layer = p.locator('#sw-landing')
    const btn = layer.locator('[data-air=polarize]')
    const press = (k) => p.keyboard.press(k)
    const mode = (m) => layer.locator('[data-air=polarize][data-filter="' + m + '"]:visible').waitFor()
    await wait(
      (w) => messages.scene.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    await layer.locator('.da-prep .da-way[data-fix="2"]').click()
    await layer.locator('[data-air=launch]:visible').click()
    await wait(() => messages.self.descent?.phase === 'air', null, 56000)
    await press('x')
    await wait(() => !messages.self.descent.auto && messages.self.descent.groundSpeed < 1)
    const target = () => p.evaluate(() => messages.self.descent.target)
    const initial = await target()
    await press('F4')
    await press('b')
    await mode('偏振')
    await press('F4')
    await mode('透水')
    assert.equal(await btn.getAttribute('aria-pressed'), 'true')
    await snapshot('transmission')
    for (const [width, height] of [
      [810, 488],
      [390, 844],
      [360, 670],
      [1512, 944],
    ]) {
      await p.setViewportSize({ width, height })
      await btn.click()
      await mode('映光')
      await p.mouse.move(5, 5)
      await snapshot('glint-' + width)
      const ok = await layer.locator('.da-camera').evaluate((box) =>
        [box, ...box.querySelectorAll('button:not([hidden])')].every((el) => {
          const r = el.getBoundingClientRect()
          return (
            !r.width || (r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight)
          )
        }),
      )
      assert(ok, 'lens controls at ' + width)
      await press('F4')
      await mode('偏振')
      assert.equal(await btn.getAttribute('aria-pressed'), 'false')
      await press('F4')
      await mode('透水')
    }
    await press('b')
    await btn.waitFor({ state: 'hidden' })
    await press('b')
    await mode('偏振')
    assert.equal(await target(), initial)
    console.log('PASS filter cycle, keyboard, pointer, four layouts, camera reset and stable destination')
    if (quality === 'high') {
      await p.evaluate(() => {
        Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true })
      })
      assert.notEqual(await check(input), 'high')
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 0, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function inspect({ chart, at, ship, dry = false, weather = 'clear', grade = 'high' }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint, rangeBearing } = await import('./geodesy.js')
  const { Crust } = await import('./crust.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, grade)
  const w = 980,
    h = 614
  const sampler = document.createElement('canvas')
  sampler.width = w
  sampler.height = h
  const ctx = sampler.getContext('2d', { willReadFrequently: true })
  const focus = chart.terrain === 0 ? offsetPoint(at, 172, 25, chart.radius) : at
  const { az, range } = rangeBearing(focus, chart.sun, 1)
  const pose = {
    ...ship,
    at: focus,
    height: 24 + Math.max(0, new Crust(chart).level(focus)),
    yaw: az,
    pitch: 0,
    bank: 0,
  }
  const frame = () => new Promise(requestAnimationFrame)
  const draw = (t) => view.render(pose, t, { weather: { seconds: t, preset: weather }, preload: 'max' })
  try {
    view.resize(w, h, 1)
    await new Promise((ok) => view.startAtlas(ok, 1024))
    await view.prepare(pose, 'max')
    const inactive = !view.polarize()
    view.lens(true)
    if (dry) {
      const changed = view.polarize()
      draw(463)
      return { inactive, changed, setting: view.opticReading().polarizer }
    }
    view.drag(0, Math.PI / 2 - range - 0.11)
    view.zoom(1 / 4.5)
    for (let i = 0; i < 80; i++) {
      await frame()
      draw(460 + i / 30)
    }
    const quality = view.lightStatus()
    const source = quality === 'high' || quality === 'balanced' ? canvas.nextElementSibling : canvas
    let original,
      changed = 0
    const planes = [],
      rays = [],
      bright = []
    for (const mode of [0, 1, -1, 0]) {
      if (planes.length && !view.polarize()) throw Error('missing analyzer')
      for (let i = 0; i < 4; i++) {
        await frame()
        draw(463)
      }
      const fix = view.opticReading()
      if (mode !== fix.polarizer) throw Error('incorrect angle')
      rays.push([fix.bearing, fix.tilt, fix.zoom].join())
      ctx.drawImage(source, 0, 0)
      const pixels = ctx.getImageData(0, 0, w, h).data
      if (!original) original = pixels
      else for (let i = 0; i < pixels.length; i++) if (pixels[i] !== original[i]) changed++
      const density = new Uint8Array(w * h)
      let n = 0
      for (let i = 0; i < w * h; i++) {
        const k = 4 * i
        const y = (density[i] = (pixels[k] + 2 * pixels[k + 1] + pixels[k + 2]) / 4)
        if (y >= 190) n++
      }
      bright.push(n)
      planes.push(density)
    }
    let repeat = 0,
      removed = 0,
      added = 0,
      paired = 0
    for (let i = 0; i < w * h; i++) {
      if (planes[0][i] !== planes[3][i]) repeat++
      const dim = planes[0][i] - planes[1][i] > 15
      const glow = planes[2][i] - planes[0][i] > 15
      if (dim) removed++
      if (glow) added++
      if (dim && glow) paired++
    }
    view.polarize()
    view.lens(false)
    view.lens(true)
    draw(463)
    return {
      quality,
      bright,
      pixels: w * h,
      changed,
      repeat,
      removed,
      added,
      paired,
      stable: inactive && new Set(rays).size === 1,
      returned: view.opticReading().polarizer === 0,
      gl: view.gl.getContext().getError(),
    }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
