import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const cases = []
for (const name of ['cameraProof', 'cameraProof/coral']) {
  const { chart, routes } = await chartworld(name)
  cases.push({ chart, pose: routes[0][0] })
}
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1080, 720, 0)
    for (const options of cases) {
      for (const fallback of [false, true]) {
        const r = await p.evaluate(encounter, { ...options, fallback })
        console.log(r)
        assert.equal(r.gl, 0)
        assert(r.before === 0 && r.count === 6 && r.drawn === 6)
        assert.equal(r.programs, 3)
        assert.equal(r.primed, r.terrain === 7)
        assert.equal(r.stable, true)
        assert.equal(r.ready, r.parallel && !fallback ? 3 : 0)
        if (process.argv.includes('--require-device')) assert(r.parallel)
      }
    }
    assert.deepEqual(errors, [])
    console.log('PASS first appearance, young and adult, six species')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

// Test the first uniform lookup on the actual linked program. Timings alone
// depend on the queue left by previous frames and on the driver cache.
async function encounter({ chart, pose, fallback }) {
  const { landscape } = await import('./landscape.js')
  const { pelage } = await import('./pelage.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const scene = await landscape(canvas, chart, undefined, 'high')
  const renderer = scene.gl,
    gl = renderer.getContext()
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile')
  const has = renderer.extensions.has
  const query = gl.getActiveUniform
  const checked = new Set()
  const seen = new Set(),
    programs = new Set()
  const render = renderer.renderBufferDirect
  const kinds = chart.terrain === 7 ? [3, 4, 5] : [0, 1, 2]
  const count = () =>
    scene.scene.children.flatMap((root) => root.children).filter((child) => child.name.startsWith('field-'))
      .length
  const next = () => new Promise(requestAnimationFrame)
  const draw = (q, t) =>
    scene.render(q, t, { cut: true, preload: 'max', weather: { seconds: t, preset: 'clear' } })
  const animals = new Set()
  try {
    if (fallback)
      renderer.extensions.has = function (key) {
        return key !== 'KHR_parallel_shader_compile' && has.call(this, key)
      }
    gl.getActiveUniform = function (program, index) {
      checked.add(program)
      return query.call(this, program, index)
    }
    scene.resize(960, 600, 1)
    await new Promise((resolve) => scene.startAtlas(resolve, 1024))
    await scene.prepare(pose, 'max')
    const coat = pelage()
    const handle = () => renderer.properties.has(coat) && renderer.properties.get(coat).__webglTexture
    const first = handle()
    const before = count()
    const early = new Set(checked)
    renderer.renderBufferDirect = function (camera, world, geometry, material, object, group) {
      const result = render.call(this, camera, world, geometry, material, object, group)
      if (object.isSkinnedMesh && material === object.material && object.parent?.name.startsWith('field-')) {
        const handle = renderer.properties.get(material).currentProgram.program
        if (early.has(handle)) seen.add(handle)
        programs.add(handle)
        animals.add(object.parent.name)
      }
      return result
    }
    await next()
    draw(pose, 87)
    for (const small of [true, false])
      for (const kind of kinds) {
        const id = kind + 1 + (small ? 6 : 0)
        const state = {
          id,
          kind,
          small,
          at: pose.at,
          height: pose.height - 0.5,
          speed: 2,
          stroke: 1,
          curl: 0,
          bank: 0,
          yaw: 0,
          pitch: 0,
          breath: 0,
          graze: 0,
        }
        await next()
        scene.observe(id)
        draw({ ...pose, life: [state] }, 88 + id / 10)
      }
    return {
      terrain: chart.terrain,
      primed: !!first,
      stable: first === handle(),
      parallel,
      fallback,
      before,
      count: count(),
      drawn: animals.size,
      programs: programs.size,
      ready: seen.size,
      gl: gl.getError(),
    }
  } finally {
    renderer.renderBufferDirect = render
    renderer.extensions.has = has
    gl.getActiveUniform = query
    scene.dispose()
    canvas.remove()
  }
}
