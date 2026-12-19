// Test the actual faceted shell, including the long diagonals between
// its vertices. Checking the analytical surface alone can miss a fin.
import assert from 'node:assert/strict'
import * as T from 'three'
import { hullAxes } from '../web/hullaxes.js'
import { shieldSkin, intercept } from '../web/shieldskin.js'
import { contactDelay, passBy } from '../web/salvolight.js'
const v = new T.Vector3(),
  b = new T.Vector3(),
  c = new T.Vector3(),
  n = new T.Vector3()
let nearest = 1,
  compared = 0,
  points = 0
for (const [id, raw] of hullAxes.entries()) {
  const skin = shieldSkin(id),
    { geometry: g } = skin
  assert.equal(shieldSkin(id), skin)
  const { position: p, normal: ns } = g.attributes
  const xyz = Float64Array.from(raw, (u) => u * 1e-8)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    n.fromBufferAttribute(ns, i)
    assert(Math.abs(n.lengthSq() - 1) < 2e-6 && v.dot(n) > 0)
    assert(Math.abs(skin.profile(v.x, v.y, v.z) - 1) < 1e-6)
  }
  for (let j = 0; j < g.index.count; j += 3) {
    v.fromBufferAttribute(p, g.index.getX(j))
    b.fromBufferAttribute(p, g.index.getX(j + 1))
    c.fromBufferAttribute(p, g.index.getX(j + 2))
    n.subVectors(b, v).cross(c.sub(v)).normalize()
    const depth = n.dot(v)
    assert(depth > 0.02)
    let peak = -1
    for (let k = 0; k < xyz.length; k += 3) {
      peak = Math.max(peak, n.x * xyz[k] + n.y * xyz[k + 1] + n.z * xyz[k + 2])
    }
    compared += xyz.length / 3
    nearest = Math.min(nearest, depth - peak)
    assert(depth > peak, 'shield clipped ' + id + ' face ' + j / 3)
  }
  points += xyz.length / 3
}
assert.equal(contactDelay('tide'), 0)
assert(contactDelay('shard') < contactDelay('pulse'))
assert(contactDelay('prism') < contactDelay('shard'))
const local = new T.Vector3(),
  world = new T.Vector3(),
  body = new T.Object3D()
const sample = shieldSkin(0)
assert(sample.profile(1, 0, 0) > 2 * sample.profile(0, 1, 0))
assert(sample.profile(0, 0, 1) > sample.profile(0, 1, 0))
assert.notEqual(sample.profile(0, 1, 0), sample.profile(0, -1, 0))
const event = {}
const outward = new T.Vector3(3, -1, 1).normalize()
body.position.set(107, 0.46, 163)
body.rotation.set(0.81, -0.65, 1.4, 'YZX')
intercept(sample, body, 0.16, outward, local, world, event)
assert(world.clone().sub(body.position).normalize().distanceTo(outward) < 1e-9)
const fixed = local.clone()
for (let i = 0; i < 97; i++) {
  body.position.set(0.34 * i, 10 - i * 0.68, 17)
  body.rotation.set(0.11 * i, -0.56 * i, 0.03 * i, 'YZX')
  intercept(sample, body, 0.16, new T.Vector3(1, i, -0.25), local, world, event)
  assert(local.equals(fixed))
  assert(
    fixed
      .clone()
      .applyQuaternion(body.quaternion)
      .multiplyScalar(0.16)
      .add(body.position)
      .distanceTo(world) < 1e-9,
  )
}
intercept(sample, body, 0.16, outward, local, world, null, 0.002)
assert(Math.abs(body.position.distanceTo(world) - 0.002) < 1e-9)
intercept(shieldSkin(-1), body, 0.4, new T.Vector3(), local, world)
assert(Math.abs(body.position.distanceTo(world) - 0.2) < 1e-9)
const from = new T.Vector3(),
  centre = new T.Vector3(10, -4, 2),
  fly = new T.Vector3()
for (let i = 0; i < 2500; i++) {
  from
    .set(Math.cos(0.57 * i), Math.sin(0.56 * i), Math.cos(0.74 * i))
    .setLength(0.03 + i * 0.7)
    .add(centre)
  const radius = (1 + (i % 17)) * 0.006
  assert(passBy(from, centre, radius, i, fly))
  const segment = new T.Line3(from, fly)
  const fraction = segment.closestPointToPointParameter(centre, false)
  assert(fraction > 0 && fraction < 1 && segment.at(fraction, v).distanceTo(centre) > radius)
}
assert(!passBy(centre, centre, 0.1, 10, fly))
console.log('PASS strike frame and all hulls', { models: hullAxes.length, points, compared, nearest })
