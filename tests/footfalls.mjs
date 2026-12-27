// Follow real planting matrices and exercise the legs independently of
// the camera. Animation samples below use the flight stream's mm / mrad.
import assert from 'node:assert/strict'
import * as T from 'three'
import { footfalls } from '../web/footfalls.js'
import { offsetPoint } from '../web/geodesy.js'
import { chartMatrix } from '../web/underfoot.js'
import { meadowPlants } from '../web/sward.js'
import { vergeCache } from '../web/stand.js'

const h = 137
const c = { R: 5663500, seed: 26571231, terrain: 7, chart: { sites: [] }, height: () => h }
const equator = [0, Math.PI - 1e-8]
const id = new T.Matrix4()
const up = new T.Vector3(0, 1, 0)
const lifted = [0, 0, 0, 0, 500, 380]
function animal(at = equator, x = 0, z = 0, extra = {}) {
  return {
    at,
    id: 1,
    kind: 3,
    height: h,
    feet: [[x, 0, z, 0, 0, 380], lifted, lifted, lifted],
    ...extra,
  }
}
function sample(press, x = 0.2, z = 0, y = 0) {
  const a = id.elements.slice()
  if (press) press(new T.Vector3(x, y, z), a, 0, id)
  for (const j of [0, 1, 2, 3, 7, 8, 9, 10, 11, 12, 13, 14, 15]) assert.equal(a[j], id.elements[j])
  return new T.Vector3().fromArray(a, 4)
}
const instant = (items) => footfalls(c)(equator, h, 0, items)
const still = animal()
const first = instant([still])
const tilt = sample(first)
assert.ok(tilt.y < 0.48 && tilt.x > 0.55 && tilt.z < -0.05)
assert.deepEqual(sample(first, 0.8), up)
assert.deepEqual(sample(first, 0.12, 0, 1.1), up)
const young = instant([animal(equator, 0, 0, { small: true })])
const predator = instant([animal(equator, 0, 0, { kind: 4 })])
assert.ok(sample(first, 0.4).y < sample(predator, 0.4).y)
assert.ok(sample(predator, 0.4).y < sample(young, 0.4).y)
assert.deepEqual(sample(young, 0.5), up)
assert.equal(instant([animal(equator, 0, 0, { feet: Array(4).fill(lifted) })]), null)
assert.equal(
  instant([animal(equator, 0, 0, { kind: 2 }), animal(equator, 0, 0, { feet: undefined })]),
  null,
)
assert.equal(instant([animal([0, 0])]), null)
assert.equal(instant([animal(equator, 0, 0, { height: h + 39 })]), null)
const other = animal(equator, 210, 41, { id: 2 })
assert.ok(sample(instant([still, other])).distanceTo(sample(instant([other, still]))) < 1e-12)

// A fixed blade on the far side of a longitude seam or a pole retains
// its direction in the planting lattice through a camera motion.
let drift = 0
for (const anchor of [equator, [Math.PI / 2 - 1e-8, -1], [-Math.PI / 2 + 1e-8, 2]]) {
  const step = footfalls(c)
  const source = animal(anchor)
  const probe = new T.Vector3(0.2, h, 0)
  const ref = sample(step(anchor, h, 9, [source]))
  const lattice = [...anchor, 1.13]
  const axes = new T.Matrix3().setFromMatrix4(chartMatrix(new T.Matrix4(), c, anchor, lattice, h))
  for (let i = 1; i <= 12; i++) {
    const at = offsetPoint(anchor, i * 0.2, Math.sign(anchor[0]) * i * 0.15, c.R)
    const pose = chartMatrix(new T.Matrix4(), c, at, anchor, h + 1.5)
    const point = probe.clone().applyMatrix4(pose)
    const a = id.elements.slice()
    const project = step(at, h + 1.5, 9 + i / 60, [source])
    project(point, a, 0, pose)
    const rotated = id.elements.slice()
    const shifted = chartMatrix(new T.Matrix4(), c, at, lattice, h + 1.5)
    project(point, rotated, 0, shifted)
    drift = Math.max(drift, ref.distanceTo(new T.Vector3().fromArray(rotated, 4).applyMatrix3(axes)))
    drift = Math.max(drift, ref.distanceTo(new T.Vector3().fromArray(a, 4)))
  }
}
assert.ok(drift < 1e-7, drift)

