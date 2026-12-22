import assert from 'node:assert/strict'
import { reliefField } from '../web/cirques.js'
import { mountainDetail, edge, drain } from '../web/catchment.js'
import { mountainMap, mountainSurvey } from '../web/aretes.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

// Check the sorted sweep against a slow walk from each cell on an
// asymmetric torus, including flat shelves, exact ties and seam outlets.
function trace(heights, size) {
  const counts = new Uint32Array(size * size)
  const steps = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ]
  for (let i = 0; i < heights.length; i++) {
    let p = i
    for (;;) {
      counts[p]++
      let outlet = p,
        steepest = 0
      for (const [x, y] of steps) {
        const j = (((p % size) + x + size) % size) + ((Math.floor(p / size) + y + size) % size) * size
        const grade = (heights[p] - heights[j]) / Math.hypot(x, y)
        if (grade > steepest) {
          outlet = j
          steepest = grade
        }
      }
      if (outlet === p) break
      p = outlet
    }
  }
  return counts
}
const size = 47
const samples = [
  new Int16Array(size ** 2),
  Int16Array.from({ length: size ** 2 }, (_, i) => ((i * 761 + i * i * 227) % 23) - 13),
  Int16Array.from({ length: size ** 2 }, (_, i) =>
    i === 6 ? -32768 : i === 7 ? 32767 : reliefField[(i * 2857) % reliefField.length],
  ),
]
for (const h of samples) assert.deepEqual(drain(h, size).area, trace(h, size))
assert.throws(() => drain(new Uint16Array(16), 4))
assert.throws(() => drain(new Int16Array(33), 6))
assert.throws(() => mountainDetail(new Int16Array(81), 9))

function rotate(i, n, stride) {
  const x = ((i % n) + 17) % n,
    y = (Math.floor(i / n) + 11) % n
  return (y * n + x) * stride
}
const h = samples[2],
  shifted = Int16Array.from(h, (_, i) => h[rotate(i, size, 1)])
const a = mountainDetail(h, size),
  b = mountainDetail(shifted, size)
for (let i = 0; i < shifted.length; i++)
  for (let j = 0; j < 4; j++) assert.equal(b[i * 4 + j], a[rotate(i, size, 4) + j])
const flat = mountainDetail(samples[0], size)
assert.ok(flat.every((x, i) => x === (i % 4 === 3 ? 0 : 128)))

// Re-entering the district can reuse the CPU map. Each WebGL context
// owns its own mutable GPU object, never a detached collision buffer.
const untouched = reliefField.slice()
const raw = mountainDetail(reliefField)
assert.deepEqual(await mountainSurvey(), raw)
const map = mountainMap(raw)
assert.equal(map.image.width, 768)
assert.equal(map.image.height, 768)
assert.ok(map.generateMipmaps)
assert.equal(map.image.data.byteLength, 2359296)
map.dispose()
assert.deepEqual(reliefField, untouched)
let outlets = 0,
  deep = 0,
  both = 0
const { area } = drain(reliefField, edge)
for (let i = 0; i < area.length; i++) {
  if (area[i] > 256) deep++
  if (raw[4 * i + 2] > 190 && raw[4 * i + 3] > 130) both++
  if (area[i] > 1) outlets++
}
console.log({ tributaries: outlets, deep, both, bytes: raw.length })
assert.ok(outlets > 300000 && deep > 1000 && both > 9000)

if (!process.argv.includes('--data')) {
  const { chart, routes } = await chartworld('cameraProof')
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1216, 806, 0)
      let workers = 0
      p.on('worker', (item) => {
        if (new URL(item.url()).pathname.endsWith('/peakworker.js')) workers++
      })
      const stats = await p.evaluate(lookAcross, { chart, state: routes[0][0] })
      console.log('alpine', stats, workers)
      assert.equal(workers, 1)
      assert.equal(stats.terrain, 7)
      if (process.argv.includes('--require-device')) assert.equal(stats.mode, 'high')
      assert.equal(stats.badBytes, 0)
      assert.ok(stats.mid.changed > 1600 && stats.near.changed > 12000)
      for (const result of [stats.mid, stats.near]) {
        assert.ok(result.repeated < result.changed * 0.01)
        assert.ok(result.restored < result.changed * 0.01)
        assert.equal(result.error, 0)
      }
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
async function lookAcross({ chart, state }) {
  const { mountainSurvey } = await import('./aretes.js')
  const { mountainDetail } = await import('./catchment.js')
  const { reliefField } = await import('./cirques.js')
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const pixels = await mountainSurvey(),
    expected = mountainDetail(reliefField)
  let badBytes = 0
  for (let i = 0; i < pixels.length; i++) if (pixels[i] !== expected[i]) badBytes++
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'auto')
  try {
    view.resize(992, 612, 1)
    const capture = document.createElement('canvas')
    capture.width = 496
    capture.height = 306
    const ctx = capture.getContext('2d', { willReadFrequently: true })
    const shot = () => {
      const layer = view.lightStatus() === 'high' ? document.querySelector('.da-uplight') : canvas
      ctx.drawImage(layer, 0, 0, 496, 306)
      return ctx.getImageData(0, 0, 496, 306).data
    }
    async function scene(x, y, agl, heading, power) {
      view.reset()
      const at = offsetPoint(chart.sites[0].at, x, y, chart.radius)
      Object.assign(state, {
        at,
        height: view.c.level(at) + agl,
        skids: agl - 6.627,
        yaw: (heading * Math.PI) / 180,
        speed: 0,
        groundSpeed: 0,
        pitch: 0,
        bank: 0,
        throttle: 0,
        thrust: 0,
        gear: 0,
        vs: 0,
        tilt: 0,
        boost: false,
        auto: false,
      })
      await view.prepare(state, 'max')
      view.lens(true)
      view.zoom(1 / power)
      const draw = (t = 2710) =>
        view.render(state, t, {
          cut: true,
          force: true,
          preload: 'max',
          quality: 'high',
          weather: { seconds: t, preset: 'clear' },
        })
      for (let i = 0; i < 240; i++) {
        const ok = draw(2708 + Math.min(1.91, i * 0.027))
        await new Promise(requestAnimationFrame)
        if (ok !== false && i > 3 && ['high', 'unavailable'].includes(view.lightStatus())) break
      }
      draw()
      const before = shot()
      const compare = () => {
        const a = shot()
        let changed = 0
        for (let i = 0; i < a.length; i += 4) {
          const delta =
            Math.abs(a[i] - before[i]) +
            Math.abs(a[i + 1] - before[i + 1]) +
            Math.abs(a[i + 2] - before[i + 2])
          if (delta > 22) changed++
        }
        return changed
      }
      // Pan off the ridge and reset at the exact same survey bearing.
      view.drag(0.318, 0.016)
      draw()
      view.drag(-0.318, -0.016)
      draw()
      const repeated = compare()
      const materials = new Set()
      view.scene.traverse((o) => {
        if (o.material?.defines?.ARETES) materials.add(o.material)
      })
      for (const m of materials) {
        delete m.defines.ARETES
        m.needsUpdate = true
      }
      draw()
      const changed = compare()
      for (const m of materials) {
        m.defines.ARETES = 1
        m.needsUpdate = true
      }
      draw()
      const restored = compare()
      return { changed, repeated, restored, error: view.gl.getContext().getError() }
    }
    const mid = await scene(0, 0, 542, 278, 1.85)
    const near = await scene(3650, 0, 364, 89, 1.14)
    return { mid, near, mode: view.lightStatus(), terrain: view.c.terrain, badBytes }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
