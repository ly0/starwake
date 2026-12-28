// Physical survey of the drawing exported by Blender, the actual A-01
// placement matrices and the closed approach of the inspection camera.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { castingSeats, readCastings, readSaddles } from '../web/trunnions.js'
import { readFooting } from '../web/footing.js'
import { castingGeometry } from '../web/castingstock.js'
import { readWalk, walkSeats } from '../web/shiftwalk.js'
import { assembleTerminal } from '../web/foundry.js'
import { freightLens, lineSchedule } from '../web/oretram.js'

const { chart } = await chartworld('cameraProof/terminal')
const plan = chart.terminal
const load = async (name, read) =>
  read(new Uint8Array(await readFile(new URL('../web/media/' + name + '.bin', import.meta.url))).buffer)
const parts = await load('castings', readCastings)
const { pos, index, revision } = parts.get('clevis')
const raw = await load('footing', (p) => p)
const gear = readFooting(raw, revision)
assert.equal(gear.pos.length, 64432 * 3)
assert.equal(gear.index.length, 34740 * 3)
assert.equal(gear.light.length, 64432 * 4)
assert.throws(() => readFooting(raw.slice(0, -4), revision))
assert.throws(() => readFooting(raw, (revision + 1) >>> 0))
assert.throws(() => readFooting(new ArrayBuffer(15), revision))
assert.equal(pos.length, 63600 * 3)
assert.equal(index.length, 34948 * 3)
const slots = { ...castingSeats(plan), ...walkSeats(plan) }
const pins = []
const v = new T.Vector3()
let margin = Infinity
const spans = plan.parts.filter((p) => p.kind === 'span')
for (const part of plan.parts) {
  const { center, turn = 0, lean = 0, kind } = part
  const mounts = castingSeats({ parts: kind === 'abutment' ? [part, ...spans] : [part] }).clevis
  if (!mounts.length) continue
  const inverse = new T.Matrix4()
    .makeRotationFromEuler(new T.Euler(0, turn, lean, 'YZX'))
    .setPosition(...center)
    .invert()
  const half = new T.Vector3(...part.size).multiplyScalar(0.5)
  for (const m of mounts) {
    assert(m.equals(slots.clevis[pins.length]))
    const local = inverse.clone().multiply(m)
    const scale = new T.Vector3().setFromMatrixScale(local)
    assert(Math.abs(scale.x - scale.y) < 1e-6)
    const zAxis = v.set(0, 0, 1).transformDirection(local)
    const depth = Math.abs(zAxis.x) > 0.5 ? half.x : half.z
    const front = (depth - Math.abs(new T.Vector3().setFromMatrixPosition(local).dot(zAxis))) / scale.z
    for (const points of [pos, gear.pos]) {
      for (let i = 0; i < points.length; i += 3) {
        v.fromArray(points, i).applyMatrix4(local)
        margin = Math.min(margin, half.x - Math.abs(v.x), half.y - Math.abs(v.y), half.z - Math.abs(v.z))
      }
    }
    pins.push({ kind, m, front })
  }
}
console.log('Pin survey', pins.length, margin)
assert.equal(pins.length, 100)
assert(margin > 0.74)
const material = new T.MeshStandardMaterial()
const work = assembleTerminal(plan, material)
const equipment = []
function add(g, m, key) {
  if (!g.boundingBox) g.computeBoundingBox()
  const box = g.boundingBox.clone().applyMatrix4(m)
  // Use the entire 104 m stroke for the moving maintenance cages.
  if (key === 'cradle') {
    box.min.y += 8
    box.max.y += 112
  }
  equipment.push({ g, m, box, key })
}
for (const obj of work.root.children) {
  if (!obj.isInstancedMesh) continue
  for (let j = 0; j < obj.count; j++) {
    const matrix = new T.Matrix4()
    obj.getMatrixAt(j, matrix)
    add(obj.geometry, matrix, obj.name)
  }
}
for (const kit of [parts, await load('saddles', readSaddles), await load('shiftwalk', readWalk)]) {
  for (const [key, data] of kit) {
    const g = castingGeometry(data)
    for (const matrix of slots[key] || []) add(g, matrix, key)
  }
}
const rails = castingGeometry(gear)
for (const m of slots.clevis) add(rails, m, 'footing')
// Intersect each candidate triangle with the exposed axial interval.
// A face can cross the bore even if all three vertices miss the opening.
function clip(points, z, sign) {
  const out = []
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length]
    const da = (a.z - z) * sign,
      db = (b.z - z) * sign
    if (da >= 0) out.push(a)
    if (da * db < 0) out.push(a.clone().lerp(b, da / (da - db)))
  }
  return out
}
function distance(points) {
  let inside = false,
    nearest = Infinity
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length]
    const x = b.x - a.x,
      y = b.y - a.y
    if (a.y > 0 !== b.y > 0 && a.x - (a.y * x) / y > 0) inside = !inside
    const t = T.MathUtils.clamp(-(a.x * x + a.y * y) / (x * x + y * y || 1), 0, 1)
    nearest = Math.min(nearest, Math.hypot(a.x + t * x, a.y + t * y))
  }
  return inside ? 0 : nearest
}
// Clear both upper galleries, the lower crossing, two thresholds
// and the ladder approaches. Dimensions in the full-size drawing.
const paths = []
const walk = (a, b) => paths.push(new T.Box3(new T.Vector3(...a), new T.Vector3(...b)))
walk([-30.78, -65.55, 21.74], [30.78, -63.52, 23.17])
for (const s of [-1, 1]) {
  walk([s * 52 - 34.3, -56.57, 21.95], [s * 52 + 34.3, -54.52, 23.17])
  walk([s * 27.23 - 0.34, -65.52, 24.77], [s * 27.23 + 0.34, -54.51, 25.38])
  walk([s * 27.23 - 0.53, -56.52, 22.01], [s * 27.23 + 0.53, -54.48, 24.45])
  walk([s * 54.64 - 0.55, -56.57, 16.07], [s * 54.64 + 0.55, -54.56, 23.08])
}
const face = new T.Triangle(),
  points = [face.a, face.b, face.c]
