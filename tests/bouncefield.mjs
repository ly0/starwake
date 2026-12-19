// The same photometric model is used for a gate, any dockable port and
// the observer moving between them. Inspect every catalogue endpoint.
import { strict as assert } from 'node:assert'
import { fieldAt } from '../web/parallax.js'
import { footprints, systemShadows } from '../web/penumbra.js'
import { planetshine } from '../web/planetshine.js'
import { stars, gateDest, gateName, stationName } from '../web/galaxy.js'
import { dot } from '../web/orbitalframe.js'
const stats = {}
const start = performance.now()
const levels = { port: [], high: [], deep: [] }
let angular = 1,
  maxFootprints = 0,
  shadowed = 0,
  off = 0
for (const a of stars) {
  for (const masks of systemShadows(a.id).values())
    maxFootprints = Math.max(maxFootprints, masks.length)
  for (const [way, w] of a.ways.entries()) {
    const gate = gateDest(a, way) != null
    if (!gate && !w[5]) continue
    const field = fieldAt(a.id, way)
    const sky = planetshine(field)
    assert.equal(planetshine(field), sky)
    const set = gate ? (w[2] ? 'high' : 'deep') : 'port'
    levels[set].push(sky.flux)
    assert(sky.flux >= 0 && sky.flux < 1)
    assert(Math.abs(dot(sky.n, sky.n) - 1) < 1e-10)
    if (field.light.spectral === 5) {
      assert.equal(sky.flux, 0)
      off++
    }
    const best = sky.sources[0]
    if (!best) continue
    const name = gate ? gateName(a, way) : stationName(a.id, way)
    for (const item of sky.sources) {
      assert(!item.body.shadow?.full)
      const len = Math.hypot(...item.vector)
      const angle = dot(item.vector, item.body.n) / len
      assert(angle >= Math.cos(item.body.half) - 1e-10)
      angular = Math.min(angular, angle)
      assert(Math.abs(item.flux - dot(item.vector, item.body.n)) < 1e-11)
    }
    const add = (key) => {
      const row = [
        +sky.flux.toPrecision(5),
        a.id,
        way,
        name,
        best.body.name,
        best.body.kind,
        best.masked,
      ]
      if (!stats[key] || stats[key][0] < row[0]) stats[key] = row
    }
    add(set)
    if (!a.id) add('start/' + way)
    if (a.id === 16 || a.id === 224) add('one/' + set)
    if (best.masked) {
      shadowed++
      add('masked')
    }
    if (footprints(a.id, best.body.way).length) add('cast')
    add(set + '/' + best.body.terrain)
  }
}
assert.equal(maxFootprints, 1)
assert.equal(levels.port.length, 15206)
assert.equal(levels.high.length, 8214)
assert.equal(levels.deep.length, 2874)
for (const [key, a] of Object.entries(levels)) {
  a.sort((a, b) => a - b)
  console.log(
    key + ' distribution',
    a.length,
    [0, 0.25, 0.5, 0.75, 1].map((t) => a[Math.floor(t * (a.length - 1))].toPrecision(4)).join(' '),
  )
}
for (const [k, v] of Object.entries(stats)) console.log(k, ...v)
console.log('PASS planetshine at every station and gate', {
  angular,
  shadowed,
  off,
  ms: Math.round(performance.now() - start),
})
