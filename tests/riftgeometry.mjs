import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import * as T from 'three'
import { readArray } from '../web/tidewatch.js'
import { dischargePaths } from '../web/chargepaths.js'
import { resonance, fracture } from '../web/fracture.js'
import { ingest, pulses } from '../web/plasma.js'
import { novaRadius } from '../web/surge.js'
import { nearbyRaid, waveSound } from '../web/riftwatch.js'
import { warning } from '../web/anomalies.js'
import { optics } from '../web/optics.js'

const raw = fs.readFileSync(new URL('../web/media/tidewatch.bin', import.meta.url))
const data = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
assert.throws(() => readArray(data.slice(0, 10)))
assert.throws(() => readArray(data.slice(0, -16)))
const groups = readArray(data)
assert.equal(groups.length, 8)
const spare = new T.Vector3()
let triangles = 0,
  links = 0,
  near = Infinity,
  far = 0
for (const { surface, coats, matrices, copies, n } of groups) {
  links += copies
  triangles += (copies * n) / 3
  assert.equal(coats.length, 4 * n)
  const m = new T.Matrix4()
  for (let j = 0; j < n; j++) {
    const normal = spare.fromArray(surface, j * 6 + 3)
    assert(Math.abs(normal.length() - 1) < 1e-6)
  }
  for (let i = 0; i < copies; i++) {
    m.fromArray(matrices, i * 16)
    const scale = spare.setFromMatrixScale(m)
    assert(m.determinant() > 0 && Math.abs(scale.x - scale.y) < 2e-6 && Math.abs(scale.x - scale.z) < 2e-6)
    for (let j = 0; j < n; j++) {
      const radius =
        spare
          .fromArray(surface, j * 6)
          .applyMatrix4(m)
          .length() * 2940
      near = Math.min(near, radius)
      far = Math.max(far, radius)
    }
  }
}
assert.equal(links, 775)
assert.equal(triangles, 321464)
assert(near > 1400 && far < 4600)
const paths = dischargePaths(groups)
assert.deepEqual([paths.filaments.length, paths.bells.length, paths.tips.length], [5, 14, 17])
const ends = new Set()
for (const arc of paths.filaments) {
  const d = arc.start.distanceTo(arc.end)
  assert(d > 0.05 && d < 0.5)
  assert(Math.abs(arc.normal.length() - 1) < 1e-6)
  ends.add(arc.start)
  ends.add(arc.end)
}
assert.equal(ends.size, 10)
const r = { id: 'main', pulse: 0, next: 15, wave: 0 }
assert.equal(resonance('bin', r).state, 'signal')
assert.equal(resonance('main', r).state, 'opening')
assert.equal(resonance('main', { ...r, wave: 1 }).state, 'pause')
assert.equal(resonance('main', { ...r, next: 0, wave: 1 }).state, 'wave')
const flare = warning()
for (let i = 0; i < 3; i++) {
  flare.userData.update(null, {}, 0, false, true)
  assert.equal(flare.visible, i < 2)
  if (flare.visible) {
    assert(flare.position.y < -1300)
    assert.equal(flare.children.filter((e) => e.visible).length, 1)
  }
}
const full = { ...r, wave: 3, next: 0, x: 2, y: -7, z: 10, radius: 5.9 }
for (let pulse = 21; pulse > 0; pulse--) {
  for (const dz of [2, -3, 0, 4, -6, 7]) {
    const state = { ...full, pulse }
    assert.equal(resonance('main', state).state, 'pulse')
    flare.userData.update(state, { z: full.z + dz }, 3, false)
    const [shell, section] = flare.children
    assert.deepEqual(flare.position.toArray(), [full.x, full.z, -full.y])
    assert(shell.visible && shell.frustumCulled && section.frustumCulled)
    assert.equal(flare.scale.x, full.radius)
    assert.equal(section.visible, Math.abs(dz) < full.radius)
    assert.equal(shell.material.uniforms.life.value, pulse / 21)
    if (section.visible) assert(Math.abs(Math.hypot(section.scale.x * full.radius, dz) - full.radius) < 1e-9)
  }
}
flare.userData.update(full, {}, 0, true)
assert(!flare.visible)
// Two viewers and an early release share geometry data only. Unloading
// one never drops another viewer's GPU mesh or resurrects an old field.
const original = globalThis.fetch
let downloads = 0
try {
  globalThis.fetch = async (url) => {
    assert(url.href.endsWith('/media/tidewatch.bin'))
    downloads++
    return new Response(data)
  }
  const first = fracture(),
    second = fracture(),
    gone = fracture()
  const linked = []
  for (const o of [first, second, gone])
    o.userData.onLinked = (obj) => {
      assert.equal(obj.children.filter((q) => q.isInstancedMesh).length, 8)
      linked.push(obj)
    }
  gone.userData.release()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(downloads, 1)
  assert.equal(linked.length, 2)
  assert.equal(linked[0], first)
  assert.equal(linked[1], second)
  assert.equal(gone.children.length, 0)
  const sheets = first.children.filter((o) => o.geometry?.isRingGeometry || o.geometry?.type === 'RingGeometry')
  assert.equal(sheets.length, 2)
  assert.equal(sheets[0].geometry, sheets[1].geometry)
  const ring = sheets[0].geometry
  let releases = 0
  ring.addEventListener('dispose', () => releases++)
  for (const sheet of sheets) {
    const v = ring.attributes.position
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i),
        y = v.getY(i),
        r = Math.hypot(x, y),
        a = Math.atan2(y, x)
      const slope = sheet.material.uniforms.bend.value
      const h =
        slope * (0.058 * Math.sin(a * 2 + 0.6 + r * 3.7) + 0.19 * (r - 0.71) ** 2 - 0.027) +
        0.049 * Math.sin(a * 3)
      assert(Math.hypot(r, h) < ring.boundingSphere.radius)
    }
  }
  const input = {
    id: 'main',
    raid: { ...full, pulse: 18 },
    saver: false,
    quiet: false,
    cam: { position: new T.Vector3(0, 0, 3) },
    ship: new T.Group(),
    key: new T.DirectionalLight(),
    t: 2.33,
    cover: 0,
  }
  const plates = (group) => group.children.filter((c) => c.isInstancedMesh && c.visible)
  assert.equal(first.userData.frame(input), 'pulse-3')
  assert.equal(plates(first).length, 8)
  assert.equal(plates(first)[0].material.uniforms.clock.value, 2.33)
  first.userData.frame({ ...input, quiet: true })
  assert.equal(plates(first)[0].material.uniforms.clock.value, 0)
  first.userData.frame({ ...input, saver: true })
  assert.equal(plates(first).length, 7)
  first.userData.release()
  assert.equal(releases, 1)
  assert(!first.children.length)
  input.cam.position.z = 80
  assert.equal(second.userData.frame({ ...input, id: 'other' }), 'signal-0')
  assert.equal(plates(second).length, 5)
  second.userData.release()
  assert(!second.children.length)
} finally {
  globalThis.fetch = original
}
console.log(
  'PASS linked array',
  JSON.stringify({
    links,
    triangles,
    near,
    far,
    bytes: data.byteLength,
    digest: createHash('sha256').update(raw).digest('hex'),
    sections: 126,
  }),
)

