import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import * as T from 'three'
import { chartworld } from './chartworld.mjs'
import { readThicket } from '../web/thicket.js'
import { materialLevels } from '../web/bedrock.js'
import { outcrop } from '../web/outcrop.js'
import { Crust, basis, unitPoint, dot3, offsetPoint } from '../web/crust.js'
import { gridBasis } from '../web/heightfield.js'
import { plantingFrame } from '../web/planting.js'
import { vergeCache, floorSampler } from '../web/stand.js'
import { rocks, secondary, rubbleLevel } from '../web/rubble.js'
import { ridgeMatrix } from '../web/hillshade.js'
import { rockRaster } from '../web/lithicshade.js'

async function binary(file, sha) {
  const b = await readFile(new URL('../web/media/descent/' + file + '.bin', import.meta.url))
  assert.equal(createHash('sha256').update(b).digest('hex'), sha)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
const dust = await binary('regolith', '2664337f555e13ac9d79edca643c99a2c23a76f2222ec93d1ba870364a55e99a')
const chips = await binary('rubble', '87003db5a3ba9cba7008a63c73f5e037117c8f4c7f4376faa82a87fbea463e9a')
assert.throws(() => materialLevels(dust))
assert.throws(() => readThicket(chips))
assert.throws(() => readThicket(chips.slice(0, -1), true))
assert.throws(() => materialLevels(dust.slice(0, -1), 'regolith'))
const { models, diffuse, bump } = readThicket(chips, true)
assert.equal(models.length, 21)
for (const atlas of [...materialLevels(dust, 'regolith'), diffuse, bump]) {
  const size = atlas[0].width
  assert.equal(atlas.length, Math.log2(size) + 1)
  for (let i = 0; i < atlas.length; i++) {
    const w = size >> i
    assert.equal(atlas[i].width, w)
    assert.equal(atlas[i].height, w)
    assert.equal(atlas[i].data.byteLength, Math.ceil(w / 4) ** 2 * 16 * (size === 2048 ? 1 : 4))
  }
}
const profile = models.map(({ position: p, index, normal, uv }, i) => {
  assert.equal(index.length, [1184, 378, 92][i % 3] * 3)
  const y = p.filter((_, n) => n % 3 === 1)
  const min = Math.min(...y),
    max = Math.max(...y)
  assert(min <= 0.0003 && max > 0.04 && max < 0.2)
  assert(uv.every((f) => f > 0 && f < 65535))
  for (let n = 0; n < p.length; n += 3)
    assert(Math.abs(Math.hypot(normal[n], normal[n + 1], normal[n + 2]) / 32767 - 1) < 0.005)
  return max
})
const { chart } = await chartworld('cameraProof/mare')
const c = new Crust(chart)
let pieces = 0
for (let variant = 0; variant < 4; variant++) {
  let summit
  for (let level = 0; level < 3; level++) {
    const g = outcrop(c, 0, level, variant, models)
    const { position: p, uv, normal } = g.attributes
    assert.equal(uv.count, p.count)
    assert.equal(p.count / 3, 378 + [6, 2, 0][level] * 92)
    let top = 0,
      bottom = 0
    for (let j = 0; j < p.count; j++) {
      assert(Math.hypot(p.getX(j), p.getZ(j)) <= 1.000001)
      assert(normal.getX(j) ** 2 + normal.getY(j) ** 2 + normal.getZ(j) ** 2 > 0.999)
      top = Math.max(top, p.getY(j))
      bottom = Math.min(bottom, p.getY(j))
    }
    assert(Math.abs(top - 1) < 0.0001 && bottom < -1.42)
    const main = p.array.subarray(0, 378 * 9)
    if (!level) summit = main
    else assert.deepEqual(main, summit)
    pieces += p.count / 3
    g.dispose()
  }
}
let primary = 0,
  extras = 0,
  highest = 0,
  error = 0,
  turns = 0,
  across = 0,
  shadowResidual = 0
const selected = new Set()
for (const [at, x, z, polar] of [
  [chart.sites[1].at, 128, 0, false],
  [[Math.PI / 2 - 0.000023, Math.PI - 0.00001], 64, -64, true],
  [[-Math.PI / 2 + 0.000003, -Math.PI + 0.00002], -128, -64, true],
]) {
  const world = polar ? Object.assign(new Crust(chart), { height: () => 2746.362 }) : c
  const grid = vergeCache(world, at, 1)
  const sample = floorSampler(world, gridBasis(at))
  const plant = plantingFrame(c.R, at)
  const first = grid.update(x, z, true)
  const next = grid.update(x + 64, z)
  const all = grid.update(x + 64, z, true)
  assert.equal(next.cells.length, 3)
  assert.equal(all.cells.length, 9)
  for (const tile of all.cells) {
    assert.deepEqual(
      tile,
      [...first.cells, ...next.cells].find((q) => q.x === tile.x && q.z === tile.z),
    )
    if (!tile.instances.length) continue
    assert.equal(tile.loose.length, 35 ** 2)
    const base = rocks(tile, plant),
      fan = secondary(tile, base, plant, c.R)
    assert.deepEqual(fan, secondary(tile, base, plant, c.R))
    primary += base.count
    extras += fan.count
    for (const block of [base, fan]) {
      for (let j = 0; j < block.count; j++) {
        const r = block.rows,
          i = j * 16
        const step = block.widths[j]
        const X = r[i + 12],
          Y = r[i + 13],
          Z = r[i + 14]
        const scale = c.R / (c.R + Y)
        const height = sample.at(X * scale, Z * scale, 2)
        error = Math.max(error, Math.abs(Y - height))
        if (Math.abs(X * scale - tile.x) > 32 || Math.abs(Z * scale - tile.z) > 32) across++
        const kind = block.types[j]
        const size = Math.hypot(r[i + 4], r[i + 5], r[i + 6])
        highest = Math.max(highest, profile[3 * kind] * size)
        assert(0 <= block.tone[j] && block.tone[j] <= 1)
        selected.add(kind)
        for (const [d, lod] of [
          [0, 0],
          [66 * step + 0.01, 1],
          [176 * step + 0.01, 2],
          [97, -1],
        ]) {
          assert.equal(rubbleLevel(step, d), lod)
          turns++
        }
      }
    }
  }
  // The star's shadow raster follows planet-fixed fractional pixel
  // coordinates even through a pole crossing and an origin change.
  const sun = basis(chart.sun)
  const origin = unitPoint(at, c.R + 80)
  for (const raster of rockRaster) {
    let baseline
    for (let n = -5; n <= 5; n++) {
      const p = offsetPoint(at, 34 * n, -53 * n, c.R)
      const frame = basis(p)
      const h = 65 + 4 * n
      const shift = origin.map((v, i) => v - frame.u[i] * (c.R + h))
      const ray = new T.Vector3(dot3(frame.e, shift), dot3(frame.u, shift), -dot3(frame.n, shift))
      ray.applyMatrix4(ridgeMatrix(p, h, c.R, sun, new T.Matrix4(), raster))
      const frac = [ray.x * 768, ray.y * 768]
      if (!baseline) baseline = frac
      for (let i = 0; i < 2; i++) {
        const drift = frac[i] - baseline[i]
        shadowResidual = Math.max(shadowResidual, Math.abs(drift - Math.round(drift)))
      }
    }
  }
}
console.log({ primary, extras, highest, error, across, turns, pieces, shadowResidual })
assert.equal(selected.size, 7)
assert(primary > 10000 && extras > 2 * primary && across > 90)
assert(error < 0.00034 && highest < 0.24 && shadowResidual < 0.00001)
