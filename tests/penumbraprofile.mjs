// Direct-geometry control. Scan without the client search prefilter,
// then cast an independent sightline from each rigid support vertex.
import assert from 'node:assert/strict'
import * as T from 'three'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { stars, portList, surveyChart } from '../web/galaxy.js'
import { director } from '../web/skyframe.js'
import { structure } from '../web/dimensions.js'
import { modelOffset } from '../web/proportions.js'
import { fieldAt } from '../web/parallax.js'
import { solarExposure } from '../web/daylight.js'
import { incidentLight } from '../web/solarflux.js'
import { shadowBoundary, exposureAt, fieldShift, reachKM } from '../web/deckshadow.js'
import { limbTable } from '../web/dayatlas.js'
import {
  nearShadow,
  terminatorSearch,
  deckSurvey,
  limbRows,
  terminators,
} from '../web/terminatorindex.js'
import { fieldFrame, cameraFrame } from '../web/vistalens.js'

const v = () => new T.Vector3()
const frustum = new T.PerspectiveCamera(51, 1, 0.003, 420)
const sizes = [
  [1920, 1080],
  [1280, 900],
  [393, 852],
  [320, 690],
  [844, 390],
  [568, 320],
]
let maxFraction = 0,
  maxDelta = 0,
  maxReach = 0,
  spots = 0,
  samples = 0,
  rays = 0,
  cases = 0,
  gates = 0,
  oldViews = 0,
  checked = 0
const matches = [],
  edges = [],
  transparent = []
for (const a of stars) {
  for (const way of [...portList(a.id), ...a.gates]) {
    for (const old of !way && a.formerHub ? [false, true] : [false]) {
      const id = a.id,
        history = old ? 'port' : false
      const field = fieldAt(id, way, undefined, history)
      const line = shadowBoundary(field)
      checked++
      if (!line) continue
      assert.equal(nearShadow(surveyChart(id, history), way), true)
      if (old) oldViews++
      else spots++
      const sun = incidentLight(field)
      if (sun.screen) transparent.push([id, way])
      const site = structure(id, way, catalog)
      const start = v().fromArray(modelOffset(site.e))
      const base = old ? fieldAt(id, way) : field
      const rotation = director(base)
      const inv = rotation.clone().invert()
      if (!old) assert.ok(rotation.angleTo(director(field, 1)) < 1e-7)
      let min = 1,
        max = 0,
        s0 = Infinity,
        s1 = -Infinity
      for (const [x, z, y] of site.points) {
        const pos = new T.Vector3(x, y, z).add(start).applyQuaternion(inv)
        const eye = pos.clone().add(v().fromArray(field.origin)).toArray()
        const space = fieldAt(id, way, eye, history)
        const exact = solarExposure(space).fraction
        const self = space.byKey.get(line.body.key)
        const dir = v().fromArray(self.n).multiplyScalar(self.distance)
        const d = dir.cross(v().fromArray(space.light.n)).length() - self.radius
        const value = exposureAt(line, pos)
        maxDelta = Math.max(maxDelta, Math.abs(d - fieldShift(line, pos).clearance))
        maxFraction = Math.max(maxFraction, Math.abs(exact - value))
        maxReach = Math.max(maxReach, pos.length())
        min = Math.min(min, exact)
        max = Math.max(max, exact)
        s0 = Math.min(s0, d)
        s1 = Math.max(s1, d)
        samples++
      }
      const limb = deckSurvey(site, old, field)
      if (!limb) {
        assert.ok(max - min < 0.0001)
        continue
      }
      assert.equal(limb.crosses, s0 < 0 && s1 > 0)
      assert.ok(
        Math.abs(limb.dark.fraction - min) < 0.0001 && Math.abs(limb.light.fraction - max) < 0.0001,
      )
      if (!old && limb.difference >= 0.001) {
        matches.push([id, way])
        if (site.gate) gates++
        if (limb.crosses) edges.push([id, way])
      }
      for (const [w, h] of sizes) {
        const state = { site, old, limb, split: true, dolly: 1, yaw: 0, pitch: 0 }
        const frame = fieldFrame(state, w, h)
        const m = cameraFrame(frustum, frame, state)
        assert.ok(m.local.determinant() > 0.9999)
        for (const [x, z, y] of site.points) {
          const p = new T.Vector3(x, y, z).add(start).project(frustum)
          assert.ok(
            Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1,
            id + '/' + way + ' ' + w + ' ' + p.toArray().join(' '),
          )
          rays++
        }
        cases++
      }
    }
  }
}
console.log({
  checked,
  spots,
  oldViews,
  matches: matches.length,
  gates,
  edges,
  samples,
  maxReach,
  maxDelta,
  maxFraction,
  rays,
  cases,
  transparent,
})
assert.equal(spots, 310)
// Include the full silhouettes of the current hubs, orbital yards and gates.
assert.equal(matches.length, 157)
assert.equal(gates, 7)
assert.ok(maxReach < reachKM)
assert.ok(maxDelta < 0.00002)
assert.ok(maxFraction < 0.0001)
assert.deepEqual(transparent, [])
assert.deepEqual(limbRows(catalog), limbTable)
assert.deepEqual(terminators(catalog, limbTable), terminators(catalog))
const changed = structuredClone(catalog)
changed.sectors = changed.sectors.map((item) => ({ ...item, portClass: 0 }))
assert.deepEqual(terminators(changed, limbTable), terminators(changed))
const query = (s) => terminatorSearch(s, catalog, 500).map((x) => [x.id, x.way])
assert.equal(edges.length, 46)
assert.deepEqual(query('跨影界').slice(0, 3), [[88, 10], [113, 0], [541, 8]])
assert.deepEqual(query('#1656 跨影界'), [[1656, 12]])
assert.deepEqual(query('#2253 影界'), [])
assert.deepEqual(query('云雀渡口 跨影界'), [[2996,13]])
assert.deepEqual(query('影界').sort(), matches.sort())
assert.deepEqual(query('跨影界').sort(), edges.sort())
assert.deepEqual(query('云雀渡口 影界'), [[2996, 13]])
assert.deepEqual(query('星门影界')[0], [3630, 28])
assert.deepEqual(query('#2996 船坞 影界'), [[2996, 13]])
console.log('PASS penumbra and site index')
