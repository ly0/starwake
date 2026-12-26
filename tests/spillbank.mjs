// Keep the landing survey, the worker and every visible rock in agreement.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chartworld } from './chartworld.mjs'
import { Crust, rangeBearing, scatter } from '../web/crust.js'
import { spillStones } from '../web/spillbank.js'
import { springMesh } from '../web/basinmesh.js'
import { spillLedge } from '../web/cobble.js'
import { outcrop } from '../web/outcrop.js'
import { floorSampler, forestCache, treeStride } from '../web/stand.js'
import { packStand } from '../web/standbuffer.js'
import {
  gridBasis,
  planePoint,
  heightCache,
  springGrid,
  pitch,
  half,
  line,
  stride,
} from '../web/heightfield.js'
import { riverCode } from '../web/riffle.js'

async function survey() {
  const dir = await mkdtemp(join(tmpdir(), 'starwake-ledge-'))
  try {
    const file = join(dir, 'survey.json')
    const binary = process.env.SW_TEST_PROJECTOR
    const match = '^TestTerrainSpillbank$'
    execFileSync(
      binary || 'go',
      binary ? ['-test.run=' + match] : ['test', '-run', match, './internal/sim', '-count=1'],
      { env: { ...process.env, SW_TEST_SPILLBANK: file }, stdio: 'inherit' },
    )
    return JSON.parse(await readFile(file, 'utf8'))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

const { chart } = await chartworld('cameraProof')
const c = new Crust(chart),
  all = spillStones(c),
  records = await survey()
assert.equal(records.length, all.length)
assert.strictEqual(spillStones(c), all)
assert(all.length > 60)
assert.equal(spillStones(new Crust({ ...chart, spring: undefined })).length, 0)
assert.equal(spillStones(new Crust({ ...chart, spring: { ...chart.spring, blocks: undefined } })).length, 0)

let roots = 0,
  joins = 0,
  drift = 0,
  positions = 0,
  surfaces = 0,
  precision = 0,
  white = 0,
  packed = 0
const forms = new Set()
for (const [i, r] of all.entries()) {
  const q = records[i]
  assert.equal(q.salt, r.salt)
  assert.equal(q.width, r.width)
  assert.equal(q.rise, r.rise)
  assert(r.h + r.rise > r.stage)
  positions = Math.max(positions, rangeBearing(q.at, r.at, c.R).range)
  precision = Math.max(precision, Math.abs(r.h - q.h))
  const found = []
  scatter(c, r.at, 0.035, (v) => found.push(v))
  assert(found.includes(r))
  const code = riverCode(r) * (r.ledge ? -1 : 1)
  let first
  for (const [lod, d] of [0, 1000, 1500].entries()) {
    const h = r.h
    const layers = packStand(
      c.R,
      r.at,
      new Float32Array([0, h, 0, 0, r.rise, r.width, code, h, h, h, h, h, h]),
      d,
      0,
    ).layers
    assert.equal(layers.length, 1)
    const [{ key, matrix, color }] = layers
    const style = r.ledge ? 8 + (r.salt >>> 31) : 4 + (r.salt >>> 30)
    assert.equal(key, style + 10 * lod)
    if (lod) assert.deepEqual(matrix, first)
    first = matrix
    forms.add(style)
    packed++
    assert(Math.abs(Math.hypot(...matrix.slice(0, 3)) - r.width) < 1e-5)
    assert(Math.abs(Math.hypot(...matrix.slice(4, 7)) - r.rise) < 1e-5)
    assert(Math.abs(color[1] + 24 - Math.max(-2, r.stage - r.h)) < 0.0051)
  }
}
assert.equal(forms.size, 6)
assert(positions < 1e-5 && precision < 1e-5)

// Sample the drawn triangles independently of the plant height sampler.
function drawn(part, x, z, left, top, d) {
  const col = Math.floor((x - left) / d),
    row = Math.floor((z - top) / d)
  const head = row * line + col
  function point(id) {
    const b = part.vertices,
      k = id * stride
    const m = c.R / (c.R + b[k + 1])
    return [b[k] * m - x, b[k + 2] * m - z, b[k + 1]]
  }
  for (let j = part.rows[head]; j < part.rows[head + 1]; j += 3) {
    const [ax, az, ay] = point(part.faces[j]),
      [bx, bz, by] = point(part.faces[j + 1]),
      [cx, cz, cy] = point(part.faces[j + 2])
    const u = cx * bz - cz * bx,
      v = ax * cz - az * cx,
      w = bx * az - bz * ax
    if (Math.min(u, v, w) < -0.00001) continue
    return (u * ay + v * by + w * cy) / (u + v + w)
  }
  throw Error('missing triangle')
}
for (const origin of [c.chart.sites[0].at, all[0].at, all[6].at]) {
  const ref = gridBasis(origin),
    grid = springGrid(c, origin),
    v = floorSampler(c, ref)
  const [x, z] = planePoint(ref, c.R, all[6].at)
  const bank = forestCache(c, origin).update(x, z)
  const words = new Map()
  for (let i = 0; i < bank.instances.length; i += treeStride) {
    const b = bank.instances
    if (b[i + 3] !== 0 || Math.abs(b[i + 6]) < 2) continue
    if (!words.has(b[i + 6])) words.set(b[i + 6], [])
    words.get(b[i + 6]).push(b.subarray(i, i + treeStride))
  }
  for (const stone of all) {
    const code = riverCode(stone) * (stone.ledge ? -1 : 1)
    const item = words
      .get(code)
      ?.find((q) => Math.abs(q[5] - stone.width) < 0.00001 && Math.abs(q[4] - stone.rise) < 0.00001)
    assert(item)
    roots++
  }
  const { changes } = heightCache(c, origin).update(x, z, true)
  for (const layer of changes) {
    if (layer.i > 4) continue
    const d = pitch(layer.i),
      left = layer.x - half * d,
      top = layer.z - half * d
    const part = springMesh(grid, layer, left, top, d, c.R)
    for (const r of all) {
      const [px, pz] = planePoint(ref, c.R, r.at)
      const height = v.at(px, pz, d)
      assert.equal(height, v.at(px, pz, 2))
      const projected = drawn(part, px, pz, left, top, d)
      drift = Math.max(drift, Math.abs(height - projected))
      surfaces++
    }
  }
}
assert(drift < 0.002)
for (let style = 0; style < 2; style++) {
  const { index, position, normal } = spillLedge(style)
  const links = new Set()
  for (let i = 0; i < index.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = index[i + j],
        b = index[i + ((j + 1) % 3)]
      assert(a !== b && a * 3 < position.length)
      assert(Math.abs(Math.hypot(...normal.slice(3 * a, 3 * a + 3)) - 1) < 0.00001)
      assert(!links.has(a * 65536 + b))
      if (links.delete(b * 65536 + a)) joins++
      else links.add(a * 65536 + b)
    }
  assert.equal(links.size, 0)
  for (let lod = 0; lod < 3; lod++) {
    const g = outcrop(c, 0, lod, 8 + style)
    const p = g.attributes.position
    let low = Infinity,
      high = -Infinity
    for (let j = 0; j < index.length; j++) {
      assert(Math.hypot(p.getX(j), p.getZ(j)) < 1.00001)
      low = Math.min(low, p.getY(j))
      high = Math.max(high, p.getY(j))
      white++
    }
    assert(low < -1.42 && high === 1)
    g.dispose()
  }
}
console.log({
  rocks: all.length,
  forms: [...forms],
  roots,
  surfaces,
  joins,
  drift,
  positions,
  precision,
  packed,
  white,
})
