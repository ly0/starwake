// Metres. Prove the swept clearance of the two running channels and
// their phase at the joint with the long, inclined orbital tether.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { chartworld } from './chartworld.mjs'
import { haulPlan, readHaulers } from '../web/haulers.js'
import { haulPitch, haulSpeed, firstCar, haulClock } from '../web/haulclock.js'
import { counterCable, upperWorks } from '../web/skyterminal.js'
import { assembleTerminal } from '../web/foundry.js'
import { readSaddles } from '../web/trunnions.js'
import { bridgeFreight } from '../web/liftport.js'
import { pilotHead } from '../web/frontseat.js'

const binary = async (name) =>
  new Uint8Array(await readFile(new URL('../web/media/' + name + '.bin', import.meta.url))).buffer
const { chart } = await chartworld('cameraProof/terminal')
export { chart }
const data = await binary('haulers')
const stock = readHaulers(data)
assert.throws(() => readHaulers(data.slice(0, -5)))
const bad = data.slice(0)
new DataView(bad).setFloat32(8 + 24, 33, true)
assert.throws(() => readHaulers(bad), /clearance/)
const plan = chart.terminal
const { mounts, length, foot, tip } = haulPlan(plan)
assert.equal(stock.size, 18)
assert.equal(foot, 3340)
assert.equal(tip, 13340)
assert.equal(mounts.length, 357)
assert.equal(haulPlan({ ...plan, cable: undefined }), undefined)
const base = new T.Vector3().fromArray(plan.parts.find((q) => q.kind === 'lift').center)
base.y = 0
const p = new T.Vector3()
let vertices = 0,
  moving = 0
let half = 0,
  front = 0,
  rear = Infinity,
  radius = 0,
  clearance = Infinity
for (const unit of mounts) {
  assert(unit.matrix.determinant() > 0.999)
  if (unit.moving) moving++
  for (const part of [stock.get(unit.name), stock.get('far_' + unit.name)].filter(Boolean)) {
    const { pos } = part
    for (let i = 0; i < pos.length; i += 3) {
      vertices++
      p.fromArray(pos, i).applyMatrix4(unit.matrix).sub(base)
      const x = Math.abs(p.x),
        z = Math.abs(p.z)
      assert(x < 63 && z < 63)
      if (unit.moving) {
        assert(p.y + foot + 18 > foot && p.y + tip - 24 < tip)
        half = Math.max(half, x)
        front = Math.max(front, z)
        rear = Math.min(rear, z)
        radius = Math.max(radius, Math.hypot(x, z))
      } else assert(p.y >= foot && p.y <= tip)
    }
  }
}
assert.equal(moving, 72)
// Each projected triangle must lie on one side of the train corridor.
// Check the full projection rather than just its three corner points.
const rect = [new T.Vector2(), new T.Vector2(), new T.Vector2()]
let faces = 0
function check(stock, key, xf) {
  const { pos, index } = stock.get(key)
  const test = (a, b, side) => {
    let lo = Infinity,
      hi = -Infinity
    for (const v of rect) {
      const t = v.x * a + v.y * b
      lo = Math.min(lo, t)
      hi = Math.max(hi, t)
    }
    const centre = side * (front + rear) * b * 0.5
    const edge = Math.abs(a) * half + Math.abs(b) * (front - rear) * 0.5
    return Math.max(centre - hi, lo - centre) - edge
  }
  for (let i = 0; i < index.length; i += 3) {
    faces++
    for (let j = 0; j < 3; j++) {
      p.fromArray(pos, index[i + j] * 3)
        .applyMatrix4(xf)
        .sub(base)
      rect[j].set(p.x, p.z)
    }
    for (const side of [-1, 1]) {
      let gap = Math.max(test(1, 0, side), test(0, 1, side))
      if (gap < 0.5)
        for (let j = 0; j < 3; j++) {
          const a = rect[j],
            b = rect[(j + 1) % 3]
          const u = b.y - a.y,
            v = a.x - b.x,
            d = Math.hypot(u, v)
          if (d > 1e-7) gap = Math.max(gap, test(u / d, v / d, side))
        }
      if (gap < 0.31) throw Error(key + ' face ' + i / 3 + ' intrudes by ' + (0.31 - gap))
      clearance = Math.min(clearance, gap)
    }
  }
}
const unique = new Set()
for (const { name, moving, matrix } of mounts) {
  const stamp = [name, matrix.elements[0], matrix.elements[12], matrix.elements[14]].join('/')
  if (moving || unique.has(stamp)) continue
  unique.add(stamp)
  check(stock, name, matrix)
  if (stock.has('far_' + name)) check(stock, 'far_' + name, matrix)
}
const sockets = readSaddles(await binary('saddles'))
for (let i = 0; i < 20; i++) {
  const m = new T.Matrix4()
    .makeRotationFromEuler(new T.Euler(-Math.PI / 2, (i * Math.PI) / 16, 0, 'YXZ'))
    .setPosition(base)
  check(sockets, 'collet', m)
}
const paint = new T.MeshStandardMaterial()
const yard = assembleTerminal(plan, paint)
// Include the other animated cargo batch. The previous climbing
// cages could hide both trains and pass right through the collets.
const cross = bridgeFreight(yard.carriers, paint)
assert.equal(
  cross.mesh.count,
  yard.carriers.reduce((n, r) => n + (r.rope ? 36 : 16), 0),
)
const position = new T.Matrix4()
for (const t of [0, 6, 83, 417, 621.83]) {
  cross.update(t, t)
  for (let id = 0; id < cross.mesh.count; id++) {
    cross.mesh.getMatrixAt(id, position)
    const e = position.elements
    const half = (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) * 0.5
    assert(e[13] + half < foot || Math.hypot(e[12] - base.x, e[14] - base.z) > 224)
  }
}
cross.dispose()
const collars = yard.root.getObjectByName('Terminal thimble 0')
assert.equal(collars.count, 60)
const pose = new T.Matrix4()
let bore = Infinity
for (let i = 0; i < collars.count; i++) {
  collars.getMatrixAt(i, pose)
  const attr = collars.geometry.attributes.position
  for (let j = 0; j < attr.count; j++) {
    p.fromBufferAttribute(attr, j).applyMatrix4(pose).sub(base)
    bore = Math.min(bore, Math.hypot(p.x, p.z) * Math.cos(Math.PI / 40))
  }
}
assert(bore > radius + 2)
yard.dispose()
paint.dispose()

