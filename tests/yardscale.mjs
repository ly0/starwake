import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Matrix4, Vector3, Euler } from 'three'
import { shipModel } from '../web/shipkeys.js'
import { capsuleHull } from '../web/capspec.js'
import { manifest, description, frame, poses, face, detailFrame } from '../web/loftframe.js'
import { castingBounds, unpackCasting, template } from '../web/partsweep.js'
import { yardAxes } from '../web/yardaxes.js'
import { dataSheet } from '../web/batchcard.js'
import { installationRadius } from '../web/stationgauge.js'
import registry from '../internal/sim/territory.json' with { type: 'json' }
import { yardList, modelBerth } from '../web/yardmeasure.js'
import { ports, admits } from '../web/dockratings.js'
import { canMeasurePort } from '../web/stationpass.js'
import { portAt } from '../web/galaxy.js'

const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const game = {
  catalog,
  self: { class: 189 },
  brief: { career: {} },
  scene: { sector: { id: 1, orbit: 109 } },
}
const hulls = catalog.hulls.concat(capsuleHull)
const entries = [
  { id: 1, variant: 5334, port: portAt(0, 54), name: '彼方' },
  { id: 2, variant: 5334, port: portAt(1, 58), name: '白鹿天垒', rimM: 150000, size: 4 },
  { id: 3, variant: 5334, port: portAt(1, 60), name: '南风', rimM: 150000, size: 4, restricted: true },
  { id: 4, variant: 5334, port: portAt(1, 63), name: '余杭', rimM: 150000, size: 4, reason: '撤离中' },
]
const list = manifest(catalog, 1, 0, entries)
assert.deepEqual(
  [...list.yards.keys()].filter((q) => q[0] === 'c'),
  ['c2', 'c3', 'c4'],
)
const plate = (code) => description(code, 1, catalog, list.yards)
const ship = plate('s203')
assert.equal(ship.span, 8.04)
assert.equal(modelBerth(ship, plate('c2').site, game)[0], 'yes')
assert.equal(modelBerth(ship, plate('c3').site, game)[0], 'no')
assert.equal(modelBerth(plate('s0'), plate('c4').site, game)[0], 'no')
assert.deepEqual(plate('c2').coords, plate('y5334').coords)
const high = description('c1', 0, catalog, yardList(0, entries))
assert.equal(modelBerth(ship, high.site, game)[0], 'no')
assert.equal(modelBerth(plate('s9'), high.site, game), null)
assert.equal(modelBerth(ship, plate(list.gates[0][0]).site, game), null)
assert(!canMeasurePort(game, { kind: 'habitat', variant: 5350 }))
assert(!canMeasurePort(game, { kind: 'station' }))
assert(canMeasurePort(game, { kind: 'habitat', variant: 5334 }))
assert(!canMeasurePort({ ...game, tactical: true }, { kind: 'habitat', variant: 5334 }))

const labels = ['no', 'yes', 'out']
const keys = Object.keys(yardAxes)
const format = (n) => n.toLocaleString('en-US') + ' m'
for (const key of keys) {
  const face = yardAxes[key]
  const record = registry.articles.find((v) => v.id === Number(key))
  assert.equal(face.rimM, installationRadius(record.id))
  assert.equal(face.signatureM, record.stats.radius)
  const sheet = dataSheet({ products: registry }, record)
  assert(sheet.includes('设施外缘半径</span><b>' + format(face.rimM) + '</b>'))
  assert(sheet.includes('信号半径</span><b>' + format(face.signatureM) + '</b>'))
}
assert.equal(keys.filter((n) => yardAxes[n].rimM !== yardAxes[n].signatureM).length, 11)
assert.equal(yardAxes[5345].rimM, 45000)
assert.equal(yardAxes[5345].signatureM, 100000)
const angle = [
  ...Object.values(poses),
  ...Array.from({ length: 17 }, (_, i) => [i * 2.4, Math.asin(1 - (2 * i + 1) / 17)]),
]
let projections = 0,
  worst = 0,
  comparisons = 0,
  views = 0,
  lenses = 0
