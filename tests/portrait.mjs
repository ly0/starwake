import assert from 'node:assert/strict'
import * as T from 'three'
import { stars, portList } from '../web/galaxy.js'
import { fieldAt } from '../web/parallax.js'
import { flightDirector, portraitWeight } from '../web/skyframe.js'
import { transferAt } from '../web/sightline.js'
const close = (a, b) => assert(Math.abs(a - b) < 2e-12, a + ' != ' + b)
const dim = [
  [320, 568],
  [390, 844],
  [810, 1080],
  [951, 950],
  [1480, 900],
]
let count = 0,
  discs = 0
for (const [width, height] of dim) {
  const weight = portraitWeight(width, height)
  assert(weight >= 0 && weight <= 1)
  if (width > 1.07 * height) assert.equal(weight, 0)
  const director = flightDirector(weight)
  for (const id of [0, 16, 224, 647, 3331, 4095, stars.find((a) => a.star === 5).id]) {
    const a = stars[id]
    for (const way of [...portList(id), ...a.gates]) {
      const to = way ? (a.gates[0] === way ? 0 : a.gates[0]) : a.gates.at(-1)
      const field = fieldAt(id, way)
      const key = new T.Vector3(...field.light.n)
      for (const phase of [0, 0.21, 0.43, 0.65, 0.99]) {
        const aim = transferAt(id, way, to, 0, phase)
        const { local, inertial, course } = director(id, way, false, aim, to, phase)
        close(local.determinant(), 1)
        close(
          new T.Vector3(...course.n).applyMatrix3(inertial).distanceTo(new T.Vector3(...aim.n)),
          0,
        )
        const light = key.clone().applyMatrix3(local)
        for (const point of field.all) {
          const obj = new T.Vector3(...point.n)
          const dot = obj.dot(key)
          close(obj.applyMatrix3(local).dot(light), dot)
          discs++
        }
        const raw = director(id, way, true, aim, to, phase)
        assert.deepEqual(raw.local.elements, new T.Matrix3().elements)
        assert.deepEqual(raw.course.n, aim.n)
        count++
      }
    }
  }
}
console.log(
  'PASS',
  count,
  'portrait/landscape frames,',
  discs,
  'preserved celestial angles and instrument bearings',
)
