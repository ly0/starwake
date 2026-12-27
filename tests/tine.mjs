import assert from 'node:assert/strict'
import * as T from 'three'
import { tine } from '../web/tine.js'
import { flightBlend } from '../web/flightbuffer.js'
import { checkedHide, strideClearance } from './hide.mjs'
import { Crust, offsetPoint } from '../web/crust.js'
import { chartworld } from './chartworld.mjs'

const model = await checkedHide('tine')
const spacing = strideClearance()
const { geometry: g, joints, levels } = model
const size = g.boundingBox.getSize(new T.Vector3())
assert(Math.abs(size.x - 3.106) < 0.011 && size.y > 6.97 && Math.abs(size.z - 6.57) < 0.03)
assert.equal(joints.length, 32)
for (let j = 1; j <= 4; j++) {
  const [key, parent] = joints[27 + j]
  assert.equal(key, 'mane.' + j)
  assert.equal(joints[parent][0], j === 4 ? 'poll' : 'neck.' + j)
}
const n = g.attributes.position.count

const { chart, line } = await chartworld('hoofProof')
const field = new Crust(chart)
const goal = new T.Vector3()
const up = new T.Vector3(0, 1, 0),
  sole = new T.Vector3(),
  head = new T.Vector3()
const mouth = new T.Vector3(),
  dir = new T.Vector3()
const life = [tine(model, null, false), tine(model, null, true)]
// Use actual bind-space surfaces. The split sole is represented
// by two low rings and their centres. Track the entire visible muzzle,
// sampling the ground near the two lowest points in the jaw and lip.
const surface = (name, include) => {
  const joint = joints.findIndex(([key]) => key === name)
  const origin = new T.Vector3().fromArray(joints[joint][2])
  const points = []
  for (let j = 0; j < n; j++) {
    if (g.attributes.skinIndex.getX(j) !== joint) continue
    const p = new T.Vector3().fromBufferAttribute(g.attributes.position, j)
    if (include(p)) points.push(p.sub(origin))
  }
  assert(points.length > 4)
  return points
}
const shoes = Array.from({ length: 4 }, (_, j) => surface('leg' + j + '.3', (p) => p.y < 0.001))
const nose = surface('poll', (p) => p.z < -3.85)
const lips = surface('jaw', (p) => p.z < -3.75)
const sample = new T.Vector3()
let observed = 0,
  belly = 100,
  lowest = 100,
  highest = -100
let dug = 1,
  flying = -1,
  swung = 1,
  contactCount = 0
const last = new Map()
let count = 0,
  contacts = 0,
  rests = 0,
  sweeps = 0,
  grazing = 0,
  exact = 0
let missed = 0,
  scuff = 1,
  gap = 0,
  near = 100,
  far = -100,
  plant = 1,
  hover = 0,
  drop = 0
let headSpeed = 0,
  turn = 0,
  stride = 0
