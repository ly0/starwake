import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const { chart, routes } = await chartworld('cameraProof/cinder')

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1220, 800, 0)
    const result = await p.evaluate(inspect, { chart, base: routes[1][0] })
    assert.deepEqual(errors, [])
    console.log(result)
    assert.equal(result.gl, 0)
    if (process.argv.includes('--require-device')) assert.equal(result.mode, 'high')
    assert(result.spray > 400)
    assert(result.shards > 75)
    if (result.mode === 'high') assert(result.vapour > 450)
    assert.equal(result.still, 0)
    assert(result.masked > 19000 && result.leak === 0)
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function inspect({ chart, base }) {
  const T = await import('three')
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./geodesy.js')
  const { mouths } = await import('./fissures.js')
  const canvas = document.createElement('canvas')
  document.body.append(canvas)
  const view = await landscape(canvas, chart, undefined, 'high')
  try {
    const v = mouths(view.c, 1).find((v) => v.band === 6)
    const second = 15 * v.period - v.phase
    const at = offsetPoint(v.at, 0, -87, chart.radius)
    const h = Math.max(16, view.c.level(at) + 10)
    const state = {
      ...base,
      at,
      height: h,
      eyeView: true,
      yaw: 0,
      skids: h - view.c.level(at) - 6.627,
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
    for (let i = 0; i < 500 && view.lightStatus() === 'warming'; i++) await new Promise(requestAnimationFrame)
    view.lens(true)
    view.drag(0, 0.068)
    const sample = document.createElement('canvas')
    sample.width = 960
    sample.height = 540
    const ctx = sample.getContext('2d', { willReadFrequently: true })
    const fountain = view.scene.getObjectByName('Lava fountains')
    const sheet = view.scene.getObjectByName('Bursting lava')
    function draw(time, phase) {
      view.render(state, time, { quality: 'high', cut: true, force: true, volcanicTime: second + phase })
      ctx.drawImage(
        view.lightStatus() === 'high' ? document.querySelector('.da-uplight') : canvas,
        0,
        0,
        960,
        540,
      )
      return ctx.getImageData(0, 0, 960, 540).data
    }
    function diff(a, b, amount = 26, limits = [0, 0, 960, 540]) {
      let changed = 0
      const [x, y, w, h] = limits
      for (let v = y; v < y + h; v++)
        for (let u = x; u < x + w; u++) {
          const i = (v * 960 + u) * 4
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > amount)
            changed++
        }
      return changed
    }
    draw(100, 1.3)
    const fire = draw(101, 1.3)
    const repeat = draw(101, 1.3)
    sheet.material.visible = false
    const molten = draw(101, 1.3)
    fountain.material.visible = false
    const steam = draw(101, 1.3)
    const quiet = draw(101, 0.1)
    // Place a foreground hull at five metres, over the centre of the
    // eruption. The bilateral air reconstruction must respect its depth.
    const cover = new T.Mesh(new T.BoxGeometry(2.4, 1.8, 0.27), new T.MeshBasicMaterial({ color: 0x2e789b }))
    cover.position.set(0, 0, -5).applyMatrix4(view.cam.matrixWorld)
    cover.quaternion.copy(view.cam.quaternion)
    view.scene.add(cover)
    const covered = draw(101, 0.1)
    sheet.material.visible = true
    fountain.material.visible = true
    const erupt = draw(101, 1.3)
    const pane = [390, 200, 180, 140]
    cover.removeFromParent()
    cover.geometry.dispose()
    cover.material.dispose()
    const result = {
      mode: view.lightStatus(),
      gl: view.gl.getContext().getError(),
      h,
      spray: diff(fire, molten),
      shards: diff(molten, steam),
      vapour: diff(steam, quiet, 8, [0, 0, 960, 225]),
      still: diff(fire, repeat),
      masked: diff(covered, quiet, 28, pane),
      leak: diff(erupt, covered, 3, pane),
    }
    await new Promise(requestAnimationFrame)
    return result
  } finally {
    view.dispose()
    canvas.remove()
  }
}