const body = new Vector3()
const turn = new Matrix4(),
  local = new Matrix4()
for (const code of ['p0', ...keys.map((n) => 'y' + n)]) {
  const unit = plate(code)
  const site = unit.site
  const column = site.yard
    ? ports.find((x) => x.item === (site.item <= 5340 ? 5330 + site.size : site.item))
    : ports[0]
  if (site.yard) {
    const data = readFileSync('web/art/mill/' + site.item + '.bin')
    const mats = unpackCasting(new Uint8Array(data).buffer, 10000 + site.item).parts.map(template)
    const { center, radius } = castingBounds(mats)
    const scale = site.e.rimM / (1000 * radius)
    local
      .makeRotationY(site.yaw)
      .multiply(new Matrix4().makeRotationX(-Math.PI / 2))
      .scale(new Vector3(scale, scale, scale))
    for (const [yaw, pitch] of angle) {
      const expected = face(unit.coords, yaw, pitch)
      const box = new Box3()
      turn.makeRotationFromEuler(new Euler(pitch, yaw, 0, 'XYZ')).multiply(local)
      for (const geo of mats) {
        const pos = geo.attributes.position
        for (let j = 0; j < pos.count; j++)
          box.expandByPoint(body.fromBufferAttribute(pos, j).sub(center).applyMatrix4(turn))
        projections += pos.count
      }
      const error = Math.max(
        Math.abs(box.min.x - expected.x + expected.w / 2),
        Math.abs(box.max.x - expected.x - expected.w / 2),
        Math.abs(box.min.y - expected.y + expected.h / 2),
        Math.abs(box.max.y - expected.y - expected.h / 2),
      )
      worst = Math.max(worst, error)
      assert(error < 1.6e-5, [code, yaw, pitch, error])
    }
  }
  for (const [idx, hull] of hulls.entries()) {
    const vessel = plate('s' + shipModel(idx))
    const result = modelBerth(vessel, site, game)
    assert.equal(
      result[0],
      labels[admits(column, hull)],
      code + ' ' + shipModel(idx) + ' ' + JSON.stringify(result),
    )
    comparisons++
    if (!site.yard) continue
    for (const [w, h] of [
      [320, 325],
      [667, 190],
      [390, 524],
      [1438, 660],
      [1920, 855],
    ]) {
      for (const [yaw, pitch] of Object.values(poses)) {
        const rows = views % 2 === 1 ? [unit, vessel] : [vessel, unit]
        const v = frame(w, h, rows, yaw, pitch)
        assert.ok(v.k > 0)
        for (const lane of v.lanes) {
          assert.ok(lane.cx - (lane.w * v.k) / 2 >= 0)
          assert.ok(lane.cx + (lane.w * v.k) / 2 <= w)
          assert.ok(lane.cy - (lane.h * v.k) / 2 >= lane.high - 1e-6)
          assert.ok(lane.cy + (lane.h * v.k) / 2 <= lane.base + 1e-6)
        }
        const d = detailFrame(w, v, rows)
        if (d) {
          const lane = v.lanes[d.i]
          assert.equal(rows[d.i], vessel)
          assert.ok(
            d.x + d.width < lane.cx - (lane.w * v.k) / 2 && d.y >= lane.high && d.y + d.height <= lane.base,
          )
          assert.ok(
            d.ratio >= 2 && d.ratio * v.k * lane.w <= d.width && d.ratio * v.k * lane.h <= d.height - 20,
          )
          lenses++
        }
        views++
      }
    }
  }
}
assert.equal(comparisons, 3225)
assert.equal(views, 75250)
assert(lenses > 500)
console.log(
  'PASS',
  comparisons,
  'clearance previews,',
  views,
  'camera placements,',
  lenses,
  'details,',
  projections,
  'flight vertices, max error',
  worst * 1e6,
  'mm',
)
