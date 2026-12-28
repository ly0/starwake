// The light banks and the turning blades share one batch. Exercise
// the exact mesh used by Chrome, its light map, and the unlit fallback.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { readCeiling } from '../web/plenum.js'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { chartworld } from './chartworld.mjs'

const { chart } = await chartworld('cameraProof/terminal')
const crown = chart.terminal.parts.find((p) => p.kind === 'crown')
assert.deepEqual(crown.center, [0, 2075, -3260])
assert.deepEqual(crown.size, [1488, 212, 1488])
const raw = new Uint8Array(await readFile(new URL('../web/media/plenum.bin', import.meta.url)))
const stock = readCeiling(raw.buffer)
assert.throws(() => readCeiling(raw.buffer.slice(0, -2)))
const damaged = raw.slice()
new DataView(damaged.buffer).setFloat32(8 + 32, 28, true)
assert.throws(() => readCeiling(damaged.buffer), /recess/)
const faces = [...stock.values()].map((part) => part.index.length / 3)
assert(faces[0] > 22000 && faces[1] < 1000 && faces[2] < faces[0] / 6)
const count = stock.get('plenum').pos.length / 3

// Sweep the blades round the shaft. Check the throat in both levels
// of detail, including triangle edges that pass inside a vertex ring.
const triangle = new T.Triangle(), origin = new T.Vector3(), nearest = new T.Vector3()
const corners = [triangle.a, triangle.b, triangle.c]
let radius = 0, rear = Infinity, front = -Infinity
const rotor = stock.get('extractor')
for (let i = 0; i < rotor.pos.length; i += 3) {
  radius = Math.max(radius, Math.hypot(rotor.pos[i], rotor.pos[i + 1]))
  rear = Math.min(rear, rotor.pos[i + 2])
  front = Math.max(front, rotor.pos[i + 2])
}
assert(radius > 19 && rear > 4.8 && front < 10.71)
for (const key of ['plenum', 'far_plenum']) {
  const { pos, index } = stock.get(key)
  let gap = Infinity
  for (let i = 0; i < index.length; i += 3) {
    let lo = Infinity, hi = -Infinity
    for (let k = 0; k < 3; k++) {
      const v = corners[k].fromArray(pos, index[i + k] * 3)
      lo = Math.min(lo, v.z)
      hi = Math.max(hi, v.z)
      v.y += 75
      v.z = 0
    }
    if (lo > front + 0.08 || hi < rear - 0.08) continue
    const d = triangle.closestPointToPoint(origin, nearest).length() - radius
    gap = Math.min(gap, d)
    assert(d > 0.12, key + ' blade clearance')
  }
  assert(gap < 1)
}

