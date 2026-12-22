import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { faunaMesh } from '../web/naturalist.js'
import { windray } from '../web/windray.js'
const raw = await readFile(new URL('../web/media/descent/windray.bin', import.meta.url))
const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
const data = new DataView(bytes)
const start = 20 + data.getUint32(16, true)
const decode = (b) => faunaMesh(b, 'windray')
assert.throws(() => decode(bytes.slice(0, -1)))
assert.throws(() => decode(bytes.slice(1)))
assert.throws(() => faunaMesh(bytes, 'other'))
for (const offset of [start + 12, start + 16, bytes.byteLength - 2]) {
  const copy = bytes.slice()
  const view = new DataView(copy)
  if (offset === start + 16) view.setUint8(offset, view.getUint8(offset) ^ 255)
  else view.setUint16(offset, 65535, true)
  assert.throws(() => decode(copy))
}
const model = decode(bytes)
const { geometry: g, joints, levels } = model
const size = g.boundingBox.getSize(new T.Vector3())
assert(Math.abs(size.x - 23) < 0.0001 && size.z > 18.5 && size.z < 19.6)
assert.equal(joints.length, 85)
const n = g.attributes.position.count
function topology(level) {
  const pos = level.attributes.position
  const tri = level.index.array
  const adj = new Map(),
    parent = Array.from({ length: n }, (_, i) => i)
  const volume = new Float64Array(n)
  const root = (i) => {
    while (i !== parent[i]) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const group = (a, b) => {
    parent[root(b)] = root(a)
  }
  const v = new T.Vector3(),
    w = new T.Vector3(),
    p = new T.Vector3()
  let min = 1,
    flat = 0
  for (let j = 0; j < tri.length; j += 3) {
    for (let k = 0; k < 3; k++) {
      const a = tri[j + k],
        b = tri[j + ((k + 1) % 3)]
      const key = n * a + b
      assert(a !== b && !adj.has(key))
      adj.set(key, n * b + a)
      group(a, b)
    }
    v.fromBufferAttribute(pos, tri[j])
    w.fromBufferAttribute(pos, tri[j + 1])
    p.fromBufferAttribute(pos, tri[j + 2])
    const cross = w.sub(v).cross(p.sub(v))
    volume[tri[j]] += v.dot(cross) / 6
    const area = cross.length()
    min = Math.min(min, area)
    if (!area) flat++
  }
  const pieces = new Map()
  for (const [k, b] of adj) {
    assert(adj.has(b), 'unpaired edge ' + k)
    pieces.set(root(Math.floor(k / n)), 0)
  }
  for (let j = 0; j < n; j++) if (volume[j]) pieces.set(root(j), pieces.get(root(j)) + volume[j])
  const enclosed = [...pieces.values()]
  assert.equal(flat, 0)
  assert(enclosed.every((v) => v > 0))
  console.log({
    faces: tri.length / 3,
    used: adj.size / 2 - tri.length / 3 + pieces.size * 2,
    shells: pieces.size,
    negative: enclosed.filter((v) => v <= 0).length,
    flat,
    min,
    volume: enclosed.reduce((a, b) => a + b, 0),
  })
}
for (const level of levels) {
  assert.equal(level.attributes.position, g.attributes.position)
  assert.equal(level.attributes.normal, g.attributes.normal)
  assert.equal(level.attributes.skinWeight, g.attributes.skinWeight)
  assert.equal(level.attributes.skinIndex, g.attributes.skinIndex)
  topology(level)
}

const ray = windray(model, null, false)
const { rig, detail } = ray
const { position } = g.attributes
let left = 0,
  right = 0
for (let i = 1; i < n; i++) {
  if (position.getX(i) < position.getX(left)) left = i
  if (position.getX(i) > position.getX(right)) right = i
}
const point = (i, p) => rig.applyBoneTransform(i, p.fromBufferAttribute(position, i))
const v = new T.Vector3(),
  p = new T.Vector3()
let radius = 0,
  cylinder = 0,
  low = 0,
  high = 0,
  span = 0,
  stagger = 0
for (const bank of [0, -0.62, 0.62])
  for (let s = 0; s < 92; s++) {
    ray.pose(s * 0.197, { id: 29, speed: s < 55 ? 28 : 40, bank })
    rig.updateMatrixWorld(true)
    for (let i = 0; i < n; i++) {
      point(i, v)
      radius = Math.max(radius, v.lengthSq())
      cylinder = Math.max(cylinder, v.x * v.x + v.z * v.z)
    }
    point(left, v)
    point(right, p)
    low = Math.min(low, v.y, p.y)
    high = Math.max(high, v.y, p.y)
    span = Math.max(span, p.x - v.x)
    stagger = Math.max(stagger, Math.abs(p.y - v.y))
  }
console.log({ n, low, high, span, stagger, cylinder: Math.sqrt(cylinder), radius: Math.sqrt(radius) })
assert(low < -4 && high > 7 && span > 22 && stagger > 4 && radius < 13 * 13)
const state = { id: 29, speed: 28 }
let previous = new T.Vector3(),
  speed = 0
for (let i = 0; i < 1801; i++) {
  ray.pose(i / 60, state)
  rig.updateMatrixWorld(true)
  point(left, p)
  if (i) speed = Math.max(speed, p.distanceTo(previous) * 60)
  previous.copy(p)
}
let jumps = 0
for (const [distance, level] of [
  [600, 2],
  [480, 2],
  [465, 1],
  [154, 1],
  [145, 0],
  [165, 0],
  [183, 1],
  [501, 1],
  [585, 2],
  [60, 0],
  [800, 2],
]) {
  const old = rig.geometry
  assert.equal(detail(distance), level)
  assert.equal(rig.geometry, levels[level])
  if (old !== rig.geometry) jumps++
  rig.updateMatrixWorld(true)
  assert(point(left, v).distanceTo(p) < 1e-8)
}
assert(speed > 8 && speed < 16)
assert.equal(jumps, 7)
console.log({ speed, jumps })
ray.dispose()
levels.forEach((g) => g.dispose())
