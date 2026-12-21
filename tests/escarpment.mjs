// Read the actual triangles handed to WebGL. No use of the subdivision
// classifier or the hierarchy's midpoint interpolation in this reference.
import assert from 'node:assert/strict'
import {
  half,
  line,
  stride,
  pitch,
  shift,
  indices,
  trimFaces,
  heightCache,
  gridBasis,
} from '../web/heightfield.js'
import { floorSampler } from '../web/stand.js'
import { shoreV1 } from '../web/escarpment.js'

const full = indices()
const memo = new WeakMap()
const side = line - 1
function triangles(tile, R) {
  const cached = memo.get(tile)
  if (cached) return cached
  const { vertices: v, rows, faces = full } = tile
  const d = pitch(tile.i)
  const x = new Float64Array(v.length / stride),
    z = new Float64Array(x.length)
  for (let i = 0; i < x.length; i++) {
    const k = i * stride,
      scale = R / (R + v[k + 1])
    x[i] = Math.round((4 * (v[k] * scale - tile.x)) / d) * 0.25 + half
    z[i] = Math.round((4 * (v[k + 2] * scale - tile.z)) / d) * 0.25 + half
  }
  function at(px, pz) {
    const col = Math.min(side - 1, Math.floor(px)),
      row = Math.min(side - 1, Math.floor(pz))
    const k = row * line + col
    const start = rows ? rows[k] : 6 * (row * side + col)
    const end = rows ? rows[k + 1] : start + 6
    for (let i = start; i < end; i += 3) {
      const a = faces[i],
        b = faces[i + 1],
        c = faces[i + 2]
      const dx = x[b] - x[a],
        dz = z[b] - z[a],
        hx = x[c] - x[a],
        hz = z[c] - z[a]
      const det = dz * hx - dx * hz
      const u = ((pz - z[a]) * hx - (px - x[a]) * hz) / det
      const w = ((px - x[a]) * dz - (pz - z[a]) * dx) / det
      if (u >= -1e-7 && w >= -1e-7 && u + w <= 1 + 1e-7)
        return (j) => (1 - u - w) * v[a * stride + j] + u * v[b * stride + j] + w * v[c * stride + j]
    }
    throw Error('Missing triangle at ' + [d, px, pz])
  }
  const data = { x, z, at, faces, d }
  memo.set(tile, data)
  return data
}
export function triangleAt(tile, R, x, z) {
  return triangles(tile, R).at(x, z)
}

// An actual post on the next finer sheet gives an independent reference
// for each coarse cell centre. Restrict this check to low diagonal error
// and modest rise, so neither diagonal nor cliff tests can refine them.
function checkCrests(tiles, radius) {
  let checked = 0,
    recovered = 0
  for (const coarse of tiles) {
    const d = pitch(coarse.i)
    if (d !== 32 && d !== 64) continue
    const fine = tiles[coarse.i - 1].vertices
    const mesh = triangles(coarse, radius)
    const level = (x, z) => coarse.vertices[(z * line + x) * stride + 1]
    for (let y = 0; y < half; y++)
      for (let x = 0; x < half; x++) {
        const u = half / 2 + x,
          v = half / 2 + y
        const a = level(u, v),
          b = level(u + 1, v),
          c = level(u, v + 1),
          e = level(u + 1, v + 1)
        if (Math.abs(a + e - b - c) > d / 4 || Math.max(a, b, c, e) - Math.min(a, b, c, e) > 3 * d) continue
        const truth = fine[((2 * y + 1) * line + 2 * x + 1) * stride + 1]
        const old = Math.abs((a + e) * 0.5 - truth)
        const error = Math.abs(mesh.at(u + 0.5, v + 0.5)(1) - truth)
        assert.ok(error <= old + 0.0001, 'centre moved away from planet')
        if (old > d / 16 && error < 0.0001) recovered++
        checked++
      }
  }
  assert.ok(checked > 5000 && recovered > 100, 'missing aligned crests ' + [checked, recovered])
  return { checked, recovered }
}

