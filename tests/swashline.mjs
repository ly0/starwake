import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { Crust } from '../web/crust.js'
import { offsetPoint } from '../web/geodesy.js'
import { overlooks } from '../web/overlook.js'
import { orbitalAddress } from '../web/reach.js'

const { chart, routes } = await chartworld('cameraProof/coral')
const gate = overlooks(chart, chart.sites[2].at, new Crust(chart)).find((site) => site.key === 'passview2')
const at = offsetPoint(gate.at, -2.27, 0.5, chart.radius)
const state = { ...routes[9][10], at, height: 42.8, yaw: 0, pitch: 0, bank: 0 }
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1536, 960, 0)
    for (const grade of ['high', 'auto']) {
      const data = await p.evaluate(observe, { chart, state, grade })
      console.log(grade, JSON.stringify(data))
      assert.equal(data.gl, 0)
      const expected = grade === 'high' ? 'high' : 'balanced'
      if (process.argv.includes('--require-device')) assert.equal(data.mode, expected)
      if (data.mode !== expected) continue
      for (const { width, samples } of data.views) {
        for (const a of samples) {
          assert(
            a.pebbles > 250 && a.warm > 3000 && a.foam > 500,
            'sand, pebbles and foam must remain visible',
          )
          assert(a.deep > 2000, 'retain open water')
          assert(a.seam < 12 && a.columns < 8, 'cyan line over the sand at ' + width + ' px, ' + a.t + ' s')
        }
        assert(Math.abs(samples[0].foam - samples[1].foam) > 200, 'foam still moves')
        assert.deepEqual(samples.at(-1), samples[0])
      }
    }
    assert.deepEqual(errors, [])
    console.log('PASS thin water, wet sand, foam motion and replay')
  },
  {
    states: [{ Sector: 0, Orbit: orbitalAddress(0, 7), X: 1, Y: 0, Z: 0 }],
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)

async function observe({ chart, state, grade }) {
  const { landscape } = await import('./landscape.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, grade)
  const sample = document.createElement('canvas')
  const ctx = sample.getContext('2d', { willReadFrequently: true })
  const frame = () => new Promise(requestAnimationFrame)
  const draw = (t) => view.render(state, t, { weather: { seconds: t, preset: 'clear' }, preload: 'max' })
  const views = []
  try {
    view.resize(1512, 944, 1)
    await new Promise((done) => view.startAtlas(done, 1024))
    await view.prepare(state, 'max')
    view.lens(true)
    view.drag((129.6 * Math.PI) / 180, (33.7 * Math.PI) / 180 - 0.11)
    view.zoom(1 / 1.75)
    for (let i = 0; i < 67; i++) {
      await frame()
      draw(460 + i / 30)
    }
    const mode = view.lightStatus()
    const gl = () => view.gl.getContext().getError()
    if (!['high', 'balanced'].includes(mode)) return { gl: gl(), mode, views }
    for (const [width, height] of [
      [1512, 944],
      [945, 590],
    ]) {
      view.resize(width, height, 1)
      sample.width = width
      sample.height = height
      const samples = []
      for (const t of [463, 470.4, 469.125, 463]) {
        for (let i = 0; i < 8; i++) {
          await frame()
          draw(t)
        }
        ctx.drawImage(canvas.nextElementSibling, 0, 0)
        const rgba = ctx.getImageData(0, 0, width, height).data
        let pebbles = 0,
          warm = 0,
          foam = 0,
          seam = 0,
          columns = 0,
          deep = 0
        // The left strip contains only wet sand, the foam edge and
        // several dark pebbles. Clear turquoise sea belongs on the right.
        for (let x = 0; x < width; x++) {
          let turquoise = false
          for (let y = 0; y < height; y++) {
            const i = 4 * (y * width + x)
            const r = rgba[i],
              g = rgba[i + 1],
              b = rgba[i + 2]
            if (x > width * 0.75 && y > height * 0.41 && Math.min(g, b) - r > 24) deep++
            if (x < width * 0.038 || x > width * 0.314 || y < height * 0.318 || y > height * 0.704) continue
            if (Math.min(g, b) - r > 37) {
              seam++
              turquoise = true
            }
            if (r < 49 && g < 49 && b < 49) pebbles++
            if (r - g > 9 && g - b > 8) warm++
            if (r > 185 && g > 196 && b > 180) foam++
          }
          if (turquoise) columns++
        }
        samples.push({ t, seam, columns, warm, pebbles, foam, deep })
      }
      views.push({ width, samples })
    }
    return { gl: gl(), mode, views }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
