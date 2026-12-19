import assert from 'node:assert/strict'
import { via, route, lookup, preferences, optimize, maxStops } from '../web/graph.js'
import { high, stars, stationName, gateKey } from '../web/galaxy.js'
import { autopilot } from '../web/helm.js'

function* permutations(a) {
  if (!a.length) {
    yield []
    return
  }
  for (let i = 0; i < a.length; i++)
    for (const sub of permutations(a.filter((_, j) => j !== i))) yield [a[i], ...sub]
}
function verify(from, points, to, safe = false, avoid = null) {
  const cost = (ids) => {
    const hops = ids && via(from, [...ids, to], safe, avoid)
    return hops ? hops.length * 1e6 + hops.filter((k) => !high(k)).length : Infinity
  }
  const best = optimize(from, points, to, safe, avoid)
  if (best) assert.deepEqual([...best].sort(), [...points].sort())
  let brute = Infinity
  for (const order of permutations(points)) brute = Math.min(brute, cost(order))
  assert.equal(cost(best), brute)
}
verify(0, [224, 16, 160, 128, 48, 192], 0)
verify(0, [64, 34, 16, 80], 4095, false, new Set([1]))
verify(0, [48, 128, 160, 224], 2, true)
verify(64, [0, 224, 2], 16, true)
verify(0, [1, 224], 2, true)
verify(0, [], 64)
assert.equal(optimize(0, Array(maxStops + 1).fill(1), 2), null)
assert.equal(
  optimize(
    0,
    Array.from({ length: maxStops }, (_, i) => i + 4),
    2,
  ).length,
  maxStops,
)
assert.equal(route(0, 16, true, new Set([16])), null)
assert.equal(lookup('曙光星系 Ⅲ-1 月面精炼所')[0].way, 18)
assert.equal(lookup(stationName(0))[0].id, 0)
const local = new Map(),
  storage = { getItem: (k) => local.get(k), setItem: (k, v) => local.set(k, v) }
const a = preferences('p', storage)
a.safe = true
a.stops.push(224)
a.areas.add(stars[1].region)
a.constellations.add(stars[80].group)
a.systems.add(21)
a.save()
const b = preferences('p', storage)
assert.deepEqual(a.avoid(), b.avoid())
assert.deepEqual(b.stops, [])
assert.equal(b.safe, true)
assert.equal(preferences('q', storage).safe, false)
for (const unsound of [
  '{',
  'null',
  '8',
  '{"systems":{}, "regions":["1", -1, null, 90000],"safe":"x"}',
]) {
  local.set('swAtlas@p', unsound)
  assert.equal(preferences('p', storage).avoid().size, 0)
}

const messages = [],
  orders = []
const s = { id: 'tester', self: { action: 'idle', docked: true, energy: 85 } }
const travel = autopilot(
  s,
  (...args) => {
    orders.push(args)
    return true
  },
  (m) => messages.push(m),
)
function arrive(id, i = 0) {
  s.scene = { sector: { id, orbit: i }, neighbors: stars[id].links.map((id) => ({ id })) }
  travel.arrive(id)
}
arrive(0)
travel.start([16, 48], true, 18, true, [16])
assert.deepEqual(travel.stops(), [16])
travel.sync(true)
assert.equal(orders.length, 0)
assert.equal(travel.selected(), gateKey(0, 16))
travel.advance()
assert.deepEqual(orders.shift(), ['undock'])
s.self.docked = false
travel.sync(false)
assert.equal(orders.shift()[1].value, 16)
arrive(16)
assert.deepEqual(travel.stops(), [])
travel.sync(false)
assert.equal(orders.length, 0)
travel.advance(true)
assert.equal(orders.shift()[1].value, 48)
arrive(48)
assert.equal(orders.length, 0)
s.self.energy = 18
travel.sync(false)
assert.ok(travel.waiting())
assert.equal(orders.length, 0)
s.self.energy = 28
travel.sync(false)
travel.sync(false)
assert.deepEqual(orders, [['dock', { mode: 'port', item: 0, origin: 49, value: 18 }]])
orders.length = 0
arrive(48, 18)
travel.sync(true)
assert.equal(travel.active(), false)
arrive(0)
s.self.energy = 15
travel.start([224], true)
assert.ok(travel.waiting())
travel.interrupt()
s.self.energy = 100
travel.sync(false)
assert.equal(orders.length, 0)
travel.start([4095], true)
assert.equal(orders.length, 0)
travel.start([16, 48], true, 18, true)
arrive(64)
assert.equal(travel.active(), false)
console.log(
  'PASS optimal stop permutations, block lists, station search, guided and automatic flight with delayed capacitor recovery',
)
