import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { Crust, offsetPoint } from '../web/crust.js'
import {
  heightCache,
  half,
  indices,
  line,
  pitch,
  stride,
  springGrid,
  baseStep,
  gridBasis,
  fromPlane,
  trimFaces,
} from '../web/heightfield.js'
import { springMesh } from '../web/basinmesh.js'
const { chart } = await chartworld('cameraProof')
const c = new Crust(chart)
const origin = chart.sites[0].at
assert.equal(springGrid(new Crust({ ...chart, spring: undefined }), origin), null)
assert.equal(springGrid(c, chart.sites[2].at), null)
const patch = springGrid(c, origin)
const { x0, x1, z0, z1, cols, rows, posts } = patch
const ref = gridBasis(origin)
assert(cols > 55 && rows > 42)
let peak = 0
for (let z = 1; z < rows - 1; z += 2)
  for (let x = 1; x < cols - 1; x += 2) {
    const i = (z * cols + x) * stride
    const q = fromPlane(ref, c.R, x0 + x * baseStep, z0 + z * baseStep)
    const h = c.surface(q)
    peak = Math.max(peak, Math.abs(h.h - h.water - posts[i + 3]))
  }
assert(peak < 0.001)
const regular = indices(),
  width = line - 1
const off = (s, x, z) => (s.rows ? s.rows[z * line + x] : 6 * (z * width + x))
let faces = 0,
  rim = 0,
  covers = 0,
  joins = 0,
  postsChecked = 0,
  count = 0
const meshKey = (u, v) => Math.min(u, v) * 1048576 + Math.max(u, v)

function transition(layer, x, z, pos) {
  const a = layer.vertices,
    tl = (z * line + x) * stride + 10,
    tr = tl + stride,
    bl = tl + stride * line,
    br = bl + stride
  let center
  if (layer.faces) {
    for (let i = off(layer, x, z); i < off(layer, x + 1, z); i++) {
      const id = layer.faces[i]
      if (id < line * line) continue
      const p = id * stride,
        r = c.R / (c.R + a[p + 1])
      if (
        Math.abs(a[p] * r - layer.x - (x + 0.5 - half) * 32) < 0.01 &&
        Math.abs(a[p + 2] * r - layer.z - (z + 0.5 - half) * 32) < 0.01
      ) {
        center = p + 10
        break
      }
    }
  }
  if (center && Math.abs(a[center + 1] - (a[tl + 1] + a[br + 1]) * 0.5) > 0.002) crossings++
  // Compare face interiors with the four triangular sectors of the
  // unmodified terrain. Testing only boundary points misses crossings.
  return (bank, i, k, l) => {
    const points = [pos(i), pos(k), pos(l)]
    const u = (points[0][0] + points[1][0] + points[2][0]) / 3 - x
    const v = (points[0][1] + points[1][1] + points[2][1]) / 3 - z
    for (let q = 0; q < 10; q++) {
      const m = center ? a[center + q] : (a[tl + q] + a[br + q]) * 0.5
      const reference =
        m * 2 * Math.min(u, v, 1 - u, 1 - v) +
        Math.max(1 - u - v, 0) * a[tl + q] +
        Math.max(u - v, 0) * a[tr + q] +
        Math.max(v - u, 0) * a[bl + q] +
        Math.max(u + v - 1, 0) * a[br + q]
      const actual = (bank[i * stride + 10 + q] + bank[k * stride + 10 + q] + bank[l * stride + 10 + q]) / 3
      transitionError = Math.max(transitionError, Math.abs(reference - actual))
      projected++
    }
  }
}
let transitionError = 0,
  crossings = 0,
  projected = 0