// Put a narrow fold in the 118–148 m transition, independent of which
// planet is used for the flight tests. Both sides of its crest have trees.
function checkCore() {
  const origin = [0, 0]
  const c = {
    R: 1940400,
    seed: 17,
    height(x, y) {
      const u = x - 132
      return 19 * Math.exp(-0.00056 * (u * u + y * y)) * (1 + 0.5 * Math.sin(x * 0.42) * Math.cos(0.28 * y))
    },
  }
  const [core, slope] = heightCache(c, origin).update(0, 0).changes
  assert.ok(core.waveEdges.includes(1) && core.waveEdges.includes(2))
  for (let code = 3; code <= 7; code++) assert.ok(slope.waveEdges.includes(code))
  // The core has no finer neighbour. Submit every triangle exactly once
  // and leave the spare tail of a pooled buffer untouched.
  const count = core.rows[side * line - 1]
  const spare = new Uint32Array(count + 6).fill(0xffffffff)
  const out = new Uint32Array(count + 6).fill(0xffffffff)
  spare.set(core.faces.subarray(0, count))
  assert.ok(count > side * side * 6)
  assert.equal(trimFaces({ rows: core.rows, faces: spare }, undefined, undefined, out), count)
  assert.deepEqual(out, spare)
  const floor = floorSampler(c, gridBasis(origin))
  for (let x = 119; x <= 147; x += 0.5)
    for (let z = -24; z <= 24; z += 0.5) {
      const fine = triangleAt(core, c.R, half + x / 2, half + z / 2)
      const coarse = triangleAt(slope, c.R, half + x / 4, half + z / 4)
      assert.ok(Math.abs(fine(11) - coarse(1)) < 0.00001)
      assert.ok(Math.abs(floor.at(x, z, 4) - coarse(1)) < 0.00001)
      if (x % 2 === 0 && z % 2 === 0) assert.equal(fine(1), coarse(1))
    }
  const old = heightCache(c, origin, true, 0, shoreV1).update(0, 0).changes
  assert.equal(old[0].faces, undefined)
  assert.equal(old[0].waveEdges, undefined)
}

