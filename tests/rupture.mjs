// Server receipts are the only trigger. No disappearance test, name matching,
// timeout or interpolated HP can create a loss.
import assert from 'node:assert/strict'
import {
  destruction,
  storeRupture,
  stillBurning,
  maxRuptures,
  lossEnd,
  lossInView,
} from '../web/rupture.js'
const ship = { id: 'first', kind: 'player', class: 3, x: 2, y: 17, z: 1, face: [9000, 3000] }
const shooter = {
  id: 'second',
  kind: 'raider',
  x: 12,
  y: 17,
  z: 5,
  flightVector: { v: [-60, 38, -109] },
}
const node = { id: 'relay', kind: 'raider', livery: 72, class: 52, rimM: 435 }
const wreck = { id: 'remains', kind: 'wreck' }
const pod = { id: 'capsule', kind: 'player', class: 214 }
const previous = new Map([ship, shooter, node, wreck, pod].map((x) => [x.id, x]))
const state = {
  id: 'first',
  me: ship,
  self: { class: 3, helm: { motion: [10000, 11000, 12000] } },
  catalog: { hulls: [{}, {}, {}, { length: 2190 }] },
  impacts: [
    { amount: 12, source: 'second', victim: 'first', start: 9.93, bloom: 0.232, effect: 'pulse' },
  ],
}
const e = { seq: 62, source: 'first', victim: 'first', x: 2, y: 17, z: 1, effect: 'shatter' }
const get = (victim, extra = {}) => destruction(state, { ...e, victim, ...extra }, previous, 10)
for (const effect of ['miss', 'pulse', 'nova', 'immune', 'limit', 'link', ''])
  assert.equal(get('first', { effect }), undefined)
assert.equal(get('absent'), undefined)
assert.equal(get('first', { x: NaN }), undefined)
assert.equal(destruction(state, e, null, 10), undefined)
assert.equal(destruction({ ...state, me: { ...ship, docked: true } }, e, previous, 10), undefined)
const a = get('first')
assert.equal(a.type, 'ship')
assert.equal(a.focus, 4)
assert.equal(a.model, 3)
assert.equal(a.size, 2.19)
assert.deepEqual(a.center, [2, 1, -17])
assert.deepEqual(a.from, [10, 4, 0])
assert(Math.abs(a.face.bearing - Math.PI / 2) < 1e-8)
assert(Math.abs(a.ignite - 10.162) < 1e-8)
assert(stillBurning(a, 11))
assert(!stillBurning(a, 15))
state.self.helm.motion[2] = 0
assert(Math.abs(a.motion[2] - 0.012) < 1e-8)
state.impacts[0].detached = true
assert.equal(get('first').ignite, 10)
assert.equal(get('relay').type, 'node')
assert.equal(get('relay').size, 0.435)
assert.equal(get('remains').type, 'scrap')
assert.equal(get('capsule').type, 'light')
assert.equal(get('capsule').size, 0.004)
assert.deepEqual(get('second').motion, [-0.06, 0.038, -0.109])
shooter.flightVector.estimated = true
shooter.flightVector.v[0] = 1e6
assert.deepEqual(get('second').motion, [0, 0, 0])
shooter.wake = [10, 20, 40]
assert.deepEqual(get('second').motion, [0.001, 0.002, 0.004])
const list = []
storeRupture(list, a)
storeRupture(list, get('first', { seq: 63 }))
assert.equal(list.length, 1)
for (let i = 0; i < 96; i++) storeRupture(list, { ...get('second'), victim: 'other' + i, seq: 64 + i })
assert.equal(list.length, maxRuptures)
assert(list.includes(a))
state.ruptures = list
assert.equal(lossInView(state, 'first', 10.18, false), a)
assert.equal(lossInView(state, 'first', lossEnd(a), false), undefined)
assert.equal(lossInView(state, 'first', 10.18, true), undefined)
assert.equal(lossInView({ ...state, saver: true }, 'first', 10.18, false), undefined)
assert.equal(lossInView({ ...state, selected: 'another' }, 'first', 10.18, false), undefined)
assert.equal(list.at(-1).seq, 159)
console.log('PASS destruction evidence, delay, motion, priority, node, pod, scrap and expiry')