// A bystander stays in the regular cockpit. A fresh warning, a skipped
// sample across 1.6 s and a real nova each have their own cue.
const me = { x: full.x, y: full.y, z: full.z, action: 'idle' }
const sample = (frame, pulse, nova = false) => ({
  frame,
  rift: { ...full, pulse },
  entities: [{ id: full.id, kind: 'breach', ...me }],
  effects: nova ? [{ seq: 42, effect: 'nova', x: 2, y: -7, source: 'main' }] : [],
})
const a = sample(1, 0),
  b = sample(2, 21),
  c = sample(13, 10),
  d = sample(17, 6),
  e = sample(23, 0, true)
assert(nearbyRaid(b, me))
for (const bystander of [
  { ...me, docked: true },
  { ...me, action: 'cross' },
  { ...me, z: 41 },
]) {
  assert(!nearbyRaid(b, bystander))
  assert(!waveSound(a, b, bystander))
}
assert(!waveSound(null, b, me))
assert(!waveSound(b, b, me))
assert.equal(waveSound(a, b, me), 'breachWarn')
assert(!waveSound(b, c, me))
assert.equal(waveSound(c, d, me), 'breachClose')
assert.equal(waveSound(d, e, me), 'breachPeal')
assert(!waveSound(c, sample(24, 0), me))
assert(!waveSound(c, d, { ...me, z: 16 }))
const received = { scene: d }
ingest(received, e, false)
ingest(received, e, false)
assert.equal(received.impacts.length, 1)
assert.equal(received.impacts[0].radius, full.radius)
assert.equal(received.impacts[0].z, full.z)
for (let j = 0; j <= 90; j++) {
  const v = novaRadius(j / 100, false)
  assert(v > 0 && v <= 1)
  assert.equal(novaRadius(j / 100, true), 1)
}
assert.equal(novaRadius(0.63, false), 1)
console.log('PASS spatial warning cues, bystander, skipped snapshots, exact event radius and replay suppression')