const move = footfalls(c)
move(equator, h, 0, [still])
let last = tilt.distanceTo(up)
for (let i = 1; i <= 150; i++) {
  const on = move(equator, h, i / 60, [])
  const tip = sample(on)
  const now = tip.distanceTo(up)
  assert.ok(now <= last && now >= last * 0.93 - 0.002)
  if (i === 10) {
    assert.ok(now > last * 0.93)
    assert.deepEqual(sample(move(equator, h, i / 60, [still])), tip)
  }
  last = now
}
assert.equal(last, 0)
assert.equal(move(equator, h, 3, []), null)
move(equator, h, 4, [still])
assert.equal(move(equator, h, 4.01, [], true), null)
move(equator, h, 5, [still])
assert.equal(move(equator, h, 4.99, []), null)
move(equator, h, 6, [still])
assert.equal(move(offsetPoint(equator, 4000, 0, c.R), h, 6.01, [still]), null)

// The same stride passes a row of stationary blades at three frame rates.
// Moving, lifting, landing and the last part of the recoil are all sampled.
function track(fps, leave) {
  const update = footfalls(c)
  const data = []
  for (let i = 0; i <= fps * 3; i++) {
    const t = i / fps
    const phase = Math.max(0, Math.min(1, (t - 0.35) / 0.61))
    const foot = [900 * Math.sin(5 * t), 0, 100 * Math.sin(7 * t), 210, phase * 1000, 315]
    const v = animal(equator, 0, 0, { feet: [foot, lifted, lifted, lifted] })
    const bend = update(equator, h, t, t > leave ? [] : [v])
    if (i % (fps / 30)) continue
    for (let j = -14; j <= 14; j++) data.push(sample(bend, j * 0.085, 0.04))
  }
  return data
}
function compare(leave) {
  const reference = track(120, leave)
  let worst = 0,
    sum = 0,
    samples = 0
  for (const rate of [30, 60]) {
    const actual = track(rate, leave)
    assert.equal(actual.length, reference.length)
    for (let i = 0; i < actual.length; i++) {
      const d = actual[i].distanceTo(reference[i])
      if (actual[i].equals(up) && reference[i].equals(up)) continue
      worst = Math.max(worst, d)
      sum += d * d
      samples++
    }
  }
  const rms = Math.sqrt(sum / samples)
  return { samples, rms, worst }
}
// The last present frame is shared at 1.5 s. Removing the animal at
// 1.45 s instead costs a 30 Hz client the last two 120 Hz samples of
// contact. Bound that case separately from a synchronized release.
const { samples, rms, worst } = compare(1.5)
const lost = compare(1.45)
assert.ok(samples > 4000 && rms < 0.006 && worst < 0.06, JSON.stringify({ samples, rms, worst }))
assert.ok(lost.samples > 4000 && lost.rms < 0.017 && lost.worst < 0.21, JSON.stringify(lost))

// The camera can remain perfectly still through the last spring step.
// Verify a fresh matrix upload and then reuse of the restored rest pose.
const grass = meadowPlants(c, { value: 0 }, { value: new T.Vector4() })
const origin = [...equator, 1.78]
const chart = chartMatrix(new T.Matrix4(), c, equator, origin, h)
const tiles = vergeCache(c, origin, 1).update(0, 0).cells
grass.update(origin, 0, 0, h, new Map(tiles.map((tile) => [[tile.x, tile.z].join('/'), tile])))
const camera = new T.PerspectiveCamera(48, 1.6, 0.01, 300)
camera.position.set(0, 3, 3)
camera.lookAt(0, 0, 0)
camera.updateMatrixWorld()
const sun = new T.Vector3(1, 2, 1).normalize()
const layers = grass.root.children
function blades(press) {
  grass.trim(chart, camera, sun, press)
  return layers.map((m) => m.instanceMatrix.array.slice(0, m.count * 16))
}
const raw = blades(null)
const on = instant([still, other])
const bent = blades(on)
let bentCount = 0,
  total = 0
for (const [i, a] of bent.entries()) {
  assert.equal(a.length, raw[i].length)
  assert.equal(layers[i].material.defines?.HOOF_GRASS, 1)
  assert.ok(layers[i].castShadow && layers[i].customDepthMaterial)
  for (let j = 0; j < a.length; j += 16) {
    total++
    let changed = false
    for (let k = 0; k < 16; k++) {
      if (a[j + k] === raw[i][j + k]) continue
      assert.ok(k >= 4 && k <= 6)
      changed = true
    }
    if (changed) bentCount++
  }
}
assert.ok(total > 200 && bentCount > 0 && bentCount < total * 0.1, JSON.stringify({ total, bentCount }))
assert.deepEqual(blades(null), raw)
const versions = () => layers.map((m) => m.instanceMatrix.version)
const settled = versions()
assert.deepEqual(blades(null), raw)
assert.deepEqual(versions(), settled)
grass.dispose()
assert.equal(layers.length, 0)
console.log({ samples, rms, worst, lost, drift, total, bentCount })