const pin = new T.Box3(new T.Vector3(-66, -66, 13), new T.Vector3(66, 66, 26))
let sectionTests = 0,
  pathTests = 0
for (const { m, kind, front } of pins) {
  pin.max.z = front
  const inv = m.clone().invert()
  const scope = pin.clone()
  for (const box of paths) scope.union(box)
  const surveyed = scope.clone().applyMatrix4(m)
  for (const e of equipment) {
    if (!e.box.intersectsBox(surveyed)) continue
    assert.notEqual(e.key, 'cradle')
    const self = (e.key === 'clevis' || e.key === 'footing') && m.equals(e.m)
    if (self && m !== pins[0].m) continue
    const transform = inv.clone().multiply(e.m)
    const size = e.g.boundingBox.clone().applyMatrix4(transform)
    const disk = !self && size.intersectsBox(pin)
    const walkways = paths.filter((b) => b.intersectsBox(size))
    if (!disk && !walkways.length) continue
    const idx = e.g.index,
      vertices = e.g.attributes.position
    for (let i = 0; i < (idx?.count ?? vertices.count); i += 3) {
      for (let j = 0; j < 3; j++)
        points[j].fromBufferAttribute(vertices, idx ? idx.getX(i + j) : i + j).applyMatrix4(transform)
      if (disk) {
        const d = distance(clip(clip(points, 13, 1), front, -1))
        assert(d >= 66, kind + ' bearing intersects ' + e.key + ' at ' + d)
        sectionTests++
      }
      for (const box of walkways) {
        assert(!box.intersectsTriangle(face), kind + ' gallery intersects ' + e.key)
        pathTests++
      }
    }
  }
}
console.log('Face and access checks', sectionTests, pathTests)
assert(sectionTests > 9000 && pathTests > 200000)

// The automatic view goes out and back in 86 seconds. Test both turns,
// a stationary exposure, manual hold and reset on the real tower plan.
const probe = freightLens(lineSchedule(work.carriers), plan)
const camera = new T.PerspectiveCamera(49, 16 / 9, 0.1, 24000)
const frame = new T.Matrix4(),
  aim = new T.Vector3()
function sample(t, quiet = false, look = 0, mode = 12) {
  const focus = new T.Vector3()
  const zoom = probe(mode, frame, t, 0, camera, aim, look, 0, 1, quiet, focus)
  const d = focus.sub(camera.position)
  if (mode === 12) assert(d.length() > 13 && d.length() < 225)
  else assert(d.length() > 3 && d.length() < 12)
  if (!look) assert(d.normalize().distanceTo(aim.clone().sub(camera.position)) < 1e-8)
  assert(mode === 12 ? zoom > 1 && zoom < 1.15 : zoom > 0.85 && zoom < 1)
  return camera.position.clone()
}
const unit = new T.Vector3()
const line = new T.Ray()
const triangle = new T.Triangle()
const vert = [triangle.a, triangle.b, triangle.c]
const arrival = sample(8)
const zone = new T.Box3(new T.Vector3(560, 419, -1635), new T.Vector3(815, 611, -1464))
const nearby = equipment
  .filter((e) => e.box.intersectsBox(zone))
  .map((e) => ({ ...e, inverse: e.m.clone().invert() }))
