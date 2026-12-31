import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import * as T from 'three'
import { createShip } from '../web/ship.js'
import { decode } from '../web/keel.js'
import { calibrate } from '../web/keelscale.js'
import { anchor, breaksPerHull, clearDamage, marksFor, writeSites } from '../web/bulkheads.js'
import { stations } from '../web/gunplan.js'
import { surfaceOf, pointOnHull, armourContact } from '../web/hardpoints.js'
const dir = new URL('../web/media/hulls/', import.meta.url)
const meshes = (await readdir(dir)).filter((f) => /^\d+(-far)?\.bin$/.test(f)).sort()
const metal = new T.MeshStandardMaterial({ side: T.DoubleSide })
const lights = new T.MeshBasicMaterial()
async function load(f) {
  const stock = f === '0'
  const root = stock ? createShip() : new T.Group()
  const data = await readFile(new URL(stock ? '../keel.bin' : f, dir))
  const { layers } = decode(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
    stock ? root.children[0].geometry.attributes.position.count : null,
  )
  root.add(new T.Mesh(layers[0], metal), new T.Mesh(layers[1], lights))
  for (const n of root.children) if (n.material.isMeshStandardMaterial) n.material.side = T.DoubleSide
  calibrate(root)
  return root
}
const missing = [],
  crowds = []
let seats = 0,
  measured = 0,
  maxGap = 0
const points4 = () => Array.from({ length: breaksPerHull }, () => new T.Vector4())
const holes = points4(),
  faces = points4()
const loss = { plate: 1, frame: 0.88, precise: true }
let count = 0,
  casts = 0,
  slow = 0,
  start = 0,
  total = 0,
  checks = 0
const points = new T.Vector3(),
  normal = new T.Vector3()