function verify(layer) {
  const step = pitch(layer.i),
    left = layer.x - half * step,
    top = layer.z - half * step
  const pool = {}
  const part = springMesh(patch, layer, left, top, step, c.R, pool)
  if (part === layer) return
  const base = layer.vertices.length / stride
  const bank = part.vertices
  const ties = new Map(),
    outside = new Map()
  const a = (x0 - left) / step,
    b = (x1 - left) / step,
    g = (z0 - top) / step,
    h = (z1 - top) / step
  const west = Math.max(a, 0),
    east = Math.min(b, width),
    north = Math.max(g, 0),
    south = Math.min(h, width)
  assert([a, b, g, h].every(Number.isInteger))
  const samples = new Map()
  function pos(id) {
    if (samples.has(id)) return samples.get(id)
    const i = id * stride
    assert(id >= 0 && id < part.used)
    const r = c.R / (c.R + bank[i + 1])
    const map = [(bank[i] * r - left) / step, (bank[i + 2] * r - top) / step]
    const unit = step < 4 ? 2 : step
    for (let j = 0; j < 2; j++) {
      const v = Math.round(map[j] * unit) / unit
      assert(Math.abs(v - map[j]) < 0.01)
      map[j] = v
    }
    if (id >= base) {
      for (let k = 0; k < stride; k++) assert(Number.isFinite(bank[i + k]))
      const x = ((map[0] - a) * step) / baseStep,
        z = ((map[1] - g) * step) / baseStep
      assert.equal(id, base + z * cols + x)
      assert.equal(bank[i + 3], posts[(z * cols + x) * stride + 3])
      postsChecked++
    }
    samples.set(id, map)
    return map
  }
  function link(map, i, k) {
    const key = meshKey(i, k)
    const left = map.get(key)
    if (left != null) {
      assert.equal(left, k)
      map.delete(key)
      joins++
    } else map.set(key, i)
  }
  for (let z = north; z < south; z++)
    for (let x = west; x < east; x++) {
      const compare = step === 32 ? transition(layer, x, z, pos) : null
      let area = 0
      for (let j = off(part, x, z); j < off(part, x + 1, z); j += 3) {
        const i = part.faces[j],
          k = part.faces[j + 1],
          m = part.faces[j + 2]
        const [u, v] = pos(i),
          [p, q] = pos(k),
          [r, s] = pos(m)
        const ar = (q - v) * (r - u) - (s - v) * (p - u)
        assert(ar > 0, 'inverted ' + [layer.i, x, z, i, k, m])
        compare?.(bank, i, k, m)
        area += ar
        faces++
        link(ties, i, k)
        link(ties, k, m)
        link(ties, m, i)
      }
      assert.equal(area, 2)
      const src = layer.faces || regular
      for (let j = off(layer, x, z); j < off(layer, x + 1, z); j += 3)
        for (let k = 0; k < 3; k++) {
          const i = src[j + k],
            m = src[j + ((k + 1) % 3)]
          const p = pos(i),
            q = pos(m)
          if (
            (p[0] === q[0] && (p[0] === a || p[0] === b)) ||
            (p[1] === q[1] && (p[1] === g || p[1] === h))
          ) {
            assert.equal(ties.get(meshKey(i, m)), i)
            outside.set(meshKey(i, m), i)
            rim++
          }
        }
    }
  for (const [key, i] of ties) {
    const k = key % 1048576 === i ? Math.floor(key / 1048576) : key % 1048576
    const p = pos(i),
      q = pos(k)
    if (
      (p[0] === q[0] && (p[0] === 0 || p[0] === width)) ||
      (p[1] === q[1] && (p[1] === 0 || p[1] === width))
    )
      continue
    assert.equal(outside.get(key), i)
  }
  const cut = new Uint32Array(part.faces.length)
  for (const x of [-16, 0, 16])
    for (const z of [-16, 0, 16]) {
      const end = trimFaces(part, x, z, cut)
      assert(end % 3 === 0 && end <= cut.length)
      assert(end > 0 && end < part.rows[width * line])
      covers++
    }
  count++
}
const cache = heightCache(c, origin)
for (const [x, z] of [
  [1900, 785],
  [1930, 949],
  [2080, 762],
]) {
  const { changes } = cache.update(x, z, true)
  for (const layer of changes) if (layer.i < 6) verify(layer)
}
console.log({ transitionError, crossings, projected })
console.log({ cols, rows, peak, faces, rim, covers, joins, postsChecked, count })
assert(projected > 50000 && transitionError < 0.00036)
assert(faces > 30000 && rim > 500 && joins > 20000 && count >= 12)
