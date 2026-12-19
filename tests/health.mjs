import assert from 'node:assert/strict'
import { levels, settings, guards } from '../web/damagefeed.js'
import { defenses, lowReserve, reserveNumber, changedBand } from '../web/health.js'

const rules = settings()
const ship = {
  class: 0,
  hull: 250,
  maxHull: 250,
  shield: 254,
  maxShield: 1000,
  energy: 25,
  cellFraction: 0.45,
}
const owner = { self: ship }
const guard = guards()
const initial = levels(owner)
assert.deepEqual(defenses(initial), { left: 504, max: 1250 })
assert.equal(reserveNumber(initial, rules, 0), '>25%')
assert.equal(reserveNumber(initial, rules, 3), '>25%')
assert.equal(lowReserve(initial, rules, 0), false)
assert.equal(lowReserve(initial, rules, 3), false)
assert.deepEqual(guard.sample(ship, initial, rules, 0), [])
ship.cellFraction = 0
ship.shield = 250
const next = levels(owner)
assert.equal(reserveNumber(next, rules, 0), '25%')
assert.equal(lowReserve(next, rules, 0), true)
assert.deepEqual(
  guard.sample(ship, next, rules, 500).map((v) => v.index),
  [0, 3],
)
ship.shield = 249
assert.equal(reserveNumber(levels(owner), rules, 0), '<25%')
ship.shield = 0
ship.hull = 75
const damaged = levels(owner)
assert.deepEqual(defenses(damaged), { left: 75, max: 1250 })
assert.deepEqual(
  guard.sample(ship, damaged, rules, 1000).map((v) => v.index),
  [2, 1],
)
assert.deepEqual(changedBand(next, damaged, 0), { gain: false, start: 0, span: 0.25 })
assert.deepEqual(changedBand(damaged, next, 0), { gain: true, start: 0, span: 0.25 })
assert.equal(changedBand(initial, next, 3), undefined)
assert.equal(changedBand(undefined, next, 0), undefined)
ship.maxShield = 0
assert.equal(changedBand(initial, levels(owner), 0), undefined)
assert.equal(reserveNumber(levels(owner), rules, 0), '—')
assert.equal(lowReserve(levels(owner), rules, 0), false)
rules[2].enabled = false
assert.equal(lowReserve(damaged, rules, 2), false)
rules[0].level = 99
ship.maxShield = 5000
ship.shield = 4999
assert.equal(reserveNumber(levels(owner), rules, 0), '>99%')
ship.shield = 1
rules[0].level = 1
assert.equal(reserveNumber(levels(owner), rules, 0), '<1%')
console.log('PASS exact alert limits, priority, missing layers, raw HP and transient rings')
