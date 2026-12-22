// Match the art manifest to the products issued on every solid world.
// Only the server decides how much was collected or when it was handed over.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { indexLodes, lodeFactory, loadLodes, sampleRange } from '../web/lode.js'
import { surveySeed, treeStride } from '../web/stand.js'
import { packStand } from '../web/standbuffer.js'
import { pointLens } from '../web/gimbal.js'
import { offsetPoint } from '../web/geodesy.js'

const read = (name) => readFile(new URL('../' + name, import.meta.url))
const { rawSet, articles } = JSON.parse(await read('internal/sim/territory.json'))
const raw = articles.filter((row) => row.branch === 'raw')
const key = String(await read('internal/sim/plantation.go')).match(/var climateKey = \[8\]int\{([^}]+)\}/)
const climates = key[1].split(',').map(Number)
const charts = climates.flatMap((code, i) =>
  i === 1 || i === 6 ? [] : [rawSet[code - 1].map((k) => raw[k])],
)
assert.equal(charts.length, 6)
const bin = await read('web/media/descent/lodes.bin')
const data = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength)
const table = indexLodes(data)
assert.throws(() => indexLodes(data.slice(0, -1)))
assert.throws(() => indexLodes(data.slice(4)))
assert.deepEqual(new Set(table.keys()), new Set(charts.flat().map((row) => row.id)))
assert.equal(table.size, 13)
assert.ok(bin.length < 9 * 1024 * 1024)
const near = new T.Vector3(),
  b = new T.Vector3(),
  c = new T.Vector3(),
  normal = new T.Vector3(),
  jitter = new T.Vector3()
let vertices = 0,
  facing = 0,
  seams = 0,
  peak = 0
const triangles = [0, 0, 0]
for (const [id, entry] of table) {
  const f = await lodeFactory(entry),
    g = f()
  const a = g.attributes
  assert.equal(g.name, 'Survey ' + id)
  assert.equal(g.index.count, entry.counts[2])
  const n = a.position.count
  vertices += n
  let bottom = 1,
    top = -1,
    r = 0
  assert.ok(n <= 65535)
  for (let i = 0; i < n; i++) {
    near.fromBufferAttribute(a.position, i)
    const h = near.y
    r = Math.max(r, Math.hypot(near.x, near.z))
    bottom = Math.min(bottom, h)
    top = Math.max(top, h)
    assert.ok(Math.abs(normal.fromBufferAttribute(a.normal, i).length() - 1) < 0.0001)
    jitter.fromBufferAttribute(a.fragmentRoot, i)
    assert.ok(jitter.toArray().every((t) => t >= 0 && t <= 1))
    assert.ok(
      normal
        .fromBufferAttribute(a.color, i)
        .toArray()
        .every((t) => t >= 0 && t <= 1),
    )
  }
  assert.ok(top === 1 && bottom < -0.02 && bottom >= -1 && r > 0.75 && r <= 1)
  const order = g.index.array
  for (let v = 0; v < order.length; v += 3) {
    const level = v < entry.counts[0] ? 0 : v < entry.counts[1] ? 1 : 2
    near.fromBufferAttribute(a.position, order[v])
    b.fromBufferAttribute(a.position, order[v + 1]).sub(near)
    c.fromBufferAttribute(a.position, order[v + 2]).sub(near)
    b.cross(c)
    assert.ok(b.lengthSq() > 0)
    for (let k = 0; k < 3; k++) {
      const idx = order[v + k]
      const flags = -a.fragmentRoot.getW(idx)
      assert.equal(flags % 4, level + 1)
      assert.ok(normal.fromBufferAttribute(a.normal, idx).dot(b) > 0, 'normal on ' + id + ' / ' + v)
      facing++
    }
  }
  entry.counts.forEach((count, k) => (triangles[k] += count / 3))
  const item = { visible: true, geometry: g, instanceMatrix: { array: new T.Matrix4().elements } }
  for (const [d, k] of [
    [182, 2],
    [460, 2],
    [465, 1],
    [1084, 1],
    [1460, 0],
    [405, 2],
  ]) {
    sampleRange(item, new T.Matrix4().makeTranslation(0, 0, d))
    assert.equal(g.drawRange.count, entry.counts[k])
  }
  g.dispose()
}
const at = [0.34, 3.14159265],
  R = 7900029
for (const start of [0, 1, 127, 3454312371, 0x80000000, 0xfffffffe, 0xffffffff]) {
  const items = new Float32Array(treeStride * 5)
  for (let i = 0; i < 5; i++) {
    items.set(
      [i * 20, 42, 30, 4, 21, 13, surveySeed(start, (start + i) >>> 0), 42, 42, 42, 42, 42, 42],
      i * treeStride,
    )
  }
  const { layers } = packStand(R, at, items, 0, 0)
  assert.deepEqual(
    layers.map((g) => g.key),
    [400, 401, 402, 403, 404],
  )
  for (const [i, g] of layers.entries()) {
    assert.equal(g.count, 1)
    assert.equal(g.upper[3], 3)
    assert.deepEqual([...g.color], [1, 1, 1])
    const state = { at, target: 8 + i, yaw: 0, focus: { at: offsetPoint(at, 39, 0, R), h: 63 } }
    const shot = pointLens({ yaw: 0 }, state, 80, R)
    const err = Math.abs(shot.range - Math.hypot(39, 80 - 52.5))
    assert.ok(err < 0.002)
    peak = Math.max(peak, err)
    seams++
  }
}
const request = globalThis.fetch
let requests = 0
try {
  globalThis.fetch = async (url) => {
    requests++
    assert.ok(url.pathname.endsWith('/media/descent/lodes.bin'))
    return new Response(data)
  }
  assert.equal(await loadLodes(null), null)
  assert.equal(requests, 0)
  for (const plan of charts) {
    const factories = await loadLodes(plan)
    const opened = factories.map((f) => f())
    assert.deepEqual(
      opened.map((g) => g.name),
      plan.map((s) => 'Survey ' + s.id),
    )
    for (const g of opened) g.dispose()
  }
  assert.deepEqual(await loadLodes([{ id: -1 }, null]), [null, null])
  assert.equal(requests, 1)
} finally {
  globalThis.fetch = request
}
console.log({ products: table.size, vertices, triangles, facing, bytes: bin.length, seams, peak })
