import assert from 'node:assert/strict'
import { stars, gateWay } from '../web/galaxy.js'
import { KM_AU } from '../web/astrometry.js'
import { dot, distance, delta, sum, scale, unit, waypoint } from '../web/orbitalframe.js'
import {
  sampling,
  probeCone,
  pointing,
  bearingOf,
  radioSites,
  openings,
  rangeFloor,
  rangeCeiling,
  atRadius,
  levelRadius,
} from '../web/beam.js'
import { beamView, volumeBox, angularBox, pickProbe } from '../web/radiogram.js'
import {
  firstTuning,
  focusBeam,
  prepareSignal,
  readSignal,
  comparePulse,
  encodedBeam,
} from '../web/reception.js'

function near(a, b, eps = 1e-8) {
  assert(Math.abs(a - b) <= eps, 'actual ' + a + ' vs ' + b)
}
const rad = Math.PI / 180
const eye = [18, -4, 13]
let n = 0
for (const yaw of [0, 0.05, 36, 89.99, 91, 180, 239, 270, 359.8])
  for (const pitch of [-90, -89.99, -30, 0, 45, 89.99, 90]) {
    const u = pointing(yaw, pitch)
    const polar = bearingOf(u)
    near(distance(u), 1)
    near(polar.pitch, pitch)
    if (Math.abs(pitch) !== 90) near(polar.yaw, yaw)
    else assert.equal(polar.yaw, null)
    for (const angle of openings) {
      const b = sampling(eye, u, 10000, angle)
      for (const k of [b.n, b.up, b.right]) {
        near(distance(k), 1)
        for (const v of [b.n, b.up, b.right]) near(dot(v, k), k === v ? 1 : 0)
      }
      assert.equal(b.measure(sum(eye, scale(u, 10001))).active, false)
      assert.equal(b.measure(sum(eye, scale(u, -9999))).active, angle === 3600)
      const view = beamView(b),
        probe = angularBox(1200, 630, b, view)
      const p = probe.position(u)
      near(p.x, probe.ox)
      near(p.y, probe.oy)
      const span = angle * 0.05
      for (const theta of [0, 0.46, 1.25, 2, 3, 4.1, 5, 6])
        for (const bias of [-0.04, 0, 0.04]) {
          const ray = probeCone(b, (span + bias) * rad, theta)
          const v = scale(ray, 9000)
          near(distance(v), 9000)
          const s = b.measure(sum(eye, v))
          near(s.bearing, angle === 3600 ? 180 - Math.abs(bias) : span + bias)
          assert.equal(s.active, angle === 3600 || bias <= 0)
          const f = probe.position(v)
          near(Math.hypot(f.x - probe.ox, f.y - probe.oy) / probe.k, s.bearing)
          n++
        }
    }
  }
for (let i = 0; i <= 10000; i++) {
  const x = atRadius(i / 10000)
  if (i) assert(x > atRadius((i - 1) / 10000))
  assert.equal(Math.round(levelRadius(x) * 10000), i)
  assert.equal(atRadius(levelRadius(x)), x)
}
assert.equal(atRadius(0), rangeFloor)
assert.equal(atRadius(1), rangeCeiling)
const a = stars[0],
  gate = gateWay(0, 16)
const at = waypoint(a.ways[0])
const origin = sum(at, [0.23, 1.35, 8])
const model = { id: 0, way: 0, ...firstTuning(0, 0, origin), history: [], ref: 1 }
assert.equal(model.aim, gate)
assert.equal(model.rangeKm, Math.round(12 * KM_AU))
assert.equal(firstTuning(0, 0, origin, 35).rangeKm, rangeCeiling)
prepareSignal(model, origin)
assert.equal(model.live, false)
assert.equal(model.shown.size, 0)
const expect = {
  system: 0,
  way: 0,
  ref: 1,
  eye: origin,
  axis: model.beam.n,
  beacons: [gate],
  traffic: [],
  crews: [],
  angle: 300,
  rangeKm: model.rangeKm,
  aim: gate,
}
for (const bad of [{ ref: 4 }, { system: 1 }, { way: gate }, { problem: '范围' }])
  assert(!readSignal(model, { ...expect, ...bad }, []))
assert(readSignal(model, expect, []))
assert(model.live && model.shown.has(gate))
assert.equal(encodedBeam(model).value, gate)
const observed = {
  ...expect,
  aim: -1,
  crews: [{ class: 0, anchored: 2, crossing: 1 }],
  beacons: [35],
  traffic: ['T015'],
}
const change = comparePulse(observed, expect)
assert.deepEqual(change, {
  same: false,
  entrants: [35],
  leaves: [gate],
  gain: ['T015'],
  lost: [],
  diff: 3,
})
assert(comparePulse(observed, observed).same)
assert(!comparePulse({ ...observed, axis: pointing(45, 30) }, observed).same)
assert.equal(
  pickProbe(
    [
      { x: 2, y: 3, i: 1 },
      { x: 10, y: 10, i: 2 },
    ],
    3,
    4,
  ).i,
  1,
)
assert.equal(pickProbe([{ x: 2, y: 3, i: 1, rect: [50, 50, 80, 80] }], 55, 61).i, 1)

const exact = distance(delta(waypoint(a.ways[gate]), origin))
for (const i of [Math.floor(exact), Math.ceil(exact)]) {
  const r = focusBeam(0, origin, { ...model, angle: 10, rangeKm: i })
  const target = radioSites(a, 0, r).find((q) => q.i === gate)
  assert.equal(target.active, i >= exact)
}
let pairs = 0,
  atGates = 0
for (const a of stars) {
  const all = process.argv.includes('--sweep')
  const pilot = (i) => sum(waypoint(a.ways[i]), [-2, 0.1, 3])
  const selection = firstTuning(a.id, 0, pilot(0))
  const b = focusBeam(a.id, pilot(0), selection)
  assert(selection.aim > 0 && selection.rangeKm <= rangeCeiling)
  near(distance(b.n), 1)
  const sites = radioSites(a, 0, b)
  for (const q of sites) {
    assert(q.title.length && !q.title.includes('undefined'), a.id + ' ' + q.i + ' ' + q.title)
    if (q.kind === 'gate') atGates++
  }
  const set = all ? a.ways.keys() : [0]
  for (const i of set) {
    const from = pilot(i)
    for (let j = 0; j < a.ways.length; j++)
      if (j !== i) {
        const d = delta(waypoint(a.ways[j]), from)
        const axis = unit(d)
        const m = sampling(from, axis, rangeCeiling, 10)
        const v = m.measure(waypoint(a.ways[j]))
        near(v.bearing, 0, 2e-8)
        assert.equal(v.active, v.km <= rangeCeiling)
        const view = beamView(m)
        const compact = (i + j) % 2 === 1,
          w = compact ? 301 : 720,
          h = compact ? 230 : 548
        const box = volumeBox(w, h, m, view, v)
        const p = box.position(d)
        assert(p.x >= 10 && p.x <= w - 10 && p.y >= 27 && p.y <= h - 27)
        near(Math.hypot(p.x - box.ox, p.y - box.oy, p.z), box.k * v.km, 1e-5)
        const along = angularBox(w, h, m, view)
        const sky = along.position(d)
        near(sky.x, along.ox)
        near(sky.y, along.oy)
        pairs++
      }
  }
}
assert.equal(atGates, 11088)
console.log('PASS', n, 'solid angles,', pairs, 'physical axes,', atGates, 'gate beacons')
