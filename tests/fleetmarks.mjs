import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { hullIndex, roles, contactHull, modelMark } from '../web/fleetmarks.js'
import { comparison } from '../web/fleetguide.js'
import { profileScale, drawingName } from '../web/hullplates.js'
import { vesselPortrait, wovenForms } from '../web/vessels.js'
import { icon, pathData } from '../web/icons.js'
import { shipShapes } from '../web/fleetshapes.js'
import { contactStyle } from '../web/ui.js'
import { identityPattern, measurement, byField } from '../web/watchplan.js'
import { encodeOverview, decodeOverview } from '../web/overviewlink.js'
import { shipModel } from '../web/shipkeys.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import sizes from '../web/media/sections/dimensions.json' with { type: 'json' }
const state = { catalog }
const roster = hullIndex(catalog)
assert.equal(roster.length, catalog.hulls.length + catalog.npcHulls.length + 1 + wovenForms.length)
assert.equal(Object.keys(sizes).length, roster.length)
assert.equal(new Set(roster.map((v) => v.model)).size, roster.length)
assert.equal(new Set(roster.map(drawingName)).size, roster.length)
assert.equal(
  new Set(roles.flatMap((r) => r[2].split(' '))).size,
  roles.flatMap((r) => r[2].split(' ')).length,
)
assert.equal(roles.length, 27)
assert.deepEqual(new Set(roster.map((v) => v.role)), new Set(Object.keys(shipShapes)))
assert.equal(new Set(Object.values(shipShapes)).size, roles.length)
for (const [name] of roles) {
  const d = shipShapes[name]
  assert(/^[MLHVZCQA0-9 .-]+$/.test(d))
  for (const mark of ['n:', 'v:', 'p:']) {
    assert.equal(pathData(mark + name), d)
    assert(icon(mark + name, 14).includes('class="icon hull-symbol"'))
  }
}
for (const v of roster) {
  assert.equal(modelMark(catalog, v.model), v)
  assert(v.hull.length > 0 && v.label.includes(v.hull.name) && v.label.includes(v.hull.family))
  assert.equal(v.glyph.slice(0, 2), v.npc ? 'n:' : 'p:')
  assert(statSync('web/media/sections/' + drawingName(v)).size > 1200)
  assert(statSync('web/' + vesselPortrait(v.model)).size > 1200)
  v.sizes = sizes[v.model]
}
const pilots = [...catalog.hulls, { name: '归鸟', family: '太空舱', length: 4 }].map((h, i) => {
  const p = { id: 'sample-' + i, kind: 'player', class: i }
  assert.equal(contactHull(state, p).model, shipModel(i))
  assert.equal(measurement('model', state, p), h.name)
  assert.equal(measurement('family', state, p), h.family)
  assert.equal(measurement('length', state, p), h.length)
  assert.equal(contactStyle(state, { ...p, kind: 'vacant' }).glyph, 'v:' + contactHull(state, p).role)
  assert.equal(contactStyle(state, p).glyph, 'p:' + contactHull(state, p).role)
  return p
})
const order = pilots.sort(byField(identityPattern, state))
assert.equal(measurement('family', state, order[0]), '泰坦')
assert.equal(measurement('family', state, order.at(-1)), '太空舱')
for (let i = 1; i < order.length; i++)
  assert(measurement('length', state, order[i - 1]) >= measurement('length', state, order[i]))
for (const k of ['player', 'guard', 'station', 'wreck', 'drone'])
  assert.equal(contactHull(state, { kind: k, remote: {} }), undefined)
for (const k of ['asteroid', 'station', 'gate', 'wreck', 'drone', 'other'])
  assert.equal(contactHull(state, { kind: k }), undefined)
assert.equal(contactHull(state, { kind: 'player', class: 9000 }), undefined)
assert.equal(contactHull(state, { kind: 'trader', class: 16, variant: 5 }).role, 'mine')
assert.equal(contactHull(state, { kind: 'guard', flag: 'police' }).hull.name, '长衡')
assert.equal(
  contactStyle(
    { ...state, scene: { rescue: { id: 'signal' } } },
    { kind: 'trader', id: 'signal', variant: 4 },
  ).glyph,
  'rescue',
)
assert.equal(contactHull(state, { kind: 'raider', livery: 64, variant: 3 }).hull.name, '弦桥')
assert.deepEqual(decodeOverview(encodeOverview({ plans: [identityPattern] })).library.plans[0].fields, [
  'family',
  'model',
  'length',
])
let n = 0
for (const a of roster)
  for (const b of roster) {
    for (const [width, height, top, separate] of [
      [266, 81, true, false],
      [590, 114, false, false],
      [340, 110, true, true],
      [575, 96, false, true],
    ]) {
      const [v, w] = profileScale([a, b], width, height, top, separate)
      assert(v.w > 0 && w.w > 0 && Math.max(v.w, w.w) <= width - 32 + 0.001)
      assert(v.h > 0 && w.h > 0 && v.h + w.h <= 2 * (height - 43) + 0.001)
      if (!separate) {
        assert.equal(v.unit, w.unit)
        assert(Math.abs(v.w / w.w - a.hull.length / b.hull.length) < 1e-8)
        assert.equal(v.graduation, w.graduation)
      } else assert(Math.max(v.h, w.h) <= height - 43 + 0.001)
      n++
    }
  }
assert.equal(comparison(roster[0], roster[0]), '等长')
console.log(
  'PASS',
  roster.length,
  'hull profiles, 27 symbols, legal status independent of hull,',
  n,
  'scale comparisons',
)
