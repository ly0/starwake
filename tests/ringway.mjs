// Use the same quantised meshes and light receiver as the game.
// Prove swept clearance for the continuous path, including the seams
// where a single coach straddles two sectors of the fixed gallery.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { readRingway, shuttleAngle, shuttleSeat } from '../web/ringway.js'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { chartworld } from './chartworld.mjs'

const { chart } = await chartworld('cameraProof/terminal')
const shaft = chart.terminal.parts.find((p) => p.kind === 'shaft')
assert.deepEqual(shaft.center, [0, 1752, -3260])
assert.deepEqual(shaft.size, [536, 526, 536])
const raw = new Uint8Array(await readFile(new URL('../web/media/ringway.bin', import.meta.url)))
const shapes = readRingway(raw.buffer)
assert.throws(() => readRingway(raw.buffer.slice(0, -2)))
const bent = raw.slice()
new DataView(bent.buffer).setFloat32(8 + 32, 31, true)
assert.throws(() => readRingway(bent.buffer), /transfer deck/)
const count = shapes.get('concourse').pos.length / 3
for (const name of ['concourse', 'shutter', 'coach', 'trunk', 'gusset']) {
  const near = shapes.get(name), far = shapes.get('far_' + name)
  assert(far.index.length < near.index.length * 0.69)
}

