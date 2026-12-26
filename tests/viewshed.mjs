import * as T from 'three'
import assert from 'node:assert/strict'
import { indices, trimFaces, line, half, stride } from '../web/heightfield.js'
import { screenSheet, sightLines } from '../web/viewshed.js'

const radius = 2420000
const cells = line - 1
const side = 16
const count = (cells / side) ** 2
const regular = indices()
let checks = 0,
  sampleCount = 0,
  retained = 0

function grid(extra) {
  const vertices = new Float32Array((line ** 2 + (extra ? line ** 2 : 0)) * stride)
  function point(id, x, z) {
    for (const parent of [false, true]) {
      const p = id * stride + (parent ? 10 : 0)
      const s = parent ? 0.75 : 1
      const h = 46 * Math.sin(x * 0.31) * Math.cos(z * 0.107) * s
      vertices[p] = (x - half) * 48 + 45600 + (parent ? 1 : 0)
      vertices[p + 1] = h - 470
      vertices[p + 2] = (z - half) * 48 - 15300
      vertices[p + 3] = h - 16
    }
  }
  const rows = new Uint32Array(line * cells)
  const faces = new Uint32Array(regular.length * 2 + 24)
  let n = 0
  for (let z = 0; z < line; z++)
    for (let x = 0; x < line; x++) {
      const a = z * line + x
      point(a, x, z)
      if (!extra || z >= cells) continue
      rows[a] = n
      if (x >= cells) continue
      let p = (z * cells + x) * 6
      if ((x + 2 * z) % 7) {
        faces.set(regular.subarray(p, p + 6), n)
        n += 6
      } else {
        const q = a + line ** 2
        point(q, x + 0.32, z + 0.32)
        faces.set([a, a + line, q, q, a + line, a + line + 1, a, q, a + 1, q, a + line + 1, a + 1], n)
        n += 12
      }
    }
  return extra ? { vertices, faces, rows } : { vertices }
}
function crop(mesh, dx, dz) {
  if (!mesh.faces) return indices(dx, dz)
  const out = new Uint32Array(mesh.faces.length)
  return out.subarray(0, trimFaces(mesh, dx, dz, out))
}

// Identify patch contents independently through cell coordinates. Includes
// off-grid and high (> 65535) shoreline indices, plus the full row end.
function probe(mesh, limits) {
  const boxes = []
  const uncut = limits.select({
    intersectsBox(box) {
      boxes.push(box.clone())
      return true
    },
  })
  assert.equal(boxes.length, count)
  const sample = new T.Vector3(),
    normal = new T.Vector3()
  const a = mesh.vertices
  for (let z = 0; z < cells; z++)
    for (let x = 0; x < cells; x++) {
      const box = boxes[Math.floor(z / side) * (cells / side) + Math.floor(x / side)]
      const q = z * line + x
      const start = mesh.rows ? mesh.rows[q] : 6 * (z * cells + x)
      const end = mesh.rows ? mesh.rows[q + 1] : start + 6
      const faces = mesh.faces || regular
      for (let j = start; j < end; j++) {
        const id = faces[j] * stride
        for (const t of [0, 0.33, 1]) {
          const coord = (k) => a[id + k] * (1 - t) + a[id + k + 10] * t
          sample.set(coord(0), coord(1), coord(2))
          if (!box.containsPoint(sample)) assert.fail('missing soil')
          normal.copy(sample)
          normal.y += radius
          sample.addScaledVector(normal.normalize(), -coord(3))
          sample.y -= 0.42
          if (!box.containsPoint(sample)) assert.fail('missing trough')
          sample.y += 0.84
          if (!box.containsPoint(sample)) assert.fail('missing crest')
          sampleCount += 3
        }
      }
    }
  return uncut
}

const show = { intersectsBox: () => true }
const hide = { intersectsBox: () => false }
for (const extra of [false, true]) {
  const geometry = new T.BufferGeometry()
  const limits = screenSheet(geometry)
  const mesh = grid(extra)
  const set = (dx, dz) => geometry.setIndex(new T.BufferAttribute(crop(mesh, dx, dz), 1))
  set()
  limits.load(mesh)
  assert.equal(limits.select(hide), geometry)
  assert.equal(limits.build(count - 1, radius, true), count - 1)
  assert.equal(limits.select(hide), geometry)
  assert.equal(limits.build(32, radius, true), 1)
  assert.equal(probe(mesh, limits), geometry)
  const holes = [[undefined, undefined]]
  for (const dx of [-16, 0, 16]) for (const dz of [-16, 0, 16]) holes.push([dx, dz])
  for (const [dx, dz] of holes) {
    set(dx, dz)
    assert.equal(limits.select(show, dx, dz), geometry)
    const faces = geometry.index.array
    for (const k of [0, 1, 2, 5]) {
      const include = (x, z) => (Math.floor(x / side) + Math.floor(z / side) * 7 + k * 3) % 11 < 3 + k
      const region = {
        intersectsBox: (box) =>
          include((box.min.x + box.max.x - 91200) / 96 + half, (box.min.z + box.max.z + 30600) / 96 + half),
      }
      const reduced = limits.select(region, dx, dz)
      assert.notEqual(reduced, geometry)
      let n = 0
      for (let i = 0; i < faces.length; i += 3) {
        let x = Infinity,
          z = Infinity
        for (let j = i; j < i + 3; j++) {
          const v = faces[j] % (line * line)
          x = Math.min(x, v % line)
          z = Math.min(z, Math.floor(v / line))
        }
        if (include(x, z)) {
          for (let j = i; j < i + 3; j++)
            if (reduced.index.array[n++] !== faces[j]) assert.fail('lost or reordered face')
        }
        checks++
      }
      retained += n / 3
      assert.equal(reduced.drawRange.count, n)
      const version = reduced.index.version
      assert.equal(limits.select(region, dx, dz).index.version, version)
    }
  }

  set()
  assert.equal(limits.select(hide).drawRange.count, 0)
  assert.equal(limits.select(hide, 1, 0), geometry)
  geometry.setDrawRange(0, 0)
  assert.equal(limits.select(hide), geometry)
  geometry.setDrawRange(0, Infinity)
  limits.load(mesh)
  assert.equal(limits.select(hide), geometry)
  limits.build(count, radius, true)
  const tile = { geometry, limits, stone: { geometry }, lake: { geometry } }
  const draw = sightLines(new T.Group(), [tile], radius)
  const camera = new T.PerspectiveCamera(50, 1.6, 0.1, 100)
  const stop = new Error('stopped inside pass')
  assert.throws(
    () =>
      draw(
        {
          render() {
            assert.notEqual(tile.stone.geometry, geometry)
            assert.equal(tile.stone.geometry, tile.lake.geometry)
            assert.equal(tile.stone.geometry.drawRange.count, 0)
            throw stop
          },
        },
        null,
        camera,
      ),
    (e) => e === stop,
  )
  assert.equal(tile.stone.geometry, geometry)
  assert.equal(tile.lake.geometry, geometry)
  const detail = limits.select(hide)
  let disposals = 0
  detail.addEventListener('dispose', () => disposals++)
  geometry.dispose()
  assert.equal(disposals, 1)
  assert.equal(limits.select(hide), geometry)
}
console.log({ sampleCount, checks, retained })
