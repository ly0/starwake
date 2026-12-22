import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
const { chart, routes } = await chartworld('cameraProof')
const ids = [6934, 6936, 6940, 6941, 6942]
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1270, 812, 0)
    const trials = await p.evaluate(prove, { chart, base: routes[68][0], ids })
    console.log(JSON.stringify({ trials }))
    for (const { id, bands, residual } of trials) {
      let last = 1000
      for (const [pulse, count, row] of bands) {
        assert(count >= 12 && row < last - 20, 'Scan height ' + id + ' at ' + pulse + ' ' + row + ' ' + count)
        last = row
      }
      assert(residual < 12)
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
      const fan = view.scene.getObjectByName('Survey returns')
      if (!fan || fan.visible) throw Error('Survey started before first acknowledgement')
      render()
      const blank = pixels()
      const bands = []
      for (const pulse of [3, 6, 9]) {
        Object.assign(frame, { reading: target, pulse })
        render()
        if (!fan.visible || fan.geometry.instanceCount === 0) throw Error('No intersecting survey rays')
        const actual = pixels()
        let count = 0,
          sum = 0
        // A saturated return adds cyan even where the shell itself is
        // brightly lit. Reject the much dimmer scatter of the incident rays.
        for (let y = 0; y < h; y++)
          for (let j = 4 * y * w; j < 4 * (y + 1) * w; j += 4) {
            if (actual[j + 1] - blank[j + 1] > 44 && actual[j + 2] - blank[j + 2] > 46) {
              count++
              sum += y
            }
          }
        bands.push([pulse, count, Math.round((1000 * sum) / (count * h))])
      }
      frame.reading = 0
      render()
      if (fan.visible) throw Error('Still sampling after handoff')
      const after = pixels()
      let residual = 0
      for (let j = 1; j < after.length; j += 4) if (after[j] - blank[j] > 20) residual++
      evidence.push({ id, bands, residual })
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
