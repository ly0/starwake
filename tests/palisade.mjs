import assert from 'node:assert/strict'
import { coastSize, coastSteps, chartHeights, foldCoast } from '../web/palisade.js'
import { capeMaps } from '../web/headland.js'
import { refineCell, quarterCut } from '../web/escarpment.js'
import { Crust, offsetPoint } from '../web/crust.js'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const { chart, routes } = await chartworld('cameraProof/coral')
const c = new Crust(chart)
const size = 64
const centre = size / 2
const count = size * size
// A planar ledge should keep its physical normal at every pitch.
// The D8 receiver stops at the edge instead of continuing on the far side.
let probes = 0,
  peak = 0
for (const step of coastSteps) {
  const heights = Float32Array.from({ length: count }, (_, i) => 120 + 0.5 * step * ((i % size) - centre))
  const p = foldCoast(heights, step, size)
  for (let i = 1; i < size - 1; i++) {
    const at = (centre * size + i) * 4
    assert.deepEqual(Array.from(p.slice(at, at + 3)), [71, 128, 128])
    assert.equal(p[at + 3], Math.round(26.5 * Math.log2(size - i)))
  }
  for (let site = 0; site < chart.sites.length; site++) {
    const heights = chartHeights(c, site, step, size)
    for (let i = 0; i < count; i += 7) {
      const x = step * ((i % size) - centre),
        z = step * (Math.floor(i / size) - centre)
      const d = Math.hypot(x, z)
      const k = d ? (c.R * Math.asin(d / c.R)) / d : 1
      const at = offsetPoint(chart.sites[site].at, k * x, -k * z, c.R)
      const v = c.at(at)
      peak = Math.max(peak, Math.abs(heights[i] - v))
      probes++
    }
  }
}
assert(probes === chart.sites.length * coastSteps.length * Math.ceil(count / 7) && peak < 0.0002)
const cusp = (x, z) => 238 + 54 * (x === 1 ? 1 : 0)
assert(!refineCell(cusp, 0, 0, 128))
assert(refineCell(cusp, 0, 0, 128, 1, true))
assert(refineCell((x, z) => cusp(z, x), 0, 0, 128, 1, true))
assert(!refineCell(() => 180, 0, 0, 128, 1, true))
assert(!refineCell((x, z) => cusp(z, x) - 500, 0, 0, 128, 1, true))

// Every retained quarter centre has to be a measured point of the next
// finer sheet. Rotate the slope through both diagonals and vary the rim
// elevation so the decision crosses sea level and the cliff threshold.
let tips = 0,
  checks = 0
for (const pitch of [128, 256, 512]) {
  for (const toe of [-630, -30, 0, 27, 312, 1773]) {
    for (let i = 0; i < 2048; i++) {
      const a = Math.fround(toe + pitch * Math.sin(0.723 * i))
      const b = Math.fround(toe + pitch * Math.cos(1.19 * i))
      const c = Math.fround(toe + pitch * Math.sin(0.177 * i))
      const e = Math.fround(toe + pitch * Math.cos(0.913 * i))
      const point = (x, z) => (x === 0 ? (z === 0 ? a : c) : z === 0 ? b : e)
      const split = refineCell(point, 0, 0, pitch / 2, 1, true)
      checks++
      if (!quarterCut(a, b, c, e, pitch, true)) continue
      tips++
      assert(split)
      assert(refineCell((x, z) => point(1 - x, z), 0, 0, pitch / 2, 1, true))
    }
  }
}
assert(tips > 1500 && tips < checks)
console.log({ tips, checks })

