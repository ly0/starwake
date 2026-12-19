// Project every rigid envelope through the same lens used in flight.
// Independently invert the eye's km offset and measure the true angular limb.
import assert from 'node:assert/strict'
import * as T from 'three'
import { stars, gateDest, portList, surveyChart } from '../web/galaxy.js'
import { structure } from '../web/dimensions.js'
import { sightline, altitudeSearch } from '../web/altitudeindex.js'
import { fieldFrame, cameraFrame } from '../web/vistalens.js'
import { restorePair } from '../web/triangulation.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const all = process.argv.includes('--all')
const cam = new T.PerspectiveCamera(51, 1, 0.003, 420)
const dims = [
  [1920, 1080],
  [393, 852],
  [1280, 900],
  [320, 720],
  [844, 390],
]
const v = new T.Vector3()
const sample = () => {
  let out = {}
  for (const [term, n] of [
    ['空间站高度', 15206],
    ['行星港高度', 8645],
    ['卫星港高度', 6561],
    ['星门高度', 8214],
    ['新旧港址', 2154],
    ['中心港高度', 4096],
  ]) {
    const rows = altitudeSearch(term, 100000)
    assert.equal(rows.length, n, term)
    assert.ok(rows.every((r, i) => r.km > 0 && (!i || r.km >= rows[i - 1].km)))
    out[term] = n
  }
  const low = altitudeSearch('低轨港', 1e5),
    high = altitudeSearch('高轨港', 1e5)
  assert.ok(low.every((r) => r.ratio < 1 && !r.moon && !r.gate))
  assert.ok(high.every((r) => r.ratio >= 1 && !r.moon && !r.gate))
  assert.equal(low.length + high.length, 8645)
  assert.equal(altitudeSearch('曙光 中心港高度')[0].id, 0)
  assert.equal(altitudeSearch('#2505 新旧港址')[0].way, 0)
  assert.equal(altitudeSearch('静水岛 低轨港')[0].id, 2505)
  console.log('site index', out, low.length, high.length)
}
sample()
for (let k = 0; k < 4; k++) {
  const pair = restorePair({
    system: 10,
    star: 266,
    a: [1, 100, 0, -300],
    b: [33, 0, 0, 120],
    currentHub: !!(k & 2),
    revised: !!(k & 1),
  })
  assert.equal(pair.milliarcs, [35813, 35808, 35812, 35807][k])
  assert.ok(pair.clean)
}
const stats = dims.map(() => ({ n: 0, worst: 1, edge: 0, minFace: 1, tight: '', maxBottom: 0 }))
let pairs = 0,
  remote = 0,
  history = 0,
  sites = 0,
  worst = 0
for (const a of stars) {
  const id = a.id
  for (const i of [...portList(id), ...a.gates]) {
    const row = sightline(id, i)
    sites++
    const w = a.ways[i]
    assert.equal(row.other.length, w[5] ? a.gates.length : portList(id).length)
    if (!row.alt) {
      assert.equal(row.parent, null)
      assert.ok(row.near.km > 1e6)
      remote++
    }
    for (const [idx, r] of row.other.entries()) {
      const m = a.ways[r.way]
      assert.equal(gateDest(a, r.way) != null, !!w[5])
      assert.ok([0, 1, 6].some((j) => w[j] !== m[j]))
      assert.equal(r.km, Math.hypot(w[0] - m[0], w[1] - m[1], w[6] - m[6]))
      assert.ok(r.au > 1)
      if (idx > 0) assert.ok(r.km >= row.other[idx - 1].km)
      if (w[5]) pairs++
    }
    if (!all && id % 71 && ![0, 5, 10, 256, 2505, 2297].includes(id)) continue
    const present = structure(id, i, catalog)
    const wasGate = a.feederSurvey?.includes(i)
    const oldEpoch = wasGate ? 'feeder' : i === 0 && a.formerHub ? 'port' : false
    const archive = oldEpoch && structure(id, i, catalog, oldEpoch)
    const archivedRow = oldEpoch && sightline(id, i, oldEpoch)
    for (const [idx, [width, height]] of dims.entries()) {
      const s = stats[idx]
      let oldShot
      for (const old of oldEpoch ? [false, true] : [false]) {
        const site = old ? archive : present
        const state = { site, old, pitch: 0, yaw: 0, dolly: 1 }
        const f = fieldFrame(state, width, height)
        const mode = cameraFrame(cam, f, state)
        const transform = cam.matrixWorld.elements
        if (old) {
          history++
          if (!wasGate) assert.deepEqual(transform, oldShot)
          else {
            assert.equal(mode.field.historical, 'feeder')
            assert.ok(!archivedRow.alt && archivedRow.near)
            assert.notDeepEqual(site.axis.n, present.axis.n)
          }
        } else oldShot = Array.from(transform)
        assert.ok(Math.abs(mode.local.determinant() - 1) < 1e-11)
        const star = surveyChart(id, old ? oldEpoch : false)
        const eye = cam.position.clone().applyMatrix3(mode.inertial)
        const p = star.ways[i]
        const pos = [p[0] + eye.x, p[6] + eye.y, p[1] + eye.z]
        const lens = old ? archivedRow : row
        const body = lens.parent ?? lens.near.n
        const [x, y, z, radius] = a.bodies[body - 5]
        const centre = Math.hypot(x - pos[0], z - pos[1], y - pos[2])
        const half = Math.asin(radius / centre)
        const q = mode.field.byKey.get('b' + body)
        worst = Math.max(worst, Math.abs(half - q.half))
        assert.ok(Math.abs(centre - q.distance) < 1e-4)
        if (!old && row.parent != null) {
          v.fromArray(q.n).applyMatrix3(mode.local).multiplyScalar(100).add(cam.position).project(cam)
          assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z > 0)
        }
        let margin = 1
        for (const [x, z, y] of site.points) {
          v.set(x, y, z).add(f.position).project(cam)
          margin = Math.min(margin, 1 - Math.abs(v.x), 1 - Math.abs(v.y))
          s.maxBottom = Math.max(s.maxBottom, (1 - v.y) / 2)
        }
        if (s.worst > margin) {
          s.worst = margin
          s.tight = id + '/' + i
        }
        if (margin < 0) s.edge++
        if (site.gate) {
          const ray = v.copy(f.position).sub(cam.position).normalize()
          s.minFace = Math.min(s.minFace, Math.abs(ray.dot(new T.Vector3(...site.axis.n))))
        }
        s.n++
      }
    }
  }
}
console.log('field survey', { pairs, remote, sites, history, worst }, stats)
assert.equal(pairs, 42990)
assert.equal(remote, 2874)
assert.equal(sites, 26294)
if (all) assert.equal(history, dims.length * (2154 + 623))
assert.ok(
  worst < 1e-12 &&
    stats.every((s) => s.edge === 0 && s.minFace > 0.12 && s.worst > 0.065 && s.maxBottom < 0.81),
)
console.log('PASS rigid facility silhouettes, receivers, parallax and old epochs')
