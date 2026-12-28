// Check the packed meshes in metres. A point sampled at a stop could
// miss a diagonal brace, so sweep the whole path through each triangle.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { readRisers, liftTravel } from '../web/risers.js'
import { castingGeometry } from '../web/castingstock.js'
import { assembleTerminal } from '../web/foundry.js'
import { castingSeats, readCastings, readSaddles } from '../web/trunnions.js'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { chartworld } from './chartworld.mjs'

const { chart } = await chartworld('cameraProof/terminal')
const stock = async (name) => new Uint8Array(await readFile(new URL('../web/media/' + name + '.bin', import.meta.url)))
const raw = await stock('riser')
const kit = readRisers(raw.buffer)
assert.throws(() => readRisers(raw.buffer.slice(0, -2)))
const bent = raw.slice()
new DataView(bent.buffer).setFloat32(8 + 32, 21, true)
assert.throws(() => readRisers(bent.buffer), /fin guide/)
const count = kit.get('landing').pos.length / 3
for (const kind of ['cage', 'landing'])
  assert(kit.get('far_' + kind).index.length < kit.get(kind).index.length * .36)

const low = -227.13, high = 172.87
const idle = new Set()
for (let line = 0; line < 8; line++) {
  const stops = new Set()
  let prev = liftTravel(line, 0)
  idle.add(prev.x)
  assert.deepEqual(prev, liftTravel(line, 136))
  for (let i = 1; i <= 13600; i++) {
    const motion = liftTravel(line, i * .01)
    assert(motion.x >= low && motion.x <= high)
    assert(Math.abs(motion.x - prev.x) < .08334)
    assert(motion.y >= 0 && motion.y <= 1 && Math.abs(motion.y - prev.y) < .0212)
    if (motion.y || prev.y) {
      assert.equal(motion.x, prev.x)
      assert(Math.abs((motion.x - low) % 100) < .0001)
      if (motion.y === 1) stops.add(motion.x)
    }
    prev = motion
  }
  assert.equal(stops.size, 5)
}
assert.equal(idle.size, 8)

const geometry = new Map([...kit].map(([k, part]) => [k, castingGeometry(part)]))
const box = (k) => {
  const g = geometry.get(k)
  g.computeBoundingBox()
  return g.boundingBox
}
const sweep = box('cage').clone().union(box('far_cage'))
const drawer = box('apron')
const gap = 6.6855 - (drawer.max.x + 5.062)
const step = low + 200 - 6.394 + drawer.max.y - (-33.81 + .985 / 2)
assert(gap > .038 && gap < .049 && step > -.024 && step < -.016)
sweep.expandByScalar(.05)
sweep.min.y += low
sweep.max.y += high
const route = drawer.clone()
route.max.x += 5.062
route.min.x = -route.max.x
route.min.y += low - 6.394
route.max.y += high - 6.394
// Check even the hypothetical case of a drawer failing to retract.
route.expandByScalar(.025)
const paint = new T.MeshStandardMaterial()
const work = assembleTerminal(chart.terminal, paint)
assert.equal(work.fins.length, 4)
for (const { bay } of work.fins) work.bays.replaced.add(bay)
const fittings = new Map([
  ...readCastings((await stock('castings')).buffer),
  ...readSaddles((await stock('saddles')).buffer),
])
const seats = Object.entries(castingSeats(chart.terminal)).map(([k, list]) =>
  [k, castingGeometry(fittings.get(k)), list])
