import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { faunaMesh } from '../web/naturalist.js'
import { baleen } from '../web/baleen.js'
import { flightBlend } from '../web/flightbuffer.js'
import { marineTracks } from '../web/swimwake.js'
import { exhalation } from '../web/exhalation.js'
const raw = await readFile(new URL('../web/media/descent/baleen.bin', import.meta.url))
const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
const data = new DataView(bytes)
const start = 20 + data.getUint32(16, true)
const decode = (b) => faunaMesh(b, 'baleen')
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
assert(size.x > 23.1 && size.y > 8.91 && Math.abs(size.z - 36) < 0.034)
assert.equal(joints.length, 55)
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

const sky = {
  daylight: { value: new T.Vector3(0.3, 0.78, -0.39) },
  mist: { value: new T.Vector3(0.29, 0.471, 0.63) },
}
const xyz = new T.Vector3()
const parent = new T.Group()
const adult = baleen(model, sky, false)
parent.add(adult.rig)
const thaw = exhalation(parent, adult.bones, sky, false, 6.99)
const spray = parent.getObjectByName('Sea breath')
const m = spray.material.uniforms
const trail = marineTracks()
const p0 = { wind: [6, 4], height: 28 }
const { bones, rig } = adult
const state = {
  at: [0.12, -0.47],
  kind: 2,
  id: 40,
  small: false,
  yaw: 1.2,
  pitch: 0,
  bank: -0.03,
  stroke: 0,
  breath: 0.018,
  speed: 9,
  height: -1.22,
  curl: -0.22,
}
parent.position.set(-5, state.height - p0.height, 5)
parent.rotation.set(state.pitch, -state.yaw, state.bank, 'YXZ')
adult.pose(2.6, state)
thaw.update(state, 32, p0)
assert(spray.visible)
assert(m.age.value > 0 && m.age.value < 1 && m.metric.value === 1)
assert(m.leftVent.value.y > m.ceiling.value)
assert(m.rightVent.value.y > m.ceiling.value)
assert.deepEqual(m.wind.value.toArray(), [6, -4])
const spacing = m.leftVent.value.distanceTo(m.rightVent.value)
assert(spacing > 0.84 && spacing < 1.42)
trail.clear()
trail.mark(state, { bones, node: parent }, p0.height)
const contacts = trail.uniforms.surfaceContacts.value
assert.equal(trail.uniforms.schoolCount.value, 1)
assert.equal(contacts.ids[0], 40)
assert(Math.abs(contacts.surfaceHeights[0] - parent.position.y) < 0.00001)
bones.fork.getWorldPosition(xyz)
assert(Math.abs(contacts.points[1].x - xyz.x) < 0.0001)
assert(Math.abs(contacts.points[1].y - xyz.z) < 0.0001)
assert(Math.hypot(contacts.points[0].x - parent.position.x, contacts.points[0].y - parent.position.z) > 12)
assert(contacts.points.every((q, i) => i > 1 || q.w > 0))
parent.position.y = -38
thaw.update(state, 33, p0)
assert(!spray.visible)
trail.clear()
trail.mark({ ...state, height: -10 }, { bones, node: parent }, p0.height)
assert.equal(trail.uniforms.schoolCount.value, 1)
assert.equal(contacts.points[0].w, 0)
assert.equal(contacts.points[1].w, 0)
parent.position.y = -29.03
for (const breath of [-0.146, 0.59, 1.091, Math.PI]) {
  thaw.update({ ...state, breath }, 45, p0)
  assert(!spray.visible)
}
thaw.update(state, 700, p0)
assert(!spray.visible)
thaw.dispose()

const middle = flightBlend(
  { ...state, breath: 3.12, stroke: 6.13 },
  { ...state, breath: -3.125, stroke: 0.315 },
  0.5,
)
assert(Math.abs(middle.breath - (Math.PI - 0.0025)) < 1e-11)
assert(Math.abs(middle.stroke - (Math.PI + 3.2225)) < 1e-11)
const { position } = g.attributes
const vec = new T.Vector3()
parent.position.set(0, 0, 0)
parent.rotation.set(0, 0, 0)
let radial = 0,
  up = -Infinity,
  down = Infinity,
  fin = 0,
  minVent = 100,
  maxVent = -100
const xArray = new Float64Array(3 * n)
let seam = 0
for (let k = 0; k < 88; k++) {
  const q = {
    ...state,
    speed: 6.27 + (k % 14) * 0.51,
    stroke: k * 0.517,
    breath: k * 0.214,
    curl: -0.261 + 0.133 * Math.cos(0.273 * k),
  }
  if (k < 2) Object.assign(q, { stroke: k * 2 * Math.PI, speed: 8.11, curl: -0.214, breath: k * 2 * Math.PI })
  adult.pose(16.7, q)
  rig.updateMatrixWorld(true)
  for (let i = 0; i < n; i++) {
    rig.applyBoneTransform(i, vec.fromBufferAttribute(position, i))
    if (k === 0) vec.toArray(xArray, i * 3)
    if (k === 1)
      seam = Math.max(
        seam,
        Math.hypot(vec.x - xArray[3 * i], vec.y - xArray[3 * i + 1], vec.z - xArray[3 * i + 2]),
      )
    radial = Math.max(radial, vec.lengthSq())
    down = Math.min(down, vec.y)
    up = Math.max(up, vec.y)
    if (vec.z > 12.2) fin = Math.max(fin, vec.y)
  }
  bones.vent1.getWorldPosition(vec)
  minVent = Math.min(minVent, vec.y)
  maxVent = Math.max(maxVent, vec.y)
}
console.log({ n, radius: Math.sqrt(radial), down, up, fin, spacing, seam, minVent, maxVent })
assert(radial < 21 ** 2 && down > -7.93 && up < 10.09 && fin > 3.9 && seam < 0.000001)
for (const [d, k] of [
  [221, 0],
  [272, 0],
  [296, 1],
  [731, 1],
  [879, 2],
  [702, 2],
  [299, 1],
  [217, 0],
])
  assert.equal(adult.detail(d), k)
adult.dispose()
parent.clear()
const calf = baleen(model, sky, true)
parent.add(calf.rig)
parent.position.y = -28.6
const young = exhalation(parent, calf.bones, sky, true, 6.99)
calf.pose(2.6, { ...state, small: true })
young.update({ ...state, small: true }, 34, p0)
const mist = parent.getObjectByName('Sea breath')
assert(mist.visible)
const air = mist.material.uniforms
assert(Math.abs(air.leftVent.value.distanceTo(air.rightVent.value) / spacing - 0.59) < 0.0001)
assert.equal(air.metric.value, 0.59)
young.dispose()
calf.dispose()
levels.forEach((v) => v.dispose())