const a = new T.Vector3(), b = a.clone(), c = a.clone()
// The projection of a full triangle lies on the positive side of z.
// Its nearest radius is attained on one of the three edges.
function radius(p, q) {
  const dx = q.x - p.x, dz = q.z - p.z
  const t = T.MathUtils.clamp(-(dx * p.x + dz * p.z) / (dx * dx + dz * dz || 1), 0, 1)
  return Math.hypot(p.x + t * dx, p.z + t * dz)
}
function bounds(part, r, check) {
  const { index, pos } = part
  for (let j = 0; j < index.length; j += 3) {
    a.fromArray(pos, index[j] * 3)
    b.fromArray(pos, index[j + 1] * 3)
    c.fromArray(pos, index[j + 2] * 3)
    a.z += r
    b.z += r
    c.z += r
    const inside = Math.min(radius(a, b), radius(b, c), radius(c, a))
    const outside = Math.max(Math.hypot(a.x, a.z), Math.hypot(b.x, b.z), Math.hypot(c.x, c.z))
    const angle = Math.max(...[a, b, c].map((p) => Math.abs(Math.atan2(p.x, p.z))))
    check(inside, outside, Math.min(a.y, b.y, c.y), Math.max(a.y, b.y, c.y), angle)
  }
}
let inner = Infinity, outer = 0, bottom = Infinity, top = -Infinity, arc = 0
for (const name of ['coach', 'far_coach', 'joint']) {
  bounds(shapes.get(name), 258, (low, high, y0, y1, half) => {
    inner = Math.min(inner, low)
    outer = Math.max(outer, high)
    bottom = Math.min(bottom, y0)
    top = Math.max(top, y1)
    arc = Math.max(arc, half)
  })
}
const pitch = shuttleAngle(1, 0, 1, 0) - shuttleAngle(1, 0, 0, 0)
const gap = (pitch - 2 * arc) * inner
assert(gap > .25 && gap < .75)
let above = Infinity, below = Infinity, side = Infinity
for (const key of ['concourse', 'far_concourse']) {
  bounds(shapes.get(key), 252, (low, high, y0, y1) => {
    if (low > outer || high < inner) {
      if (y0 < top && y1 > bottom) side = Math.min(side, Math.max(low - outer, inner - high))
    } else if (y1 < bottom) below = Math.min(below, bottom - y1)
    else if (y0 > top) above = Math.min(above, y0 - top)
    else throw Error(key + ' intersects track ' + [low, high, y0, y1])
  })
}
console.log('Transfer clearance, metres', { gap, above, below, side })
assert(above > .12 && below > 0.0001 && below < 0.0025 && side > .36)
const origin = new T.Matrix4().makeRotationZ(1.17).setPosition(-211, 881, 321)
for (const tier of [1, 2]) {
  const pose = (tick, car) => shuttleSeat(new T.Matrix4(), origin, tier, 2, car, tick)
  const time = 98371.247
  const link = pose(time, 1.5)
  const ends = [1, 2].map((j) => new T.Vector3().setFromMatrixPosition(pose(time, j)).applyMatrix4(link.clone().invert()))
  assert(Math.abs(ends[0].x + ends[1].x) < 1e-6)
  assert(Math.abs(ends[0].x) > 8.45 && Math.abs(ends[0].z - ends[1].z) < 1e-6)
  const delta = new T.Vector3().setFromMatrixPosition(pose(time + .1, 1.5)).applyMatrix4(link.clone().invert())
  assert(Math.abs(delta.x - (tier === 1 ? 1.74 : -1.74)) < 0.001)
}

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
      const { shuttleSeat } = await import('./ringway.js')
      const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true, alpha: true })
      const w = 830, h = 510
      const camera = new T.PerspectiveCamera(48, w / h, 0.12, 53000)
      const target = new T.WebGLRenderTarget(w, h)
      gl.setSize(w, h, false)
      gl.setRenderTarget(target)
      const scene = new T.Scene()
      const sun = new T.DirectionalLight(0xffcc87, 1.73)
      sun.position.set(-4, 1, 3)
      const key = sun.position.clone().normalize()
      const { bearing, datum } = chart.terminal
      const basis = new T.Matrix4().makeRotationY(-bearing).setPosition(0, datum, 0).invert()
      const model = new T.Matrix4()
      const port = liftPort(new Crust(chart), (m) => m.multiplyMatrices(model, basis), gl)
      const place = () => port.place(chart.sites[0].at, 313)
      place()
      if (!(await port.ready())[5]) throw Error('missing transfer decks')
      const name = 'Crown / shaft'
      const line = port.root.getObjectByName(name)
      if (!line?.isBatchedMesh || !line.receiveShadow || !line.castShadow) throw Error('gallery batch')
      if (!(await line.material.userData.lightwell)) throw Error('unlit transfer decks')
      const uv = line.geometry.getAttribute('lightUV').array
      if (!uv.subarray(0, count * 2).every(Boolean) || uv.subarray(count * 2).some(Boolean))
        throw Error('static light map on train')
      scene.add(port.root, sun)
      for (const part of [line, sun]) part.layers.enable(2)
      camera.layers.set(2)
      const matrix = (i) => {
        const m = new T.Matrix4()
        line.getMatrixAt(i, m)
        return m
      }
      const update = (t, zoom = 1) => {
        camera.updateMatrixWorld()
        port.update(313, t, zoom, .64, camera, key)
      }
      const draw = (t, zoom) => {
        update(t, zoom)
        gl.render(scene, camera)
        const data = new Uint8Array(4 * w * h)
        gl.readRenderTargetPixels(target, 0, 0, w, h, data)
        if (gl.getContext().getError()) throw Error('gallery draw')
        return data
      }
      const delta = (a, b) => {
        let pixels = 0, change = 0, edges = 0, brightness = 0
        for (let i = 0; i < a.length; i += 4) {
          if (a[i+3] || b[i+3]) pixels++
          if (!a[i+3] !== !b[i+3]) edges++
          if (Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]) > 33) change++
          brightness += (.23*(a[i]-b[i])+.68*(a[i+1]-b[i+1])+.09*(a[i+2]-b[i+2]))
        }
        return { pixels, change, edges, mean: brightness / pixels }
      }
      const frame = new T.Matrix4().makeTranslation(0, 1816.698, -3260)
      const initial = shuttleSeat(new T.Matrix4(), frame, 2, 0, 1, 0)
      camera.position.set(-4, -5.72, 27).applyMatrix4(initial)
      camera.lookAt(new T.Vector3(0, -5.12, 0).applyMatrix4(initial))
      chart.ports.mills[0] = 8192
      const start = draw(2)
      const ids = Array.from({ length: line.instanceCount }, (_, i) => i)
      const find = (...g) => ids.filter((i) => g.includes(line.getGeometryIdAt(i)))
      const coaches = find(2, 5), joints = find(6), passengers = find(7, 8)
      const close = (m, n) => m.elements.every((v, i) => Math.abs(v - n.elements[i]) < .00023)
      const car = coaches.find((i) => close(matrix(i), initial))
      if (car == null || !line.getVisibleAt(car) || line.getGeometryIdAt(car) !== 2)
        throw Error('no train at camera')
      if (coaches.length !== 18 || joints.length !== 12 || passengers.length < 22 ||
          find(0,3).length !== 96 || find(1,4).length !== 48 || find(9,10,11,12).length !== 36)
        throw Error('incomplete consist or missing platform')
      const seated = passengers.filter((i) => line.getVisibleAt(i))
      if (!seated.length || seated.length === passengers.length) throw Error('passenger visibility')
      const crews = () => {
        for (const i of passengers.filter((i) => line.getVisibleAt(i))) {
          if (!coaches.some((j) => {
            if (!line.getVisibleAt(j) || line.getGeometryIdAt(j) !== 2) return false
            const pose = matrix(j).invert().multiply(matrix(i)).elements
            return Math.abs(pose[13]) < .001 && Math.abs(pose[14]) < .001 && Math.abs(pose[12]) < 6.75
          })) throw Error('passenger left car')
        }
      }
      crews()
      const moved = draw(2.18)
      const motion = delta(start, moved)
      if (!close(matrix(car), shuttleSeat(new T.Matrix4(), frame, 2, 0, 1, .18)))
        throw Error('empty hopper halted powered train')
      crews()
      chart.ports.mills[0] = 0
      const idle = draw(2.32)
      const coast = delta(idle, draw(2.51))
      if (coast.change || !close(matrix(car), shuttleSeat(new T.Matrix4(), frame, 2, 0, 1, .18)))
        throw Error('unpowered line moved')
      const blackout = delta(moved, idle)
      chart.ports.mills[0] = 8192
      const range = (d, zoom = 1) => {
        camera.position.set(0, 1557.906, -3008 + d)
        update(2.51, zoom)
        return line.visible ? line.getGeometryIdAt(0) : null
      }
      const versions = [range(237), range(380), range(435), range(380), range(238), range(590, 2)]
      if (versions.join() !== '0,0,3,3,0,0' || range(3100) !== null || range(2430) !== null || range(2180) !== 3)
        throw Error('gallery level of detail ' + versions)
      // View both detail settings from the same place. Distant passenger
      // geometry must never hang in the air when the solid body replaces it.
      camera.position.set(0, 1752, -4046)
      camera.lookAt(0, 1752, -3260)
      const far = draw(2.51)
      if (passengers.some((i) => line.getVisibleAt(i))) throw Error('stray crew')
      const swap = delta(draw(2.51, 2.5), far)
      crews()
      // Rotate the planet, then put the ship back on the same bearing.
      model.makeRotationZ(1.249).setPosition(777, 514, -911)
      place()
      camera.position.applyMatrix4(model)
      camera.up.transformDirection(model)
      camera.lookAt(new T.Vector3(0, 1752, -3260).applyMatrix4(model))
      update(2.51)
      if (!line.visible) throw Error('wrong frame of reference')
      let released = 0
      for (const resource of [line.geometry, line.material]) resource.addEventListener('dispose', () => released++)
      port.dispose()
      gl.setRenderTarget(null)
      target.dispose()
      gl.dispose()
      if (line.parent || released !== 2) throw Error('orphaned train')
      // Exercise the loader and the original silhouette independently.
      const { fitRingway } = await import('./ringway.js?offline')
      const { assembleTerminal } = await import('./foundry.js')
      const { foundryPaint } = await import('./foundrypaint.js')
      const paint = foundryPaint()
      const terminal = assembleTerminal(chart.terminal, paint.mat)
      const fetchReal = window.fetch
      let attempts = 0
      window.fetch = (url, opts) => {
        if (String(url).endsWith('/ringway.bin')) {
          attempts++
          return Promise.resolve(new Response(new Uint8Array(61)))
        }
        return fetchReal(url, opts)
      }
      try {
        const bad = fitRingway(terminal, paint.shared)
        if (await bad.ready) throw Error('bad kit accepted')
        bad.update(model, camera, 1, 0)
        if (terminal.bays.replaced.size) throw Error('lost fallback')
        bad.dispose()
      } finally {
        window.fetch = fetchReal
      }
      const good = fitRingway(terminal, paint.shared)
      if (!(await good.ready)) throw Error('retry')
      good.update(model, camera, 1, 0)
      if (terminal.bays.replaced.size !== 4) throw Error('duplicate gallery')
      camera.position.set(0, 5000, 5000)
      good.update(model, camera, 1, 0)
      if (terminal.bays.replaced.size) throw Error('missing far shell')
      good.dispose()
      const late = fitRingway(terminal, paint.shared)
      late.dispose()
      if ((await late.ready) || terminal.bays.replaced.size || terminal.root.getObjectByName(name))
        throw Error('late gallery')
      terminal.dispose()
      paint.dispose()
      return { motion, blackout, swap, attempts }
    }, { chart, count })
    await p.close()
    console.log('Transfer gallery', stats)
    assert.equal(stats.attempts, 3)
    assert(stats.motion.pixels > 75000 && stats.motion.change > 4000)
    assert(stats.blackout.mean > 1.6)
    assert(stats.swap.pixels > 43000 && stats.swap.edges < stats.swap.pixels * .15)
    assert(Math.abs(stats.swap.mean) < 8)
    assert.deepEqual(warnings, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
console.log('PASS two powered passenger tracks, clearance, seating, lighting, fallback and disposal')
