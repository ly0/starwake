import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { fieldPrograms } from '../web/fieldprograms.js'

// A shared material can have several variants. Exercise the lifetime
// between submission and completion, including a disposed handle.
async function variants() {
  const calls = []
  const make = (name, ready) => ({
    program: {},
    isReady: () => ready,
    getUniforms: () => calls.push(name),
  })
  const a = make('single', true)
  const b = make('instanced', true)
  const c = make('pending', false)
  const d = make('gone', true)
  const programs = new Map([a, b, c, d].map((p, j) => [j, p]))
  const properties = new Map([[a, { currentProgram: b, programs }], [b, { currentProgram: a }]])
  const root = { traverse: (fn) => [a, b].forEach((material) => fn({ material })) }
  const gl = { properties, extensions: { has: () => true }, compileAsync: async () => {} }
  const task = fieldPrograms(gl, root)
  programs.clear()
  d.program = null
  await task
  assert.deepEqual(calls, ['single', 'instanced'])
}
await variants()

const { chart, routes } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1080, 720, 0)
    for (const fallback of [false, true]) {
      const r = await p.evaluate(apron, { chart, state: routes[157][10], fallback })
      console.log('First view', { ...r, missing: r.missing.length })
      assert.equal(r.gl, 0)
      assert.equal(r.petals, 1)
      assert(r.port >= 8 && r.ship >= 3 && r.wing >= 1)
      assert(r.draws > 10 && r.stationDraws && r.shipDraws)
      assert(r.seen >= 8 && r.rain && r.clear)
      if (process.argv.includes('--require-device')) assert(r.parallel)
      if (r.parallel && !fallback) {
        assert.deepEqual(r.missing, [])
        assert.equal(r.late, 0)
      } else if (fallback) {
        assert(r.late > 0)
      }
    }
    assert.deepEqual(errors, [])
    console.log('PASS first views of apron, aircraft and formation')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

// Use the handles behind actual draws. Counting calls to compileAsync
// misses programs already linked but waiting for a first uniform lookup.
async function apron({ chart, state, fallback }) {
  const { landscape } = await import('./landscape.js')
  const site = chart.sites[0]
  const pose = {
    ...state,
    phase: 'ground',
    at: site.at,
    height: site.h + 11.0272,
    skids: 0,
    gear: 1,
    yaw: -2.77,
    pitch: 0,
    bank: 0,
    speed: 0,
    vs: 0,
    groundSpeed: 0,
    side: 0,
    surface: { site: 0, level: site.h, ceiling: site.h, grade: 0, roll: 0, pitch: 0, spread: 0 },
  }
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'high')
  const renderer = view.gl
  const gl = renderer.getContext()
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile')
  const has = renderer.extensions.has
  const query = gl.getActiveUniform
  const direct = renderer.renderBufferDirect
  const examined = new Set()
  const seen = new Set()
  const missing = new Set()
  const objects = new Map()
  const stats = { parallel, fallback, draws: 0, stationDraws: 0, shipDraws: 0, clear: 0, rain: 0 }
  const next = () => new Promise(requestAnimationFrame)
  try {
    if (fallback)
      renderer.extensions.has = function (name) {
        return name !== 'KHR_parallel_shader_compile' && has.call(this, name)
      }
    gl.getActiveUniform = function (program, index) {
      examined.add(program)
      return query.call(this, program, index)
    }
    view.resize(960, 600, 1)
    await new Promise((resolve) => view.startAtlas(resolve, 1024))
    await view.prepare(pose, 'max')
    const early = new Set(examined)
    function collect(root, tag) {
      const handles = new Set()
      root.traverse((node) => {
        if (!node.material) return
        objects.set(node, tag)
        for (const program of renderer.properties.get(node.material).programs?.values() || []) {
          handles.add(program.program)
          if (!early.has(program.program)) missing.add(tag + ' ' + node.material.id)
        }
      })
      return handles.size
    }
    let port = view.scene.getObjectByName('Terminal windows')
    while (port.parent !== view.scene) port = port.parent
    // Check the program behind a hidden meadow detail too. Linking it
    // without querying its uniforms can still stall the first wet frame.
    const rain = view.scene.getObjectByName('Petal rain warmup')
    if (!rain || rain.visible || rain.material.uniforms.ground.value) throw Error('Rain preflight')
    stats.petals = collect(rain, 'petals')
    stats.port = collect(port, 'station')
    stats.ship = collect(view.craft.node, 'ship')
    stats.wing = collect(view.scene.getObjectByName('Distant dropships'), 'wing')
    let weather = 'clear'
    renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      const result = direct.call(this, camera, scene, geometry, material, object, group)
      const tag = objects.get(object)
      if (tag && object.material === material) {
        seen.add(renderer.properties.get(material).currentProgram.program)
        stats.draws++
        if (tag === 'station') stats.stationDraws++
        if (tag === 'ship') stats.shipDraws++
        stats[weather]++
      }
      return result
    }
    let frame = 0
    for (const subject of [0, -5, -8, 0]) {
      view.observe(subject)
      weather = subject === -8 ? 'rain' : 'clear'
      for (let j = 0; j < 12; j++) {
        view.drag(Math.PI / 6, 0)
        await next()
        const t = 202 + frame++ / 60
        view.render(pose, t, {
          weather: { seconds: t, preset: weather === 'rain' ? 'drizzle' : 'clear' },
          preload: 'max',
          cut: j === 0,
        })
      }
    }
    return {
      ...stats,
      missing: [...missing],
      seen: seen.size,
      late: [...seen].filter((program) => !early.has(program)).length,
      gl: gl.getError(),
    }
  } finally {
    renderer.renderBufferDirect = direct
    renderer.extensions.has = has
    gl.getActiveUniform = query
    view.dispose()
    canvas.remove()
  }
}