export function inspectRelief(c) {
  checkCore()
  const origin = c.chart.sites[0].at
  const cache = heightCache(c, origin)
  const tiles = cache.update(0, 0).changes
  const floor = floorSampler(c, gridBasis(origin))
  let clipped = 0,
    roots = 0,
    collapsed = 0,
    additional = 0,
    quarters = 0
  const masks = [-shift / 2, 0, shift / 2]
  // The signed triangle area must equal the area of the occupied squares
  // for every possible position of the finer sheet, including the corners.
  for (const tile of tiles) {
    if (!tile.faces) continue
    const { x, z, faces, d } = triangles(tile, c.R)
    additional += x.length - line * line
    const v = tile.vertices
    assert.ok(v.every(Number.isFinite))
    for (let i = 0; i < x.length; i++) {
      assert.equal(v[i * stride + 20], 1 / d)
      if (!Number.isInteger(x[i] * 2)) quarters++
      assert.ok(v[i * stride + 8] > 0)
    }
    const out = new Uint32Array(faces.length)
    for (const dx of masks)
      for (const dz of masks) {
        const length = trimFaces(tile, dx, dz, out)
        assert.equal(length % 3, 0)
        let area = 0
        for (let i = 0; i < length; i += 3) {
          const a = out[i],
            b = out[i + 1],
            e = out[i + 2]
          const ax = x[a],
            az = z[a],
            bx = x[b],
            bz = z[b],
            ex = x[e],
            ez = z[e]
          const twice = (bz - az) * (ex - ax) - (bx - ax) * (ez - az)
          if (!(twice > 0)) throw Error('Reversed or invalid face')
          if (
            Math.max(Math.abs((ax + bx + ex) / 3 - half - dx), Math.abs((az + bz + ez) / 3 - half - dz)) <
            half * 0.5
          )
            throw Error('Face inside finer coverage')
          area += 0.5 * twice
        }
        assert.equal(area, 3 * half * half)
        clipped++
      }
  }
  // The collapsed position, bed and normal must equal the parent surface
  // inside the triangles too. This detects a diagonal crossing a parent
  // crease, even when all the individual corner vertices are correct.
  for (let i = 0; i <= 8; i++) {
    const fine = tiles[i],
      parent = tiles[i + 1]
    const { x, z, d, faces } = triangles(fine, c.R)
    const p = triangles(parent, c.R)
    const end = fine.rows ? fine.rows[side * line - 1] : faces.length
    const v = fine.vertices
    for (let j = 0; j < end; j += 3) {
      const a = faces[j],
        b = faces[j + 1],
        e = faces[j + 2]
      const x0 = (x[a] + 2 * x[b] + x[e]) * 0.25,
        z0 = (z[a] + 2 * z[b] + z[e]) * 0.25
      const ref = p.at((x0 + half) * 0.5, (z0 + half) * 0.5)
      for (let k = 0; k < 10; k++) {
        const t = (v[a * stride + 10 + k] + 2 * v[b * stride + 10 + k] + v[e * stride + 10 + k]) * 0.25
        const wanted = ref(k)
        if (Math.abs(t - wanted) > Math.max(2e-5, Math.abs(wanted) * 2.4e-7)) {
          throw Error('Broken collapse ' + [d, j, x0, z0, k, t, wanted])
        }
      }
      collapsed++
      if (d <= 64 && j % 21 === 0) {
        const h = floor.at((x0 - half) * d, (z0 - half) * d, d)
        const y = (v[a * stride + 1] + 2 * v[b * stride + 1] + v[e * stride + 1]) * 0.25
        assert.ok(Math.abs(h - y) < 0.0003, [d, x0, z0, h, y].join(' '))
        roots++
      }
    }
  }
  assert.ok(additional > 1000 && quarters > 10 && clipped >= 27 && roots > 1000)
  // Walk over two corners and reverse. Reused posts, parent attributes
  // and the new connectivity must all match a fresh rebuild byte for byte.
  const moved = cache.update(2774, -3710, true)
  const cold = heightCache(c, origin).update(2774, -3710)
  assert.ok(moved.sampled < cold.sampled)
  function same(a, b) {
    for (const key of ['vertices', 'faces', 'rows', 'waveEdges']) {
      if (!b[key]) assert.equal(a[key], undefined)
      else {
        const v = a[key],
          w = b[key]
        assert.equal(v.constructor, w.constructor)
        assert.ok(
          Buffer.from(v.buffer, v.byteOffset, v.byteLength).equals(
            Buffer.from(w.buffer, w.byteOffset, w.byteLength),
          ),
          [key, pitch(a.i)].join(' '),
        )
      }
    }
  }
  for (const q of moved.changes) same(q, cold.changes[q.i])
  cache.update(-4387, 2379)
  for (const q of cache.update(0, 0, true).changes) same(q, tiles[q.i])
  // A tab from before adaptive terrain can open a worker after an update.
  const legacy = heightCache(c, origin, false).update(0, 0)
  assert.ok(legacy.changes.every((q) => !q.faces && !q.rows && q.vertices.length === line * line * stride))
  const previous = heightCache(c, origin, true, 0, false).update(0, 0)
  for (let i = 0; i <= 2; i++) {
    same(previous.changes[i], legacy.changes[i])
    // Every old sample remains. The inner three sheets can now have
    // different parent targets and extra triangles between those posts.
    for (let k = 0; k < line * line * stride; k += stride)
      for (let j = 0; j < 10; j++) assert.equal(tiles[i].vertices[k + j], legacy.changes[i].vertices[k + j])
  }
  same(heightCache(c, origin, true, 0, shoreV1).update(0, 0).changes[0], legacy.changes[0])
  return { additional, quarters, clipped, collapsed, roots, crests: checkCrests(tiles, c.R) }
}
