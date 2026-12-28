// The gallery occupies the reveal between the glass and the original
// collision envelope. Check all eight faces and the entire inspection dolly.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { castingSeats, readCastings } from '../web/trunnions.js'
import { collarSeats, readWalk, walkSeats, workFloor, galleryLimit } from '../web/shiftwalk.js'
import { assembleTerminal } from '../web/foundry.js'
import { freightLens, lineSchedule } from '../web/oretram.js'

const { chart } = await chartworld('cameraProof/terminal')
const plan = chart.terminal
const data = new Uint8Array(await readFile(new URL('../web/media/shiftwalk.bin', import.meta.url)))
const { pos, index } = readWalk(data.buffer).get('gallery')
assert.throws(() => readWalk(data.slice(0, -6).buffer))
const corrupt = data.slice()
new DataView(corrupt.buffer).setFloat32(8 + 32, 8, true)
assert.throws(() => readWalk(corrupt.buffer), /exceeds/)
const point = new T.Vector3()
let margin = Infinity,
  ends = Infinity,
  vertices = 0
for (const pier of plan.parts.filter((p) => p.kind === 'silo')) {
  const { gallery } = walkSeats({ parts: [{ ...pier, center: [0, 0, 0], turn: 0, lean: 0 }] })
  const [w, h, d] = pier.size
  const { span, stride, post, start, glass } = workFloor(w, d)
  assert.equal(gallery.length, 36)
  for (const matrix of gallery) {
    const [x0, y0, z0] = point.setFromMatrixPosition(matrix).toArray()
    const level = ((y0 - h / 2 + 347) * 22) / 104
    assert([4, 10, 16].some((i) => Math.abs(level - i) < 0.0001))
    const group = (Math.sign(z0) * x0 - start) / stride - 0.5
    assert(Math.abs(group - Math.round(group)) < 0.0001)
    for (let i = 0; i < pos.length; i += 3) {
      const { x, y, z } = point.fromArray(pos, i).applyMatrix4(matrix)
      margin = Math.min(margin, d / 2 - Math.abs(z))
      ends = Math.min(ends, (stride - post) * 0.5 - Math.abs(x - x0))
      assert(Math.abs(x) <= span * 0.5 && Math.abs(y - h / 2 + 295) < 52)
      assert(Math.abs(z) > glass - 0.085)
      vertices++
    }
  }
}
const places = walkSeats(plan).gallery.length
assert.equal(places, 144)
assert.equal(galleryLimit.gallery, 72)
assert.equal(index.length / 3, 4832)
assert(margin > 0.53 && ends > 0.0099)
console.log('Gallery', { places, vertices, margin, ends })

// Check a separating plane between each cooling shoe and the glazed
// wall on either side, including the five metres behind its glass.
const shoe = readCastings(
  new Uint8Array(await readFile(new URL('../web/media/castings.bin', import.meta.url))).buffer,
).get('shoe')
let checks = 0,
  walls = 0,
  opening = Infinity
for (const part of plan.parts.filter((p) => ['head', 'drum', 'bell', 'crown'].includes(p.kind))) {
  const r = part.size[0] / 2,
    n = part.kind === 'head' ? 12 : 24
  const mounts = castingSeats({ parts: [{ ...part, center: [0, 0, 0] }] }).shoe.filter(
    (m) => Math.hypot(m.elements[12], m.elements[14]) > r * 0.8,
  )
  assert.equal(mounts.length, n)
  const { width, rim, glass } = collarSeats(r, n)
  assert(Math.hypot(width / 2 + 0.76, rim) < r)
  assert(glass < rim && Math.hypot(width / 2, glass) < r)
  for (let j = 0; j < n; j++) {
    const mountsOnAxis = new T.Matrix4().makeRotationY((-2 * Math.PI * (j + 0.5)) / n).multiply(mounts[j])
    const limit = (glass - 5) * Math.sin(Math.PI / n) - (width / 2) * Math.cos(Math.PI / n)
    for (let i = 0; i < shoe.pos.length; i += 3) {
      const p = point.fromArray(shoe.pos, i).applyMatrix4(mountsOnAxis)
      opening = Math.min(opening, limit - Math.abs(p.x))
      checks++
    }
    walls++
  }
}
console.log('Cooling shoes', { walls, checks, opening })
assert(walls === 84 && opening > 1)

const coat = new T.MeshStandardMaterial()
const yard = assembleTerminal(plan, coat)
const camera = freightLens(lineSchedule(yard.carriers), plan)
const eye = new T.PerspectiveCamera(49, 16 / 9, 0.1, 12000)
const aim = new T.Vector3(),
  frame = new T.Matrix4()
