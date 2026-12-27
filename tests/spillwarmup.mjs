import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const { chart, routes } = await chartworld('cameraProof')
const kinds = ['BASIN', 'COLUMN', 'DROPS', 'JET', 'SCUD', 'SPILL', 'spray']
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1080, 720, 0)
    for (const mode of ['ready', 'delayed', 'fallback']) {
      const stats = await p.evaluate(overlook, { chart, state: routes[0][0], kinds, mode })
      console.log(mode, stats)
      assert.equal(stats.gl, 0)
      assert.deepEqual(stats.visible, kinds)
      if (mode === 'delayed') assert(stats.held)
      if (process.argv.includes('--require-device')) assert(stats.parallel)
      if (stats.parallel && mode !== 'fallback') {
        assert.deepEqual(stats.cold, [])
        assert.equal(stats.lateQueries, 0)
      } else if (mode === 'fallback') assert(stats.cold.length)
    }
    assert.deepEqual(errors, [])
    console.log('PASS waterfall and spray shader preparation')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

// Inspect the actual programs used by the two transparent passes. A
// completed link alone can leave the first uniform query on a camera cut.
async function overlook({ chart, state, kinds, mode }) {
  const { landscape } = await import('./landscape.js')
  const { Crust } = await import('./crust.js')
  const { lipPoint } = await import('./outfall.js')
  const c = new Crust(chart)
  const at = lipPoint(c).slice(0, 3)
  const height = c.spring.rise + 36
  const pose = {
    ...state,
    at,
    height,
    phase: 'air',
    pitch: 0,
    yaw: 0,
    bank: 0,
    speed: 0,
    side: 0,
    groundSpeed: 0,
    vs: 0,
    skids: height - c.level(at),
  }
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'high')
  const renderer = view.gl,
    gl = renderer.getContext()
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile')
  const NativeWorker = window.Worker,
    has = renderer.extensions.has
  const query = gl.getActiveUniform,
    direct = renderer.renderBufferDirect
  const examined = new Set(),
    visible = new Set(),
    cold = new Set()
  const waiting = []
  let hold = mode === 'delayed',
    active,
    lateQueries = 0
  try {
    view.resize(960, 600, 1)
    await new Promise((resolve) => view.startAtlas(resolve, 1024))
    if (mode === 'fallback')
      renderer.extensions.has = function (key) {
        return key !== 'KHR_parallel_shader_compile' && has.call(this, key)
      }
    if (hold)
      window.Worker = class extends NativeWorker {
        constructor(url, options) {
          super(url, options)
          if (String(url).endsWith('/landworker.js'))
            this.addEventListener('message', (event) => {
              if (!hold) return
              event.stopImmediatePropagation()
              waiting.push(() => this.onmessage?.(event))
            })
        }
      }
    gl.getActiveUniform = function (program, index) {
      if (active) lateQueries++
      examined.add(program)
      return query.call(this, program, index)
    }
    await view.prepare(pose, 'max')
    const early = new Set(examined)
    hold = false
    for (const deliver of waiting) deliver()
    renderer.renderBufferDirect = function (cam, scene, g, material, o, group) {
      const tag =
        g.attributes.bead && g.attributes.surge ? 'spray' : kinds.find((k) => material.defines?.[k])
      active = tag
      const result = direct.call(this, cam, scene, g, material, o, group)
      active = undefined
      if (tag) {
        visible.add(tag)
        const program = renderer.properties.get(material).currentProgram.program
        if (!early.has(program)) cold.add(tag)
      }
      return result
    }
    const stop = performance.now() + 15000
    for (let j = 0; j < 8 || !view.groundReady(); j++) {
      if (performance.now() > stop) throw Error('late terrain')
      await new Promise(requestAnimationFrame)
      const angle = ((j % 8) * Math.PI) / 4
      view.render(pose, 202, {
        camera: [132 * Math.sin(angle), 40, 132 * Math.cos(angle)],
        target: [0, -86, 0],
        preload: 'max',
        weather: { seconds: 202, preset: 'clear' },
      })
    }
    return {
      parallel,
      held: waiting.length,
      visible: [...visible].sort(),
      cold: [...cold].sort(),
      lateQueries,
      gl: gl.getError(),
    }
  } finally {
    window.Worker = NativeWorker
    renderer.extensions.has = has
    gl.getActiveUniform = query
    renderer.renderBufferDirect = direct
    view.dispose()
    canvas.remove()
  }
}
