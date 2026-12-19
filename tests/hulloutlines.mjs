// Compare bare metal at a common hull length. A colour swap, different
// lights, a larger model or a shifted pivot should not change this score.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Group, Mesh } from 'three'
import { decode } from '../web/keel.js'
import { calibrate } from '../web/keelscale.js'
import { rearrange } from '../web/profilemesh.js'
import { mask, score, summary } from '../tools/ship/outlines.mjs'
import { survey } from '../tools/ship/plating.mjs'

const { ships } = JSON.parse(readFileSync(new URL('../web/flightline.json', import.meta.url)))
const report = process.argv.includes('--report')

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
