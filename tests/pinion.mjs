import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { faunaMesh } from '../web/naturalist.js'
import { pinion } from '../web/pinion.js'
import { flightBlend } from '../web/flightbuffer.js'
const raw = await readFile(new URL('../web/media/descent/pinion.bin', import.meta.url))
const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
const data = new DataView(bytes)
const start = 20 + data.getUint32(16, true)
const decode = (b) => faunaMesh(b, 'pinion')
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
assert(Math.abs(size.x - 16) < 0.04 && size.y > 1.67 && Math.abs(size.z - 7) < 0.13)
assert.equal(joints.length, 46)
const n = g.attributes.position.count
// Camber is zero on skin, eyes and talons. The other shells carry
// one phase per feather, constant across both vanes and both end caps.
// Recover the shine along the shaft from the across-vane coordinate.
function plumage(level, root) {
  const { mantle, traits } = level.attributes
  assert.equal(mantle, g.attributes.mantle)
  assert.equal(traits, g.attributes.traits)
  const rows = new Map()
  let count = 0
  for (const i of new Set(level.index.array)) {
    const group = root(i)
    const along = mantle.getX(i)
    const feather = along > 0
    const phase = traits.getW(i)
    if (!rows.has(group)) {
      rows.set(group, { feather, phase, first: 1, last: 0, width: 0, middle: 1 })
    }
    const row = rows.get(group)
    assert.equal(feather, row.feather)
    if (!feather) continue
    count++
    assert(along > 0.061)
    assert.equal(phase, row.phase)
    const width = Math.abs(2 * mantle.getY(i) - 1)
    const gloss = 255 * (traits.getZ(i) + 0.264 * width * width)
    const peak = gloss > 114 ? 0.508 : 0.384
    assert(Math.abs(gloss - 255 * peak) < 0.51)
    row.peak ??= peak
    assert.equal(peak, row.peak)
    row.width = Math.max(width, row.width)
    row.middle = Math.min(width, row.middle)
    row.first = Math.min(along, row.first)
    row.last = Math.max(along, row.last)
  }
  const plumes = [...rows.values()].filter((row) => row.feather)
  const primaries = plumes.filter((row) => row.peak === 0.508).length
  assert.equal(primaries, 22)
  // Only the two shortest vanes are absent from the far mesh.
  assert.equal(plumes.length, level === levels[2] ? 450 : 452)
  const phases = new Set(plumes.map((row) => row.phase))
  assert(phases.size > 240)
  for (const row of plumes) {
    assert(row.first < 0.063 && row.last === 1 && row.width > 0.999 && row.middle < 0.501)
  }
  console.log({ plumes: plumes.length, primaries, count, phases: phases.size })
}

// The extra row wraps around the leading edge. Recover the short coverts
// and the two wing skins from their closed components in the fine mesh.
// Each loft ends with the centres of its two caps, shared across levels.
let coverts
function marginalCoverts(root) {
  const shells = new Map()
  for (let i = 0; i < n; i++) {
    const key = root(i)
    if (!shells.has(key)) shells.set(key, [])
    shells.get(key).push(i)
  }
  const groups = [...shells.values()]
  const wings = groups.filter((ids) => ids.length === 57 * 24 + 2)
  const plumes = groups.filter((ids) => ids.length === 5 * 8 + 2)
  assert.equal(wings.length, 2)
  assert.equal(plumes.length, 56)
  const side = (i) => Math.sign(g.attributes.position.getX(i))
  const points = new Map()
  for (const wing of wings) for (const i of wing) points.set(i, new T.Vector3())
  const ends = plumes.map((ids) => {
    const [base, tip] = ids.slice(-2)
    assert(g.attributes.mantle.getX(base) > 0 && g.attributes.mantle.getX(base) < 0.063)
    assert.equal(g.attributes.mantle.getX(tip), 1)
    return { base, tip }
  })
  const cuts = levels.map((level) => {
    const tri = level.index.array
    const used = new Set(tri)
    for (const { base, tip } of ends) assert(used.has(base) && used.has(tip))
    return wings.map((wing) => {
      const s = side(wing[0])
      const feathers = ends.filter(({ base }) => side(base) === s)
      assert.equal(feathers.length, 28)
      const faces = []
      const ids = new Set(wing)
      for (let j = 0; j < tri.length; j += 3) {
        if (ids.has(tri[j]))
          faces.push([points.get(tri[j]), points.get(tri[j + 1]), points.get(tri[j + 2])])
      }
      return { feathers, faces }
    })
  })
  // Ray parity on the deformed wing. Use an oblique ray so a row of
  // vertices along a spar cannot masquerade as several crossings.
  const ray = new T.Ray(),
    hit = new T.Vector3()
  ray.direction.set(0.15461, 0.46378, -0.9521).normalize()
  function inside(i, faces) {
    ray.origin.fromArray(repeat, 3 * i)
    let crossings = 0
    for (const face of faces) {
      if (ray.intersectTriangle(face[0], face[1], face[2], false, hit)) crossings++
    }
    return crossings % 2 === 1
  }
  return () => {
    for (const [i, p] of points) p.fromArray(repeat, 3 * i)
    for (const pair of cuts)
      for (const { feathers, faces } of pair) {
        for (const { base, tip } of feathers) {
          assert(inside(base, faces), 'loose leading-edge feather')
          assert(!inside(tip, faces), 'buried leading-edge feather')
        }
      }
  }
}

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
  plumage(level, root)
  if (level === levels[0]) coverts = marginalCoverts(root)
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