// The sightline should reach the same casting in every sample, including
// the endpoints. A nearer lamp, truss or sleeve cannot hide its centre.
const direction = new T.Vector3(),
  rayWorld = new T.Ray(),
  hit = new T.Vector3()
const triWorld = new T.Triangle()
let longest = 0,
  step = 0,
  ang = 0,
  smallest = Infinity,
  readings = 0
let prior = arrival
let prev = aim.clone().sub(arrival).normalize()
for (let i = 0; i <= 5160; i++) {
  const eye = sample(8 + i / 60)
  assert(zone.containsPoint(eye))
  step = Math.max(step, eye.distanceTo(prior))
  direction.subVectors(aim, eye).normalize()
  ang = Math.max(ang, direction.angleTo(prev))
  prior = eye
  prev.copy(direction)
  if (i % 15) continue
  const { nearest, visible, exposed, seat } = measure(eye)
  assert.equal(exposed, 'clevis')
  assert(visible === 'clevis' || (visible === 'footing' && seat))
  longest = Math.max(longest, nearest)
  readings++
}
function measure(eye) {
  let nearest = Infinity,
    original = Infinity,
    exposed,
    carrier,
    front,
    visible
  for (const { g, m, box, key, inverse } of nearby) {
    const gap = box.distanceToPoint(eye)
    const close = gap < smallest
    rayWorld.set(eye, direction)
    const sight = gap < original && rayWorld.intersectsBox(box)
    if (!sight && !close) continue
    line.copy(rayWorld).applyMatrix4(inverse)
    const ix = g.index,
      vs = g.attributes.position
    for (let j = 0; j < (ix?.count ?? vs.count); j += 3) {
      for (let k = 0; k < 3; k++) vert[k].fromBufferAttribute(vs, ix ? ix.getX(j + k) : j + k)
      if (close) {
        triWorld.copy(triangle)
        triWorld.a.applyMatrix4(m)
        triWorld.b.applyMatrix4(m)
        triWorld.c.applyMatrix4(m)
        const gap = triWorld.closestPointToPoint(eye, hit).distanceTo(eye)
        smallest = Math.min(smallest, gap)
      }
      if (!sight || !line.intersectTriangle(...vert, false, hit)) continue
      const dist = hit.applyMatrix4(m).distanceTo(eye)
      if (key !== 'footing' && dist < original) {
        original = dist
        exposed = key
        carrier = m
      }
      if (dist < nearest) {
        front = m
        nearest = dist
        visible = key
      }
    }
  }
  return { nearest, visible, exposed, seat: front === carrier }
}
console.log('Pin dolly', { step, ang, smallest, longest, readings })
assert(step < 0.21 && ang < 0.0013 && smallest > 15 && longest < 201 && readings === 345)
assert(prior.distanceTo(arrival) < 0.001)
probe(0)
assert(arrival.distanceTo(sample(124, true)) < 0.001)
assert(arrival.distanceTo(sample(238, true)) < 0.001)
probe(0)
sample(240)
const held = sample(273, false, 0.14)
assert(held.distanceTo(sample(302)) < 0.001)
assert(arrival.distanceTo(sample(2)) < 0.001)

