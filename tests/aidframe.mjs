// Project independent surface samples using Three's camera. A formation
// cannot get extra separation by altering its hull sizes or positions.
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { aidFrame } from '../web/aidframe.js'
import { passFar } from '../web/passframe.js'
import { localBounds, unobstructed } from '../web/localorbit.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const dims = [
  [320, 640],
  [390, 844],
  [844, 390],
  [1152, 640],
  [1440, 900],
  [1760, 1090],
  [2340, 1510],
  [3680, 1400],
]
const lens = new PerspectiveCamera()
const zero = new Vector3(),
  here = new Vector3()
const pilots = [180, 181, 182, 183, 184, 185]
let count = 0,
  samples = 0,
  margin = Infinity
for (const [w, h] of dims) {
  const b = localBounds(w, h)
  const bounds =
    unobstructed(b, { left: 8, top: 52, right: w < 570 ? 300 : 380, bottom: Math.min(418, h * 0.57) }) ?? b
  for (const med of pilots) {
    const first = catalog.hulls[med].length * 0.00136
    for (const countShips of [3, 7, 12]) {
      for (const km of [0, 1, 18, 304]) {
        const delta = [km, km * Math.cos(med), -km * 0.75]
        const second = catalog.hulls[156 + (med % 5)].length * 0.001
        const crew = Array.from({ length: countShips - 2 }, (_, i) => {
          const a = 3.812 * i + med
          const radius = catalog.hulls[(i * 17 + med) % 214].length * 0.00085
          return {
            id: 'ship' + i,
            offset: [Math.cos(a) * km, Math.sin(a) * km, Math.cos(1.293 * a) * km],
            radius,
          }
        })
        const pair = { delta, first, second, crew, ownHeading: med * 0.43 }
        const before = JSON.stringify(pair)
        const request = { w, h, bounds, fov: 51 }
        let last
        for (let step = 0; step < 3; step++) {
          const shot = aidFrame(pair, request, last)
          if (last) assert.equal(shot.bearing, last.bearing)
          else assert.equal(before, JSON.stringify(pair))
          last = shot
          count++
          const hulls = [
            { offset: delta.map((t) => -t * 0.5), radius: first * 0.625 },
            { offset: delta.map((t) => t * 0.5), radius: second * 0.625 },
            ...crew,
          ]
          lens.position.set(...shot.bearing.forward).multiplyScalar(-shot.range)
          lens.lookAt(zero)
          lens.fov = shot.fov
          lens.near = 0.003
          lens.far = passFar(
            ...hulls.slice(0, 2).map((e) => lens.position.distanceTo(here.fromArray(e.offset))),
          )
          for (const q of crew)
            lens.far = Math.max(lens.far, lens.position.distanceTo(here.fromArray(q.offset)) + 64)
          lens.setViewOffset(w, h, w * 0.5 - shot.ox, h * 0.5 - shot.oy, w, h)
          lens.updateMatrixWorld()
          for (const { offset, radius } of hulls) {
            const m = new Vector3().fromArray(offset)
            for (let k = 0; k < 96; k++) {
              const z = 1 - (2 * (k + 0.5)) / 96,
                r = Math.sqrt(1 - z * z),
                u = k * 2.39996
              here
                .set(r * Math.cos(u), r * Math.sin(u), z)
                .multiplyScalar(radius)
                .add(m)
                .project(lens)
              const x = (here.x + 1) * w * 0.5,
                y = (1 - here.y) * h * 0.5
              margin = Math.min(margin, x - bounds.left, bounds.right - x, y - bounds.top, bounds.bottom - y)
              assert(here.z > -1 && here.z < 1 && margin >= 0)
              samples++
            }
          }
          for (const member of crew) member.offset[1] -= step * 0.29
          delta[2] += 0.14
        }
      }
    }
  }
}
console.log(
  'PASS',
  count,
  'poses',
  samples,
  'projected shell samples, minimum margin',
  margin.toFixed(2),
  'CSS px',
)
