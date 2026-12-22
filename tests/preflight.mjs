// Hold a real terrain program behind a controlled completion signal.
// Test both paths with the same Chrome renderer, state and materials.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const { chart, routes } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1152, 768, 0)
    const report = await p.evaluate(check, { chart, frame: routes[0][0] })
    console.log(report)
    assert.ok(report.held > 0 && report.resumeHeld > 0)
    assert.equal(report.early, true)
    assert.equal(report.lowEarly, false)
    assert.equal(report.loaded, true)
    assert.ok(report.previewPixels > 3000 && report.resumedPixels > 3000)
    assert.ok(report.draws >= 2)
    assert.equal(report.failure, 'stalled hill shader')
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function check({ chart, frame }) {
  const { landscape } = await import('./landscape.js')
  const { rangeBearing } = await import('./crust.js')
  const preview = {
    at: chart.home,
    height: chart.start,
    phase: 'depart',
    yaw: rangeBearing(chart.home, chart.samples[0].at, chart.radius).az,
    pitch: 0.07,
    bank: -0.073,
    gear: 0,
    tilt: 0.183,
    thrust: 0.32,
    lift: 0.17,
    groundSpeed: 0,
  }
  const site = chart.sites[0]
  const low = {
    ...frame,
    phase: 'air',
    at: site.at,
    height: site.h + 152,
    skids: 145.373,
    vs: 0,
    groundSpeed: 0,
    speed: 0,
    yaw: 3.5,
    pitch: 0,
    thrust: 0.25,
  }
  let held = 0,
    resumeHeld = 0,
    early = false,
    lowEarly = false,
    loaded = false,
    previewPixels = 0,
    resumedPixels = 0,
    draws = 0,
    failure = ''
  const next = () => new Promise(requestAnimationFrame)
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const crop = document.createElement('canvas')
  crop.width = 152
  crop.height = 90
  const ctx = crop.getContext('2d', { willReadFrequently: true })
  const pixels = () => {
    ctx.drawImage(canvas, 0, 0, crop.width, crop.height)
    const d = ctx.getImageData(0, 0, crop.width, crop.height).data
    let n = 0
    for (let j = 0; j < d.length; j += 4) if (d[j] + d[j + 1] + d[j + 2] > 7) n++
    return n
  }
  const view = await landscape(canvas, chart)
  const { gl } = view
  const original = gl.compileAsync.bind(gl)
  try {
    view.resize(760, 450)
    await new Promise((r) => view.startAtlas(r, 512))
    function pause(record) {
      let resume, fail
      const pending = new Promise((r, j) => {
        resume = r
        fail = j
      })
      gl.compileAsync = async (...args) => {
        const done = original(...args)
        if (args[1] !== view.cam) {
          record()
          await Promise.all([pending, done])
        }
        return done
      }
      return { resume, fail }
    }
    const gate = pause(() => held++)
    const warm = view.prepare(preview, 'max', true).then(() => (early = true))
    // The browser must complete the two real preview frames before
    // any terrain link enters the same driver queue.
    for (let i = 0; !early && i < 180; i++) await next()
    if (!early) throw Error('orbit waited on ground')
    for (let i = 0; i < 2; i++) {
      if (view.render(preview, 187 + i / 60, { preload: 'max', cut: i === 0 }) !== false) draws++
      previewPixels = pixels()
      await next()
    }
    if (held) throw Error('terrain submitted before ready')
    view.render(preview, 187.1, { preload: 'max' })
    if (!held) throw Error('preview did not start terrain')
    gate.resume()
    await warm
    const rejoin = pause(() => resumeHeld++)
    let finished = false
    const resume = view.prepare(low, 'max', true).then(() => (finished = true))
    for (let j = 0; j < 6; j++) await next()
    lowEarly = finished
    rejoin.resume()
    await resume
    for (let j = 0; j < 360; j++) {
      if (view.render(low, 196 + j / 60, { preload: 'max', cut: j === 0 }) !== false && view.groundReady()) {
        loaded = true
        resumedPixels = pixels()
        break
      }
      await next()
    }
    let started = false
    const error = pause(() => {
      started = true
    })
    await view.prepare(preview, 'max', true)
    for (let j = 0; j < 3; j++) view.render(preview, 222 + j / 35, { preload: 'max' })
    if (!started) throw Error('second preview did not submit terrain')
    error.fail(new Error('stalled hill shader'))
    await next()
    try {
      view.render(preview, 226, { preload: 'max' })
    } catch (err) {
      failure = err.message
    }
    if (gl.getContext().getError()) throw Error('preview GL error')
    return { held, resumeHeld, early, lowEarly, loaded, previewPixels, resumedPixels, draws, failure }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