let where = {}
for (let tick = 1; tick < line.length; tick++) {
  for (const [index, v] of line[tick].entries()) {
    const before = line[tick - 1][index]
    assert.equal(v.id, before.id)
    if (v.kind !== 3) continue
    const animal = life[+!!v.small],
      { bones, rig } = animal
    const size = v.small ? 0.59 : 1
    for (let frame = 0; frame < 12; frame++) {
      const u = flightBlend(before, v, frame / 12)
      animal.pose(((tick - 1) * 12 + frame) / 60, u, field)
      rig.updateMatrixWorld(true)
      count++
      const height = (p) => p.y + u.height - field.level(offsetPoint(u.at, p.x, -p.z, field.R))
      for (let j = 0; j < 4; j++) {
        const row = u.feet[j]
        const k = row[4] * 0.001
        const lift = row[5] * 16 * k * k * (1 - k) * (1 - k)
        const joint = bones['leg' + j + '.3']
        goal.set(row[0], row[1] + lift, row[2]).multiplyScalar(0.001)
        sole.set(0, -0.245, 0).applyMatrix4(joint.matrixWorld).applyAxisAngle(up, -u.yaw)
        if (lift > 0)
          goal.y = Math.max(
            goal.y,
            field.level(offsetPoint(u.at, goal.x, -goal.z, field.R)) - u.height + lift * 0.001,
          )
        const err = goal.distanceTo(sole)
        if (err > missed) {
          missed = err
          where.ankle = { id: v.id, tick, frame, j, err }
        }
        if (err > 0.0015) exact++
        const above = height(sole)
        if (!(frame % 2)) {
          const floor = field.level(offsetPoint(u.at, sole.x, -sole.z, field.R))
          const dx = field.level(offsetPoint(u.at, sole.x + 0.143, -sole.z, field.R)) - floor
          const dz = field.level(offsetPoint(u.at, sole.x, -sole.z - 0.143, field.R)) - floor
          let low = Infinity
          for (const p of shoes[j]) {
            sample.copy(p).applyMatrix4(joint.matrixWorld).applyAxisAngle(up, -u.yaw)
            const z =
              sample.y + u.height - floor - ((sample.x - sole.x) * dx + (sample.z - sole.z) * dz) / 0.143
            low = Math.min(z, low)
            contactCount++
          }
          if (lift > 0) swung = Math.min(swung, low)
          else {
            dug = Math.min(dug, low)
            flying = Math.max(flying, low)
          }
        }
        if (lift > 0) {
          scuff = Math.min(scuff, above)
          sweeps++
        } else {
          contacts++
          if (above < plant) {
            plant = above
            where.plant = { id: v.id, tick, frame, j, above }
          }
          hover = Math.max(hover, above)
        }
        if (above < -0.02) drop++
        gap = Math.max(gap, Math.abs(above - lift * 0.001))
      }
      spacing.measure(bones, size, v, tick, frame)
      mouth.set(0, -0.64, -1.4).applyMatrix4(bones.poll.matrixWorld).applyAxisAngle(up, -u.yaw)
      dir.set(0, -0.655, -1.15).applyMatrix4(bones.jaw.matrixWorld).applyAxisAngle(up, -u.yaw)
      const d = Math.min(height(mouth), height(dir)) / size
      if (d < 0.59 || (u.graze || 0) > 0.76) {
        let bed = Infinity
        for (const [points, part] of [
          [nose, bones.poll],
          [lips, bones.jaw],
        ]) {
          let best = Infinity
          for (const p of points) {
            sample.copy(p).applyMatrix4(part.matrixWorld).applyAxisAngle(up, -u.yaw)
            if (sample.y < best) {
              head.copy(sample)
              best = sample.y
            }
            observed++
          }
          bed = Math.min(bed, height(head))
        }
        belly = Math.min(belly, bed)
        if (u.graze === 1) {
          lowest = Math.min(lowest, bed / size)
          highest = Math.max(highest, bed / size)
        }
      }
      if (d < near) {
        near = d
        where.low = { id: v.id, tick, frame, d }
      }
      if (u.graze === 1) {
        if (d > far) {
          far = d
          where.high = { id: v.id, tick, frame, d }
        }
        grazing++
      }
      const prior = last.get(u.id)
      if (prior) {
        const velocity = mouth.distanceTo(prior.mouth) * 60
        if (velocity > headSpeed) {
          headSpeed = velocity
          where.head = { id: v.id, tick, frame, velocity }
        }
        const radians = bones.heart.quaternion.angleTo(prior.q)
        turn = Math.max(turn, radians)
        const delta = Math.abs(prior.y - bones.heart.position.y)
        if (delta > stride) {
          stride = delta
          where.delta = { id: v.id, tick, frame, delta }
        }
      }
      last.set(u.id, { mouth: mouth.clone(), q: bones.heart.quaternion.clone(), y: bones.heart.position.y })
      if (u.state === 4) rests++
    }
  }
}
spacing.report()
console.log({
  count,
  contacts,
  sweeps,
  rests,
  grazing,
  missed,
  exact,
  scuff,
  plant,
  hover,
  gap,
  drop,
  near,
  far,
  headSpeed,
  turn,
  stride,
  where,
})
console.log({ observed, belly, lowest, highest, dug, flying, swung, contactCount })
assert.equal(count, 330 * 7 * 12)
assert.equal(contacts + sweeps, 4 * count)
assert(contacts > count && sweeps > count && rests > 0 && grazing > 0)
assert(scuff > 0 && plant > -0.003 && hover < 0.003 && missed < 0.00001 && exact === 0 && drop === 0)
assert(observed > 100000 && belly > 0 && lowest > 0 && highest < 0.205)
assert(headSpeed < 15 && turn < 0.025 && stride < 0.076)
assert(dug > -0.003 && flying < 0.003 && swung > 0)
for (const a of life) a.dispose()
for (const level of levels) level.dispose()
