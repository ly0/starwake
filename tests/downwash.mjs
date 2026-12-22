import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { fanFootprints, washGroup, engines } from '../web/downwash.js'
import { offsetPoint, skidHeight, rangeBearing } from '../web/geodesy.js'
import { wakeGrid, pitch } from '../web/cushion.js'

const rig = JSON.parse(
  await readFile(new URL('../web/media/descent/sandpiper.json', import.meta.url), 'utf8'),
)
const model = { node: new T.Object3D(), joints: {} }
model.node.scale.setScalar(rig.scale)
for (const key of engines) {
  const socket = rig.groups[key]
  assert.equal(socket.motion, 'tilt')
  const fan = (model.joints[key] = new T.Object3D())
  fan.position.fromArray(socket.pivot)
  fan.rotation.x = Math.PI * 0.5
}
const R = 6900000
const floor = { R, solid: true, terrain: 0, surface: () => ({ h: -12, water: 0, wet: true }), level: () => 0 }
const hover = {
  at: [0.232, -1.552],
  height: skidHeight + 9,
  phase: 'air',
  lift: 0.65,
  groundSpeed: 0,
  skids: 9,
  wind: [0, 0],
}
const party = washGroup(),
  field = party.local
party.spread.jetCount.value = 4
let hits = 0
for (let i = 0; i < 144; i++) {
  const a = (i * Math.PI) / 72
  model.node.rotation.y = -a
  fanFootprints(floor, model, hover, field)
  for (const [j, name] of engines.entries()) {
    const p = rig.groups[name].pivot
    const f = field.fans.value[j]
    const x = rig.scale * (p[0] * Math.cos(a) - p[2] * Math.sin(a))
    const z = rig.scale * (p[2] * Math.cos(a) + p[0] * Math.sin(a))
    assert.ok(Math.hypot(f.x - x, f.y - z) < 1e-9)
    assert.ok(f.z > 3 && f.w > 0.55)
    assert.equal(field.afloat.value.getComponent(j), 1)
    hits++
  }
}
model.node.rotation.y = 0
const rim = {
  ...floor,
  surface: (at) => {
    const { range, az } = rangeBearing(hover.at, at, R)
    const h = -(range * Math.sin(az) + 9.5) * 0.176
    return { wet: h < 0, h, water: 0 }
  },
}
fanFootprints(rim, model, hover, field)
assert.ok(field.afloat.value.x > 0.1 && field.afloat.value.x < 0.91)
assert.equal(field.afloat.value.y, 1)
assert.ok(
  field.margins.value.some((area) => area.x > 0.81) && field.margins.value.some((area) => area.x === 0),
)
fanFootprints({ ...floor, level: () => 4.4 }, model, hover, field)
assert.equal(field.afloat.value.lengthSq(), 0)
fanFootprints({ ...floor, terrain: 2 }, model, hover, field)
assert.equal(field.afloat.value.lengthSq(), 0)
fanFootprints(floor, model, { ...hover, wind: [9.5, -4] }, field)
assert.ok(field.fans.value[0].x > -8.2 && field.fans.value[0].y > -7.2)
for (const change of [
  { phase: 'ground' },
  { phase: 'orbit' },
  { groundSpeed: 100 },
  { skids: 68 },
  { lift: 0 },
]) {
  fanFootprints(floor, model, { ...hover, ...change }, field)
  assert.equal(field.blast.value, 0)
  assert.equal(field.afloat.value.lengthSq(), 0)
  assert.ok(field.fans.value.every((f) => f.w === 0))
}
model.joints.tailL.rotation.x = 0
fanFootprints(floor, model, hover, field)
assert.equal(field.fans.value[2].w, 0)
assert.ok(field.fans.value[3].w > 0)
model.joints.tailL.rotation.x = Math.PI / 2
fanFootprints(floor, model, hover, field, true)
assert.equal(field.blast.value, 0)
fanFootprints(floor, model, hover, field)

// Measure world anchoring as the viewing frame crosses the date line
// and pole. Texture indices may change. The water below must not jump.
const frame = new Float64Array(4)
let peak = 0,
  probes = 0
for (const home of [
  [-1.12, Math.PI - 1e-8],
  [Math.PI / 2, 1.98],
  [-Math.PI / 2, -3],
]) {
  for (const hz of [20, 48, 60, 120, 144]) {
    const step = wakeGrid(R)
    let col = 0,
      row = 0,
      starts = 0,
      count = 0
    for (let tick = 0; tick <= hz * 3; tick++) {
      const t = tick / hz
      const x = t * 7,
        north = 0.16 * t * t
      step(
        offsetPoint(home, x, north, R),
        t,
        party.spread,
        frame,
        (j, dx, dz, newPatch, clock, last, now, u) => {
          assert.ok([dx, dz, clock, u, ...last, ...now].every(Number.isFinite))
          col += dx
          row += dz
          if (newPatch) starts++
          count++
        },
      )
      assert.ok(Math.abs(Math.hypot(frame[2], frame[3]) - 1) < 1e-8)
      peak = Math.max(peak, Math.hypot(frame[0] + col * pitch - x, frame[1] + row * pitch + north))
      probes++
    }
    assert.equal(starts, 1)
    assert.equal(count, 2 * (3 * 48 + 1))
  }
}
assert.ok(peak < 1e-6)
console.log({ hits, probes, peak })

const groups = washGroup(),
  track = new Map(),
  plain = { ...floor, chart: { sites: [] } }
function testLink(key, x, z) {
  const at = offsetPoint(hover.at, x, -z, R)
  const node = model.node.clone()
  node.position.set(x, 0, z)
  track.set(key, { node, joints: model.joints })
  return { ...hover, key, at }
}
const near = testLink(72, 27, 0),
  west = testLink(71, -29, 0)
const extra = testLink(70, 0, 31),
  high = testLink(69, 82, 0)
for (let k = 0; k < 80; k++) {
  const links = [extra, west, near, high]
  links.push(...links.splice(0, k % 4))
  groups.update(plain, hover, k / 60, links, track, false)
  assert.deepEqual(
    groups.others.map((p) => p.key),
    [72, 71],
  )
  assert.equal(groups.spread.jetCount.value, 12)
  for (const [i, slot] of groups.others.entries()) {
    assert.ok(slot.field.blast.value > 0.5)
    assert.equal(slot.field.afloat.value.lengthSq(), 4)
    assert.equal(slot.field.fans.value[0], groups.spread.jets.value[4 + i * 4])
    assert.ok(Math.abs(slot.field.fans.value[0].x - field.fans.value[0].x - (i === 0 ? 27 : -29)) < 1e-8)
  }
}
const tide = wakeGrid(R)
tide(hover.at, 2, groups.spread, frame, () => {})
groups.update(plain, hover, 2.025, [extra, west], track, false)
let replaced = 0
tide(hover.at, 2.025, groups.spread, frame, (j, dx, dz, restart, t, from, to) => {
  assert.ok(!restart && from[16] === to[16] && from[17] === to[17] && to[19] > 0)
  replaced++
})
assert.equal(replaced, 2)
assert.deepEqual(
  groups.others.map((p) => p.key),
  [70, 71],
)
groups.update(plain, hover, 2.05, [extra], track, false)
assert.equal(groups.spread.jetCount.value, 8)
assert.equal(groups.spread.jetWater.value[2].lengthSq(), 0)
groups.update(plain, hover, 2.075, [extra, west], track, true)
assert.equal(groups.spread.jetCount.value, 0)
console.log({ slots: groups.spread.jets.value.length, replaced })
