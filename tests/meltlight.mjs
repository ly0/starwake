import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const { chart, routes } = await chartworld('cameraProof/cinder')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1280, 760, 0)
    const pass = await p.evaluate(overLake, { base: routes[1][0], chart })
    assert.deepEqual(errors, [])
    console.log(pass)
    assert.equal(pass.gl, 0)
    assert(pass.basic > 5000)
    if (process.argv.includes('--require-device')) assert.equal(pass.status, 'high')
    if (pass.status === 'high') {
      assert(pass.hot > 20000)
      assert(pass.coal > 16000)
      assert(pass.advanced > 26000)
      assert(pass.repeat === 0)
      assert(pass.compare > 29000)
    }
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
async function overLake({ base, chart }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./geodesy.js')
  const canvas = document.createElement('canvas')
  document.body.append(canvas)
  const view = await landscape(canvas, chart, undefined, 'auto')
  try {
    const at = offsetPoint(chart.sites[1].at, -970, -159, chart.radius)
    if (view.c.level(at) !== 0) throw Error('Test ship is not over the lake')
    const state = {
      ...base,
      at,
      height: 63,
      eyeView: true,
      yaw: (243 * Math.PI) / 180,
      skids: 56.373,
      speed: 0,
      groundSpeed: 0,
      pitch: 0,
      bank: 0,
      gear: 0,
      thrust: 0,
      tilt: 0,
      vs: 0,
      boost: false,
      throttle: 0,
    }
    view.resize(960, 540, 1)
    await view.prepare(state, 'max')
    for (let i = 0; i < 550 && view.lightStatus() === 'warming'; i++) await new Promise(requestAnimationFrame)
    view.lens(true)
    view.drag(0, 0.462)
    const snap = () => {
      const shader = document.querySelector('.da-uplight')
      const source = view.lightStatus() === 'high' ? shader : canvas
      const target = document.createElement('canvas')
      target.width = 960
      target.height = 540
      const ctx = target.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(source, 0, 0, 960, 540)
      return ctx.getImageData(0, 0, 960, 540).data
    }
    function fire(a) {
      let hot = 0,
        coal = 0
      for (let i = 0; i < a.length; i += 4) {
        if (a[i] > 189 && a[i + 2] < 83 && a[i] > a[i + 1] + 27) hot++
        if (a[i] < 98 && a[i + 1] < 84 && a[i + 2] < 106) coal++
      }
      return { hot, coal }
    }
    function changed(a, b) {
      let delta = 0
      for (let i = 0; i < a.length; i += 4)
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 68)
          delta++
      return delta
    }
    function draw(time, quality = 'high') {
      view.render(state, time, { quality, force: time <= 99, cut: time <= 99 })
    }
    draw(95, 'compat')
    draw(96, 'compat')
    const plain = snap()
    draw(97)
    // Changing back from compatibility mode creates a fresh device.
    for (let i = 0; i < 550 && view.lightStatus() === 'warming'; i++) await new Promise(requestAnimationFrame)
    draw(98)
    draw(99)
    const first = snap()
    draw(99)
    const again = snap()
    for (let i = 1; i <= 40; i++) {
      await new Promise(requestAnimationFrame)
      draw(99 + i / 30)
    }
    const after = snap()
    await new Promise(requestAnimationFrame)
    return {
      basic: fire(plain).hot,
      ...fire(first),
      gl: view.gl.getContext().getError(),
      status: view.lightStatus(),
      compare: changed(plain, first),
      repeat: changed(first, again),
      advanced: changed(first, after),
    }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
