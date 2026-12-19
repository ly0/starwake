// Compare bare metal at a common hull length. A colour swap, different
// lights, a larger model or a shifted pivot should not change this score.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Group, Mesh } from 'three'
import { decode } from '../web/keel.js'
import { calibrate } from '../web/keelscale.js'
import { rearrange } from '../web/profilemesh.js'
import { dim, survey } from '../tools/ship/plating.mjs'

const { ships } = JSON.parse(readFileSync(new URL('../web/flightline.json', import.meta.url)))
const report = process.argv.includes('--report')

function mask({ depth }) {
  let l = dim,
    r = -1,
    t = dim,
    b = -1,
    n = 0
  for (let i = 0; i < depth.length; i++)
    if (Number.isFinite(depth[i])) {
      const x = i % dim,
        y = (i / dim) | 0
      l = Math.min(l, x)
      r = Math.max(r, x)
      t = Math.min(t, y)
      b = Math.max(b, y)
      n++
    }
  assert(n > 300 && l > 0 && r < dim - 1 && t > 0 && b < dim - 1, 'incomplete projection')
  const dx = Math.floor((dim - 1 - r - l) / 2),
    dy = Math.floor((dim - 1 - b - t) / 2)
  const words = new Uint32Array(Math.ceil((dim * dim) / 32))
  for (let y = t; y <= b; y++)
    for (let x = l; x <= r; x++) {
      const p = y * dim + x
      if (!Number.isFinite(depth[p])) continue
      const k = p + dy * dim + dx
      words[k >>> 5] |= 1 << (k & 31)
    }
  return { words, n }
}
function overlap(a, b) {
  let count = 0
  for (let k = 0; k < a.words.length; k++) {
    let x = a.words[k] & b.words[k]
    x -= (x >>> 1) & 0x55555555
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
    count += (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
  }
  return count / (a.n + b.n - count)
}
function score(a, b) {
  return a.reduce((sum, m, i) => sum + overlap(m, b[i]), 0) / a.length
}
function outlines(ship, far) {
  const file = 'web/media/hulls/' + ship.model + (far ? '-far' : '') + '.bin'
  const raw = readFileSync(file)
  const buffer = new Uint8Array(raw).buffer
  const packed = rearrange(buffer)
  assert(raw.equals(Buffer.from(rearrange(packed, true))), file)
  const { layers } = decode(buffer, null)
  const body = new Group()
  for (const g of layers) body.add(new Mesh(g))
  const factor = calibrate(body)
  assert(factor > 0)
  for (const layer of layers) {
    const box = layer.boundingBox
    for (const v of [box.min, box.max]) assert(Math.max(...v.toArray().map(Math.abs)) * factor < 6, file)
  }
  if (!report && !far)
    assert.equal(
      layers.reduce((n, g) => n + g.index.count, 0),
      ship.triangles * 3,
      file,
    )
  return [1, 2, 3].map((axis) => mask(survey([body.children[0]], axis)))
}

assert.throws(() => rearrange(new ArrayBuffer(9)), /length/)
assert.throws(() => rearrange(new ArrayBuffer(36)), /header/)
const near = [],
  far = [],
  detail = [],
  pairs = []
for (const s of ships) {
  const a = outlines(s, false),
    b = outlines(s, true)
  detail.push({ score: score(a, b), first: s.code, second: 'far' })
  for (const [i, prev] of near.entries()) {
    pairs.push({
      score: score(a, prev),
      first: s.code,
      second: ships[i].code,
      line: s.line === ships[i].line,
      yard: s.yard === ships[i].yard,
      distant: score(b, far[i]),
    })
  }
  near.push(a)
  far.push(b)
}
function summary(rows, key = 'score') {
  rows.sort((a, b) => a[key] - b[key])
  const pct = (x) => (100 * x).toFixed(2) + '%'
  const top = rows.at(-1),
    bottom = rows[0]
  return [
    rows.length,
    'mean',
    pct(rows.reduce((n, p) => n + p[key], 0) / rows.length),
    'min',
    pct(bottom[key]),
    bottom.first,
    bottom.second,
    'max',
    pct(top[key]),
    top.first,
    top.second,
  ].join(' ')
}
console.log('within class', summary(pairs.filter((p) => p.line)))
console.log('within yard', summary(pairs.filter((p) => p.yard)))
console.log('all near', summary(pairs))
console.log('all far', summary(pairs, 'distant'))
console.log('near/far agreement', summary(detail))
if (!report) {
  // These bounds only catch regressions and swapped meshes. They do not
  // judge the art or require a particular ratio for visibly distinct ships.
  for (const pair of pairs) assert(Math.max(pair.score, pair.distant) < 0.86, JSON.stringify(pair))
  for (const d of detail) assert(d.score > 0.68, JSON.stringify(d))
}
