// The physical pressure frame is still there from either side. Measure
// the solid angle removed at the eye, using the shipping meshes.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { decode } from '../web/keel.js'
import { submesh } from '../web/rotors.js'
import { fitPressureShell, readStock, installTrim, seatStock } from '../web/inlay.js'

function asset(name) {
  const raw = readFileSync(new URL('../web/media/descent/' + name, import.meta.url))
  return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)
}
const hull = asset('sandpiper.bin')
const rig = JSON.parse(new TextDecoder().decode(asset('sandpiper.json')))
const { layers } = decode(hull, null)
const material = new T.MeshBasicMaterial({ side: T.DoubleSide })
const original = [],
  recessed = []
let count = 0
for (const part of rig.parts) {
  if (!part.steel || part.group !== 'pressureHull') continue
  const g = submesh(layers[0], ...part.steel, new T.Vector3(...rig.groups[part.group].pivot))
  original.push(new T.Mesh(g, material))
  const h = g.clone()
  fitPressureShell(h)
  const p = g.attributes.position,
    q = h.attributes.position
  const a = new T.Vector3(),
    b = new T.Vector3()
  for (let k = 0; k < p.count; k++) {
    a.fromBufferAttribute(p, k)
    b.fromBufferAttribute(q, k)
    if (a.equals(b)) continue
    if (a.y < 1) {
      assert(Math.abs(a.z + 2.878) < 0.028 && Math.abs(Math.abs(a.x) - 0.435) < 0.075)
      assert(b.y < a.y)
      continue
    }
    assert(Math.abs(a.z + 2.799) < 0.034 && a.y > 1.17 && a.y < 1.36)
    assert(Math.abs(a.x - b.x) < 1e-6)
    assert(Math.abs(b.fromBufferAttribute(h.attributes.normal, k).length() - 1) < 0.011)
    count++
  }
  recessed.push(new T.Mesh(h, material))
}
assert(count > 100)
const raw = asset('inlay.bin')
const detail = new T.Mesh(readStock(raw), material)
const { position, normal, lamp } = detail.geometry.attributes
assert(position.count === normal.count && lamp.count === position.count)
assert(detail.geometry.index.count > 30000 && detail.geometry.index.count < 400000)
assert(lamp.array.includes(255) && lamp.array.includes(0))
assert.throws(() => readStock(raw.slice(0, -16)))
assert.throws(() => readStock(new ArrayBuffer(8)))

const ray = new T.Raycaster()
const eye = new T.Vector3(-0.435, 1.125, -2.57)
function obscured(parts) {
  let blocked = 0
  for (let i = 0; i <= 150; i++) {
    const angle = 0.16 + 0.005 * i
    ray.set(eye, new T.Vector3(0, Math.sin(angle), -Math.cos(angle)))
    ray.far = 0.56
    if (ray.intersectObjects(parts, false).length) blocked++
  }
  return blocked
}
const before = obscured(original),
  after = obscured([...recessed, detail])
assert(after > 0 && after < 0.7 * before, [before, after].join('/'))
// Centre and inset corners of the pilot's seven screens remain visible.
function testDisplay(x, y, z, w, h, tilt) {
  for (const u of [0, -0.39, 0.39])
    for (const v of [0, -0.35, 0.35]) {
      const p = new T.Vector3(x + u * w, y + v * h * Math.cos(tilt), z + v * h * Math.sin(tilt))
      ray.set(eye, p.clone().sub(eye).normalize())
      ray.far = p.distanceTo(eye)
      assert.equal(ray.intersectObjects([...recessed, detail], false).length, 0, [x, y, z, u, v].join(','))
    }
}
testDisplay(-0.435, 0.822, -2.989, 0.291, 0.165, -0.22)
for (const s of [-1, 1]) {
  testDisplay(-0.435 + s * 0.243, 0.818, -3.002, 0.13, 0.145, -0.22)
  for (const offset of [0.125, 0.212]) testDisplay(-0.435 + s * offset, 0.627, -2.981, 0.079, 0.075, -0.095)
}
let finish
const fetch = globalThis.fetch
try {
  globalThis.fetch = () =>
    new Promise((resolve) => {
      finish = resolve
    })
  const a = new T.Group(),
    b = new T.Group()
  const lost = installTrim(a)
  lost.close()
  const kept = installTrim(b)
  finish(new Response(raw))
  await seatStock()
  assert.equal(a.children.length, 0)
  assert.equal(b.children.length, 1)
  kept.close()
} finally {
  globalThis.fetch = fetch
}
console.log(
  'PASS pilot eye, windscreen bow, trim visibility and disposal',
  count,
  before,
  after,
  detail.geometry.index.count / 3,
)
