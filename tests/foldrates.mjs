// The actual server computes the full ordered catalogue. JS independently
// quotes every hull using only the advertised rates and public coordinates.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { stars, warpSpeed } from '../web/galaxy.js'
import { KM_AU } from '../web/foldspeed.js'
import { chartCharge, driveDraw, foldCost, budget, needsCharge } from '../web/drivepower.js'
const output = execFileSync(
  'go',
  ['test', './internal/sim', '-count=1', '-run', '^TestDrive', '-v'],
  {
    encoding: 'utf8',
    env: { ...process.env, STARWAKE_DRIVE_CHECK: '1' },
  },
)
const drives = JSON.parse(output.match(/^Curves (.+)$/m)[1])
const [, size, low, high, checksum] = output.match(/^Catalogue (\d+) (\d+) (\d+) ([a-f0-9]+)$/m)
const hash = createHash('sha256')
let count = 0,
  min = 100,
  max = 0,
  bookmarks = 0
for (const [h, spec] of drives.entries()) {
  const rate = warpSpeed[h]
  assert.equal(spec.start, Math.ceil(30 / rate))
  assert(Math.abs(spec.halfKm / KM_AU - (12 + 5 * rate)) < 1e-8)
  for (let km = 1; km < 30e9; km = Math.ceil(km * 1.003)) {
    const expected = Math.floor(spec.start + (100 - spec.start) / (1 + spec.halfKm / km) + 0.5)
    assert.equal(driveDraw(spec, km), expected)
  }
}
for (const a of stars) {
  const n = a.ways.length,
    buffer = new Uint8Array(n * n * drives.length)
  let cursor = 0
  for (let from = 0; from < n; from++)
    for (let to = 0; to < n; to++)
      for (let hull = 0; hull < drives.length; hull++) {
        const cost = chartCharge(drives, a.id, from, to, hull)
        if (from === to || to === 0) assert.equal(cost, 0)
        else {
          min = Math.min(min, cost)
          max = Math.max(max, cost)
        }
        buffer[cursor++] = cost
      }
  count += cursor
  hash.update(buffer)
}
assert.deepEqual([count, min, max], [+size, +low, +high])
assert.equal(hash.digest('hex'), checksum)
for (const [, slot, to, start, end] of output.matchAll(/^Bookmark (\d+) (\d+) (\d+) (\d+)$/gm)) {
  assert.equal(chartCharge(drives, 0, 0, +slot), +start)
  assert.equal(chartCharge(drives, 0, +slot, +to), +end)
  bookmarks++
}
assert.equal(bookmarks, 6)
const s = { drives, scene: { sector: { id: 0, orbit: 0 } }, self: { class: 0, energy: 27 } }
assert.equal(foldCost(s, 34), 28)
assert(needsCharge(s, 34))
assert(!needsCharge(s, 18))
assert.deepEqual(budget(s, 35), { cost: 54, current: 27, short: 27, rate: 5, wait: 5.4 })
s.brief = { stats: { energy: 11 } }
assert.equal(budget(s, 35).wait, 2.6)
assert.equal(chartCharge(null, 0, 0, 35, 0), 28)
assert.equal(chartCharge(null, 0, 35, 0, 0), 0)
assert.equal(foldCost({ ...s, drives: null }, 18), 28)
console.log(
  'PASS identical server/client charge, eight hulls, all ordered pairs and six deep space locations',
  { count, min, max, checksum },
)

import { autopilot } from '../web/helm.js'
import { stopAt } from '../web/destination.js'
import { powerTimeline, chargeLedger } from '../web/drivepower.js'
import { compareFlights } from '../web/fastest.js'
import { gateWay } from '../web/galaxy.js'
const pilot = {
  ...s,
  brief: null,
  self: { class: 0, action: 'idle', docked: false, energy: 5 },
  scene: { sector: { id: 0 }, neighbors: stars[0].links.map((id) => ({ id })) },
}
const commands = []
const helm = autopilot(
  pilot,
  (...args) => {
    commands.push(args)
    return true
  },
  () => {},
)
helm.start([], true, stopAt(18))
assert(helm.waiting())
assert.equal(helm.waitingCharge().wait, 0.2)
pilot.self.energy = 6
helm.sync(false)
assert.equal(commands.shift()[0], 'transferOrbit')
helm.cancel()
pilot.self.energy = 28
helm.start([224], true, 22)
assert(helm.waiting())
assert.equal(helm.waitingCharge().cost, 54)
helm.sync(false)
assert.equal(commands.length, 0)
helm.cancel()
pilot.self.energy = 100
helm.sync(false)
assert.equal(commands.length, 0)
pilot.self.energy = 53
helm.start([224], true, 22)
assert(helm.waiting())
pilot.self.energy = 54
helm.sync(false)
assert.equal(commands.shift()[0], 'jump')
pilot.scene = { sector: { id: 224, orbit: gateWay(224, 0) }, neighbors: [] }
pilot.self.energy = 0
helm.arrive(224)
helm.sync(false)
assert(helm.waiting())
assert.equal(helm.waitingCharge().cost, foldCost(pilot, 22))
pilot.self.energy = foldCost(pilot, 22)
helm.sync(false)
assert.equal(commands.shift()[0], 'dock')
helm.cancel()
pilot.self.energy = 0
helm.start([], true, 0)
assert.equal(commands.shift()[0], 'dock')
assert(!commands.length)
console.log('PASS charging, cancellation, paid dock, local approach and free return')

// Replay discrete ticks rather than using the forecast formula to verify
// its debits, including pre-aligned pilots and enhanced capacitor fits.
let frames = 0
for (const rate of [5, 7, 9, 11, 13]) {
  for (const current of [0, 1, 10, 53, 54, 89, 100])
    for (const cost of [0, 4, 6, 28, 54, 88]) {
      for (const warm of [0, 3, 11])
        for (const n of [29, 49, 76, 90, 233]) {
          const short = Math.max(0, cost - current)
          const p = powerTimeline(
            { rate, current, cost, short, wait: Math.ceil((5 * short) / rate) / 5 },
            n / 5,
            warm,
          )
          let carry = 0,
            energy = current,
            t = 0
          const advance = () => {
            carry += rate
            energy = Math.min(100, energy + Math.floor(carry / 5))
            carry %= 5
            t++
          }
          while (energy < cost) advance()
          assert.equal(p.hold, t)
          assert.equal(p.ready, energy)
          for (let i = warm; i < 13; i++) advance()
          assert.equal(p.debit, t)
          assert.equal(p.charged, energy)
          energy -= cost
          assert.equal(p.remaining, energy)
          for (let i = 13; i < n; i++) advance()
          assert.equal(p.end, t)
          assert.equal(p.landed, energy)
          frames++
        }
    }
}
const trips = compareFlights(0, 0, [110], { safe: true, arrival: 0 })
for (const type of ['short', 'quick']) {
  const flight = chargeLedger({ hull: 0, drives, charge: 8, regen: 5 }, trips[type])
  assert.equal(flight.peak, 71)
  assert.equal(flight.total, 226)
  assert.equal(flight.rows.at(-1).cost, 0)
  assert.equal(flight.rows[0].hold, 48)
}
console.log('PASS discrete charging and route aggregates', frames)
