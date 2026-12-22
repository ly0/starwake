import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { faunaMesh } from '../web/naturalist.js'
import { pennant } from '../web/pennant.js'
import { flightBlend } from '../web/flightbuffer.js'
import { marineTracks } from '../web/swimwake.js'
import { wakeGrid } from '../web/cushion.js'
const raw = await readFile(new URL('../web/media/descent/pennant.bin', import.meta.url))
const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
const data = new DataView(bytes)
const start = 20 + data.getUint32(16, true)
const decode = (b) => faunaMesh(b, 'pennant')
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
assert(size.x > 3.96 && size.y > 4.76 && Math.abs(size.z - 12) < 0.06)
assert.equal(joints.length, 45)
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

const fish = pennant(model, null, false)
const { rig } = fish
const pos = g.attributes.position
const point = new T.Vector3()
// The server wraps stroke at a full turn. A fractional oscillator
// tied directly to it can teleport a fin on every second swing.
const before = new Float64Array(n * 3)
let seam = 0,
  stepSeam = 0
for (const speed of [5.1, 9.4, 13.7]) {
  for (const [k, stroke] of [Math.PI * 2, 0, 0.071].entries()) {
    fish.pose(37.14, { speed, id: 34, stroke, curl: 0.54 })
    rig.updateMatrixWorld(true)
    for (let j = 0; j < n; j++) {
      rig.applyBoneTransform(j, point.fromBufferAttribute(pos, j))
      if (!k) point.toArray(before, j * 3)
      else {
        const slip = Math.hypot(
          point.x - before[j * 3],
          point.y - before[j * 3 + 1],
          point.z - before[j * 3 + 2],
        )
        if (k === 1) seam = Math.max(seam, slip)
        else stepSeam = Math.max(stepSeam, slip)
      }
    }
  }
}
console.log({ seam, stepSeam })
assert(seam < 1e-7 && stepSeam < 0.39)
let radius = 0,
  fin = 0,
  sail = 0,
  reef = 0,
  tailMin = 10,
  tailMax = -10
for (let step = 0; step < 96; step++) {
  const rush = step >= 48
  const state = { speed: rush ? 12 : 7, id: 10, stroke: step * 0.317, curl: 0.62 * Math.sin(0.373 * step) }
  fish.pose(step * 0.133, state)
  rig.updateMatrixWorld(true)
  for (let i = 0; i < n; i++) {
    rig.applyBoneTransform(i, point.fromBufferAttribute(pos, i))
    radius = Math.max(radius, point.lengthSq())
    if (pos.getZ(i) > 5.84) {
      tailMin = Math.min(tailMin, point.x)
      tailMax = Math.max(tailMax, point.x)
    }
    if (rush) reef = Math.max(reef, point.y)
    else sail = Math.max(sail, point.y)
    fin = Math.max(fin, Math.abs(point.x))
  }
}
console.log({ radius: Math.sqrt(radius), sail, reef, fin, tailMin, tailMax })
assert(radius < 6.55 ** 2 && sail > 3 && sail - reef > 0.55 && tailMax - tailMin > 5 && fin < 3.28)
const work = marineTracks(),
  group = work.uniforms
const child = pennant(model, null, true)
const base = {
  at: [0.214, 3.04],
  kind: 1,
  stroke: 6.07,
  yaw: 3.11,
  bank: 0.09,
  pitch: -0.07,
  height: -0.612,
  curl: 0.5,
  speed: 8.1,
  id: 6,
}
const end = { ...base, yaw: -3.06, stroke: 1.103, curl: -0.23 }
const state = flightBlend(base, end, 0.5)
assert(Math.abs(state.stroke - (6.07 + 1.103 + 2 * Math.PI) * 0.5) < 1e-11)
assert(Math.abs(state.curl - 0.135) < 1e-12)
const adults = [fish, child].map((a, k) => {
  const node = new T.Group()
  node.position.set(0, 0, 0)
  node.add(a.rig)
  a.pose(1, state)
  return { node, bones: a.bones }
})
for (let i = 0; i < 2; i++) work.mark({ ...state, small: !!i, id: i + 3 }, adults[i], 0)
const { ids, points } = group.surfaceContacts.value
assert.deepEqual([...ids.slice(0, 2)], [3, 4])
assert.equal(group.schoolCount.value, 2)
const position = (i) => new T.Vector2(points[i].x, points[i].y)
assert(position(0).clone().multiplyScalar(0.59).distanceTo(position(2)) < 0.000001)
assert(position(1).clone().multiplyScalar(0.59).distanceTo(position(3)) < 0.000001)
const march = wakeGrid(7e6, { swimmers: true })
const sample = new Float64Array(4)
let calls = 0
const collect = (i, dx, dz, reset, t, previous, next) => {
  assert.equal(next.length, 120)
  assert(next.slice(0, 48).every((k) => k === 0 || k === 1))
  assert(next[51] > 0 && next[55] > 0 && next[59] > 0 && next[63] > 0)
  assert(Math.abs(next[52] - points[1].x) < 0.00001)
  calls++
}
march(base.at, 0, group, sample, collect)
assert.equal(calls, 2)
work.clear()
// An underwater silhouette still participates in refraction. Move the
// rig as well as the report: a fork which actually touches the interface
// should still produce pressure even with the fish's centre underwater.
for (let k = 0; k < 2; k++) {
  const body = adults[k]
  body.node.position.y = -4
  body.node.updateMatrixWorld(true)
  work.mark({ ...state, height: -4, small: !!k, id: k + 3 }, body, 0)
}
assert.equal(group.schoolCount.value, 2)
assert.deepEqual([...ids.slice(0, 2)], [3, 4])
assert.deepEqual([...group.surfaceContacts.value.surfaceHeights.slice(0, 2)], [-4, -4])
for (const contact of points.slice(0, 4)) assert.equal(contact.w, 0)
for (const stroke of group.swimmerStrokes.value.slice(0, 2)) assert.equal(stroke.y, 0)
let settling = 0
for (let i = 1; i <= 260; i++)
  march(base.at, i / 48, group, sample, (_step, _dx, _dz, _reset, _t, _previous, next) => {
    for (let j = 51; j < next.length; j += 4) assert.equal(next[j], 0)
    settling++
  })
assert(settling > 0)
assert(sample[0] > 1000)
for (const [distance, lod] of [
  [601, 2],
  [274, 1],
  [90, 1],
  [84, 0],
  [101, 0],
  [108, 1],
  [307, 1],
  [352, 2],
]) {
  assert.equal(child.detail(distance * 0.59), lod)
  assert.equal(fish.detail(distance), lod)
}
child.dispose()
fish.dispose()
levels.forEach((l) => l.dispose())
