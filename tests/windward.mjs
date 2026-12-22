import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'

const { chart, routes } = await chartworld('cameraProof/redsalt')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1220, 800, 0)
    const pass = await p.evaluate(blow, { chart, base: routes[181][0] })
    console.log(pass)
    if (process.argv.includes('--require-device')) assert.equal(pass.mode, 'high')
    if (pass.mode === 'high') assert(pass.eddies > 800 && pass.opaque <= 20)
    assert(pass.clear && pass.active && pass.shared > 200 && pass.pixels > 1700 && pass.residual === 0)
    assert(pass.released && pass.clean)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function blow({ chart, base }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.createElement('canvas')
  document.body.append(canvas)
  const view = await landscape(canvas, chart, undefined, 'auto')
  const gl = view.gl.getContext()
  const w = 1040,
    h = 650
  const probe = document.createElement('canvas')
  probe.width = w
  probe.height = h
  const ctx = probe.getContext('2d', { willReadFrequently: true })
  function differ(a, b, epsilon) {
    let count = 0
    for (let i = 1; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > epsilon) count++
    return count
  }
  const pass = {}
  let created = 0,
    disposed = 0
  try {
    const at = offsetPoint(chart.sites[0].at, -45, -124, chart.radius)
    const height = view.c.level(at) + 15
    const state = {
      ...base,
      at,
      height,
      wind: [3.72, 0.13],
      yaw: (136 * Math.PI) / 180,
      groundSpeed: 0,
      speed: 0,
      skids: 8.37,
      pitch: 0,
      vs: 0,
      bank: 0,
      throttle: 0,
    }
    view.resize(w, h, 1)
    await view.prepare(state, 'max')
    for (let i = 0; i < 450 && view.lightStatus() === 'warming'; i++) await new Promise(requestAnimationFrame)
    view.lens(true)
    view.drag(0, -0.051)
    const draw = (seconds, quality = 'compat', preset = 'gust') => {
      view.render(state, 2710, { weather: { seconds, preset }, quality, cut: true, force: true })
      if (gl.getError()) throw Error('WebGL render failed')
    }
    const screen = () => {
      const a = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a)
      if (gl.getError()) throw Error('Pixel readback failed')
      return a
    }
    const readLight = () => {
      const sky = document.querySelector('.da-uplight')
      ctx.drawImage(sky, 0, 0, w, h)
      return ctx.getImageData(0, 0, w, h).data
    }
    draw(516, 'compat', 'clear')
    await new Promise(requestAnimationFrame)
    draw(517, 'compat', 'clear')
    const bed = view.scene.getObjectByName('Loose stones')
    const layers = bed.children
      .filter((x) => x.visible && x.count)
      .map((x) => x.getObjectByName('Windborne grit'))
    for (const item of layers) {
      created++
      item.addEventListener('dispose', () => disposed++)
    }
    pass.clear = layers.every((x) => !x.visible) && view.conditions().load === 0
    draw(518)
    draw(522)
    pass.active = layers.every((x) => x.visible) && view.conditions().load === 1
    pass.shared = layers.reduce(
      (a, x) =>
        a + (x.parent.instanceMatrix === x.instanceMatrix && x.parent.count === x.count ? x.count : 0),
      0,
    )
    const full = screen()
    const mask = (n) => layers.forEach((x) => x.layers.set(n))
    mask(2)
    draw(522)
    const opaque = screen()
    mask(0)
    draw(522)
    pass.pixels = differ(full, opaque, 4)
    pass.residual = differ(full, screen(), 6)
    // Freeze scene time and suppress the particle batches. Advance
    // weather alone. Only the GPU volume should move.
    mask(2)
    draw(522, 'high')
    for (let i = 0; i < 450 && view.lightStatus() === 'warming'; i++) await new Promise(requestAnimationFrame)
    view.render(state, 2708, {
      weather: { seconds: 522, preset: 'gust' },
      quality: 'high',
      cut: true,
      force: true,
    })
    draw(522, 'high')
    pass.mode = view.lightStatus()
    if (pass.mode === 'high') {
      const a = readLight(),
        before = screen()
      draw(524.3, 'high')
      const b = readLight(),
        after = screen()
      pass.eddies = differ(a, b, 4)
      pass.opaque = differ(before, after, 3)
    }
    mask(0)
    draw(525, 'compat', 'clear')
    draw(529, 'compat', 'clear')
    pass.clean = layers.every((x) => !x.visible) && view.conditions().load === 0
  } finally {
    view.dispose()
    canvas.remove()
    pass.released = created > 0 && created === disposed
  }
  return pass
}
