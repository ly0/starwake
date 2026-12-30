// Compare the illuminated image to a control with only its forest
// contribution disabled. The WebGL scene and cloud columns stay live.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const { chart, routes } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1080, 720, 0)
    for (const sky of ['day', 'dusk', 'night']) {
      const r = await p.evaluate(measure, { chart, pose: routes[0][0], sky })
      console.log('canopy', sky, r)
      if (process.argv.includes('--require-device')) assert.ok(r)
      if (!r) continue
      assert.equal(r.gl, 0)
      assert.equal(r.drift, 0)
      assert.equal(r.compat, 0)
      if (sky === 'day') {
        assert.equal(r.copies, 24)
        assert.equal(r.auto, 3)
        assert.ok(r.autoLit > 600 && r.autoPeak > 22)
        assert.equal(r.returned, 2)
        assert.equal(r.interrupted, 1)
        assert.equal(r.canvases, 1)
        assert(r.peak > 22 && r.lit > 1000 && r.weak < r.lit * 0.6)
      } else assert.equal(r.copies + r.lit + r.peak, 0)
    }
    assert.deepEqual(errors, [])
    console.log('PASS forest light, shadow handoff, sky and quality switches')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
async function measure({ chart, pose, sky }) {
  if (!navigator.gpu) return null
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const { exerciseSky } = await import('./fieldsky.js')
  const { groveStart, lightFrameFloats } = await import('./suntrace.js')
  const p = GPUQueue.prototype,
    write = p.writeBuffer,
    transfer = p.copyExternalImageToTexture
  const surface = document.body.appendChild(document.createElement('canvas'))
  const plan = exerciseSky({ chart }, sky)
  const view = await landscape(surface, plan.chart, undefined, 'high')
  const at = offsetPoint(chart.home, 165, 359, chart.radius)
  const animal = { id: 1, kind: 3, at, height: view.c.level(at), yaw: 1.74, speed: 0, stroke: 0, graze: 0 }
  const state = { ...pose, life: [animal] }
  const raf = () => new Promise(requestAnimationFrame)
  const snap = document.createElement('canvas')
  const ctx = snap.getContext('2d', { willReadFrequently: true })
  const draw = async (t, quality = 'high') => {
    await raf()
    view.render(state, t, { cut: true, preload: 'max', quality, weather: { seconds: t, preset: 'clear' } })
  }
  let copies = 0,
    enabled = true,
    interrupt = false,
    interrupted = 0
  try {
    p.copyExternalImageToTexture = function (src, dest, size) {
      if (dest.texture.label === 'Light through the forest') {
        if (interrupt) {
          interrupted++
          throw new Error('Interrupted transfer')
        }
        copies++
      }
      return transfer.call(this, src, dest, size)
    }
    p.writeBuffer = function (buf, offset, data, ...rest) {
      if (!enabled && data instanceof Float32Array && data.length === lightFrameFloats) {
        data = data.slice()
        data[groveStart + 12] = 0
      }
      return write.call(this, buf, offset, data, ...rest)
    }
    view.resize(960, 600, 1)
    await new Promise((resolve) => view.startAtlas(resolve, 1024))
    await view.prepare(state, 'max')
    view.observe(1)
    view.drag(3.55, -0.37)
    view.zoom(0.93)
    for (let i = 0; i < 45; i++) await draw(201 + i / 60)
    if (view.lightStatus() !== 'high') return null
    const model = surface.parentNode.querySelector('.da-uplight:not([hidden])')
    snap.width = surface.width
    snap.height = surface.height
    const pixels = async (on, quality = 'high') => {
      enabled = on
      await draw(202, quality)
      ctx.drawImage(model, 0, 0)
      return ctx.getImageData(0, 0, snap.width, snap.height).data
    }
    let lit = 0,
      weak = 0,
      peak = 0,
      drift = 0
    const frames = sky === 'day' ? 8 : 1
    copies = 0
    for (let i = 0; i < frames; i++) {
      if (i) view.drag(Math.PI / 4, 0)
      const a = await pixels(true),
        b = await pixels(false),
        c = await pixels(true)
      for (let k = 0; k < a.length; k += 4) {
        const d = a[k + 1] - b[k + 1]
        if (a[k + 1] !== c[k + 1]) drift++
        if (d > 14) {
          if (i === 0 || i === 1 || i === 7) lit++
          else weak++
        }
        peak = Math.max(peak, d)
      }
    }
    const main = copies
    let auto = 0,
      compat = 0,
      autoLit = 0,
      autoPeak = 0,
      returned = 0,
      canvases = 0
    if (sky === 'day') {
      view.resize(785, 529, 1)
      await draw(203, 'auto')
      if (view.lightStatus() !== 'balanced') throw Error('Missing automatic quality')
      snap.width = surface.width
      snap.height = surface.height
      const a = await pixels(true, 'auto'),
        b = await pixels(false, 'auto')
      for (let k = 0; k < a.length; k += 4) {
        const d = a[k + 1] - b[k + 1]
        if (d > 14) autoLit++
        autoPeak = Math.max(autoPeak, d)
      }
      enabled = true
      auto = copies - main
      await draw(203, 'compat')
      if (view.lightStatus() !== 'compat') throw Error('Missing compatibility mode')
      compat = copies - main - auto
      const count = () => surface.parentNode.querySelectorAll('.da-uplight:not([hidden])').length
      if (count() !== 0) throw Error('Obsolete canvas after graphics switch')
      // A failed shadow transfer must restore the visible WebGL pass.
      // Re-enter the same scene twice, keeping the wildlife camera.
      let time = 204
      const resume = async () => {
        const before = copies
        for (let i = 0; i < 180; i++) {
          await draw((time += 1 / 60))
          if (view.lightStatus() === 'high') {
            if (count() !== 1 || copies !== before + 1) throw Error('Missing canopy after graphics switch')
            returned++
            return
          }
        }
        throw Error('Light status ' + view.lightStatus())
      }
      await resume()
      interrupt = true
      await draw((time += 1 / 60))
      interrupt = false
      if (view.lightStatus() !== 'lost' || count() !== 0) throw Error('Stale lighting pass')
      const gl = view.gl.getContext()
      if (gl.getParameter(gl.SAMPLER_BINDING) || !gl.isEnabled(gl.DITHER))
        throw Error('Leaked depth sampler or dither state')
      await draw((time += 1 / 60), 'compat')
      await resume()
      canvases = count()
    }
    return {
      gl: view.gl.getContext().getError(),
      drift,
      lit,
      weak,
      peak,
      copies: main,
      auto,
      compat,
      autoLit,
      autoPeak,
      returned,
      interrupted,
      canvases,
    }
  } finally {
    p.writeBuffer = write
    p.copyExternalImageToTexture = transfer
    view.dispose()
    surface.remove()
  }
}
