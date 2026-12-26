import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
import { stormBase } from '../web/eyewall.js'
import { cycloneField } from '../web/cloudsea.js'
import { stormCentres } from '../web/weatherplate.js'

function checkOrigin(chart) {
  const cores = cycloneField(chart).jetCores.value
  const ref = stormBase(chart, cores)
  const shift = (at) => [at[0], at[1] + Math.PI * 2]
  for (const { id, at } of stormCentres(chart)) {
    for (const here of [at, shift(at)]) {
      ref.update(here)
      assert(Math.hypot(...ref.value.slice((id - 1) * 3, id * 3)) < 1e-7)
    }
  }
  for (const { at } of chart.signals) {
    ref.update(at)
    const old = ref.value.slice()
    ref.update(shift(at))
    assert.deepEqual(old, ref.value)
  }
}

const orbit = orbitalAddress(0, 10)
await game(
  async (pilot) => {
    const { p, click, wait } = await pilot(1200, 750, 0)
    await wait(
      (id) =>
        messages.scene?.sector.orbit === id && document.querySelector('#deep-card [data-act=landingDesk]'),
      orbit,
    )
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=manual]:enabled'))
    const chart = await p.evaluate(() => messages.descentChart.chart)
    checkOrigin(chart)
    await click('#sw-landing [data-air=manual]')
    await wait(() => messages.self.descent?.phase === 'orbit', null, 17500)
    const state = await p.evaluate(() => messages.self.descent)
    await click('#sw-landing [data-air=return]')
    await wait(() => !messages.self.descent, null, 30000)
    const checks = await p.evaluate(throughGlass, { chart, state })
    for (const m of checks) {
      assert(m.details > 0.04 && m.details < 32, 'empty or noisy image ' + JSON.stringify(m))
      assert(m.mean < 0.15 && m.specks < 0.001, 'unstable subpixel projection ' + JSON.stringify(m))
    }
    console.log('PASS fixed-time eye, limb and ring overlap', checks)
  },
  { states: [{ Orbit: orbit, X: 0, Z: 3 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function throughGlass({ chart, state }) {
  const { landscape } = await import('/landscape.js')
  const w = 1152,
    h = 720
  const canvas = document.createElement('canvas')
  const view = await landscape(canvas, chart, undefined, 'high')
  const gl = view.gl.getContext()
  const stats = []
  try {
    view.resize(w, h, 1)
    await new Promise((resolve) =>
      view.startAtlas((_, size) => {
        if (size === 1024) resolve()
      }, 1024),
    )
    function draw(t, x = 0, y = 0) {
      view.cam.setViewOffset(w, h, x, y, w, h)
      view.render(state, t, { cut: true, force: true, quality: 'high' })
      if (gl.getError() !== gl.NO_ERROR) throw Error('render')
    }
    function read(dx, dy) {
      draw(512, dx, dy)
      const data = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
      return data
    }
    // A shift through the projection matrix changes 2x2 pixel quads but
    // leaves the same rays on screen. Compare their overlap before HUD.
    for (const [site, eye, zoom] of [
      [0, 1, 1.15],
      [0, 2, 16],
      [1, 3, 1.75],
      [2, 4, 1.35],
    ]) {
      view.reset()
      state.at = chart.signals[site].at
      view.lens(true)
      view.zoom(1 / zoom)
      draw(509)
      if (!view.aimOrbit('eye-' + eye)) throw Error('acquire ' + eye)
      draw(510)
      const ref = read(0, 0)
      if (view.cam.zoom !== zoom || view.opticReading().tracked?.slewing) throw Error('zoom')
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
      ]) {
        const moved = read(dx, dy)
        let delta = 0,
          details = 0,
          count = 0,
          specks = 0
        for (let y = 16; y < h - 16; y++)
          for (let x = 16; x < w - 16; x++) {
            const a = (y * w + x) * 4,
              b = a + 4 * (dx - w * dy)
            let diff = 0
            for (let j = 0; j < 3; j++) diff += Math.abs(moved[a + j] - ref[b + j])
            delta += diff / 3
            if (diff >= 36) specks++
            details += Math.abs(ref[a + 1] - ref[a + 5])
            count++
          }
        stats.push({
          eye,
          zoom,
          dx,
          dy,
          mean: delta / count,
          specks: specks / count,
          details: details / count,
        })
      }
      view.cam.clearViewOffset()
    }
    return stats
  } finally {
    view.dispose()
  }
}
