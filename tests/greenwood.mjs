// Quantisation, broadleaf patches and camera-independent transforms.
// Test a complete district on each side of the basin. Keep all three
// levels, then re-evaluate a subset through an overlapping chart.
import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { Crust, offsetPoint, scatter, unitPoint } from '../web/crust.js'
import { groveBits, groveCode, tintTree } from '../web/greenwood.js'
import { packStand } from '../web/standbuffer.js'
import { treeStride } from '../web/stand.js'
const { chart } = await chartworld('cameraProof')
const c = new Crust(chart)
const mix = new Map()
let count = 0,
  reentry = 0,
  crowns = 0
const colours = new Float32Array(3)
for (const { at } of chart.sites) {
  const rows = new Map()
  const headings = Array.from({ length: 10 }, () => new Uint32Array(24))
  const tones = Array.from({ length: 10 }, () => new Set())
  function check(v) {
    const code = groveCode(c.seed, v, unitPoint(v.at, c.R))
    assert.equal(code, Math.fround(code))
    const word = groveBits(code)
    const shape = word & 15
    assert.ok(shape < 10 && Number.isInteger(word) && word >= 0 && word < 2 ** 22)
    if (v.rise >= 18) assert.ok(![4, 5, 8].includes(shape))
    else assert.ok(![6, 9].includes(shape))
    tintTree(colours, 0, word)
    assert(colours.every((v) => v > 0.42 && v < 1.8))
    return code
  }
  scatter(c, at, 1120, (v) => {
    if (v.kind !== 1) return
    const code = check(v),
      word = groveBits(code)
    const shape = word & 15
    const bucket = Math.floor((((word >> 4) & 511) * 24) / 512)
    headings[shape][bucket]++
    tones[shape].add(word >> 13)
    rows.set(v.at.join('/'), code)
    if (!mix.has(code)) mix.set(code, { shape, v })
    count++
  })
  assert.ok(rows.size > 5000)
  const shift = offsetPoint(at, -232, 328, c.R)
  scatter(c, shift, 620, (v) => {
    if (v.kind !== 1) return
    assert.equal(check(v), rows.get(v.at.join('/')))
    reentry++
  })
  for (let k = 0; k < 10; k++) {
    assert.ok(headings[k].every((value) => value > 0))
    assert.ok(tones[k].size >= 50)
  }
}
for (const key of [-2, -1, 0, 0.5, 0.9999999, 1]) assert.equal(groveBits(key), -1)
assert.ok(count > 20000 && reentry > 3000 && mix.size > 12000)
const test = [...mix].slice(0, 16001)
const data = new Float32Array(treeStride * test.length)
for (const [i, [code, { v }]] of test.entries()) {
  data.set([i / 256, 12, -6, 1, v.rise, v.width, code, 12, 12, 12, 12, 12, 12], i * treeStride)
}
const ref = new Map()
for (const { key, lod, lower, matrix, color, count: n } of packStand(c.R, chart.sites[0].at, data, 0, 0)
  .layers) {
  for (let j = 0; j < n; j++) {
    const p = j * 16
    const i = matrix[p + 12] * 256
    const [code, { shape, v }] = test[i]
    assert.equal(key, 100 + lod * 10 + shape)
    assert.equal(lower[j * 3], 12)
    const size = (k) => Math.hypot(...matrix.subarray(p + k, p + k + 3))
    assert.ok(Math.abs(size(0) - v.width) < 0.00002)
    assert.ok(Math.abs(size(4) - v.rise) < 0.00002)
    assert.ok(size(8) <= v.width + 0.00002 && size(8) > 0.785 * v.width)
    tintTree(colours, 0, groveBits(code))
    assert.deepEqual(color.subarray(3 * j, 3 * j + 3), colours)
    const m = matrix.subarray(p, p + 16)
    if (ref.has(i)) assert.deepEqual(m, ref.get(i))
    else ref.set(i, m)
    crowns++
  }
}
assert.equal(ref.size, test.length)
assert.equal(crowns, 3 * test.length)
console.log({ count, reentry, styles: mix.size, crowns })