const bird = pinion(model, null, false)
const { rig, bones } = bird
const state = {
  kind: 5,
  id: 13,
  at: [0.1, 0.22],
  yaw: 0.43,
  bank: 0.2,
  pitch: -0.12,
  speed: 37,
  stroke: 0,
  power: 0.7,
}
const mid = flightBlend(
  { ...state, stroke: 5.657, power: 0.21 },
  { ...state, stroke: 0.417, power: 0.38 },
  0.5,
)
assert(Math.abs(mid.stroke - (5.657 + 0.417 + 2 * Math.PI) * 0.5) < 1e-11)
assert(Math.abs(mid.power - 0.295) < 1e-11)
const pos = g.attributes.position
const tips = [1, -1].map((s) => {
  let j = 0
  for (let k = 1; k < n; k++) if (s * pos.getX(k) > s * pos.getX(j)) j = k
  return j
})
const repeat = new Float64Array(3 * n)
const xyz = new T.Vector3(),
  a = new T.Vector3(),
  b = new T.Vector3()
let peak = 0,
  tipUp = 0,
  tipDown = 0,
  step = 0,
  wrap = 0,
  glide = 0
let minimum = Infinity,
  separation = 0,
  minLength = 10
const nearWake = Array.from({ length: 13 }, (_, i) => bones['steer' + (i - 6)])
function deform(k, p) {
  return rig.applyBoneTransform(k, p.fromBufferAttribute(pos, k))
}
for (let k = 0; k < 242; k++) {
  const glideRun = k >= 122
  const u = k < 2 ? k : ((k - 2) % 120) / 120
  const q = {
    ...state,
    stroke: u * 2 * Math.PI,
    power: glideRun ? 0.078 : 0.981,
    bank: k <= 1 ? 0.34 : 0.62 * Math.sin(u * 2 * Math.PI),
    pitch: k <= 1 ? 0.13 : 0.512 * Math.cos(u * 2 * Math.PI),
  }
  bird.pose(k <= 1 ? 1.631 : 1.631 + u, q)
  rig.updateMatrixWorld(true)
  for (let j = 0; j < n; j++) {
    deform(j, xyz)
    peak = Math.max(peak, xyz.lengthSq())
    if (k === 1) wrap = Math.max(wrap, xyz.distanceTo(a.fromArray(repeat, 3 * j)))
    if (k > 2 && k !== 122) step = Math.max(step, xyz.distanceTo(a.fromArray(repeat, 3 * j)))
    xyz.toArray(repeat, j * 3)
  }
  coverts()
  deform(tips[0], a)
  deform(tips[1], b)
  minimum = Math.min(minimum, a.distanceTo(b))
  if (glideRun) glide = Math.max(glide, Math.abs(a.y), Math.abs(b.y))
  else {
    tipDown = Math.min(tipDown, a.y, b.y)
    tipUp = Math.max(tipUp, a.y, b.y)
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      bones['quill' + s + '.' + i].getWorldPosition(a)
      bones['arm' + s + '.3'].getWorldPosition(b)
      minLength = Math.min(minLength, a.distanceTo(b))
    }
  }
  for (let i = 1; i < nearWake.length; i++) {
    nearWake[i - 1].getWorldPosition(a)
    nearWake[i].getWorldPosition(b)
    separation = Math.max(separation, a.distanceTo(b))
  }
}
console.log({ n, peak: Math.sqrt(peak), step, wrap, tipUp, tipDown, glide, minimum, separation, minLength })
assert(peak < 8.8 ** 2 && tipUp > 3.11 && tipDown < -1.34 && minimum > 10 && glide < 2.04)
assert(wrap < 1e-6 && step < 0.37 && separation < 0.1 && minLength > 0.04)
for (const [d, k] of [
  [443, 2],
  [343, 1],
  [118, 0],
  [142, 0],
  [155, 1],
  [432, 1],
  [445, 2],
])
  assert.equal(bird.detail(d), k)
bird.dispose()
for (const g of levels) g.dispose()
