// Assemble the same model and rigid poses used by the aircraft camera.
// The three surveyed pad cylinders include the moving equipment.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { beltLane, beltLength, deliveryX, driveLayout, drivePose, readDrive } from '../web/shiftline.js'

const source = new Uint8Array(await readFile(new URL('../web/media/camshaft.bin', import.meta.url))).buffer
const kit = readDrive(source)
assert.equal(kit.size, 20)
assert.throws(() => readDrive(source.slice(0, -24)))
const broken = source.slice()
new DataView(broken).setFloat32(8 + 24, 32, true)
assert.throws(() => readDrive(broken), /work envelope/)
let seats
for (let mask = 1; mask < 1024; mask++) {
  const levels = Array.from({ length: 5 }, (_, i) => (mask >> (2 * i)) & 3)
  const [drill, belt, kiln, power, store] = levels
  seats = driveLayout(levels)
  const seen = (name) => seats.filter((s) => s.name === name).length
  assert.equal(seen('girder'), Number(!!drill))
  assert.equal(seen('beacon'), 2 + 2 * !!drill + kiln)
  assert.equal(seen('skip'), 13 * belt)
  assert.equal(seen('idler'), belt ? 26 : 0)
  assert.equal(seen('chute'), belt ? 2 : 0)
  assert.equal(seen('flue'), kiln)
  assert.equal(seen('impeller'), power)
  assert.equal(seen('guard'), power)
  assert.equal(seen('latch'), store)
  assert(seats.every(({ name }) => kit.has(name)))
}
assert.equal(seats.length, 133)
const unit = new T.Vector3()
const matrix = new T.Matrix4()
let points = 0,
  triangles = 0,
  inside = Infinity,
  roll = Infinity,
  pitch = Infinity,
  sweeps = 0
const a = new T.Vector3(),
  b = new T.Vector3()
const plate = seats.find((s) => s.name === 'girder')
const link = seats.find((s) => s.name === 'link')
const slide = seats.find((s) => s.name === 'piston')
let travel = 0,
  joint = 0
const ref = new T.Vector3()
const pivot = (seat, h, k, angle) => k.set(0, h, 0).applyMatrix4(drivePose(matrix, seat, angle, 0, 0))
for (let i = 0; i <= 180; i++) {
  const angle = Math.sin((i * Math.PI) / 90) * 0.255
  a.set(3.87, 0, 0).applyMatrix4(drivePose(matrix, plate, angle, 0, 0))
  joint = Math.max(joint, a.distanceTo(pivot(link, 0, b, angle)))
  pivot(slide, 0, a, angle)
  joint = Math.max(joint, a.distanceTo(pivot(link, -3.95, b, angle)), Math.abs(a.x + 12.13))
  pivot(slide, 0, ref, 0)
  travel = Math.max(travel, a.distanceTo(ref))
  assert(a.y - 5.23 < 4.33 && a.y - 5.23 > 1.68)
  for (const seat of seats) {
    const { name } = seat
    const arm = seat === plate || seat === link || seat === slide
    // A sphere of revolution proves the fan. The conveyor translates
    // without rotation, so prove its end poses and all intermediate gaps.
    const payload = name === 'skip' || name.startsWith('ore')
    if (i && !arm && !(payload && i % 10 === 0)) continue
    drivePose(matrix, seat, angle, (i * beltLength) / 181, 0)
    const data = kit.get(name)
    if (!i) triangles += data.index.length / 3
    const pos = data.pos
    for (let j = 0; j < pos.length; j += 3) {
      const v = unit.fromArray(pos, j)
      if (name === 'impeller') {
        roll = Math.min(roll, 0.934 - Math.hypot(v.x, v.z), 5.236 + v.y - 5.1, 5.445 - 5.236 - v.y)
      }
      if (payload) {
        // Inner edge of the return cover, track flange and far bulkhead.
        const slip = Math.min(
          0.319 - Math.abs(v.z),
          0.866 - Math.abs(v.x),
          v.y + 2.062 - 1.985,
          2.758 - v.y - 2.062,
        )
        if (slip <= 0) throw Error('carrier clearance ' + name)
      }
      v.applyMatrix4(matrix)
      if (arm) {
        inside = Math.min(inside, Math.max(Math.abs(v.x + 16) - 2.8, v.y - 10.6))
        sweeps++
      }
      if (![14.4, 16.8, 11.2].some((h, k) => v.y < h && Math.hypot(v.x - 16 * (k - 1), v.z) < 10.39))
        throw Error('outside survey ' + name + ' ' + v.toArray())
      if (!i) points++
    }
  }
}
assert(joint < 1e-11 && travel > 0.974)
assert(inside > 0.02 && roll > 0.01, JSON.stringify({ inside, roll }))
assert(triangles < 185000, triangles)
for (let j = 0; j < 3; j++) {
  assert(beltLane(j) - 0.319 > 2.32 && beltLane(j) + 0.319 < 4.75)
  for (let t = 0; t < 1200; t++) {
    const x = Array.from({ length: 13 }, (_, k) => deliveryX((beltLength * t) / 1200, k, j)).sort(
      (u, v) => u - v,
    )
    assert(x[0] >= -11.5 && x.at(-1) < 12.5)
    x.push(x[0] + beltLength)
    for (let v = 1; v < x.length; v++) {
      const gap = x[v] - x[v - 1]
      assert(Math.abs(gap - beltLength / 13) < 1e-11)
      pitch = Math.min(pitch, gap - 2 * 0.52)
    }
  }
}
assert(pitch > 0.8)
export const fit = {
  designs: kit.size,
  slots: seats.length,
  triangles,
  points,
  sweeps,
  joint,
  travel,
  inside,
  roll,
  pitch,
}
console.log('PASS plant levels, swept beam, crank pins, fans and conveyors', fit)