// A late parallel compilation must never move a live alert out of view,
// render it early or leave another camera on the optics framebuffer.
{
  const view = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const prior = {}
  let target = prior,
    submissions = 0,
    enabled = false,
    release
  const done = new Promise((resolve) => {
    release = resolve
  })
  const properties = new Map()
  let reads = 0,
    stale = 0
  const ready = { program: {}, isReady: () => true, getUniforms: () => reads++ }
  const deleted = { program: {}, isReady: () => true, getUniforms: () => stale++ }
  const replacement = { program: {}, isReady: () => true, getUniforms: () => stale++ }
  const lens = optics({
    properties,
    capabilities: { maxSamples: 4 },
    domElement: { width: 1280, height: 720 },
    extensions: { has: (name) => name === 'KHR_parallel_shader_compile' && enabled },
    getRenderTarget: () => target,
    setRenderTarget: (x) => {
      target = x
    },
    compileAsync: (object, cam, scene) => {
      assert(target?.isWebGLRenderTarget)
      assert.equal(target.samples, 4)
      assert.equal(scene, view)
      assert.equal(cam, camera)
      assert.equal(object, alert)
      submissions++
      return done
    },
  })
  const prepare = (object) => lens.prepare(object, view, camera)
  const alert = warning(prepare)
  lens.resize(true)
  assert.equal(prepare(alert), undefined)
  assert.equal(target, prior)
  enabled = true
  const metal = alert.children[0].material
  properties.set(metal, { currentProgram: ready })
  properties.set(alert.children[1].material, { currentProgram: deleted })
  for (let j = 0; j < 4; j++) alert.userData.update(null, {}, 0, false, true)
  assert.equal(submissions, 1)
  assert.equal(target, prior)
  assert(!alert.visible)
  alert.userData.update({ ...full, pulse: 21 }, { z: full.z }, 0, false, true)
  assert(alert.visible && alert.children.every((o) => o.visible))
  const centre = alert.position.clone()
  assert.equal(reads, 0)
  properties.get(metal).currentProgram = replacement
  deleted.program = undefined
  release()
  await done
  assert.equal(reads, 1)
  assert.equal(stale, 0)
  assert(alert.visible && alert.position.equals(centre))
  alert.userData.update(null, {}, 0, false, true)
  assert(!alert.visible)
  lens.resize(false)
  console.log('PASS parallel scan, framebuffer handoff, live warning during compilation')
}

// A late return can activate both effects while their warmup is pending.
// The first visible frame must reflect server positions, with no spare mesh.
{
  const old = globalThis.matchMedia
  globalThis.matchMedia = () => ({ matches: false })
  try {
    const view = new T.Scene(),
      ship = new T.Group(),
      actors = new Map()
    const prepared = []
    let resume
    const done = new Promise((resolve) => {
      resume = resolve
    })
    const draw = pulses(view, (obj) => {
      prepared.push(obj)
      return done
    })
    const cockpit = { id: 'me', self: { sectorScan: 1 }, entities: [{ id: 'me' }], impacts: [] }
    draw(cockpit, actors, ship, 0)
    const [nova, shield] = prepared
    assert.equal(prepared.length, 2)
    assert(view.children.every((o) => !o.visible))
    cockpit.self.sectorScan = 0
    cockpit.entities[0].barrier = true
    cockpit.impacts.push({ effect: 'nova', start: 0, radius: 5.9, x: 5, y: 4, z: -6 })
    ship.position.set(3, 4, 5)
    for (const now of [0.1, 0.2]) {
      draw(cockpit, actors, ship, now)
      assert(nova.visible && nova.frustumCulled && nova.position.equals(new T.Vector3(5, -6, -4)))
      assert(shield.visible && shield.position.equals(ship.position))
      assert.equal(view.children.length, 2)
      resume()
      await done
    }
    cockpit.entities[0].barrier = false
    draw(cockpit, actors, ship, 1)
    assert(view.children.every((o) => !o.visible))
  } finally {
    if (old) globalThis.matchMedia = old
    else delete globalThis.matchMedia
  }
  console.log('PASS first shield and nova before, during and after compilation')
}
