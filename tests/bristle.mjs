import assert from 'node:assert/strict'
import * as T from 'three'
import { bristle } from '../web/bristle.js'
import { flightBlend } from '../web/flightbuffer.js'
import { Crust, offsetPoint } from '../web/crust.js'
import { checkedHide, strideClearance } from './hide.mjs'
import { chartworld } from './chartworld.mjs'

const model = await checkedHide('bristle')
const { geometry, joints, levels } = model
const { position, skinIndex, skinWeight } = geometry.attributes
const size = geometry.boundingBox.getSize(new T.Vector3())
assert(size.x > 1.5 && size.x < 2.5 && size.y > 3.61 && size.y < 4.3 && Math.abs(size.z - 8.13) < 0.02)
assert.equal(joints.length, 49)
const specimens = [bristle(model, null, false), bristle(model, null, false)]
const { chart, line } = await chartworld('hoofProof')
const field = new Crust(chart)
const up = new T.Vector3(0, 1, 0)
const point = new T.Vector3(),
  sole = new T.Vector3()
const spacing = strideClearance()

// Use actual vertices from the four toe pads of each paw. Include
// claw tips so that a heel planted on a bank cannot hide an overhang.
const paws = Array.from({ length: 4 }, (_, leg) => {
  const i = joints.findIndex(([name]) => name === 'leg' + leg + '.3')
  const c = new T.Vector3().fromArray(joints[i][2])
  const pad = []
  for (let j = 0; j < position.count; j++) {
    if (skinIndex.getX(j) === i && skinWeight.getX(j) > 0.999 && position.getY(j) < 0.026)
      pad.push(new T.Vector3().fromBufferAttribute(position, j).sub(c))
  }
  assert(pad.length >= 12)
  return pad
})
let poses = 0,
  checks = 0,
  planted = 0,
  swing = 0,
  paired = 0,
  settled = 0,
  bound = 0,
  reset = 0,
  tail = 10,
  head = 10,
  plant = 10,
  air = 10,
  hover = -10,
  gap = 0,
  sink = 10,
  lifted = -10,
  peak = 0,
  ang = 0,
  jerks = 0,
  rear = 0,
  eyelid = 0,
  fast = 0,
  stopped = 0,
  lean = 0
const where = {}
const prior = new Map()
for (let tick = 1; tick < line.length; tick++) {
  const cats = line[tick].filter((v) => v.kind === 4)
  assert.equal(cats.length, 2)
  for (const [n, v] of cats.entries()) {
    const prev = line[tick - 1].find((i) => i.id === v.id)
    assert.equal(v.halfStep.length, 4)
    for (let j = 0; j < 12; j++) {
      const u = flightBlend(prev, v, j / 12)
      const animal = specimens[n]
      const { bones, rig } = animal
      animal.pose((12 * (tick - 1) + j) / 60, u, field)
      rig.updateMatrixWorld(true)
      const level = (x, z) => field.level(offsetPoint(u.at, x, -z, field.R)) - u.height
      const site = { id: u.id, tick, j }
      poses++
      if (u.power > 0.98) bound++
      if (Math.abs(u.curl) > 0.59) lean++
      if (u.speed > 11) fast++
      if (u.speed < 0.015) stopped++
      if (bones.upper1.quaternion.x < -0.19) eyelid++
      let flying = 0
      for (let h = 0; h < 4; h++) {
        const r = u.feet[h]
        if (j === 6) {
          const half = v.halfStep[h]
          for (let k = 0; k < 3; k++) assert(Math.abs(r[k] - half[k]) < 0.01)
        }
        const joint = bones['leg' + h + '.3']
        sole.set(0, -0.245, 0).applyMatrix4(joint.matrixWorld).applyAxisAngle(up, -u.yaw)
        const p = r[4] * 0.001
        const lift = r[5] * 0.016 * p * p * (1 - p) * (1 - p)
        let y = r[1] * 0.001
        if (lift > 0) y = Math.max(y, level(0.001 * r[0], 0.001 * r[2]))
        const err = sole.distanceTo(point.set(0.001 * r[0], y + lift, 0.001 * r[2]))
        if (err > gap) {
          gap = err
          where.ankle = { ...site, h, err }
        }
        const clearance = sole.y - level(sole.x, sole.z)
        if (lift > 0) {
          air = Math.min(clearance, air)
          flying++
          swing++
        } else {
          hover = Math.max(clearance, hover)
          plant = Math.min(clearance, plant)
          planted++
        }
        if (j % 2 === 0) {
          // Sample the tangent under this paw, not the plane
          // under the torso several metres away.
          const y0 = level(sole.x, sole.z)
          const slopeX = (level(sole.x + 0.181, sole.z) - level(sole.x - 0.181, sole.z)) / 0.362
          const slopeZ = (level(sole.x, sole.z + 0.181) - level(sole.x, sole.z - 0.181)) / 0.362
          let low = Infinity
          for (const local of paws[h]) {
            point.copy(local).applyMatrix4(joint.matrixWorld).applyAxisAngle(up, -u.yaw)
            low = Math.min(low, point.y - y0 - (point.x - sole.x) * slopeX - (point.z - sole.z) * slopeZ)
            checks++
          }
          if (lift === 0) {
            sink = Math.min(sink, low)
            lifted = Math.max(low, lifted)
          } else if (low < 0) reset++
        }
      }
      if (flying === 4) paired++
      if (!flying) settled++
      spacing.measure(bones, 1, v, tick, j)
      point.set(0, -0.17, -1.28).applyMatrix4(bones.mask.matrixWorld).applyAxisAngle(up, -u.yaw)
      head = Math.min(head, point.y - level(point.x, point.z))
      point.set(0, 0.16, 0.51).applyMatrix4(bones['tail.5'].matrixWorld).applyAxisAngle(up, -u.yaw)
      if (point.y - level(point.x, point.z) < tail) {
        tail = point.y - level(point.x, point.z)
        where.tail = site
      }
      const last = prior.get(u.id)
      if (last) {
        const dy = Math.abs(last.e - bones.heart.position.y)
        if (dy > peak) {
          peak = dy
          where.step = site
        }
        const dz = Math.abs(last.f - point.y)
        if (dz > rear) {
          rear = dz
          where.tip = site
        }
        ang = Math.max(ang, bones.heart.quaternion.angleTo(last.g))
        if (dy > 0.083) jerks++
      }
      prior.set(u.id, { e: bones.heart.position.y, f: point.y, g: bones.heart.quaternion.clone() })
    }
  }
}
console.log({ poses, checks, planted, swing, paired, settled, bound, lean, eyelid, fast, stopped })
console.log({ gap, sink, lifted, air, hover, plant, reset, tail, head, peak, ang, jerks, rear, where })
spacing.report()
assert.equal(poses, 2 * 330 * 12)
assert.equal(planted + swing, poses * 4)
assert(
  planted > 2000 &&
    swing > 2000 &&
    settled > 10 &&
    paired > 45 &&
    lean > 100 &&
    fast > 500 &&
    stopped > 10 &&
    bound > 200 &&
    eyelid > 10,
)
assert(gap < 0.00001 && sink > -0.003 && lifted < 0.003 && reset === 0)
assert(plant > -0.003 && air > 0 && hover < 0.003)
assert(head > 0.42 && tail > 0.19 && peak < 0.083 && ang < 0.058 && rear < 0.215)
for (const a of specimens) a.dispose()
for (const level of levels) level.dispose()