// The second dolly is only a few metres from the steel. At 60 Hz the
// path between geometric checks is bounded by 15 consecutive steps.
const deck = (t, quiet, look) => sample(t, quiet, look, 13)
const lower = deck(324)
prior = lower
prev = aim.clone().sub(lower).normalize()
step = ang = readings = 0
smallest = Infinity
let metal = 0
for (let i = 0; i <= 3120; i++) {
  const eye = deck(324 + i / 60)
  assert(zone.containsPoint(eye))
  step = Math.max(step, eye.distanceTo(prior))
  direction.subVectors(aim, eye).normalize()
  ang = Math.max(ang, direction.angleTo(prev))
  prior = eye
  prev.copy(direction)
  if (i % 15) continue
  const { visible } = measure(eye)
  if (visible === 'footing') metal++
  readings++
}
console.log('Deck dolly', { step, ang, smallest, readings, metal })
assert(step < 0.02 && ang < 0.009 && smallest - 15 * step > 3 && readings === 209)
assert(metal > 80)
assert(prior.distanceTo(lower) < 0.001)
probe(0)
assert(lower.distanceTo(deck(400, true)) < 0.001)
assert(lower.distanceTo(deck(420, true)) < 0.001)
probe(0)
deck(500)
assert(deck(512, false, 0.21).distanceTo(deck(523)) < 0.001)
assert(lower.distanceTo(deck(1)) < 0.001)
work.dispose()
material.dispose()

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
      const { recoveryCoat } = await import('./annealed.js')
      const original = window.fetch
      const calls = { castings: 0, annealed: 0, pinlight: 0, footing: 0 }
      let release
      const held = new Promise((r) => (release = r))
      let fail = true
      window.fetch = async (url, opts) => {
        const name = /\/(castings|annealed|pinlight|footing)\.(bin|webp)$/.exec(String(url))?.[1]
        if (name) {
          calls[name]++
          if (name === 'footing' && calls.footing === 1) return new Response(new Uint8Array(36))
          if (name === 'pinlight') {
            // A stale revision with matching counts, then a short read.
            const map = await (await original(url, opts)).arrayBuffer()
            if (calls.pinlight === 1) new Uint8Array(map)[8] ^= 1
            if (calls.pinlight === 2) return new Response(map.slice(0, map.byteLength - 3))
            if (calls.pinlight === 3) await held
            return new Response(map)
          }
          if (fail) return new Response(new Uint8Array(19))
        }
        return original(url, opts)
      }
      const scene = new T.Scene(),
        root = new T.Group()
      scene.add(root, new T.HemisphereLight(0xb9cdde, 0x6d737a, 1.19))
      const sun = new T.DirectionalLight(0xffdda9, 2.341)
      sun.position.set(-0.53, 0.671, -1.3)
      scene.add(sun)
      const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true, alpha: true })
      const w = 640,
        h = 368
      const rt = new T.WebGLRenderTarget(w, h)
      gl.setSize(w, h, false)
      gl.setRenderTarget(rt)
      const cam = new T.PerspectiveCamera(44, w / h, 0.1, 10000)
      const context = { chart: { terminal: plan } }
      const key = 'Machined / clevis'
      const cold = foundryPaint()
      const missing = machineShop(context, cold, root)
      let shop, paint, other
      try {
        await missing.ready
        check(!root.getObjectByName(key) && calls.castings === 3, 'malformed bearing')
        missing.dispose()
        cold.dispose()
        fail = false
        paint = foundryPaint()
        paint.shared.keyDir.value.copy(sun.position).normalize()
        paint.shared.millSun.value = 0.51
        paint.shared.millLoad.value = 1
        other = recoveryCoat(paint.shared)
        const aborted = machineShop(context, paint, root)
        aborted.dispose()
        shop = machineShop(context, paint, root)
        await shop.ready
        const part = root.getObjectByName(key)
        check(
          part && part.material.name === 'A-01 / split bearing',
          'missing casting ' + JSON.stringify([calls, root.children.map((c) => c.name), part?.material.name]),
        )
        check((await part.material.userData.ready).every(Boolean), 'missing alloy')
        check((await paint.mat.userData.ready).every(Boolean), 'missing port finish')
        let stock
        const program = part.material.onBeforeCompile
        part.material.onBeforeCompile = (s, renderer) => {
          program(s, renderer)
          stock = s.uniforms
        }
        const camera = new T.Vector3()
        const bays = { camera, visible: () => true }
        const show = (x, y, z) => {
          camera.set(x, y, z)
          shop.update(bays, 1, 3)
          cam.position.copy(camera)
          cam.lookAt(787, 517, -1500)
          for (const child of root.children) if (child !== part) child.visible = false
        }
        show(14000, 6000, 10000)
        check(calls.footing === 0, 'premature download')
        show(635, 549, -1580)
        const near = part.count
        const shot = () => {
          gl.render(scene, cam)
          const data = new Uint8Array(w * h * 4)
          gl.readRenderTargetPixels(rt, 0, 0, w, h, data)
          check(!gl.getContext().getError(), 'pin shader')
          return data
        }
        const diff = (a, b) => {
          let n = 0
          for (let i = 0; i < a.length; i += 4)
            if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 4) n++
          return n
        }
        const fallback = shot()
        check(stock.swLit.value === 0, 'premature light')
        release()
        check(await part.material.userData.lightwell, 'circuit recovery')
        const map = stock.swPool.value
        const lightUV = part.geometry.getAttribute('lightUV')
        check(
          map.image.width === 2048 && lightUV.count === part.geometry.getAttribute('position').count,
          'uv',
        )
        check(
          lightUV.array.every((v) => v > 0 && v < 65535),
          'unmapped vertices',
        )
        const live = shot()
        const pool = diff(fallback, live)
        stock.swLit.value = 0
        check(diff(fallback, shot()) === 0, 'fallback changed after texture arrival')
        stock.swLit.value = 1
        check(gl.info.render.calls === 1 && part.castShadow && part.receiveShadow, 'instancing')
        const repeat = diff(live, shot())
        const temper = stock.swTemper.value
        const alloy = stock.swAlloy.value
        const imprint = stock.swRegister.value
        check(temper.x === 1 && alloy.image.width === 1254, 'alloy decode')
        temper.x = 0
        const finish = diff(live, shot())
        temper.x = 1
        paint.shared.millLoad.value = 0
        const amber = diff(live, shot())
        paint.shared.millLoad.value = 1
        paint.shared.portRain.value.set(1, 0, 1, 0)
        const wet = diff(live, shot())
        paint.shared.portRain.value.set(0, 0, 0, 0)
        check(diff(live, shot()) === 0, 'surface drift')
        part.visible = false
        const lit = diff(live, shot())
        const walk = await part.material.userData.footing
        check(walk && walk.material === part.material && calls.footing === 2, 'retry inspection walk')
        check(walk.geometry.getAttribute('lightUV').itemSize === 4, 'lighting channels')
        show(780.9, 453.75, -1534.79)
        cam.lookAt(784.42, 451.54, -1526.3)
        const bare = shot()
        check(walk.count > 0 && walk.count <= 4, 'inspection walk cap')
        walk.visible = true
        const fittings = diff(bare, shot())
        check(gl.info.render.calls === 2 && fittings > 1000, 'walk draw ' + fittings)
        show(14000, 6000, 10000)
        check(!part.visible && !part.count && !walk.count, 'distant bearing')
        show(634, 550, -1578)
        check(part.visible && part.count === near, 'return to pier')
        const ctx = gl.getContext()
        const handles = gl.properties.get(part.material).currentProgram.program
        const samplers = [ctx.SAMPLER_2D, ctx.SAMPLER_3D, ctx.SAMPLER_CUBE, ctx.SAMPLER_2D_SHADOW]
        const units = Array.from({ length: ctx.getProgramParameter(handles, ctx.ACTIVE_UNIFORMS) }, (_, i) =>
          ctx.getActiveUniform(handles, i),
        )
          .filter((u) => samplers.includes(u.type))
          .reduce((acc, u) => acc + u.size, 0)
        let retired = 0,
          boards = 0
        walk.geometry.addEventListener('dispose', () => boards++)
        map.addEventListener('dispose', () => retired++)
        let steel = 0,
          stencil = 0,
          removed = 0
        alloy.addEventListener('dispose', () => steel++)
        imprint.addEventListener('dispose', () => stencil++)
        part.material.addEventListener('dispose', () => removed++)
        shop.dispose()
        shop = null
        check(!steel && alloy.image.width > 0 && !root.getObjectByName(key), 'shared alloy lifetime')
        other.dispose()
        other = null
        check(
          steel === 1 && stencil === 1 && removed === 1 && !alloy.image.width,
          'unreleased stamp or nickel',
        )
        check(retired === 1 && !map.image.width, 'circuit teardown')
        check(boards === 1 && !walk.parent, 'walk teardown')
        return { near, calls, repeat, finish, amber, wet, lit, units, pool, fittings }
      } finally {
        window.fetch = original
        shop?.dispose()
        paint?.dispose()
        other?.dispose()
        gl.setRenderTarget(null)
        rt.dispose()
        gl.dispose()
        gl.forceContextLoss()
      }
    }, plan)
    console.log('Bearing optics', results)
    assert(results.near > 0 && results.near <= 16 && results.repeat === 0)
    assert(results.lit > 20000 && results.finish > 4000 && results.amber > 80 && results.wet > 600)
    assert(results.calls.pinlight === 3 && results.pool > 18000)
    assert(results.units <= 16 && results.calls.castings === 4 && results.calls.annealed <= 4)
    assert.deepEqual(errors, [])
    assert.deepEqual(warnings, [])
    console.log('PASS bearing survey, access, inspection, material, lamps, culling and recovery')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
