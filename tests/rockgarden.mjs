import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const ice = process.argv.includes('--ice')
const lava = process.argv.includes('--lava')
const key = lava ? 'scoria.bin' : ice ? 'brash.bin' : 'playa.bin'
const { chart, routes } = await chartworld(
  lava ? 'cameraProof/cinder' : ice ? 'cameraProof/ice' : 'cameraProof/redsalt',
)
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1220, 800, 0)
    const passes = []
    const requests = []
    p.on('request', (r) => {
      const filename = new URL(r.url()).pathname.split('/').pop()
      if (
        ['scoria.bin', 'brash.bin', 'playa.bin', 'shingle.bin', 'bedrock.bin', 'thicket.bin'].includes(
          filename,
        )
      )
        requests.push(filename)
    })
    // A truncated response is recoverable and must not poison the cache.
    await p.route(
      '**/media/descent/' + key,
      (r) => r.fulfill({ status: 200, body: lava ? 'SWSCR001' : ice ? 'SWBRSH01' : 'SWPLAY01' }),
      {
        times: 1,
      },
    )
    for (const test of ['truncated', 'coarse', 'fine']) {
      const pass = await p.evaluate(examine, { chart, base: routes[lava ? 1 : ice ? 25 : 181][0], test })
      if (test === 'truncated') assert.equal(pass.finish, 'basic')
      else if (process.argv.includes('--require-device')) {
        assert.equal(pass.finish, test === 'fine' ? 'fine' : 'standard')
        if (test === 'fine') assert.equal(pass.light, 'high')
      }
      assert(pass.pixels > 100 && pass.count > 200 && pass.residual === 0)
      passes.push(pass)
    }
    assert.deepEqual(requests, [key, key])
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
    const at = offsetPoint(chart.sites[chart.terrain === 2 ? 1 : 0].at, -138, -62, chart.radius)
    const height = view.c.level(at) + 11
    const state = { ...base, at, height, groundSpeed: 0, speed: 0, skids: 4.4 }
    view.resize(1024, 640, 1)
    await view.prepare(state, 'max')
    for (let i = 0; i < 450 && view.lightStatus() === 'warming'; i++) await new Promise(requestAnimationFrame)
    view.lens(true)
    view.drag(0.93, 0.59)
    const options = { cut: true, force: true, quality: test === 'fine' ? 'high' : 'compat' }
    const draw = () => view.render(state, 37.1, options)
    view.render(state, 36.3, options)
    await new Promise(requestAnimationFrame)
    const bed = view.scene.getObjectByName(
      chart.terrain === 2 ? 'Clinker chips' : chart.terrain === 3 ? 'Snow fins' : 'Loose stones',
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
    const actual = photograph()
    for (const l of layers) l.layers.set(2)
    const absent = photograph()
    for (const l of layers) l.layers.set(0)
    const again = photograph()
    let pixels = 0,
      residual = 0
    for (let i = 1; i < actual.length; i += 4) {
      if (Math.abs(actual[i] - absent[i]) > 12) pixels++
      if (Math.abs(actual[i] - again[i]) > 12) residual++
    }
    return { test, pixels, residual, count, finish: view.minerals(), light: view.lightStatus() }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
