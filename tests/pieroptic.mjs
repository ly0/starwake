import { stationDesignCount as yardCount } from '../web/harbours.js'
// Independent reference along the camera ray. Project every triangle to
// the plane normal to that ray, solve signed barycentrics at (0,0) and
// take the first front-facing surface across both opaque mesh layers.
import * as T from 'three'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { structure, structureType } from '../web/dimensions.js'
import { createStation, createGate } from '../web/architecture.js'
import { objectScale, modelOffset } from '../web/proportions.js'
import { mountGate } from '../web/gateaxis.js'
import { stars, portList } from '../web/galaxy.js'
import { cameraFrame, fieldFrame } from '../web/vistalens.js'
import { acquire, measureDeck, steer } from '../web/macroview.js'
const V = (...args) => new T.Vector3(...args)
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const sample = new Map()
for (const { id, gates } of stars) {
  for (const i of [...portList(id), ...gates]) {
    const { key } = structureType(id, i, catalog)
    if (!sample.has(key)) sample.set(key, structure(id, i, catalog))
  }
  if (sample.size === yardCount + 3) break
}
assert.equal(sample.size, yardCount + 3)
function independent(group, cam, reticle) {
  const area = (a, b) => a.x * b.y - b.x * a.y
  const a = V(),
    b = V(),
    c = V(),
    p = V(0, reticle * Math.tan((cam.fov * Math.PI) / 360), -1)
      .normalize()
      .applyQuaternion(cam.quaternion)
  const basis = new T.Matrix4()
    .lookAt(cam.position, cam.position.clone().add(p), cam.up)
    .setPosition(cam.position)
    .invert()
  let near = Infinity
  group.traverseVisible((o) => {
    if (!o.geometry?.index || !o.isMesh || o.material.transparent) return
    const transform = new T.Matrix4().multiplyMatrices(basis, o.matrixWorld)
    const x = o.geometry.attributes.position,
      indices = o.geometry.index.array
    for (let i = 0; i < indices.length; i += 3) {
      a.fromBufferAttribute(x, indices[i]).applyMatrix4(transform)
      b.fromBufferAttribute(x, indices[i + 1]).applyMatrix4(transform)
      c.fromBufferAttribute(x, indices[i + 2]).applyMatrix4(transform)
      const u = area(b, c),
        v = area(c, a),
        w = area(a, b),
        s = u + v + w
      if (u < 0 || v < 0 || w < 0 || s <= 0) continue
      const distance = -(a.z * u + b.z * v + c.z * w) / s
      if (distance > cam.near) near = Math.min(distance, near)
    }
  })
  return Number.isFinite(near) ? cam.position.clone().addScaledVector(p, near) : null
}
let n = 0,
  count = 0,
  longest = 0,
  misses = 0
for (const site of sample.values()) {
  const cam = new T.PerspectiveCamera(51, 1, 0.003, 420)
  const group = new T.Group()
  group.add(site.gate ? createGate(site.style) : createStation(site.style))
  group.position.fromArray(modelOffset(site.e))
  if (site.axis) mountGate(group, site.axis)
  else group.rotation.set(0, site.yaw, 0)
  group.scale.setScalar(objectScale(site.e, site.style))
  const before = group.position.clone()
  for (const [w, h, pitch, yaw] of [
    [1920, 1080, 0, 0],
    [393, 852, 0, 0],
    [1280, 720, -0.51, 0.91],
  ]) {
    const state = { site, dolly: 1, pitch, yaw }
    const frame = fieldFrame(state, w, h)
    const ref = cameraFrame(cam, frame, state)
    const eye = cam.position.clone()
    const angle = cam.fov
    const pick = (state.inspect = acquire(cam, group, { auto: true }))
    assert.ok(pick, site.key + ' no aiming point ' + w)
    let origin
    for (const power of [1.5, 8, 64]) {
      pick.power = power
      const { field } = cameraFrame(cam, frame, state)
      const reading = measureDeck(cam, group, h)
      const direction = 1 - 2 * reading.at
      const exact = independent(group, cam, direction)
      assert.ok(exact && reading.point)
      longest = Math.max(longest, reading.point.distanceTo(exact))
      assert.ok(exact.distanceTo(reading.point) < 1e-8)
      assert.ok(Math.abs(reading.range - exact.distanceTo(eye)) < 1e-8)
      assert.ok(Math.abs(reading.beacon - exact.length()) < 1e-8)
      assert.deepEqual(cam.position, eye)
      assert.deepEqual(group.position, before)
      assert.deepEqual(field.origin, ref.field.origin)
      const projected = exact.clone().project(cam)
      assert.ok(Math.abs(projected.x) + Math.abs(projected.y - direction) < 1e-8)
      const tip = exact
        .clone()
        .addScaledVector(V(1, 0, 0).applyQuaternion(cam.quaternion), reading.width / 1000)
        .project(cam)
      assert.ok(Math.abs((tip.x - projected.x) * w * 0.5 - reading.pixels) < 1e-6)
      if (origin) assert.ok(origin.distanceTo(exact) < 1e-8)
      origin = exact
      n++
    }
    steer(pick, 0.06, -0.06)
    cameraFrame(cam, frame, state)
    const pan = measureDeck(cam, group, h)
    const exact = independent(group, cam, 1 - 2 * pan.at)
    assert.ok(exact ? pan.point?.distanceTo(exact) < 1e-8 : !pan.point)
    if (!exact) misses++
    state.inspect = null
    cameraFrame(cam, frame, state)
    assert.equal(cam.fov, angle)
    assert.deepEqual(cam.position, eye)
    count++
  }
}
// A clear luminous throat returns no distance, even if the sky is
// rendered through the disk. A solid rim in the next ray still does.
const cam = new T.PerspectiveCamera(60, 1, 0.01, 40)
cam.position.z = 5
cam.updateMatrixWorld()
const fixture = new T.Group()
fixture.add(new T.Mesh(new T.PlaneGeometry(50, 50), new T.MeshBasicMaterial({ transparent: true })))
assert.equal(acquire(cam, fixture, { x: 0, y: 0 }), null)
assert.equal(measureDeck(cam, fixture, 600).range, undefined)
console.log(
  'PASS ' +
    sample.size +
    ' sites, ' +
    count +
    ' views, ' +
    n +
    ' independent distances, ' +
    misses +
    ' pans to empty space, max discrepancy ' +
    longest * 1e6 +
    ' mm',
)
