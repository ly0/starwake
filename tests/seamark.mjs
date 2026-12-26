import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { orbitalAddress } from '../web/reach.js'
import { Crust, offsetPoint, rangeBearing } from '../web/crust.js'
import { framedTarget, overlookAt, overlooks } from '../web/overlook.js'
import { pointLens } from '../web/gimbal.js'
import { coastMark } from '../web/coastfix.js'
import { checkStationLens } from './stationlens.mjs'
import { projection } from '../web/planisphere.js'

const { chart } = await chartworld('cameraProof/coral')
const R = chart.radius
const crust = new Crust(chart)
const ids = new Set()
let probes = 0
for (const [index, port] of chart.sites.entries()) {
  const stations = overlooks(chart, port.at, crust)
  assert.equal(stations.length, 3)
  assert.equal(stations, overlooks(chart, offsetPoint(port.at, 30, -60, R)))
  for (const guide of stations) {
    const { at, focus } = guide
    assert(!ids.has(guide.key))
    ids.add(guide.key)
    assert.equal(coastMark(chart, at), guide)
    const other = structuredClone(chart)
    const restored = overlookAt(other, at, new Crust(other))
    assert.equal(restored.key, guide.key)
    assert.deepEqual(restored.focus, guide.focus)
    const distance = rangeBearing(at, focus.at, R).range
    assert(distance > 90 && distance < 3600)
    assert(rangeBearing(port.at, at, R).range < 3200)
    for (const sign of [-1, 1]) {
      assert.equal(overlookAt(chart, offsetPoint(at, sign * 0.035, 0, R)), guide)
      assert.equal(overlookAt(chart, offsetPoint(at, 0, sign * 0.065, R)), undefined)
    }
    const h = crust.level(focus.at)
    const vessel = { at, mark: at, target: 20, focus: { at, h: crust.level(at) }, yaw: 0.435 }
    const view = framedTarget(chart, vessel, crust)
    if (guide.key.startsWith('reefview')) {
      const bed = crust.at(focus.at)
      assert(bed < 0 && bed >= -3, guide.key + ' misses the shallows: ' + bed)
    }
    // Project the gaze onto the same sphere, not a horizontal plane.
    // Just graze the photographed surface. An earlier crest must not
    // cut through this ray.
    const altitude = vessel.focus.h + 91 - 5.18
    const frame = pointLens({ yaw: 0 }, view, altitude, R)
    let obstruction = -Infinity
    for (let m = 4; m < distance; m += 4) {
      const at = offsetPoint(guide.at, m * Math.sin(guide.az), m * Math.cos(guide.az), R)
      const floor = crust.level(at)
      const radial = (R + floor) * Math.sin(m / R)
      const below = altitude - floor + 2 * (R + floor) * Math.sin(m / R / 2) ** 2
      obstruction = Math.max(obstruction, Math.tan(frame.tilt) * radial - below)
    }
    console.log(guide.key, Math.round(100 * obstruction) / 100)
    assert(obstruction < 0.5, guide.key + ' blocked by ' + obstruction + ' metres')
    assert.equal(vessel.focus.at, at)
    assert.deepEqual(view.focus, { at: focus.at, h })
    assert.equal(view.focus, framedTarget(chart, vessel, crust).focus)
    for (const eye of [vessel.focus.h + 45, vessel.focus.h + 91, vessel.focus.h + 330]) {
      const aim = pointLens({ yaw: 0 }, view, eye, R)
      assert(aim && Number.isFinite(aim.range))
      assert(Math.abs(Math.cos(aim.yaw + vessel.yaw - guide.az) - 1) < 1e-11)
      probes++
    }
    for (const reset of [
      { mark: null },
      { target: 2 },
      { recall: true },
      { mark: offsetPoint(at, 1, 1, R) },
    ]) {
      const next = { ...vessel, ...reset }
      assert.equal(framedTarget(chart, next, crust), next)
    }
    for (const [w, h] of [
      [976, 592],
      [520, 215],
      [309, 361],
    ]) {
      const p = projection('local', w, h, at, R, guide.scale)
      const [x, y] = p.place(guide.focus.at)
      assert(x > 0 && x < w && y > 0 && y < h)
    }
  }
  for (const side of [Math.PI - 0.00001, -Math.PI + 0.00001]) {
    const crossing = structuredClone(chart)
    crossing.sites[index].at = [0.01, side]
    for (const v of overlooks(crossing, crossing.sites[index].at, new Crust(crossing))) {
      assert(v.at[1] >= -Math.PI && v.at[1] <= Math.PI)
      assert.equal(overlookAt(crossing, v.at), v)
    }
  }
}
assert.deepEqual(overlooks({ ...chart, broken: true }), [])
assert.deepEqual(overlooks({ ...chart, terrain: 4 }), [])
assert.equal(ids.size, 9)
console.log({ stations: ids.size, probes })
// Keep the same ports and change just the coastal relief. Sample the
// entire sightline at a metre, independently of the sparser search.
function inspectProfiles() {
  let angles = 0,
    samples = 0
  const seeds = [0, 1, 0xffffffff]
  for (let k = 1; k <= 32; k++) seeds.push(Math.imul(k, 0x9e3779b1) >>> 0)
  for (const seed of seeds) {
    const coast = { ...chart, seed }
    const c = new Crust(coast)
    for (const { at } of coast.sites) {
      for (const guide of overlooks(coast, at, c)) {
        const origin = guide.at,
          subject = guide.focus.at
        const { range, az } = rangeBearing(origin, subject, R)
        const eye = c.level(origin) + 91 - 5.18
        const pose = framedTarget(coast, { at: origin, mark: origin, target: 20, yaw: 0 }, c)
        const ray = Math.tan(pointLens({ yaw: 0 }, pose, eye, R).tilt)
        const label = seed + '/' + guide.key
        if (guide.key.startsWith('reefview')) {
          const depth = -c.at(subject)
          assert(depth > 0.37 && depth < 2.64, label + ' water depth ' + depth)
        } else assert(c.level(subject) > 0, label + ' offshore')
        let max = -Infinity
        for (let m = 1; m < range; m++) {
          const h = c.level(offsetPoint(origin, m * Math.sin(az), m * Math.cos(az), R))
          const d = (R + h) * Math.sin(m / R)
          const drop = 2 * (R + h) * Math.sin(m / R / 2) ** 2
          max = Math.max(max, ray * d + h - eye - drop)
          samples++
        }
        assert(max < 0.01, label + ' occluded by ' + max)
        angles++
      }
    }
  }
  assert.equal(angles, 9 * seeds.length)
  return { angles, samples }
}
console.log(inspectProfiles())

if (!process.argv.includes('--data'))
  await checkStationLens(chart, overlooks(chart, chart.sites[2].at, crust), 0, orbitalAddress(0, 7), 2, 8)
