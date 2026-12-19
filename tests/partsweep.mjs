import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three'
import { unpackCasting, linkage, positionParts, template } from '../web/partsweep.js'
import { hardware, contrast } from '../web/partguide.js'
import { mobileParts } from '../web/drivecard.js'

const catalog = JSON.parse(readFileSync(new URL('../internal/sim/catalog.json', import.meta.url)))
const part = (id, suffix) => readFileSync(new URL(`../web/media/drive/${id}${suffix}`, import.meta.url))
const meshCount = { 3: 5, 5: 5, 17: 5, 18: 4, 19: 5, 20: 4 }
let triangles = 0,
  vertices = 0,
  assemblies = 0,
  poses = 0,
  smallest = Infinity,
  minDot = 1,
  maxRoundoff = 0,
  swaps = 0
for (const id of mobileParts) {
  const buffer = Uint8Array.from(part(id, '.bin')).buffer
  const item = unpackCasting(buffer, id)
  assert.equal(item.parts.length, meshCount[id])
  assert.equal(item.parts.length, hardware[id].length)
  for (const end of ['-open.webp', '-whole.webp']) {
    const b = part(id, end)
    assert.equal(b.toString('ascii', 8, 12), 'WEBP')
    assert.equal(b.readUInt32LE(4) + 8, b.length)
    assert.equal(b.toString('ascii', 12, 16), 'VP8X')
    assert.ok(b[20] & 16)
    assert.deepEqual([b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1], [1280, 896])
  }
  assert.throws(() => unpackCasting(buffer, 0), /损坏/)
  const damaged = buffer.slice()
  new Uint8Array(damaged)[damaged.byteLength - 31] ^= 16
  assert.throws(() => unpackCasting(damaged, id), /损坏/)
  const links = linkage(item.parts)
  for (const group of item.parts) {
    assemblies++
    const geometry = template(group)
    const attr = geometry.getAttribute('position')
    const normals = geometry.getAttribute('normal')
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3(),
      n = new T.Vector3()
    assert.ok(geometry.boundingSphere.radius < 3)
    vertices += attr.count
    for (let j = 0; j < group.indices; j += 3) {
      triangles++
      a.fromBufferAttribute(attr, group.faces[j])
      b.fromBufferAttribute(attr, group.faces[j + 1]).sub(a)
      c.fromBufferAttribute(attr, group.faces[j + 2]).sub(a)
      n.crossVectors(b, c)
      smallest = Math.min(smallest, n.length())
      n.normalize()
      for (let i = 0; i < 3; i++) {
        a.fromBufferAttribute(normals, group.faces[j + i])
        assert.ok(Math.abs(a.length() - 1) < 0.009)
        minDot = Math.min(minDot, n.dot(a))
      }
    }
    geometry.dispose()
  }
  for (let i = 0; i <= 600; i++) {
    const apart = i < 450 ? 0 : Math.pow(Math.sin((Math.PI * (i - 450)) / 150), 2)
    positionParts(links, (i * 31) / 600, apart)
    for (const link of links.values()) {
      const { q, pivot, offset, b } = link
      poses++
      const travel = b.parent || b.role === 'pitch' ? Math.max(0, (apart - 0.25) / 0.75) : apart
      const expected = pivot
        .clone()
        .addScaledVector(link.delta, travel)
        .addScaledVector(link.travel, 0.5 + 0.5 * Math.cos(((i * 31) / 600) * 3.1))
      maxRoundoff = Math.max(
        maxRoundoff,
        Math.abs(q.length() - 1),
        expected.distanceTo(pivot.clone().applyQuaternion(q).add(offset)),
      )
      if (link.parent && !apart) {
        const moved = link.axis.clone().applyQuaternion(q)
        assert.ok(moved.distanceTo(link.axis.clone().applyQuaternion(link.parent.q)) < 1e-12)
      }
    }
  }
  for (let i = 0; i < catalog.hulls.length; i++) {
    const s = { catalog, brief: { career: { ranks: Array(14).fill(2) } }, self: { fit: 1, level: 3 } }
    const width = catalog.hulls[i].sockets
    for (let k = 0; k < width; k++) {
      for (const where of [-1, ...Array.from({ length: width }, (_, j) => j)]) {
        const slots = Array(6).fill(0)
        slots[k] = 2
        if (where !== -1) slots[where] = id
        const copy = [...slots]
        const q = contrast(s, { hull: i, slot: k, core: 2, slots }, id)
        assert.deepEqual(copy, slots)
        assert.equal(q.at, where === -1 ? k : where)
        assert.equal(q.after.draw - q.before.draw, catalog.modules[id].power)
        assert.equal(
          q.after.draw,
          catalog.modules[id].power + (where !== -1 && where !== k ? catalog.modules[2].power : 0),
        )
        swaps++
      }
    }
  }
}
console.log({ assemblies, vertices, triangles, poses, minDot, smallest, maxRoundoff, swaps })
assert.equal(assemblies, 28)
assert.ok(minDot > 0.84 && smallest > 1e-8 && maxRoundoff < 1e-12)
console.log('PASS component packets, mask images, winding, gimbals, poses and single-socket comparisons')