for (const name of ['0', ...meshes]) {
  const art = await load(name)
  const body = new T.Group()
  body.scale.setScalar(0.231)
  body.position.set(-12.7, 6.9, 3.03)
  body.rotation.set(0.23, 4.1, 1.24)
  body.add(art)
  body.updateMatrixWorld(true)
  const t = performance.now()
  const surface = surfaceOf(art)
  assert(surface, name)
  assert(surface.size.x > 0.7 && surface.size.x < 1.01, name + ' ' + surface.size.toArray())
  const pad = []
  for (let i = 0; i < 8; i++)
    for (const side of [1, -1]) {
      const p = surface.mount(i, side, stations[parseInt(name, 10)])
      if (!p) {
        missing.push([name, i, side])
        continue
      }
      assert(p.normal.y * side >= -1e-6)
      assert.equal(p, surface.mount(i, side))
      if (i === 0) {
        const origin = p.point.clone().addScaledVector(p.normal, 0.005)
        const down = p.normal.clone().negate()
        const plated = surface.intercept(origin, down)
        assert(plated)
        const fit = surface.bedding(p.point, 0.035)
        assert(Math.abs(fit(origin, down) - origin.distanceTo(plated.point)) < 1e-7, name)
      }
      if (pad.some((q) => p.point.distanceTo(q) < 0.031)) crowds.push([name, i, side])
      pad.push(p.point)
      count++
    }
  start += performance.now() - t
  const pieces = art.children.filter((o) => o.material.isMeshStandardMaterial)
  const totals = writeSites(surface, loss, [], holes, faces)
  assert.equal(totals.count, breaksPerHull)
  for (let i = 0; i < totals.count; i++) {
    const a = anchor(surface, i)
    assert.equal(a, anchor(surface, i))
    assert(a.point.distanceTo(holes[i]) < 1e-8 && holes[i].w > 0)
    assert(a.normal.distanceTo(faces[i]) < 1e-8 && Math.abs(a.normal.length() - 1) < 1e-6)
    // Independently walk the indexed triangles in world space. Use a
    // short ray to avoid hitting another rib between two disjoint plates.
    const pos = body.localToWorld(a.point.clone().multiplyScalar(10))
    const out = a.normal.clone().applyQuaternion(body.quaternion)
    const ray = new T.Raycaster(pos.clone().addScaledVector(out, 0.00005), out.clone().negate(), 0, 0.0001)
    const hits = ray.intersectObjects(pieces, false)
    const gap = Math.min(...hits.map((x) => x.point.distanceTo(pos)))
    assert(gap < 0.000001, name + ' plate ' + i + ' gap ' + gap)
    maxGap = Math.max(maxGap, gap)
    seats++
  }
  for (let i = 0; i < 9; i++) {
    const dir = new T.Vector3(Math.cos(i * 3.45), Math.sin(i * 0.456), Math.sin(i * 1.84)).normalize()
    const fx = { seq: 451 + i }
    const a = performance.now()
    assert(pointOnHull(fx, body, art, dir, 2.31, false, points, normal))
    const latency = performance.now() - a
    slow = Math.max(latency, slow)
    total += latency
    casts++
    assert(Math.abs(normal.length() - 1) < 1e-7 && normal.dot(dir) > -1e-6)
    const expected = body.worldToLocal(points.clone())
    assert(expected.length() < 10)
    if (i === 0 && !name.includes('far')) {
      const ray = new T.Raycaster(points.clone().addScaledVector(dir, 5), dir.clone().negate())
      const hit = ray.intersectObjects(
        art.children.filter((n) => n.material.isMeshStandardMaterial),
        false,
      )[0]
      assert(hit && hit.point.distanceTo(points) < 0.00001, name + ' incorrect hull intersection')
      checks++
    }
    body.rotation.y += 0.13
    body.position.x += 4.23
    body.updateMatrixWorld(true)
    assert(pointOnHull(fx, body, art, dir, 2.31, false, points, normal))
    assert(expected.distanceTo(body.worldToLocal(points.clone())) < 1e-8, 'drifting impact')
    if (!i) {
      const contact = armourContact(fx, surface)
      assert.equal(armourContact(fx, {}), null)
      Object.assign(fx, { victim: 'owner', parts: [0, 2, 5], start: 3, bloom: 0.07 })
      const sample = (id, d, t) => marksFor(body, surface, id, d, [fx], t)
      assert.equal(sample('other', loss, 3.4).length, 0)
      assert.equal(sample('owner', loss, 3.05).length, 0)
      const marks = sample('owner', loss, 3.11)
      assert.equal(marks.length, 1)
      assert.equal(marks[0].hit, contact)
      assert(marks[0].core)
      writeSites(surface, loss, marks, holes, faces)
      assert(contact.point.distanceTo(holes[0]) < 1e-9)
      assert(faces[0].w > 0)
      assert.equal(sample('owner', loss, 193).length, 1)
      assert.equal(sample('owner', { ...loss, frame: 0 }, 194).length, 0)
      assert.equal(sample('owner', loss, 195).length, 0)
      clearDamage(body)
      assert.equal(sample('owner', loss, 195).length, 0)
      // Re-arm with a distinct contact; clear again while the pulse is visible.
      const second = { ...fx, seq: fx.seq + 1, start: 196 }
      assert(pointOnHull(second, body, art, dir, 2.31, false, points, normal))
      assert.equal(marksFor(body, surface, 'owner', loss, [second], 196.11).length, 1)
      clearDamage(body)
      assert.equal(marksFor(body, surface, 'owner', loss, [second], 196.31).length, 0)
      measured++
    }
  }
}
console.log({
  models: meshes.length + 1,
  seats,
  measured,
  maxGap,
  mounts: count,
  casts,
  checks,
  msPerMesh: start / (meshes.length + 1),
  msPerHit: total / casts,
  peakMs: slow,
  missing: missing.length,
  crowded: crowds.length,
  examples: missing.slice(0, 8),
  crowds: crowds.slice(0, 8),
})
assert.equal(seats, breaksPerHull * (meshes.length + 1))
assert.equal(measured, meshes.length + 1)
assert.equal(missing.length, 0)
assert.equal(crowds.length, 0)
assert(meshes.length >= 398 && checks >= 200)
console.log('PASS solid contacts, opposite mounts, exact ray checks and body-relative attachment')
