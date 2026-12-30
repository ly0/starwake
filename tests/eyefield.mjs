// Exercise the real depth plate, composition and quality switches in
// one shot. Scalars from a simulated camera alone cannot detect a
// halo, stale film, or a pass that never made it to the display.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const { chart, routes } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(980, 640, 0)
    const shot = await p.evaluate(portrait, { chart, pose: routes[0][0] })
    assert.deepEqual(errors, [])
    console.log('Portrait pair', shot)
    if (!shot) return assert(!process.argv.includes('--require-device'))
    assert.equal(shot.gl, 0)
    assert(shot.locked && shot.cut && shot.normal && shot.compat && shot.auto && shot.resized)
    assert.equal(shot.standoff, 0)
    assert.equal(shot.drift, 0)
    assert(shot.near < 0.02)
    assert(shot.far > 0.25 && shot.contrast < 0.7)
    assert.equal(shot.left, 0)
    console.log('PASS eye lock, distance falloff, standoff, switches and release')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function portrait({ chart, pose }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const { exerciseSky } = await import('./fieldsky.js')
  const surface = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(surface, exerciseSky({ chart }, 'day').chart, undefined, 'high')
  const cam = view.cam
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const at = offsetPoint(chart.home, 165, 359, chart.radius)
  const deer = { id: 1, kind: 3, at, height: view.c.level(at), yaw: 1.74, speed: 0, stroke: 0, graze: 0 }
  const state = { ...pose, life: [deer] }
  async function frame(quality = 'high', t = 202) {
    await new Promise(requestAnimationFrame)
    view.render(state, t, { cut: true, preload: 'max', quality, weather: { seconds: t, preset: 'clear' } })
    return cam.userData.portrait
  }
  async function shot() {
    await frame()
    await frame()
    const image = surface.parentNode.querySelector('.da-uplight:not([hidden])')
    ctx.drawImage(image, 0, 0)
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data
  }
  const report = {}
  try {
    view.resize(960, 540, 1)
    await new Promise((resolve) => view.startAtlas(resolve, 1024))
    await view.prepare(state, 'max')
    view.observe(1)
    view.drag(3.55, -0.37)
    view.zoom(0.54)
    for (let i = 0; i < 42; i++) await frame('high', 201 + i / 60)
    if (view.lightStatus() !== 'high') return null
    view.drag(3 * Math.PI / 4, 0)
    await frame()
    const stop = cam.position.clone()
    view.zoom(0.26)
    const control = await frame()
    report.standoff = stop.distanceTo(cam.position)
    const depth = control.plane
    const w = (canvas.width = surface.width), h = (canvas.height = surface.height)
    const a = await shot()
    view.eyeFocus(true)
    const b = await shot()
    report.cut = !cam.userData.portrait
    view.eyeFocus(true)
    const c = await shot()
    let drift = 0, near = 0, count = 0, far = 0, area = 0, soft = 0, sharp = 0
    for (let i = 0; i < w * h; i++) {
      const x = i % w, y = Math.floor(i / w)
      const d = Math.hypot((x - w * 0.5) / h, y / h - 0.5)
      if (d < 0.11) count++
      if (d > 0.67 && x > 0) area++
      for (let j = i * 4; j < i * 4 + 3; j++) {
        if (a[j] !== c[j]) drift++
        if (a[j] === b[j]) continue
        if (d < 0.11) near++
        if (d > 0.67 && x > 0) far++
      }
      if (d > 0.67 && x > 0) {
        const j = i * 4 + 1
        soft += Math.abs(a[j] - a[j - 4])
        sharp += Math.abs(b[j] - b[j - 4])
      }
    }
    Object.assign(report, { drift, near: near / (3 * count), far: far / (3 * area), contrast: soft / sharp })
    deer.graze = 1
    const moved = await frame('high', 202.2)
    report.locked = cam.zoom > 3.5 && control === moved && Math.abs(depth - moved.plane) > 0.05
    view.resize(523, 758, 1)
    report.resized = (await frame()) === control && control.plane > 0.56
    for (let i = 0; i < 3; i++) await frame('compat')
    report.compat = !cam.userData.portrait && view.eyeFocus() === null
    for (let i = 0; i < 150; i++) {
      await frame('auto', 203 + i / 60)
      if (view.lightStatus() === 'balanced' && cam.userData.portrait === control && !control.warming) break
    }
    report.auto = cam.userData.portrait === control && !control.failed && !control.warming
    view.observe(0)
    await frame('auto', 206)
    report.normal = cam.zoom === 1 && !cam.userData.portrait && view.eyeFocus() === undefined
    report.gl = view.gl.getContext().getError()
  } finally {
    view.dispose()
    surface.remove()
  }
  report.left = document.querySelectorAll('.da-uplight').length
  return report
}