const sample = (t, quiet = false, look = 0) => {
  const zoom = camera(11, frame, t, 0, eye, aim, look, 0, 1, quiet)
  assert(zoom > 0.9 && zoom < 1.3)
  return eye.position.clone()
}
const near = sample(4)
let prev = near
for (let i = 1; i <= 3480; i++) {
  const p = sample(4 + i / 60)
  assert(p.distanceTo(prev) < 0.067)
  assert(p.z >= -1285.5 && p.z < -1278 && p.y > 412 && p.y < 430)
  assert(p.x > 911 && p.x < 978 && aim.z < p.z)
  prev = p
}
assert(prev.distanceTo(near) < 1e-9)
camera(0)
assert(sample(129, true).equals(near) && sample(159, true).equals(near))
camera(0)
assert(sample(4).equals(near))
const held = sample(20, false, 0.17)
assert(!held.equals(near) && sample(35).equals(held))
yard.dispose()
coat.dispose()
console.log('PASS gallery fit and inspection camera')

await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(1152, 738, 0)
    const p = await surfaceKit(live, errors)
    const warnings = []
    p.on('console', (m) => {
      if (/texture units|invalid_operation|invalid_value|webgl.*error/i.test(m.text()))
        warnings.push(m.text())
    })
    const results = await p.evaluate(async (plan) => {
      const T = await import('three')
      const { foundryPaint } = await import('./foundrypaint.js')
      const { machineShop } = await import('./trunnions.js')
      const check = (ok, m) => {
        if (!ok) throw Error(m)
      }
      const original = window.fetch
      let broken = true,
        free
      const calls = { shiftwalk: 0, shiftroom: 0 }
      const wait = new Promise((resolve) => {
        free = resolve
      })
      window.fetch = async (url, opts) => {
        const key = /\/(shiftwalk|shiftroom)\.(bin|webp)$/.exec(String(url))?.[1]
        if (key) {
          calls[key]++
          if (broken) return new Response(new Uint8Array(23))
          if (key === 'shiftroom') await wait
        }
        return original(url, opts)
      }
      const scene = new T.Scene()
      scene.add(new T.HemisphereLight(0xcfdcef, 0x8c97a4, 1.37))
      const sun = new T.DirectionalLight(0xffeacc, 2.41)
      sun.position.set(-3, 2, 6)
      scene.add(sun)
      const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true, alpha: true })
      const w = 512,
        h = 288
      gl.setSize(w, h, false)
      const target = new T.WebGLRenderTarget(w, h)
      gl.setRenderTarget(target)
      const cam = new T.PerspectiveCamera(42, w / h, 0.1, 32000)
      const g = new T.BoxGeometry(1, 1, 1)
      g.setAttribute('plate', new T.InstancedBufferAttribute(new Float32Array([9, 0.4078241288661957]), 2))
      const center = (3 * 156.6) / 19
      const row = -52 + (10.5 * 104) / 22 - 0.126
      let pane
      function install(paint) {
        paint.shared.millLoad.value = 0.85
        paint.shared.millSun.value = 0.45
        pane = new T.InstancedMesh(g, paint.mat, 1)
        pane.setMatrixAt(0, new T.Matrix4().makeScale(156.6, 104, 30).setPosition(0, 0, -15))
        scene.add(pane)
      }
      function render(x = center, d = 9) {
        cam.position.set(x, row, d)
        cam.lookAt(x, row, 0)
        gl.render(scene, cam)
        const bytes = new Uint8Array(4 * w * h)
        gl.readRenderTargetPixels(target, 0, 0, w, h, bytes)
        check(!gl.getContext().getError(), 'WebGL')
        return bytes
      }
      const invisible = () => {
        scene.remove(pane)
        pane.dispose()
      }
      const unit = (paint, root) => machineShop({ chart: { terminal: plan } }, paint.mat, root)
      const root = new T.Group()
      const gallery = () => root.getObjectByName('Housed / service line')
      let paint, spare, bay
      try {
        paint = foundryPaint()
        install(paint)
        bay = unit(paint, root)
        const [maps] = await Promise.all([paint.mat.userData.ready, bay.ready])
        check(gallery()?.instanceCount === 72 && paint.shared.swCrew.value.x === 0 && !maps[6], 'bad stock')
        const fallback = render()
        invisible()
        bay.dispose()
        paint.dispose()
        broken = false
        paint = foundryPaint()
        spare = foundryPaint()
        install(paint)
        const abandoned = unit(spare, root)
        abandoned.dispose()
        bay = unit(paint, root)
        await bay.ready
        const trim = gallery()
        check(trim && root.children.filter((q) => q.name === trim.name).length === 1, 'no gallery')
        check(
          trim.instanceCount === 144 && !root.getObjectByName('Pier / gallery') && !trim.visible,
          'gallery budget',
        )
        const bays = { camera: new T.Vector3(963, 412, -1281), visible: () => true }
        bay.update(bays, 1, 0)
        const visibleWalks = () =>
          Array.from({ length: 72 }, (_, i) => i + 72).filter((i) => trim.getVisibleAt(i)).length
        const close = visibleWalks()
        check(trim.visible && close === 36, 'missing near gallery ' + close)
        bays.camera.set(0, 3305, -3140)
        bay.update(bays, 1, 0)
        check(visibleWalks() === 0, 'distant gallery')
        const map = paint.shared.swRooms.value
        check(!map.image && map === spare.shared.swRooms.value, 'pending stock')
        const pending = render()
        free()
        check(
          (await paint.mat.userData.ready).every(Boolean) && paint.shared.swCrew.value.x === 1,
          'recovery',
        )
        check(map.image.width === 2048 && map.image.height === 2048, 'room dimensions')
        paint.shared.swCrew.value.x = 0
        const restored = render()
        paint.shared.swCrew.value.x = 1
        const wall = render()
        const meter = (d) => (d * 2 * Math.tan((cam.fov * Math.PI) / 360)) / h
        const intensity = (img, i) => img[i] * 0.3 + img[i + 1] * 0.6 + img[i + 2] * 0.1
        function compare(a, b, shift = 0, xi = 0, xf = w, yi = 0, yf = h) {
          let sum = 0,
            shade = 0,
            changed = 0,
            n = 0
          for (let y = yi; y < yf; y++)
            for (let x = xi; x < xf; x++) {
              if (x + shift < 0 || x + shift >= w) continue
              const i = (w * y + x) * 4
              const l = intensity(a, i)
              const dv = Math.abs(l - intensity(b, i + 4 * shift))
              sum += dv
              shade += l
              if (dv > 7) changed++
              n++
            }
          return { mae: sum / n, luma: shade / n, changed, n }
        }
        // A 28-pixel translation of the framing steel should move the
        // cabinets at the back less than 28 px. Fit on the panes only.
        const moved = render(center + 28 * meter(9))
        const best = (a, b, y0, y1) => {
          const curve = []
          for (let k = 10; k <= 32; k++) curve.push([k, compare(a, b, -k, 120, 392, y0, y1).mae])
          curve.sort((a, b) => a[1] - b[1])
          return curve[0]
        }
        const inner = best(wall, moved, 111, 178),
          outside = best(wall, moved, 193, 249)
        // Whole-pixel registration at distance catches noise tied to
        // screen coordinates and unstable per-instance room seeds.
        const sweep = []
        for (const d of [186, 352, 720, 1080]) {
          const original = render(0, d)
          let error = 0,
            peak = 0
          for (let k = 1; k <= 8; k++) {
            const shift = compare(original, render(k * meter(d), d), -k, 245, 267, 128, 160)
            error += shift.mae
            peak = Math.max(peak, shift.mae)
          }
          sweep.push({ d, mae: error / 8, peak })
        }
        const ctx = gl.getContext()
        const handles = gl.properties.get(paint.mat).currentProgram.program
        const samplers = [ctx.SAMPLER_2D, ctx.SAMPLER_3D, ctx.SAMPLER_CUBE, ctx.SAMPLER_2D_SHADOW]
        const units = Array.from({ length: ctx.getProgramParameter(handles, ctx.ACTIVE_UNIFORMS) }, (_, i) =>
          ctx.getActiveUniform(handles, i),
        )
          .filter((u) => samplers.includes(u.type))
          .reduce((acc, u) => acc + u.size, 0)
        let releases = 0
        map.addEventListener('dispose', () => releases++)
        invisible()
        bay.dispose()
        paint.dispose()
        check(!releases && map.image.width > 0 && !gallery(), 'owner lost')
        spare.dispose()
        check(releases === 1 && !map.image.width, 'late release')
        return {
          close,
          calls,
          units,
          releases,
          wait: compare(fallback, restored),
          pending: compare(pending, wall),
          lit: compare(wall, restored),
          motion: compare(wall, moved),
          inner,
          outside,
          sweep,
        }
      } finally {
        window.fetch = original
        free()
        g.dispose()
        gl.setRenderTarget(null)
        target.dispose()
        gl.dispose()
        gl.forceContextLoss()
      }
    }, plan)
    console.log('Shift optics', JSON.stringify(results))
    assert.deepEqual(results.calls, { shiftwalk: 4, shiftroom: 4 })
    assert(results.units <= 16 && results.releases === 1)
    assert(results.wait.mae < 0.1 && results.lit.changed > 9000 && results.motion.changed > 20000)
    const steel = results.outside[0],
      depth = results.inner[0]
    assert(Math.abs(steel - 28) <= 1 && depth >= 15 && depth < steel - 4)
    assert(results.sweep.every((r) => r.mae < 3.5 && r.peak < 6))
    assert.deepEqual(errors, [])
    assert.deepEqual(warnings, [])
    console.log('PASS shift windows, moving dolly, fallback lighting and shared rooms')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
