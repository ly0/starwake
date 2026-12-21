// Exercise the same moving window used by the Chrome worker. Verify all
// nine parent cutouts, not just a view down the centre of the first pad.
import assert from 'node:assert/strict'
import { checkMeadows } from './meadow.mjs'
import { triangleAt, inspectRelief } from './escarpment.mjs'
import { inspectReserve } from './landreserve.mjs'
import { inspectCrossings } from './landcross.mjs'
import { inspectOutcrops } from './outcrop.mjs'
import { inspectSurface } from './chase.mjs'
import { chartworld } from './chartworld.mjs'
import { Crust, basis, offsetPoint, dot3, rangeBearing } from '../web/crust.js'
import {
  heightCache,
  half,
  line,
  pitch,
  levelCount,
  indices,
  stride,
  clipBounds,
  shift,
  morphLo,
  morphHi,
  planePoint,
  fromPlane,
  gridBasis,
  transportGrid,
  chartSpan,
} from '../web/heightfield.js'
import { coverQueue, forestCache, treeStride, reach, vergeCache, vergeSize, vergeEdge } from '../web/stand.js'

const charts = (await chartworld('terrainProof')).map(([chart]) => chart)
console.log(inspectOutcrops(charts))
console.log(inspectCrossings(charts.find((chart) => chart.terrain === 7)))
const types = new Set()
let checks = 0,
  views = 0,
  posts = 0,
  features = 0
