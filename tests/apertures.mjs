// Check the rendered geometry as well as the server's support planes.
// A clear service orbit alone cannot detect a new plate across a door.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { linkage, positionParts, template, unpackCasting, castingBounds } from '../web/partsweep.js'

const metal = new T.MeshBasicMaterial({ side: T.DoubleSide })
let anchors = 0,
  carriages = 0,
  traces = 0
const blocked = []
let triangles = 0
for (let id = 5332; id <= 5345; id++) {
  const bytes = readFileSync(`web/art/mill/${id}.bin`)
  const { parts } = unpackCasting(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    10000 + id,
  )
  const { ports, emitters } = parts[0]
  anchors += ports.length
  const bearings = linkage(parts)
  const bodies = parts.map((part) => {
    const node = new T.Mesh(template(part), metal)
    node.name = part.role
    triangles += part.indices / 3
    return node
  })
  const { center, radius } = castingBounds(bodies.map((node) => node.geometry))
  const fixtures = bodies.filter((b) => b.name.startsWith('接驳廊 '))
  assert.equal(fixtures.length, ports.length)
  const moving = bodies.filter((b) => {
    const { b: part } = bearings.get(b.name)
    return part.spin || part.strokePeriod
  })
  const cycles = new Set([0, 7.75, 26.05, 55])
  for (const { role, strokePeriod: period, travel } of parts) {
    if (!period) continue
    const range = new T.Vector3(...travel)
    assert(range.length() > 0.28)
    for (const [phase, expected] of [
      [0, 1],
      [0.25, 0.5],
      [0.5, 0],
      [0.75, 0.5],
      [1, 1],
    ]) {
      positionParts(bearings, phase * period, 0)
      cycles.add(period * phase)
      assert(bearings.get(role).offset.distanceTo(range.clone().multiplyScalar(expected)) < 1e-6)
    }
    carriages++
  }
  for (const time of cycles) {
    positionParts(bearings, time, 0)
    for (const b of bodies) {
      const joint = bearings.get(b.name)
      b.position.copy(joint.offset)
      b.quaternion.copy(joint.q)
      b.updateMatrixWorld()
    }
    for (const b of moving) {
      // Animated machinery may move in its slide but never outside the
      // sphere that the steering and framing code use for this building.
      const attr = b.geometry.attributes.position
      const v = new T.Vector3()
      let worst = 0
      for (let j = 0; j < attr.count; j++)
        worst = Math.max(
          worst,
          v.fromBufferAttribute(attr, j).applyMatrix4(b.matrixWorld).distanceTo(center),
        )
      assert(worst <= radius + 0.001, `${id} ${b.name} outside frame by ${worst - radius}`)
    }
    for (const [n, [x, y, z, angle, width]] of ports.entries()) {
      const aperture = fixtures[n]
      assert(aperture.position.length() === 0 && aperture.quaternion.w === 1)
      const axis = new T.Vector3(Math.cos(angle), Math.sin(angle), 0)
      const across = new T.Vector3(-axis.y, axis.x, 0)
      const lamp = new T.Vector3(...emitters[n])
      assert(aperture.geometry.boundingBox.containsPoint(lamp))
      const origin = new T.Vector3(x, y, z)
      const prefix = `${id} / ${n + 1} / ${time}`
      for (const [l, h] of [
        [0, 0],
        [-0.076, -0.021],
        [-0.076, 0.021],
        [0.076, -0.021],
        [0.076, 0.021],
        [null, null],
      ]) {
        // Start inside the tapered fairway. At the beam head ignore only
        // the short travel through the lamp's own luminous surface.
        const start =
          l === null
            ? lamp.clone().addScaledVector(axis, 0.017 * width)
            : origin
                .clone()
                .addScaledVector(across, l * width)
                .addScaledVector(axis, -0.088 * width)
        if (h !== null) start.z += h * width
        const ray = new T.Raycaster(start, axis, 0, radius * 3)
        const [hit] = ray.intersectObjects(time === 0 ? bodies : moving, false)
        if (hit) blocked.push([prefix, l, h, hit.object.name, hit.distance])
        traces++
      }
    }
  }
  bodies.forEach((b) => b.geometry.dispose())
}
assert.equal(anchors, 64)
assert.equal(carriages, 4)
assert.deepEqual(blocked, [])
console.log(
  'PASS 14 station frames',
  anchors,
  'mounted mouths',
  carriages,
  'moving cranes',
  traces,
  'clear rays',
  triangles,
  'triangles',
)
