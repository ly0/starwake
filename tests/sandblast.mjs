import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { fanFootprints, washGroup, engines } from '../web/downwash.js'
import { offsetPoint, skidHeight, tau } from '../web/geodesy.js'
import { wakeGrid } from '../web/cushion.js'
import { Crust } from '../web/crust.js'
import { chartworld } from './chartworld.mjs'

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

const { chart } = await chartworld('cameraProof/redsalt')
const c = new Crust(chart)
const field = washGroup()
const flow = field.spread
const out = field.local
flow.jetCount.value = 4
const origin = c.chart.sites[0].at
function hover(x, z, rest = {}) {
  const at = offsetPoint(origin, x, -z, c.R)
  const s = {
    at,
    height: c.level(at) + skidHeight + 9,
    phase: 'air',
    lift: 0.67,
    skids: 9,
    wind: [2, -0.3],
    groundSpeed: 0,
    ...rest,
  }
  fanFootprints(c, model, s, out)
  return s
}
let clear = 0,
  bare = 0,
  edge = 0,
  partial = 0
for (let j = 0; j < 72; j++) {
  model.node.rotation.y = (tau * j) / 72
  hover(0, 0)
  assert.equal(out.soil.value.lengthSq(), 0)
  assert(out.blast.value > 0.4)
  clear++
  const dx = 136 * Math.cos(j),
    dz = 136 * Math.sin(j)
  hover(dx, dz)
  assert.equal(out.soil.value.lengthSq(), 4)
  assert.equal(out.afloat.value.lengthSq(), 0)
  bare++
  for (let i = 0; i < 24; i++) {
    hover((51 + i) * Math.cos(j), (51 + i) * Math.sin(j))
    const f = out.soil.value.toArray()
    if (f.some((k) => k === 0) && f.some((k) => k === 1)) edge++
    if (f.some((k) => k > 0 && k < 1)) partial++
    assert(f.every((k) => k >= 0 && k <= 1))
  }
}
assert(edge > 20 && partial > 180)
for (const state of [
  { phase: 'ground' },
  { phase: 'orbit' },
  { lift: 0 },
  { groundSpeed: 93 },
  { skids: 80 },
]) {
  hover(-173, 22, state)
  assert.equal(out.soil.value.lengthSq(), 0)
  assert.equal(out.blast.value, 0)
}
const simulate = wakeGrid(c.R, { pitch: 1, side: 128, rate: 24, limit: 4, mask: 'jetSoil', duration: 5.8 })
const fix = new Float32Array(8)
let count = 0,
  resets = 0,
  frameX = 0,
  frameZ = 0,
  rms = 0
for (let i = 0; i < 540; i++) {
  model.node.rotation.y = 0.017 * i
  const s = hover(-174 + Math.sin(i / 35) * 51, 88 + 24 * Math.cos(0.016 * i))
  simulate(s.at, 365 + i / 60, flow, fix, (step, dx, dz, reset, time, previous, current, u) => {
    if (reset) resets++
    frameX += dx
    frameZ += dz
    assert(Math.abs(dx) <= 7 && Math.abs(dz) <= 7)
    assert(previous.every(Number.isFinite) && current.every(Number.isFinite))
    for (let j = 0; j < 4; j++) assert(current[j * 4 + 3] > 0.2)
    assert(u >= 0 && u <= 1)
    count++
  })
  // Some frames lie between transport steps. The integral scroll
  // plus residual camera motion must recover the path in metres.
  const x = 51 * Math.sin(i / 35),
    z = 24 * Math.cos(i * 0.016) - 24
  const drift = Math.hypot(fix[0] + frameX - x, fix[1] + frameZ - z)
  assert(drift < 0.01)
  rms += drift * drift
}
assert.equal(resets, 1)
assert(count > 420)
console.log({ bare, clear, partial, edge, count, resets, rms: Math.sqrt(rms / 540) })