let samples = 0
for (const elapsed of [0, 1.302, 799.85, 6220.999, 7000901.21, 270200333.118]) {
  for (const side of [-1, 1]) {
    const car = (t) => firstCar(tip, length, side, haulClock(t), foot - 108)
    const y = car(elapsed)
    const delta = car(elapsed + 0.01) - y
    assert(Math.abs(delta - 0.01 * side * haulSpeed) < 0.00001)
    for (const k of [0, 1]) {
      const shifted = y + haulPitch * k - tip - length - side * haulSpeed * haulClock(elapsed)
      assert(Math.abs(shifted / haulPitch - 0.5 - Math.round(shifted / haulPitch - 0.5)) < 1e-9)
      samples++
    }
  }
}
const upper = upperWorks(plan)
const tether = upper.getObjectByName('A-01 / composite tether')
const orbit = counterCable(1100000, -1108000, 0, true)
const across = new T.Vector3()
  .fromArray(plan.across)
  .projectOnPlane(new T.Vector3().fromArray(plan.cable).normalize())
  .normalize()
let high = 0,
  near = 0
for (const m of [tether, orbit]) {
  const attr = m.geometry.attributes.position
  let hi = -Infinity,
    lo = Infinity
  for (let i = 0; i < attr.count; i++) {
    p.fromBufferAttribute(attr, i)
    const distance = Math.hypot(p.x, p.z)
    assert(distance < 63 && distance > 0)
    if (p.y === 0) near++
    high++
    lo = Math.min(lo, p.y)
    hi = Math.max(hi, p.y)
    if (m === tether && p.y > length - 8100) {
      p.y = 0
      p.applyQuaternion(m.quaternion)
      assert(Math.abs(p.dot(across) - orbit.geometry.attributes.position.getX(i)) < 0.001)
    }
  }
  assert.equal(m === tether ? lo : hi, 0)
}
assert(near > 60)
upper.userData.release()
orbit.geometry.dispose()
orbit.material.dispose()
const head = pilotHead(),
  cam = new T.PerspectiveCamera(61, 1.6, 0.15, 1e5)
const flight = { yaw: 0, pitch: 0, bank: -0.06, circuit: 5 }
const glance = { point: new T.Vector3(455, 90, -300), weight: 1 }
function look() {
  head.pose(cam, 1, flight, null, 1 / 60, glance)
}
for (let i = 0; i < 140; i++) look()
assert(cam.position.y > 1.21 && cam.getWorldDirection(p).x > 0.7)
const orientation = cam.quaternion.clone(),
  eye = cam.position.clone()
head.turn(0.001, 0)
look()
assert(cam.position.distanceTo(eye) < 0.01)
assert(cam.quaternion.angleTo(orientation) < 0.003)
glance.point.x = -500
for (let i = 0; i < 265; i++) look()
assert(cam.quaternion.angleTo(orientation) < 0.003)
assert(
  cam.position.distanceTo(new T.Vector3(-0.435, 1.125, -2.57).applyEuler(new T.Euler(0, 0, flight.bank))) <
    1e-5,
)
console.log('PASS lift structure and phase', {
  vertices,
  moving,
  high,
  near,
  faces,
  samples,
  clearance,
  bore,
  radius,
})