const patterns = new Set()
for (const chart of charts) {
  if (types.has(chart.terrain)) continue
  types.add(chart.terrain)
  const c = new Crust(chart)
  views += inspectSurface(c)
  if (chart.terrain === 7) console.log(inspectRelief(c), inspectReserve(c))
  const origin = chart.sites[0].at
  const data = heightCache(c, origin)
  const tiles = Array(levelCount)
  function compare(a, b) {
    assert.ok(Math.abs(a - b) < 1e-5, a + ' != ' + b)
    checks++
  }
  function samePost(f, x, z, g) {
    const d = pitch(f.i + 1)
    const u = (x - half) / 2 + half + (f.x - g.x) / d,
      v = (z - half) / 2 + half + (f.z - g.z) / d
    const expected = triangleAt(g, c.R, u, v)
    const i = (z * line + x) * stride
    for (let k = 0; k < 10; k++) compare(f.vertices[i + 10 + k], Math.fround(expected(k)))
  }
  function move(x, z, initial = false) {
    const next = data.update(x, z)
    if (initial) assert.equal(next.changes.length, levelCount)
    for (const p of next.changes) {
      const old = tiles[p.i]
      if (old) {
        const dx = (p.x - old.x) / pitch(p.i),
          dz = (p.z - old.z) / pitch(p.i)
        assert.ok(dx % 2 === 0)
        assert.ok(dz % 2 === 0)
        for (let row = 0; row < line; row += 13)
          for (let col = 0; col < line; col += 11) {
            if (row + dz < 0 || row + dz >= line || col + dx < 0 || col + dx >= line) continue
            const i = stride * (row * line + col),
              j = stride * ((row + dz) * line + col + dx)
            for (let k = 0; k < stride; k++) assert.equal(p.vertices[i + k], old.vertices[j + k])
            posts++
          }
      }
      tiles[p.i] = p
    }
    const b = clipBounds(tiles)
    assert.ok(b.left <= x && b.right >= x && b.top <= z && b.bottom >= z)
    for (let i = 1; i < levelCount; i++) {
      const fine = tiles[i - 1],
        coarse = tiles[i]
      // The most displaced permitted centre must leave a full fine
      // cell before either side of the joint can start changing.
      const travel =
        Math.max(b.right - fine.x, fine.x - b.left, b.bottom - fine.z, fine.z - b.top) / pitch(i - 1)
      assert.ok(half - travel >= morphHi + 1 && half + travel <= 2 * morphLo - 1)
      const dx = (fine.x - coarse.x) / pitch(i),
        dz = (fine.z - coarse.z) / pitch(i)
      const key = dx + ':' + dz
      if (!patterns.has(key)) {
        patterns.add(key)
        assert.ok([0, shift / 2, -shift / 2].includes(dx) && [0, shift / 2, -shift / 2].includes(dz))
        const tri = indices(dx, dz)
        assert.equal(tri.length, 18 * half * half)
        const occupied = new Set()
        for (let k = 0; k < tri.length; k += 6) {
          const x = (tri[k] % line) - half - dx,
            z = Math.floor(tri[k] / line) - half - dz
          assert.ok(Math.max(Math.abs(x + 0.5), Math.abs(z + 0.5)) > half * 0.5)
          occupied.add(tri[k])
        }
        assert.equal(occupied.size, 3 * half * half)
      }
      if (!next.changes.some((v) => v.i === i - 1 || v.i === i)) continue
      for (let j = 0; j < line; j++) {
        samePost(fine, 0, j, coarse)
        samePost(fine, j, 0, coarse)
        samePost(fine, line - 1, j, coarse)
        samePost(fine, j, line - 1, coarse)
      }
    }
    return next
  }
  const start = move(0, 0, true)
  assert.equal(move(0, 0).changes.length, 0)
  const east = move(44, 0)
  assert.equal(east.changes.length, 1)
  assert.ok(east.sampled < start.sampled * 0.02)
  for (const x of [-63, 0, 63]) for (const z of [-63, 0, 63]) move(x, z)
  for (const point of [
    [678, 155],
    [-457, -420],
    [1601, -624],
    [8, 13],
  ])
    move(...point)
  for (const base of [[Math.PI * 0.5, 1.5], [-Math.PI * 0.5, 0.81], [0.7, Math.PI], origin]) {
    const spot = offsetPoint(base, -900, 1300, c.R)
    const a = planePoint(basis(base), c.R, spot)
    const angular = Math.hypot(900, 1300) / c.R
    const extent = Math.tan(angular) / angular
    compare(a[0], -900 * extent)
    compare(a[1], -1300 * extent)
  }
  const step = pitch(levelCount - 1)
  const distance = chartSpan(c.R)
  for (const start of [origin, [1.5701, -2], [-1.5707, 0.4], [0.001, Math.PI - 0.0001], [Math.PI / 2, 1]]) {
    let home = transportGrid(null, start, c.R)
    for (let i = 0; i < 32; i++) {
      const f = gridBasis(home)
      const angle = i * 0.37
      const at = offsetPoint(home, distance * 1.02 * Math.sin(angle), distance * 1.02 * Math.cos(angle), c.R)
      const next = transportGrid(home, at, c.R)
      const g = gridBasis(next)
      const [x, z] = planePoint(f, c.R, next)
      compare(x, Math.round(x / step) * step)
      compare(z, Math.round(z / step) * step)
      compare(dot3(g.e, g.u), 0)
      compare(dot3(g.e, g.n), 0)
      compare(dot3(g.n, g.u), 0)
      for (const k of ['e', 'n', 'u']) {
        compare(dot3(g[k], g[k]), 1)
        assert.ok(dot3(g[k], f[k]) > 0.9995)
      }
      assert.ok(rangeBearing(next, at, c.R).range < 0.71 * step)
      const back = fromPlane(g, c.R, ...planePoint(g, c.R, home))
      compare(rangeBearing(back, home, c.R).range, 0)
      home = next
    }
    const far = offsetPoint(home, 2 * distance, 0, c.R)
    assert.deepEqual(transportGrid(home, far, c.R), far)
    const antipode = offsetPoint(home, 0, Math.PI * c.R, c.R)
    assert.deepEqual(transportGrid(home, antipode, c.R), antipode)
  }
  const forest = forestCache(c, origin)
  const a = forest.update(0, 0),
    b = forest.update(160, 0)
  const stands = coverQueue(3)
  stands.push(a)
  assert.equal(stands.take(0, 0), a)
  stands.push(b)
  assert.equal(stands.take(79, 0), undefined)
  const ahead = stands.take(120, 0)
  assert.equal(ahead.soundings, a.soundings)
  assert.equal(ahead.instances, b.instances)
  assert.equal(stands.take(0, 0), a)
  stands.reset()
  assert.ok(!stands.has(0, 0) && !stands.take(0, 0))
  const existing = new Map()
  for (let i = 0; i < a.instances.length; i += treeStride)
    existing.set(a.instances[i] + ':' + a.instances[i + 2], i)
  for (let i = 0; i < b.instances.length; i += treeStride) {
    const v = b.instances
    if (Math.hypot(v[i], v[i + 2]) > reach - 200) continue
    const x = existing.get(v[i] + ':' + v[i + 2])
    assert.ok(x !== undefined)
    for (let j = 0; j < 7; j++) assert.equal(a.instances[x + j], v[i + j])
    features++
  }
  if (chart.terrain === 7) {
    console.log(checkMeadows(c))
    const grass = vergeCache(c, origin)
    const field = grass.update(64, -64)
    assert.equal(field.cells.length, 169)
    const queue = coverQueue(6)
    queue.push(field)
    assert.equal(queue.take(64, -64), field)
    const roots = new Set()
    const cells = new Map()
    for (const tile of field.cells) {
      cells.set(tile.x + ':' + tile.z, tile.instances)
      assert.equal(tile.relative, true)
      const v = tile.instances
      assert.ok(v.every(Number.isFinite))
      for (let i = 0; i < v.length; i += 6) {
        const k = c.R / (c.R + v[i + 1])
        const x = tile.x + v[i],
          z = tile.z + v[i + 2]
        assert.ok(Math.abs(x * k - tile.x) <= vergeSize * 0.5 + 0.002)
        assert.ok(Math.abs(z * k - tile.z) <= vergeSize * 0.5 + 0.002)
        const signature = x + ':' + z
        assert.ok(!roots.has(signature))
        roots.add(signature)
      }
    }
    assert.ok(roots.size > 1000)
    assert.equal(grass.update(64, -64).cells.length, 0)
    const strip = grass.update(128, -64)
    assert.equal(strip.cells.length, 13)
    assert.ok(strip.cells.every((v) => v.x === 128 + vergeEdge - vergeSize * 0.5))
    const turn = grass.update(64, -64)
    assert.equal(turn.cells.length, 13)
    for (const q of turn.cells) assert.deepEqual(q.instances, cells.get(q.x + ':' + q.z))
    const diagonal = grass.update(128, 0)
    assert.equal(diagonal.cells.length, 25)
    queue.push(strip)
    queue.push(turn)
    queue.push(diagonal)
    // Accept all three replies before selecting one. The diagonal frame
    // references the exact old buffers where the rectangles overlap.
    const q = queue.take(128, 0)
    assert.equal(q.cells.length, 169)
    const ids = new Set()
    for (const tile of q.cells) {
      const id = tile.x + ':' + tile.z
      assert.ok(Math.abs(tile.x - 128) < vergeEdge && Math.abs(tile.z) < vergeEdge)
      assert.ok(!ids.has(id))
      ids.add(id)
      if (cells.has(id)) assert.equal(tile.instances, cells.get(id))
    }
    assert.equal(queue.take(64, -64), field)
    assert.equal(queue.take(128, -64).cells.length, 169)
    for (let step = 1; step <= 8; step++) {
      queue.push(grass.update(128 + 64 * step, 0))
      const visible = queue.take(128 + 64 * step, 0)
      assert.equal(visible.cells.length, 169)
    }
    assert.ok(!queue.has(128, -64) && !queue.has(64, -64))
    queue.reset()
    assert.equal(queue.take(640, 0), undefined)
    assert.equal(grass.update(128, 0, true).cells.length, 169)
    assert.equal(grass.update(-4096, 0).cells.length, 169)
    console.log({
      grassRoots: roots.size,
      cells: cells.size,
      strip: strip.cells.length,
      turn: turn.cells.length,
    })
  }
}
assert.ok(half - 20 > morphHi && (half + 20) / 2 < morphLo)
assert.equal(patterns.size, 9)
assert.equal(types.size, 6)
console.log({ surfaces: types.size, patterns: patterns.size, checks, posts, features, views })
