// Cross the client catalogue (including all orbital entries) with the
// authored envelopes. The Go sweep independently tests actual flight paths.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stars, portList } from '../web/galaxy.js'
import { stationFamilies, stationRadii, compactSites, stationTypes } from '../web/stationgauge.js'
import { capsuleClass, capsuleHull } from '../web/capspec.js'
import { stationBrief, stationReadout, stationNote, stationIssue } from '../web/stationpass.js'
import { structure } from '../web/dimensions.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import reference from '../tools/yard/haven.json' with { type: 'json' }

const spans = [51250, 50260, 56823, 57671, 38266, 64429, 55054, 48303, 43101, 52055, 67374, 26732, 83388, 31058, 26573, 47347, 34638, 36439, 59094, 56352, 52044, 52782, 41245, 67594, 46232]
const counts = spans.map(() => 0)
const referenceRadius = new Map(reference.stations.map(([type, metres]) => [type, metres]))
for (const [i, span] of spans.entries()) {
  const portrait = readFileSync('web/media/wharves/port' + i + '.webp')
  assert.equal(portrait.toString('ascii', 8, 12), 'WEBP')
  assert.equal(stationRadii[i], referenceRadius.get(stationTypes[i]))
  assert(span <= 2 * stationRadii[i] && span > 1.80 * stationRadii[i])
}
const s = { catalog, self: { class: 125 }, scene: {} }
let hubs = 0, large = 0, prior = 0, lighter = 0
for (const sector of stars) {
  s.scene.sector = sector
  let mask = 0
  for (const way of portList(sector.id)) {
    const { style, span, key } = structure(sector.id, way, catalog)
    const port = stationBrief(s, way)
    assert.equal(Math.round(1000 * span), spans[style])
    assert.equal(port.span, 1000 * span)
    assert.equal(port.id, sector.id)
    assert.equal(port.way, way)
    assert.equal(port.hull, catalog.hulls[125])
    assert(port.image.includes('/' + key + '.webp'))
    assert.equal(port, stationBrief(s, way))
    assert.equal(stationIssue(s, way), '')
    counts[style]++
    if (span > 50) large++
    if (spans[stationFamilies[style]] > 50000) prior++
    if (stationRadii[style] < 20000) lighter++
    if (style < 13 || style >= 18) continue
    assert(way !== 0)
    assert(span * 1000 < spans[stationFamilies[style]])
    assert.equal(sector.ways[way][5], [6,6,2,3,4][style - 13])
    mask |= 1 << (style - 13)
  }
  assert.equal(mask, compactSites[sector.id])
  if (mask) hubs++
  for (const way of sector.gates) assert.equal(stationReadout(s, way), '')
}
assert.deepEqual(counts, [352, 219, 1204, 221, 451, 397, 150, 406, 911, 1036, 679, 159, 383, 80, 99, 1043, 504, 443, 1203, 1203, 1035, 1035, 910, 678, 405])
assert.deepEqual({hubs, prior, large, lighter}, {hubs:1622, prior:11521, large:9795, lighter:1285})
s.scene.sector = { id: 0, orbit: 6 }
assert.match(stationNote(s), /经纬学宫 · 站体跨度 31,058 m/)
assert.match(stationNote(s, 12), /远洋修造坞 · 站体跨度 34,638 m/)
assert.match(stationNote(s, 18), /月面炉场 · 站体跨度 47,347 m/)
assert.match(stationNote(s, 20), /分区冷库 · 站体跨度 36,439 m/)
assert(!stationReadout(s, 48) && !stationReadout(s, -1))
delete s.self.class
assert.equal(stationBrief(s).hull, catalog.hulls[0])
assert(!stationNote(s).includes('NaN'))
s.self.class = 166
assert.match(stationReadout(s), /高安星系不接纳/)
s.scene.sector = { id: 1, orbit: 0 }
assert.match(stationReadout(s), /旗舰泊位/)
s.self.class = 192
assert.match(stationReadout(s), /XL 城塞/)
s.self.class = capsuleClass
assert.equal(stationBrief(s).hull, capsuleHull)
assert.match(stationReadout(s), /泊位匹配/)
console.log('PASS satellite port scales, fixtures, masks, clearance and hull changes', {hubs, prior, large, lighter})
