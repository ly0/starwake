// Check every fitted vertex against its own surveyed hull, including
// both stops of the suspended cradle on the maintenance run.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'
import { castingSeats, readSaddles } from '../web/trunnions.js'

const { chart } = await chartworld('cameraProof/terminal')
const raw = new Uint8Array(await readFile(new URL('../web/media/saddles.bin', import.meta.url)))
const stock = readSaddles(raw.buffer)
const cuts = {
  strap: [90, 2836],
  ferrule: [16, 10760],
  arrestor: [108, 5176],
  walk: [8, 6056],
  cradle: [16, 1016],
  bearing: [12, 5664],
  collet: [20, 18368],
}
assert.deepEqual([...stock.keys()].sort(), Object.keys(cuts).sort())
assert.throws(() => readSaddles(raw.slice(0, -2).buffer))
const corrupt = raw.slice()
corrupt[8] = 45
assert.throws(() => readSaddles(corrupt.buffer), /Invalid port casting/)
let clearance = Infinity
let instances = 0
let vertices = 0
const point = new T.Vector3()
for (const [name, { pos, index, code }] of stock) {
  let n = 0
  const [expected, triangles] = cuts[name]
  assert.equal(index.length / 3, triangles)
  assert(pos.every(Number.isFinite) && code.every(Number.isFinite))
  for (const part of chart.terminal.parts) {
    const {
      size: [w, h, d],
    } = part
    const placed = castingSeats({ parts: [{ ...part, center: [0, 0, 0], turn: 0, lean: 0 }] })[name]
    for (const matrix of placed) {
      assert(matrix.determinant() > 0)
      n++
      for (const yOffset of name === 'cradle' ? [8, 112] : [0]) {
        for (let i = 0; i < pos.length; i += 3) {
          vertices++
          point.fromArray(pos, i).applyMatrix4(matrix)
          const { x, y, z } = point
          const edge = part.round
            ? w * 0.5 - Math.hypot(x, z)
            : Math.min(w * 0.5 - Math.abs(x), d * 0.5 - Math.abs(z))
          clearance = Math.min(clearance, edge, h * 0.5 - Math.abs(y + yOffset))
        }
      }
    }
  }
  assert.equal(n, expected, name)
  instances += n
}
assert(clearance > 0.5)
console.log('Saddle clearances', { instances, vertices, clearance })

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1200, 760, 0)
    const warnings = []
    p.on('console', (m) => {
      if (/texture units|invalid_operation|invalid_value|webgl.*error/i.test(m.text()))
        warnings.push(m.text())
    })
    const stats = await p.evaluate(async (chart) => {
      const T = await import('three')
      const { Crust } = await import('./crust.js')
      const { foundryPaint } = await import('./foundrypaint.js')
      const { assembleTerminal } = await import('./foundry.js')
      const { machineShop } = await import('./trunnions.js')
      const { floodlights } = await import('./docklight.js')
      const { castMask } = await import('./yardshade.js')
      const c = new Crust(chart)
      const paint = foundryPaint()
      const yard = assembleTerminal(chart.terminal, paint.mat)
      paint.shared.yardFlux.value = floodlights(yard.marks, yard.fixtures, yard.carriers)
      paint.shared.drivePose.value = yard.flywheel.matrix
      paint.shared.millSun.value = 0.49
      const scene = new T.Scene()
      const sun = new T.DirectionalLight(0xffdeab, 2.66)
      sun.position.set(-2, 1, 3)
      paint.shared.keyDir.value.copy(sun.position).normalize()
      scene.add(yard.root, sun, new T.HemisphereLight(0xcce0ff, 0x43576c, 1.63))
      const shop = machineShop(c, paint.mat, scene)
      const linked = (await shop.ready).every(Boolean)
      if (!(await castMask(yard.cast, paint.shared.portMask, paint.mat))) throw Error('occlusion grid')
      await paint.mat.userData.ready
      const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true })
      const w = 720,
        h = 420
      const identity = new T.Matrix4()
      const camera = new T.PerspectiveCamera(49, w / h, 0.1, 57000)
      const target = new T.WebGLRenderTarget(w, h)
      gl.setSize(w, h, false)
      gl.setRenderTarget(target)
      const line = scene.getObjectByName('Housed / service line')
      const strap = scene.getObjectByName('Housed / strap')
      const ram = scene.getObjectByName('Housed / arrestor')
      const supported = gl.extensions.has('WEBGL_multi_draw')
      const pose = (eye, look, clock = 0, zoom = 1) => {
        camera.position.fromArray(eye)
        camera.lookAt(...look)
        camera.updateMatrixWorld()
        yard.bays.update(identity, camera)
        shop.update(yard.bays, zoom, clock)
      }
      function shot() {
        const out = new Uint8Array(w * h * 4)
        gl.render(scene, camera)
        gl.readRenderTargetPixels(target, 0, 0, w, h, out)
        if (gl.getContext().getError()) throw Error('service line draw')
        return out
      }
      function diff(a, b) {
        let n = 0
        for (let i = 0; i < a.length; i += 4)
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 5) n++
        return n
      }
      // Under the stencilled bay, the railings and both return wires
      // should be drawn in addition to the heavy collision shell.
      const eye = [844, 501, -1226],
        aim = [903, 505, -1294]
      pose(eye, aim)
      if (!line.isBatchedMesh || !line.visible || !line.castShadow) throw Error('missing line')
      const original = shot()
      line.visible = false
      const visible = diff(original, shot())
      line.visible = true
      const repeat = diff(original, shot())
      const count = line.instanceCount
      const read = (i) => {
        const m = new T.Matrix4()
        line.getMatrixAt(i, m)
        return new T.Vector3().setFromMatrixPosition(m)
      }
      const supplied = () => Array.from({ length: count }, (_, i) => i).filter((i) => line.getVisibleAt(i))
      const active = supplied()
      const baskets = active.filter((i) => i >= 24 && i < 40)
      const before = baskets.map(read)
      pose(eye, aim, 3)
      const travel = baskets.map((n, i) => read(n).sub(before[i]).toArray())
      pose([0, 318, -1110], [0, 382, -1510])
      const clips = strap.count
      pose([392, 969, -1950], [14, 1113, -2722])
      const shoes = ram.count
      pose([-437, 3810, -2857], [0, 3475, -3260])
      const upper = supplied()
      if (!upper.some((i) => i >= 40 && i < 52) || !upper.some((i) => i >= 52 && i < 72))
        throw Error('tether joint missing')
      pose([0, 220, 15300], [0, 901, -3260], 0, 3)
      const distant = [line, strap, ram].some((m) => m.visible) || supplied().length
      let released = 0
      for (const part of [line.geometry, strap.geometry, ram.geometry, line.material])
        part.addEventListener('dispose', () => released++)
      shop.dispose()
      const retained = [line, strap, ram].some((m) => m.parent)
      // A late response can never resurrect the service or its tender fleet.
      const pending = machineShop(c, paint.mat, scene)
      pending.dispose()
      await pending.ready
      const late = scene.children.filter(
        (m) => m.name.startsWith('Housed') || m.name.startsWith('Machined'),
      ).length

      // Corrupt only this optional attachment. The through lane and
      // original tender fleet must still initialise and permit a retry.
      const { machineShop: cold } = await import('./trunnions.js?recover')
      const fetchModel = window.fetch
      let requests = 0
      window.fetch = (url, opts) => {
        if (String(url).endsWith('/saddles.bin')) {
          requests++
          return Promise.resolve(new Response(new Uint8Array(47)))
        }
        return fetchModel(url, opts)
      }
      let fallback
      try {
        const broken = cold(c, paint.mat, scene)
        const [coarse, fine] = await broken.ready
        fallback =
          !!coarse &&
          !fine &&
          !scene.getObjectByName('Housed / service line') &&
          !!scene.getObjectByName('K-8 / tenders')
        broken.dispose()
      } finally {
        window.fetch = fetchModel
      }
      const fresh = cold(c, paint.mat, scene)
      const recovered = (await fresh.ready).every(Boolean)
      fresh.dispose()
      yard.dispose()
      paint.dispose()
      gl.setRenderTarget(null)
      target.dispose()
      const beforeRenderer = gl.info.memory.textures
      gl.dispose()
      const held = gl.info.memory.textures
      return {
        beforeRenderer,
        supported,
        linked,
        count,
        visible,
        repeat,
        travel,
        clips,
        shoes,
        distant,
        released,
        retained,
        late,
        fallback,
        requests,
        recovered,
        held,
      }
    }, chart)
    console.log('Service deck', stats)
    assert(stats.linked && stats.count === 72 + 72)
    assert(stats.visible > 800 && stats.repeat === 0)
    assert(stats.clips > 0 && stats.clips <= 28 && stats.shoes > 0 && stats.shoes <= 34 && !stats.distant)
    assert(stats.travel.length && stats.travel.every(([x, y, z]) => x === 0 && z === 0 && Math.abs(y) < 3))
    assert(stats.travel.some(([, y]) => Math.abs(y) > 0.1))
    // The renderer owns its shared DFG lookup texture until dispose().
    assert(stats.released === 4 && !stats.retained && !stats.late)
    assert(stats.beforeRenderer <= 1 && !stats.held)
    assert(stats.fallback && stats.requests === 3 && stats.recovered)
    assert.deepEqual(errors, [])
    assert.deepEqual(warnings, [])
    console.log('PASS service decks, suspended cages, load limits, recovery and cleanup')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
