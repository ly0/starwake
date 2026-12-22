import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
const { chart, routes } = await chartworld('cameraProof')
const ids = [6934, 6936, 6940, 6941, 6942]
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1270, 812, 0)
    const trials = await p.evaluate(prove, { chart, base: routes[68][0], ids })
    console.log({ trials })
    for (const [, pixels, central] of trials) {
      assert(pixels > 2500)
      assert(central > 1700)
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function prove({ chart, base, ids }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./geodesy.js')
  const supplies = ids.map((id) => ({ id }))
  const view = await landscape(document.createElement('canvas'), chart, null, 'auto', supplies)
  const gl = view.gl.getContext()
  const evidence = []
  const draw = { force: true, cut: true, quality: 'compat', weather: { seconds: 200, preset: 'clear' } }
  try {
    for (const [i, { id }] of supplies.entries()) {
      const pt = chart.samples[i]
      const target = 8 + i
      const frame = {
        ...base,
        target,
        height: pt.h + 131,
        phase: 'air',
        candidate: target,
        groundSpeed: 0,
        life: [],
        traffic: [],
        skids: 124,
        speed: 0,
        at: offsetPoint(pt.at, i ? 0 : 91, 0, chart.radius),
        focus: { at: pt.at, h: pt.h + 21 },
      }
      const render = () => view.render(frame, 219, draw)
      const w = i === 4 ? 360 : 800,
        h = i === 4 ? 740 : 500
      view.resize(w, h, 1)
      view.lens(true)
      view.zoom(0.3)
      render()
      view.observe(-target)
      render()
      if (view.observed() !== -target || view.lens() || view.craft.node.layers.mask !== 4)
        throw Error('Camera cut')
      const layer = view.scene.getObjectByName('Survey ' + id)
      if (!layer?.visible || layer.count !== 1) throw Error('Missing survey mesh ' + id)
      const pixels = () => {
        const dst = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, dst)
        if (gl.getError()) throw Error('Unreadable survey')
        return dst
      }
      const pose = [view.cam.position.x, view.cam.position.y, view.cam.position.z, view.cam.zoom]
      const mask = layer.layers.mask
      // Same frame, illumination and shadow. Keeping just the shadow
      // in the reference catches accidental hiding by the fauna cutaway.
      render()
      const actual = pixels()
      layer.layers.set(2)
      render()
      const blank = pixels()
      layer.layers.mask = mask
      let count = 0,
        central = 0
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const j = 4 * (y * w + x)
          const diff =
            Math.abs(actual[j] - blank[j]) +
            Math.abs(actual[j + 1] - blank[j + 1]) +
            Math.abs(actual[j + 2] - blank[j + 2])
          if (diff > 16) {
            count++
            if (Math.abs(y / h - 0.5) < 0.21 && Math.abs(x / w - 0.5) < 0.21) central++
          }
        }
      evidence.push([id, count, central])
      view.drag(1.74, -0.36)
      view.zoom(0.231)
      render()
      if (view.cam.zoom === pose[3] || view.cam.position.z === pose[2]) throw Error('Frozen camera')
      view.reset()
      render()
      if (view.cam.zoom !== pose[3] || view.cam.position.z !== pose[2]) throw Error('Unstable camera')
      view.observe(0)
      render()
      if (
        view.observed() ||
        view.getAnchor() !== frame ||
        view.cam.zoom !== 1 ||
        view.craft.node.layers.mask !== 1
      )
        throw Error('Did not return to aircraft')
    }
    return evidence
  } finally {
    view.dispose()
  }
}
