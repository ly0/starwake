import assert from 'node:assert/strict'
import { Crust } from '../web/crust.js'
import { overlooks } from '../web/overlook.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

const { chart, routes } = await chartworld('cameraProof/coral')
const port = chart.sites[2].at
const centre = overlooks(chart, port, new Crust(chart))[0].at
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1216, 784, 0)
    const result = await p.evaluate(measure, { chart, centre, pose: routes[9][10] })
    console.log(result)
    if (process.argv.includes('--require-device')) assert.equal(result.gpu, 'high')
    assert.equal(result.gl, 0)
    if (result.gpu === 'high') {
      assert.equal(result.series.length, 4)
      for (const { motion, detail, rapid, ring, showers, replay } of result.series) {
        assert(rapid < 0.015 && ring < 0.035, 'refraction breaks into high-frequency noise')
        assert(detail > (showers ? 5 : 10), 'loss of texture between colonies')
        assert(motion > (showers ? 0.6 : 1.75) && motion < 5.8, 'moving swell over the bed')
        assert(replay < 0.2, 'the same light and wave time must reproduce the image')
      }
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function measure({ chart, centre, pose }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'high')
  const q = {
    ...pose,
    at: offsetPoint(centre, -2.272, 0.503, chart.radius),
    height: 42.7975,
    yaw: -1.35035,
    bank: 0,
    pitch: -0.0005,
    side: 0,
    vs: 0,
    speed: 0,
    groundSpeed: 0,
  }
  const width = 1104,
    height = 720
  const frame = () => new Promise(requestAnimationFrame)
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  ctx.canvas.width = width
  ctx.canvas.height = height
  const source = Array.from({ length: 3 }, () => new Float32Array(width * height))
  function snapshot(l) {
    ctx.drawImage(canvas.nextElementSibling, 0, 0, width, height)
    const image = ctx.getImageData(0, 0, width, height).data
    for (let k = 0; k < l.length; k++)
      l[k] = image[4 * k] * 0.2126 + image[4 * k + 1] * 0.7152 + image[4 * k + 2] * 0.0722
  }
  const series = []
  try {
    view.resize(width, height, 1)
    await new Promise((done) => view.startAtlas(done, 1024))
    await view.prepare(q, 'max')
    for (const [head, down, showers] of [
      [261, 66.28, false],
      [240.44, 39.81, false],
      [155.76, 49, false],
      [155.76, 49, true],
    ]) {
      const a = (head * Math.PI) / 180 - q.yaw
      view.lens(false)
      view.lens(true)
      view.drag(Math.atan2(Math.sin(a), Math.cos(a)), (down * Math.PI) / 180 - 0.11)
      view.zoom(1 / 14)
      if (!showers) view.polarize()
      const draw = (i) => {
        const t = (showers ? 621 : 463) + i / 30
        view.render(q, t, {
          preload: 'max',
          weather: { seconds: t, preset: showers ? 'squall' : 'clear' },
          cut: i === -65,
        })
      }
      for (let i = -65; i < 0; i++) {
        await frame()
        draw(i)
      }
      if (view.lightStatus() !== 'high') break
      let n = 0,
        motion = 0,
        rapid = 0,
        ring = 0,
        detail = 0,
        replay = 0
      for (let i = 0; i < 30; i++) {
        await frame()
        draw(i)
        const l = source[i % 3],
          p = source[(i + 2) % 3],
          b = source[(i + 1) % 3]
        snapshot(l)
        if (i < 2) continue
        // Adjacent frames must move. Count abrupt reversals separately
        // from movement, and compare fine ripples with 10px contrast.
        for (let y = 60; y < height - 60; y += 2)
          for (let x = 80; x < width - 80; x += 2) {
            const k = x + y * width,
              r = l[k] - p[k]
            motion += Math.abs(r)
            rapid += r * (p[k] - b[k]) < -196
            ring +=
              (l[k + 1] - l[k]) * (l[k - 1] - l[k]) > 64 || (l[k + width] - l[k]) * (l[k - width] - l[k]) > 64
            detail += Math.hypot(l[k + 5] - l[k - 5], l[k + 5 * width] - l[k - 5 * width])
            n++
          }
      }
      draw(29)
      snapshot(source[0])
      for (let k = 0; k < source[2].length; k++) replay += Math.abs(source[0][k] - source[2][k])
      series.push({
        head,
        down,
        showers,
        motion: motion / n,
        rapid: rapid / n,
        ring: ring / n,
        detail: detail / n,
        replay: replay / source[2].length,
      })
    }
    return { gpu: view.lightStatus(), gl: view.gl.getContext().getError(), series }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
