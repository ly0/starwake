// Project every triangle to the plane of the ring. A blade sweeps a
// complete annulus: looking only at vertices would miss an edge cutting
// the bearing between them. Test both sets of castings against the same
// port survey and each other, including mixed-detail cases.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { driveSeats, readWheel } from '../web/turbine.js'
import { chartworld } from './chartworld.mjs'

const { chart } = await chartworld('cameraProof/terminal')
export { chart }
const motor = chart.terminal.parts.find((p) => p.kind === 'dynamo')
const bell = chart.terminal.parts.find((p) => p.kind === 'bell')
assert.deepEqual(motor.center, [0, 749, -3260])
assert(motor.round && bell.round)
const radius = motor.size[0] / 2
const top = bell.center[1] - bell.size[1] / 2 - motor.center[1]
const raw = new Uint8Array(await readFile(new URL('../web/media/turbocharger.bin', import.meta.url)))
const kit = readWheel(raw.buffer)
assert.equal(kit.size, 26)
assert.throws(() => readWheel(raw.slice(0, -2).buffer))
const bad = raw.slice()
new DataView(bad.buffer).setFloat32(8 + 28, 7, true)
assert.throws(() => readWheel(bad.buffer), /clearance/)

const verts = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
const v = new T.Vector3()
const p = new T.Vector3()
const line = new T.Line3()
const moving = new Set(['root', 'bucket', 'tie', 'vane'])
const fixed = new Set(['hub', 'liner', 'inlet'])
let maxCore = 0,
  minRunner = Infinity,
  maxRunner = 0,
  minRim = Infinity
let high = -Infinity,
  ceiling = Infinity,
  maximum = 0,
  margin = Infinity
let quality = 0,
  far = 0,
  vertices = 0,
  seats = 0,
  faces = 0
const changes = {}
const finishes = new Map()
for (const [name, { pos, code, index }] of kit) {
  const key = name.replace(/^far_/, '')
  const [r, count] = driveSeats[key]
  const mobile = moving.has(key)
  assert.equal(code.length * 3, 2 * pos.length)
  for (let j = 0; j < code.length; j += 2) {
    assert.equal(code[j] >= 20, mobile)
    assert.equal(code[j + 1] === 2, key === 'vane')
  }
  finishes.set(name, new Set(code.filter((_, i) => !(i % 2))))
  vertices += (count * pos.length) / 3
  faces += index.length / 3
  if (name === key) {
    seats += count
    quality += (count * index.length) / 3
  } else far += (count * index.length) / 3
  let lo = Infinity,
    hi = 0,
    start = Infinity,
    end = -Infinity
  for (let i = 0; i < index.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = verts[j].fromArray(pos, index[i + j] * 3)
      a.z += r
      start = Math.min(start, a.y)
      end = Math.max(end, a.y)
      a.y = 0
      hi = Math.max(hi, a.length())
    }
    // A projected triangle can be a line or a single point.
    let left = 0,
      right = 0
    for (let j = 0; j < 3; j++) {
      const a = verts[j],
        b = verts[(j + 1) % 3]
      const cross = a.x * b.z - b.x * a.z
      if (cross < 0) left++
      if (cross > 0) right++
      if (a.equals(b)) lo = Math.min(lo, a.length())
      else lo = Math.min(lo, line.set(a, b).closestPointToPoint(p, true, v).length())
    }
    if (left === 3 || right === 3) lo = 0
  }
  assert(hi < radius && Math.max(-start, end) < motor.size[1] / 2, name)
  if (key === 'hub' || key === 'anchor') assert(end > top, 'missing attachment ' + name)
  maximum = Math.max(maximum, hi)
  margin = Math.min(margin, motor.size[1] / 2 + start, motor.size[1] / 2 - end)
  if (mobile) {
    minRunner = Math.min(minRunner, lo)
    maxRunner = Math.max(maxRunner, hi)
    high = Math.max(high, end)
  } else if (key === 'plenum') ceiling = Math.min(ceiling, start)
  else if (fixed.has(key)) maxCore = Math.max(maxCore, hi)
  else minRim = Math.min(minRim, lo)
  changes[name] = [lo, hi, start, end]
}
for (const key of Object.keys(driveSeats)) {
  const gap = changes[key].map((x, i) => Math.abs(x - changes['far_' + key][i]))
  assert(Math.max(...gap) < 6, key)
  if (key === 'vane' || key === 'bucket') assert(Math.max(...gap) < 3)
}
// Mode 1 marks the swept sheet, the cap hardware and the small
// pipes. Painting the base casting onto these would cut right
// through a hydraulic line. Keep the swept surface at both distances.
for (const tag of ['vane', 'far_vane', 'root', 'inlet', 'shoe', 'bucket']) {
  assert(finishes.get(tag).has(moving.has(tag.replace(/^far_/, '')) ? 21 : 1), tag)
}
assert(finishes.get('root').has(20))
const innerGap = minRunner - maxCore
const outerGap = minRim - maxRunner
const headroom = ceiling - high
assert(innerGap > 2.8 && outerGap > 7.5 && headroom > 17)
assert(seats === 275 && radius - maximum > 0.48 && margin > 0.08)
assert(quality < 310000 && far < quality * 0.1)
console.log('PASS wheel fit', {
  seats,
  vertices,
  faces,
  quality,
  far,
  maximum,
  margin,
  innerGap,
  outerGap,
  headroom,
})