const cube = new T.Box3(), tri = new T.Triangle(), m = new T.Matrix4(), tf = new T.Matrix4()
const cam = new T.PerspectiveCamera(70, 2, .1, 9000)
let faces = 0
function clear(name, g, matrix) {
  if (!g.boundingBox) g.computeBoundingBox()
  cube.copy(g.boundingBox).applyMatrix4(matrix)
  if (!sweep.intersectsBox(cube) && !route.intersectsBox(cube)) return
  const ix = g.index, pos = g.attributes.position
  for (let i = 0; i < (ix?.count ?? pos.count); i += 3) {
    tri.a.fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(matrix)
    tri.b.fromBufferAttribute(pos, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(matrix)
    tri.c.fromBufferAttribute(pos, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(matrix)
    faces++
    if (sweep.intersectsTriangle(tri) || route.intersectsTriangle(tri))
      throw Error('Blocked lift ' + [name, tri.a.toArray(), tri.b.toArray(), tri.c.toArray()].join(' '))
  }
}
for (const k of ['landing', 'far_landing'])
  for (let level = -2; level <= 2; level++) clear(k, geometry.get(k), m.makeTranslation(0, level * 100, 0))
clear('hoist', geometry.get('hoist'), m.makeTranslation(0, 182.9, 0))
clear('buffer', geometry.get('buffer'), m.makeTranslation(0, -250, 0))
for (const { frame } of work.fins) {
  for (const side of [-1, 1]) {
    const plane = new T.Matrix4().makeRotationY(side * Math.PI / 2)
      .setPosition(54.55 * side, 0, 0).premultiply(frame)
    const inverse = plane.clone().invert()
    work.bays.update(inverse, cam)
    for (const mesh of work.root.children) {
      if (!mesh.isInstancedMesh) continue
      for (let j = 0; j < mesh.count; j++) {
        mesh.getMatrixAt(j, m)
        clear(mesh.name, mesh.geometry, tf.multiplyMatrices(inverse, m))
      }
    }
    for (const [k, g, matrices] of seats)
      for (const matrix of matrices) clear(k, g, tf.multiplyMatrices(inverse, matrix))
  }
}
work.dispose()
paint.dispose()
console.log('Hoist gauge', { faces, gap, step })

await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(1080, 760, 0)
    const p = await surfaceKit(live, errors)
    const warnings = []
    p.on('console', (m) => {
      if (/texture units|invalid_operation|invalid_value|webgl.*error/i.test(m.text())) warnings.push(m.text())
    })
    const stats = await p.evaluate(async ({ chart, count }) => {
      const T = await import('three')
      const { Crust } = await import('./crust.js')
      const { liftPort } = await import('./liftport.js')
      const { liftTravel } = await import('./risers.js')
      const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true, alpha: true })
      const w = 820, h = 468
      const cam = new T.PerspectiveCamera(49, w / h, .12, 52000)
      const target = new T.WebGLRenderTarget(w, h)
      gl.setSize(w, h, false)
      gl.setRenderTarget(target)
      const scene = new T.Scene()
      const sun = new T.DirectionalLight(0xffd697, 1.81)
      sun.position.set(-4, 3, 1)
      const key = sun.position.clone().normalize()
      const { bearing, datum } = chart.terminal
      const basis = new T.Matrix4().makeRotationY(-bearing).setPosition(0, datum, 0).invert()
      const model = new T.Matrix4()
      const port = liftPort(new Crust(chart), (m) => m.multiplyMatrices(model, basis), gl)
      const place = () => port.place(chart.sites[0].at, 318)
      place()
      const name = 'Crown / risers'
      if (!(await port.ready())[6]) throw Error('missing hoists')
      const row = port.root.getObjectByName(name)
      if (!row?.isBatchedMesh || row.instanceCount !== 80 || !row.castShadow || !row.receiveShadow)
        throw Error('incomplete guide')
      if (!(await row.material.userData.lightwell)) throw Error('unlit guides')
      const uv = row.geometry.getAttribute('lightUV').array
      if (!uv.subarray(0, count * 2).every(Boolean) || uv.subarray(count * 2).some(Boolean))
        throw Error('static receiver on lift car')
      const edges = row.geometry.getAttribute('margin')
      if (edges.count !== row.geometry.attributes.position.count || edges.itemSize !== 4 ||
          !edges.array.some(n => n > 31000)) throw Error('unfinished flanges')
      scene.add(port.root, sun)
      for (const part of [row, sun]) part.layers.enable(2)
      cam.layers.set(2)
      const matrix = (i) => {
        const m = new T.Matrix4()
        row.getMatrixAt(i, m)
        return m
      }
      const plane = matrix(2)
      const set = (distance) => {
        const at = model.clone().multiply(plane)
        cam.position.set(13.7, -223.03, distance).applyMatrix4(at)
        cam.up.set(0, 1, 0).transformDirection(at)
        cam.lookAt(new T.Vector3(-4.4, -227.67, 4.8).applyMatrix4(at))
        cam.updateMatrixWorld()
      }
      let sec = 0
      const step = (delta = 0, zoom = 1) => port.update(318, sec += delta, zoom, .67, cam, key)
      const check = (clock) => {
        for (let i = 0; i < 8; i++) {
          const base = i * 10
          const inv = matrix(base + 2).invert()
          const { x: y, y: latch } = liftTravel(i, clock)
          const verify = (instance, x, y) => {
            const offset = inv.clone().multiply(matrix(base + instance))
            const gap = new T.Vector3().setFromMatrixPosition(offset).distanceTo(new T.Vector3(x, y, 0))
            if (gap > .00045) throw Error('hoist pose mismatch ' + [base, instance, gap])
          }
          for (let j = 0; j < 5; j++) verify(j, 0, 100 * (j - 2))
          verify(5, 0, y)
          for (const s of [-1, 1]) verify(s < 0 ? 6 : 7, s * (4.149 + .913 * latch), y - 6.394)
          verify(8, 0, 182.9)
          verify(9, 0, -250)
        }
      }
      const render = () => {
        gl.render(scene, cam)
        const pixels = new Uint8Array(4 * w * h)
        gl.readRenderTargetPixels(target, 0, 0, w, h, pixels)
        if (gl.getContext().getError()) throw Error('hoist draw')
        return pixels
      }
      const diff = (a, b) => {
        let n = 0
        for (let i = 0; i < a.length; i += 4)
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]) > 42) n++
        return n
      }
      set(32.45)
      chart.ports.mills[0] = 8192
      step()
      check(0)
      const docked = render()
      for (let i = 0; i < 7; i++) step(.2)
      check(1.4)
      const retracted = render()
      for (let i = 0; i < 14; i++) step(.2)
      check(4.2)
      const moved = render()
      chart.ports.mills[0] = 2048
      step(.2)
      const dark = render()
      for (let i = 0; i < 24; i++) step(.2)
      check(4.2)
      if (diff(dark, render())) throw Error('cargo drive moved a stopped hoist')
      const range = (distance, zoom) => {
        set(distance)
        step(0, zoom)
        return row.visible ? row.getGeometryIdAt(0) : null
      }
      const detail = [range(360), range(635), range(732), range(635), range(459), range(980, 2)]
      if (detail.join() !== '0,0,1,1,0,0' || range(4200) !== null || range(392) !== 0)
        throw Error('guide detail switching ' + detail)
      model.makeRotationZ(1.126).setPosition(189, -99, 3521)
      place()
      set(32.45)
      chart.ports.mills[0] = 8192
      for (let i = 0; i < 64; i++) step(.2)
      check(17)
      if (!row.visible || !row.getVisibleAt(5)) throw Error('wrong frame')
      let closed = 0
      for (const item of [row.geometry, row.material]) item.addEventListener('dispose', () => closed++)
      port.dispose()
      gl.setRenderTarget(null)
      target.dispose()
      gl.dispose()
      if (row.parent || closed !== 2) throw Error('orphaned hoist')
      // Keep the original trusses until a complete set of meshes can replace them.
      const { fitRisers } = await import('./risers.js?failed')
      const { assembleTerminal } = await import('./foundry.js')
      const { foundryPaint } = await import('./foundrypaint.js')
      const paint = foundryPaint()
      const terminal = assembleTerminal(chart.terminal, paint.mat)
      const fetchReal = window.fetch
      let attempts = 0
      window.fetch = (url, opts) => {
        if (String(url).endsWith('/riser.bin')) {
          attempts++
          return Promise.resolve(new Response(new Uint8Array(42)))
        }
        return fetchReal(url, opts)
      }
      try {
        const bad = fitRisers(terminal, paint.shared)
        if (await bad.ready) throw Error('short casting accepted')
        bad.update(model, cam, 1, 0)
        if (terminal.bays.replaced.size) throw Error('lost fallback')
        bad.dispose()
      } finally {
        window.fetch = fetchReal
      }
      const good = fitRisers(terminal, paint.shared)
      if (!(await good.ready)) throw Error('retry')
      good.update(model, cam, 1, 0)
      if (terminal.bays.replaced.size !== 4) throw Error('duplicate wall')
      set(4500)
      good.update(model, cam, 1, 1)
      if (terminal.bays.replaced.size) throw Error('lost distant wall')
      set(48)
      good.update(model, cam, 1, 2)
      good.dispose()
      const late = fitRisers(terminal, paint.shared)
      late.dispose()
      if ((await late.ready) || terminal.bays.replaced.size || terminal.root.getObjectByName(name))
        throw Error('late hoist')
      terminal.dispose()
      paint.dispose()
      return { attempts, drawer: diff(docked, retracted), travel: diff(retracted, moved), lamps: diff(moved, dark) }
    }, { chart, count })
    await p.close()
    console.log('Hoist lighting and travel', stats)
    assert.equal(stats.attempts, 3)
    assert(stats.drawer > 1150 && stats.travel > 12500 && stats.lamps > 5800)
    assert.deepEqual(warnings, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
console.log('PASS paired rack hoists, boarding aprons, timing, clearance, shading and fallback')
