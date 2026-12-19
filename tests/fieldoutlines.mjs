// Ignore paint and size. Compare the three projections of each model
// with its peers and with the low-detail mesh used for distant objects.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { survey } from '../tools/ship/plating.mjs'
import { mask, score, summary } from '../tools/ship/outlines.mjs'
import { template, castingBounds, unpackCasting } from '../web/partsweep.js'
import { distantFrame } from '../web/fieldrange.js'
import { infrastructure, commandCenter, customsModule, moonTower } from '../web/fieldtypes.js'
import { hasDock } from '../web/berthspec.js'
const network = process.argv.includes('--network')
const towers = process.argv.includes('--towers')
const docks = process.argv.includes('--docks')
const verbose = process.argv.includes('--report')
const items = JSON.parse(readFileSync('internal/sim/territory.json')).articles.filter((a) =>
  docks ? hasDock(a.id) : towers ? moonTower(a.id) : network ? !moonTower(a.id) && (infrastructure(a.id) || commandCenter(a.id)) : a.branch === 'mobile',
)
const pairs = [],
  detail = [],
  near = []
const project = (geometries) =>
  [1, 2, 3].map((i) =>
    mask(
      survey(
        geometries.map((geometry) => ({ geometry, scale: { x: 5.6 } })),
        i,
      ),
    ),
  )
let total = 0,
  small = 0
for (const { id, role, art } of items) {
  assert.equal(id, art)
  const { parts } = unpackCasting(
    new Uint8Array(readFileSync('web/art/mill/' + art + '.bin')).buffer,
    10000 + art,
  )
  const geometries = parts.map(template)
  const { center, radius } = castingBounds(geometries)
  const far = distantFrame({ parts, center, radius }, network || towers || docks)
  assert(far.boundingSphere.radius > 0.56 && far.boundingSphere.radius < 1.2)
  assert([...far.attributes.color.array].every((x) => x >= 0 && Number.isFinite(x)))
  const count = geometries.reduce((sum, g) => sum + g.index.count, 0)
  total += count / 3
  small += far.index.count / 3
  assert(far.index.count > 120 && far.index.count < count, id)
  // template() shares the decoded position array. Build both remote
  // variants before the near geometry is centred for comparison.
  const frame =
    id === 6834
      ? distantFrame({ parts: parts.filter((p) => !customsModule(p.role)), center, radius }, true)
      : null
  for (const g of geometries) {
    g.translate(-center.x, -center.y, -center.z)
    g.scale(1 / radius, 1 / radius, 1 / radius)
  }
  far.rotateX(Math.PI / 2)
  if (frame) {
    assert(frame.index.count < far.index.count)
    frame.rotateX(Math.PI / 2)
    const bare = project(geometries.filter((_, i) => !customsModule(parts[i].role)))
    console.log('gantry', score(bare, project([frame])), score(bare, project(geometries)))
    assert(score(bare, project([frame])) > 0.69)
    assert(score(bare, project(geometries)) < 0.965)
  }
  const model = project(geometries)
  const d = project([far])
  detail.push({ first: id, second: 'distant', score: score(model, d) })
  for (const p of near)
    pairs.push({
      first: id,
      second: p.id,
      score: score(model, p.model),
      same: network ? commandCenter(id) === commandCenter(p.id) : role === p.role,
      distant: score(d, p.d),
    })
  near.push({ id, model, role, d })
}
const kin = pairs.filter((x) => x.same)
if (network)
  for (const ground of [true, false]) {
    const group = kin.filter((row) => commandCenter(row.first) === ground)
    console.log(ground ? 'ground' : 'orbit', summary(group))
  }
console.log('kin', summary(kin))
if (!towers) console.log('across roles', summary(pairs.filter((x) => !x.same)))
console.log('kin distant', summary(kin, 'distant'))
console.log('agreement', summary(detail))
console.log('triangles', total, small)
if (verbose) {
  for (const d of [...pairs].sort((a, b) => b.score - a.score).slice(0, 18))
    console.log(d.first, d.second, d.same, d.score.toFixed(4), d.distant.toFixed(4))
  for (const d of detail.slice(0, 5)) console.log(d.first, d.score.toFixed(4))
}

// Only guard against substitution or large losses of detail. A separation
// score alone says nothing about the aesthetics of an individual model.
if (!verbose) {
  assert.equal(near.length, docks ? 14 : towers ? 42 : network ? 16 : 63)
  assert.equal(kin.length, docks ? 40 : towers ? 861 : network ? 56 : 113)
  for (const row of pairs) assert(Math.max(row.score, row.distant) < 0.85, JSON.stringify(row))
  for (const row of detail) assert(row.score > (network || towers || docks ? 0.82 : 0.69), JSON.stringify(row))
  assert(small < total * 0.4)
}
