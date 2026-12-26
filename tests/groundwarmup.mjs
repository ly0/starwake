import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const { chart, routes } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1080, 720, 0)
    let baseline
    for (const mode of ['orbit', 'descent', 'divert']) {
      const r = await p.evaluate(prepare, { mode, chart, pose: routes[0][0] })
      const { tags, ...status } = r
      console.log(mode, status)
      assert.equal(r.gl, 0)
      assert(r.split > 0 && r.built === r.levels && r.concealed && r.first && r.ready)
      if (r.parallel) assert(r.prepared, 'first visible tile had a cold shader')
      if (mode === 'orbit') baseline = tags
      if (mode === 'descent') {
        assert.equal(r.wait, 1, 'an imminent descent must finish the current set')
        assert.deepEqual(tags, baseline)
      }
      if (mode === 'divert') {
        assert(r.moved && r.offset < 1)
        assert.notDeepEqual(tags, baseline)
      }
    }
    assert.deepEqual(errors, [])
    console.log('PASS orbital terrain, early descent and retarget')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function prepare({ mode, chart, pose }) {
  const { landscape } = await import('./landscape.js')
  const { rangeBearing } = await import('./crust.js')
  const { reliefCeiling } = await import('./aircolumn.js')
  const { levelCount } = await import('./heightfield.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const v = await landscape(canvas, chart, undefined, 'high')
  const renderer = v.gl,
    gl = renderer.getContext(),
    original = renderer.renderBufferDirect
  const inspect = gl.getActiveUniform
  const known = new Set()
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile')
  const orbit = {
    gear: 0,
    lift: 0.17,
    tilt: 0.183,
    thrust: 0.32,
    at: chart.home,
    height: chart.start,
    phase: 'depart',
    groundSpeed: 0,
    yaw: 0,
    bank: 0,
    pitch: 0,
    side: 0,
    speed: 0,
  }
  const tiles = []
  let first = false,
    prepared = false,
    split = 0,
    wait = 0,
    built = 0,
    moved = false,
    concealed = true
  const frame = () => new Promise(requestAnimationFrame)
  const goal = chart.sites[1].at
  try {
    v.resize(960, 600, 1)
    gl.getActiveUniform = function (program, j) {
      known.add(program)
      return inspect.call(this, program, j)
    }
    await new Promise((done) => v.startAtlas(done, 1024))
    await v.prepare(orbit, 'max', true)
    v.scene.traverse((o) => {
      if (o.material?.isMeshStandardMaterial && o.geometry?.attributes.parentBed) tiles.push(o)
    })
    if (tiles.length !== levelCount) throw Error('terrain levels ' + tiles.length)
    renderer.renderBufferDirect = function (camera, scene, g, mat, o, group) {
      if (tiles.includes(o) && mat === o.material && !first) {
        first = true
        const program = renderer.properties.get(mat).currentProgram?.program
        prepared = !!program && known.has(program)
      }
      return original.call(this, camera, scene, g, mat, o, group)
    }
    let k = 0
    const next = async (state) => {
      await frame()
      const t = 200 + ++k / 60
      v.render(state, t, { preload: 'max', weather: { seconds: t, preset: 'clear' } })
    }
    const stop = performance.now() + 15000
    while (!v.groundReady()) {
      if (performance.now() > stop) throw Error('late terrain')
      await next(orbit)
      if (split) wait++
      built = tiles.filter((o) => o.geometry.attributes.position.count > 0).length
      if (!v.groundReady() && built) {
        concealed = concealed && !first && !v.terrainStatus().origin && !v.soundings()
        if (!split) {
          if (mode === 'descent') orbit.height = reliefCeiling + 1
          if (mode === 'divert') {
            orbit.at = goal
            moved = true
          }
        }
        split++
      }
    }
    const ready = v.groundReady()
    const offset = rangeBearing(v.terrainStatus().origin, orbit.at, chart.radius).range
    // Same chart and flight clock. Compare the actual interleaved vertices
    // and the complete trimmed draw stream, including shared edges.
    for (let i = 0; i < levelCount + 2; i++) await next(orbit)
    await next({ ...pose, at: orbit.at, height: 5600, speed: 0, groundSpeed: 0 })
    const hash = async (a) => {
      const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
    }
    const tags = []
    for (const { geometry: g } of tiles) {
      const index = g.index.array.subarray(0, Math.min(g.drawRange.count, g.index.count))
      if (!index.length || index.length % 3) throw Error('empty sheet')
      tags.push([await hash(g.attributes.position.data.array), await hash(index)])
    }
    return {
      split,
      built,
      wait,
      moved,
      offset,
      concealed,
      first,
      prepared,
      parallel,
      levels: levelCount,
      ready,
      tags,
      gl: gl.getError(),
    }
  } finally {
    renderer.renderBufferDirect = original
    gl.getActiveUniform = inspect
    v.dispose()
    canvas.remove()
  }
}
