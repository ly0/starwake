import assert from 'node:assert/strict'
import { wingContact } from '../web/wingcontact.js'
import { basis, offsetPoint, unitPoint } from '../web/geodesy.js'

// Check sign, slant range and Earth-centred displacement independently
// of the bearing readout, including a date-line and both poles.
let checks = 0
let worst = 0
for (const lat of [-90, -89.999, -45, 0, 24.3, 89.999, 90]) {
  for (const lon of [-180, -40.7, 0, 179.9999]) {
    const at = [lat, lon].map((x) => (x * Math.PI) / 180)
    const { e, n, u } = basis(at)
    for (const r of [730000, 4096000, 18942000]) {
      const height = 240
      const p = unitPoint(at, r + height)
      for (let a = 0; a < 24; ++a) {
        for (const range of [0, 20, 36, 600, 1830]) {
          const theta = (a * Math.PI) / 12
          const delta = 200 - 14 * a
          const other = {
            key: a + 1,
            at: offsetPoint(at, range * Math.sin(theta), range * Math.cos(theta), r),
            height: height + delta,
          }
          const q = unitPoint(other.at, r + other.height)
          const b = wingContact({ at, height, traffic: [other] }, r)
          assert.equal(b.key, other.key)
          assert.equal(b.level, delta)
          const target = q.map((v, i) => v - p[i])
          const eps = Math.max(
            Math.abs(b.distance - Math.hypot(...target)),
            ...target.map((v, i) => Math.abs(v - (e[i] * b.x - n[i] * b.z + u[i] * b.y))),
          )
          worst = Math.max(eps, worst)
          assert(eps < 1e-6)
          checks++
        }
      }
    }
  }
}

const r = 5800200,
  at = [0.2, -1.3],
  height = 10
const track = (key, dh) => ({ key, at, height: height + dh })
const above = track(7, 86)
const high = track(4, 2430)
const far = track(2, 2501)
for (const delta of [0, 23.9999, 24, 24.0001, 86]) {
  const d = wingContact({ at, height, traffic: [track(4, delta)] }, r)
  assert.equal(d.near, delta < 24)
}
const state = { at, height, traffic: [high, far, above] }
assert.equal(wingContact(state, r).key, 7)
assert.equal(wingContact(state, r, 4).key, 4)
assert.equal(wingContact(state, r, 2), undefined)
assert.equal(wingContact(state, r, 6), undefined)
assert.equal(wingContact({ ...state, traffic: [far] }, r), undefined)
assert.equal(wingContact({ at, height }, r), undefined)
for (const traffic of [[above, track(3, 86)], [track(3, 86), above]]) {
  assert.equal(wingContact({ ...state, traffic }, r).key, 3)
}
console.log('PASS local traffic, curvature, vertical separation and stable tracking', { checks, worst })