await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(1200, 760, 0)
    const p = await surfaceKit(live, errors)
    const warnings = []
    p.on('console', (m) => {
      if (/texture units|invalid_operation|invalid_value|webgl.*error/i.test(m.text()))
        warnings.push(m.text())
    })
    await p.exposeFunction('quietCab', (on) =>
      p.emulateMedia({ reducedMotion: on ? 'reduce' : 'no-preference' }),
    )
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    const stats = await p.evaluate(async ({ chart, count }) => {
      const T = await import('three')
      const { Crust } = await import('./crust.js')
      const { liftPort } = await import('./liftport.js')
      const { pilotHead } = await import('./frontseat.js')
      const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true, alpha: true })
      const w = 812, h = 486
      const camera = new T.PerspectiveCamera(54, w / h, 0.1, 49000)
      const target = new T.WebGLRenderTarget(w, h)
      gl.setSize(w, h, false)
      gl.setRenderTarget(target)
      const scene = new T.Scene()
      const sun = new T.DirectionalLight(0xffcc87, 1.72)
      sun.position.set(-4, 1, 3)
      const key = sun.position.clone().normalize()
      const { bearing, datum } = chart.terminal
      const basis = new T.Matrix4().makeRotationY(-bearing).setPosition(0, datum, 0).invert()
      const model = new T.Matrix4()
      const port = liftPort(new Crust(chart), (m) => m.multiplyMatrices(model, basis), gl)
      const place = () => port.place(chart.sites[0].at, 313)
      place()
      if (!(await port.ready())[4]) throw Error('crown unavailable')
      const name = 'Crown / projectors'
      const bank = port.root.getObjectByName(name)
      if (!bank?.isBatchedMesh || bank.instanceCount !== 48 || !bank.castShadow || !bank.receiveShadow)
        throw Error('crown batch')
      if (!(await bank.material.userData.lightwell)) throw Error('light reception')
      const uv = bank.geometry.getAttribute('lightUV').array
      if (!uv.subarray(0, count * 2).every(Boolean) || uv.subarray(count * 2).some(Boolean))
        throw Error('light map leaks to fan')
      scene.add(port.root, sun)
      for (const part of [bank, sun]) part.layers.enable(2)
      camera.layers.set(2)
      const matrix = (i) => {
        const m = new T.Matrix4()
        bank.getMatrixAt(i, m)
        return m
      }
      const update = (t, zoom = 1) => {
        camera.updateMatrixWorld()
        port.update(313, t, zoom, 0.71, camera, key)
      }
      const draw = (t, zoom) => {
        update(t, zoom)
        gl.render(scene, camera)
        const data = new Uint8Array(4 * w * h)
        gl.readRenderTargetPixels(target, 0, 0, w, h, data)
        if (gl.getContext().getError()) throw Error('crown draw')
        return data
      }
      const delta = (a, b) => {
        let change = 0, hot = 0, luma = 0, coverage = 0, outline = 0
        for (let i = 0; i < a.length; i += 4) {
          if (a[i + 3] || b[i + 3]) coverage++
          if (!a[i + 3] !== !b[i + 3]) outline++
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 19)
            change++
          if (a[i] - b[i] > 24 && a[i] > a[i + 2]) hot++
          luma += 0.23 * (a[i] - b[i]) + 0.68 * (a[i + 1] - b[i + 1]) + 0.09 * (a[i + 2] - b[i + 2])
        }
        return { change, hot, coverage, outline, bias: luma / coverage }
      }
      camera.position.set(0, 1926, -3579)
      camera.up.set(0, 0, -1)
      camera.lookAt(0, 1974, -3579)
      chart.ports.mills[0] = 8192
      const start = draw(1)
      const frame = matrix(24), moving = matrix(25)
      const turn = delta(start, draw(1.23))
      if (!matrix(24).equals(frame) || matrix(25).equals(moving)) throw Error('rotating cover')
      const stop = matrix(25)
      chart.ports.mills[0] = 0
      const idle = draw(1.38)
      const heat = delta(start, idle)
      const stopped = delta(idle, draw(1.62))
      if (!matrix(25).equals(stop) || stopped.change) throw Error('unpowered fan')
      // Cross the thresholds of the first cassette in both directions.
      const range = (r, zoom = 1) => {
        camera.position.set(0, 1982 - r, -2881)
        update(2, zoom)
        return bank.visible ? bank.getGeometryIdAt(0) : null
      }
      const versions = [range(400), range(565), range(620), range(560), range(500), range(900, 2)]
      if (versions.join() !== '0,0,1,1,0,0' || range(3710) !== null || range(3370) !== null || range(3100) !== 1)
        throw Error('detail or hysteresis ' + versions)
      if (bank.getGeometryIdAt(1) !== 2 || !matrix(25).equals(stop)) throw Error('unseated rotor')
      // Same projected area on either side of the detail change. Only
      // the detail selector sees the increased magnification.
      chart.ports.mills[0] = 8192
      camera.position.set(0, 1120, -3260)
      camera.lookAt(0, 1974, -3260)
      const low = draw(2)
      const high = draw(2, 2)
      const swap = delta(high, low)
      model.makeTranslation(0, -1760, 3796)
      place()
      const aim = port.inspection(4)
      if (!aim || aim.weight < 0.91 || aim.point.distanceTo(new T.Vector3(-197, 213, 195)) > 1)
        throw Error('C15 sight line')
      const head = pilotHead()
      const view = () => {
        head.pose(camera, 1, { circuit: 4, yaw: -2.36, pitch: 0, bank: 0 }, null, 1 / 60, aim)
        return camera.quaternion.clone()
      }
      for (let i = 0; i < 100; i++) view()
      head.turn(0.42, 0.16)
      const manual = view()
      for (let i = 0; i < 120; i++) view()
      if (manual.angleTo(view()) > 0.0001) throw Error('lost manual framing')
      await window.quietCab(true)
      if (port.inspection(4)) throw Error('quiet flight')
      await window.quietCab(false)
      model.makeTranslation(330, -1760, 3578)
      place()
      if (port.inspection(4)) throw Error('looking behind')
      let released = 0
      for (const resource of [bank.geometry, bank.material])
        resource.addEventListener('dispose', () => released++)
      port.dispose()
      gl.setRenderTarget(null)
      target.dispose()
      gl.dispose()
      if (bank.parent || released !== 2) throw Error('orphaned lights')
      // A late or malformed download must retain the simple lights.
      const { fitCeiling } = await import('./plenum.js?offline')
      const { assembleTerminal } = await import('./foundry.js')
      const { foundryPaint } = await import('./foundrypaint.js')
      const paint = foundryPaint()
      const terminal = assembleTerminal(chart.terminal, paint.mat)
      const liveFetch = window.fetch
      let attempts = 0
      window.fetch = (url, opts) => {
        if (String(url).endsWith('/plenum.bin')) {
          attempts++
          return Promise.resolve(new Response(new Uint8Array(60)))
        }
        return liveFetch(url, opts)
      }
      model.identity()
      camera.position.set(0, 1850, -3750)
      try {
        const bad = fitCeiling(terminal, paint.shared)
        if (await bad.ready) throw Error('invalid kit accepted')
        bad.update(model, camera, 1, 0)
        if (terminal.bays.replaced.size) throw Error('fallback hidden')
        bad.dispose()
      } finally {
        window.fetch = liveFetch
      }
      const good = fitCeiling(terminal, paint.shared)
      if (!(await good.ready)) throw Error('retry')
      good.update(model, camera, 1, 0)
      if (terminal.bays.replaced.size !== 24) throw Error('duplicate banks')
      good.dispose()
      const late = fitCeiling(terminal, paint.shared)
      late.dispose()
      if ((await late.ready) || terminal.bays.replaced.size || terminal.root.getObjectByName(name))
        throw Error('late installation')
      terminal.dispose()
      paint.dispose()
      return { turn, heat, swap, attempts }
    }, { chart, count })
    await p.close()
    console.log('Crown banks', { faces, ...stats })
    assert.equal(stats.attempts, 3)
    assert(stats.turn.change > 6000 && stats.heat.hot > 16000)
    assert(stats.swap.coverage > 23000 && stats.swap.outline < stats.swap.coverage * 0.19)
    assert(Math.abs(stats.swap.bias) < 4.5)
    assert.deepEqual(warnings, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
