import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const ice = process.argv.includes('--ice')
const lava = process.argv.includes('--lava')
const moon = process.argv.includes('--moon')
const key = moon ? 'regolith.bin' : lava ? 'scoria.bin' : ice ? 'brash.bin' : 'playa.bin'
const { chart, routes } = await chartworld(
  moon ? 'cameraProof/mare' : lava ? 'cameraProof/cinder' : ice ? 'cameraProof/ice' : 'cameraProof/redsalt',
)
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1220, 800, 0)
    const passes = []
    const requests = []
    p.on('request', (r) => {
      const filename = new URL(r.url()).pathname.split('/').pop()
      if (
        [
          'rubble.bin',
          'regolith.bin',
          'scoria.bin',
          'brash.bin',
          'playa.bin',
          'shingle.bin',
          'bedrock.bin',
          'thicket.bin',
        ].includes(filename)
      )
        requests.push(filename)
    })
    // A truncated response is recoverable and must not poison the cache.
    await p.route(
      '**/media/descent/' + key,
      (r) =>
        r.fulfill({
          status: 200,
          body: moon ? 'SWDUST01' : lava ? 'SWSCR001' : ice ? 'SWBRSH01' : 'SWPLAY01',
        }),
      {
        times: 1,
      },
    )
    if (moon)
      await p.route('**/media/descent/rubble.bin', (r) => r.fulfill({ status: 200, body: 'SWMOON01' }), {
        times: 1,
      })
    for (const test of ['truncated', 'coarse', 'fine']) {
      const pass = await p.evaluate(examine, {
        chart,
        base: routes[moon ? 6 : lava ? 1 : ice ? 25 : 181][0],
        test,
      })
      if (test === 'truncated') assert.equal(pass.finish, 'basic')
      else if (process.argv.includes('--require-device')) {
        assert.equal(pass.finish, test === 'fine' ? 'fine' : 'standard')
        if (test === 'fine') assert.equal(pass.light, 'high')
      }
      if (moon) {
        assert(pass.sun > 240, JSON.stringify(pass))
        assert.equal(pass.lods, test === 'truncated' ? 0 : 21)
      }
      assert(pass.pixels > 100 && pass.count > 200 && pass.residual === 0)
      passes.push(pass)
    }
    assert.deepEqual(requests.sort(), moon ? [key, key, 'rubble.bin', 'rubble.bin'] : [key, key])
    assert.deepEqual(errors, [])
    console.log({ requests, passes })
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function examine({ chart, base, test }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.createElement('canvas')
  document.body.append(canvas)
  const view = await landscape(canvas, chart, undefined, 'auto')
  const gl = view.gl.getContext()
  try {
    const moon = chart.terrain === 4
    const at = moon
      ? offsetPoint(chart.sites[1].at, 115, 45, chart.radius)
      : offsetPoint(chart.sites[chart.terrain === 2 ? 1 : 0].at, -138, -62, chart.radius)
    const height = view.c.level(at) + 11
    const state = {
      ...base,
      ...(moon ? { yaw: 1.93 } : {}),
      at,
      height,
      groundSpeed: 0,
      speed: 0,
      skids: 4.4,
    }
    view.resize(1024, 640, 1)
    await view.prepare(state, 'max')
    for (let i = 0; i < 450 && view.lightStatus() === 'warming'; i++) await new Promise(requestAnimationFrame)
    view.lens(true)
    view.drag(moon ? 0.23 : 0.93, moon ? 0.452 : 0.59)
    const options = { cut: true, force: true, quality: test === 'fine' ? 'high' : 'compat' }
    const draw = () => view.render(state, 37.1, options)
    view.render(state, 36.3, options)
    await new Promise(requestAnimationFrame)
    const bed = view.scene.getObjectByName(
      moon && test !== 'truncated'
        ? 'Regolith'
        : chart.terrain === 2
          ? 'Clinker chips'
          : chart.terrain === 3
            ? 'Snow fins'
            : 'Loose stones',
    )
    if (!bed?.visible) throw Error('Missing field')
    const layers = bed.children.filter((x) => x.visible && x.count)
    const count = layers.reduce((s, l) => s + l.count, 0)
    // Keep their shadows in the reference. The colour buffer must
    // contain real visible stone fragments after the terrain prepass.
    const photograph = () => {
      draw()
      const data = new Uint8Array(canvas.width * canvas.height * 4)
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, data)
      if (gl.getError()) throw Error('Invalid relief pass')
      return data
    }
    let sun
    const rotate = view.gl.render
    if (moon) {
      view.gl.render = function (scene, camera) {
        if (scene.name !== 'Regolith shadow casters') return rotate.call(this, scene, camera)
      }
      sun = photograph()
      view.gl.render = rotate
    }
    const actual = photograph()
    for (const l of layers) l.layers.set(2)
    const absent = photograph()
    for (const l of layers) l.layers.set(0)
    const again = photograph()
    let pixels = 0,
      residual = 0,
      shadows = 0
    for (let i = 1; i < actual.length; i += 4) {
      if (moon && sun[i] - actual[i] > 9) shadows++
      if (Math.abs(actual[i] - absent[i]) > 12) pixels++
      if (Math.abs(actual[i] - again[i]) > 12) residual++
    }
    return {
      test,
      ...(moon && { sun: shadows, lods: bed.name === 'Regolith' ? bed.children.length : 0 }),
      pixels,
      residual,
      count,
      finish: view.minerals(),
      light: view.lightStatus(),
    }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