// Deliver an old reply after changing stations. It cannot replace the
// current survey, release its worker, or light a new island with old data.
const older = globalThis.Worker
const workers = []
globalThis.Worker = class {
  constructor() {
    workers.push(this)
  }
  postMessage({ site }) {
    this.site = site
  }
  terminate() {
    this.terminated = true
  }
}
try {
  const a = capeMaps(c)
  const map = a.uniforms.capeMap,
    strength = a.uniforms.capeStrength
  const first = a.select(1)
  assert.equal(a.select(1), first)
  const next = a.select(2)
  await first
  const pixels = new Uint8Array(coastSize * coastSize * 4 * coastSteps.length)
  workers[0].onmessage({ data: pixels })
  assert(workers[0].terminated && !workers[1].terminated && !map.value)
  workers[1].onmessage({ data: pixels })
  await next
  assert(workers[1].terminated && map.value.image.data === pixels)
  a.update(1)
  a.update(1.5)
  assert(strength.value > 0 && strength.value < 1)
  a.update(3)
  assert.equal(strength.value, 1)
  let released = 0
  map.value.addEventListener('dispose', () => released++)
  const waiting = a.select(0)
  assert.equal(released, 1)
  assert.equal(strength.value, 0)
  workers[2].onerror({ preventDefault() {} })
  await waiting
  assert(workers[2].terminated && !map.value)
  const pending = a.select(1)
  a.dispose()
  await pending
  workers[3].onmessage({ data: pixels })
  assert(workers.every((w) => w.terminated))
  assert(!map.value)
} finally {
  if (older === undefined) delete globalThis.Worker
  else globalThis.Worker = older
}
console.log({ probes, peak, jobs: workers.length })

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1120, 740, 0)
    const trial = async ({ chart, state, late }) => {
      const { landscape } = await import('./landscape.js')
      const { Crust, offsetPoint } = await import('./crust.js')
      const c = new Crust(chart),
        at = offsetPoint(chart.sites[2].at, 1469, 786, c.R)
      const canvas = document.createElement('canvas')
      document.body.appendChild(canvas)
      const view = await landscape(canvas, chart, undefined, 'high')
      const gl = view.gl.getContext()
      const frame = () => new Promise(requestAnimationFrame)
      const pose = {
        ...state,
        phase: 'air',
        at,
        height: 44,
        yaw: 1.0297,
        pitch: 0,
        bank: 0,
        speed: 0,
        side: 0,
        groundSpeed: 0,
        vs: 0,
        skids: 44 - c.level(at),
      }
      let ground
      view.scene.traverse((obj) => {
        if (obj.renderOrder === -2 && obj.material?.defines?.CAPES) ground = obj.material
      })
      if (!ground) throw Error('island material absent')
      const build = ground.onBeforeCompile
      let uniforms
      ground.onBeforeCompile = function (s, ...args) {
        build.call(this, s, ...args)
        uniforms = s.uniforms
      }
      const outcome = { w: 0, h: 0, layers: 0, frames: 0, change: 0, control: 0, peak: 0, webgl: 0 }
      const NativeWorker = window.Worker
      const delayed = [],
        requested = []
      let holding = late
      try {
        view.resize(800, 500, 1)
        await new Promise((done) => view.startAtlas(done, 1024))
        // Hold ground replies until the warmup deadline. The coast
        // survey must start without waiting for a terrain origin.
        if (late)
          window.Worker = class extends NativeWorker {
            constructor(url, options) {
              super(url, options)
              if (String(url).endsWith('/landworker.js')) {
                this.addEventListener('message', (event) => {
                  if (!holding) return
                  event.stopImmediatePropagation()
                  delayed.push(() => this.onmessage?.(event))
                })
              }
              this.cape = String(url).endsWith('/capeworker.js')
            }
            postMessage(data, ...args) {
              if (this.cape) requested.push(data.site)
              super.postMessage(data, ...args)
            }
          }
        await view.prepare(pose, 'max')
        if (late) {
          if (requested.length !== 1 || requested[0] !== 2) throw Error('coast survey waited for terrain')
          holding = false
          for (const deliver of delayed) deliver()
        }
        const settings = {
          preload: 'max',
          camera: [0, 2.8, 0],
          target: [-11, 4, 9],
          weather: { seconds: 350, preset: 'clear' },
        }
        for (let j = -60; j < 0; j++) {
          await frame()
          view.render(pose, 350 + j / 30, { ...settings, cut: j === -60 })
          if (view.terrainStatus().origin && uniforms?.capeStrength.value !== 1)
            throw Error('incomplete coast on a visible ground frame')
        }
        if (!uniforms?.capeMap.value || uniforms.capeStrength.value !== 1) throw Error('survey missing')
        const { width, height, depth } = uniforms.capeMap.value.image
        Object.assign(outcome, { w: width, h: height, layers: depth })
        const strips = [0, 1, 2].map(() => new Uint8Array(canvas.width * canvas.height * 4))
        const gain = uniforms.capeStrength
        for (const heading of [218, 222, 226, 232, 240, 251, 261, 268, 281, 292, 311, 315]) {
          const a = (heading * Math.PI) / 180
          settings.target = [14 * Math.sin(a), 4.39, -14 * Math.cos(a)]
          for (let i = 0; i < 3; i++) {
            const value = i === 1 ? 0 : 1
            // Hold just the new relief contribution fixed. Both controls
            // must retain time, waves, geometry, weather and the entire sky.
            uniforms.capeStrength = { value }
            view.render(pose, 350, settings)
            gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, strips[i])
          }
          uniforms.capeStrength = gain
          outcome.frames++
          for (let j = 0; j < strips[0].length; j += 4) {
            let delta = 0,
              repeat = 0
            for (let k = j; k < j + 3; k++) {
              delta = Math.max(delta, Math.abs(strips[0][k] - strips[1][k]))
              repeat = Math.max(repeat, Math.abs(strips[0][k] - strips[2][k]))
            }
            if (repeat > 1) outcome.control++
            if (delta > 2) outcome.change++
            outcome.peak = Math.max(outcome.peak, delta)
          }
          await frame()
        }
        if (late && requested.length !== 1) throw Error('duplicate coast survey')
        outcome.webgl = gl.getError()
        return outcome
      } finally {
        window.Worker = NativeWorker
        view.dispose()
        canvas.remove()
      }
    }
    for (const late of [false, true]) {
      const report = await p.evaluate(trial, { chart, state: routes[9][10], late })
      console.log({ late, ...report })
      assert.deepEqual([report.w, report.h, report.layers], [coastSize, coastSize, coastSteps.length])
      assert(report.frames === 12 && report.change > 30000 && report.peak >= 12)
      assert.equal(report.control, 0)
      assert.equal(report.webgl, 0)
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
