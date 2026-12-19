import assert from 'node:assert/strict'
import { stars, gateWay, high, portList, warpSpeed } from '../web/galaxy.js'
import { fastest, flightCost, compareFlights, berthPosition } from '../web/fastest.js'
import { courseReport, via, maxStops } from '../web/graph.js'
import { leg } from '../web/astrometry.js'
import { readFileSync } from 'node:fs'
const { hulls } = JSON.parse(readFileSync('internal/sim/catalog.json', 'utf8'))

// Independent label-correcting search. Use actual entry points instead of
// the production in-door indices, a FIFO instead of a heap, and allow every
// cost to improve until the candidate queue is empty.
const precedes = (a, b) =>
  !b || a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])))
function reference(
  from,
  at,
  stops,
  { hull = 0, speed = 1800, range = 12, safe, avoid, arrival = null },
) {
  const costs = new Map()
  const tick = (id, p, q) => {
    if (p === q) return 0
    const w = stars[id].ways[p],
      g = stars[id].ways[q]
    const d = Math.hypot(w[0] - g[0], w[1] - g[1], w[6] - g[6]) / 149597870.7
    // Solve by deducting the distances at rated speed, then reduce
    // peak speed by the exact distance deficit on shorter legs.
    const k = warpSpeed[hull], j = Math.min(k / 3, 2)
    const v = hull === hulls.length ? 150 : hulls[hull].speed
    const start = v * .75, end = Math.min(100, v / 2)
    const cap = k * 149597870700
    const left = d * 149597870700 - (cap - start) / k - (cap - end) / j
    const top = cap + Math.min(0, left) * k * j / (k + j)
    const duration = Math.log(top / start) / k + Math.max(0, left / cap) + Math.log(top / end) / j
    return 13 + Math.ceil(5 * duration)
  }
  let best
  const queue = [[from, at, 0, [0, 0, 0]]]
  for (const [id, grid, k, score] of queue) {
    if (best && score[0] > best[0]) continue
    let step = k
    while (stops[step] === id) step++
    if (step === stops.length) {
      const left = arrival == null ? 0 : tick(id, grid, arrival.orbit ?? arrival)
      const total = [score[0] + left, score[1], score[2]]
      if (precedes(total, best)) best = total
      continue
    }
    const label = id + ':' + grid + ':' + step
    if (!precedes(score, costs.get(label))) continue
    costs.set(label, score)
    for (const next of stars[id].links) {
      if (avoid?.has(next) || (safe && !high(next))) continue
      const gate = gateWay(id, next)
      const distance = grid !== gate ? 10 : score[2] === 0 ? range : 12
      const approach = Math.max(1, Math.ceil(((distance - 2.5) * 5000) / speed - 1e-8))
      const value = [
        score[0] + tick(id, grid, gate) + approach + 1,
        score[1] + Number(!high(next)),
        score[2] + 1,
      ]
      queue.push([next, gateWay(next, id), step, value])
    }
  }
  return best ?? null
}
function verify(from, at, stops, settings = {}) {
  const p = fastest(from, at, stops, settings)
  const expected = reference(from, at, stops, settings)
  assert.equal(!!p, !!expected)
  const baseline = via(from, stops, settings.safe, settings.avoid)
  assert.equal(!!p, !!baseline)
  if (!p) return
  const report = courseReport(from, at, p, settings.hull, settings.arrival)
  const price = flightCost(report, settings.speed, settings.range)
  const count = p.filter((n) => !high(n)).length
  assert.deepEqual([Math.round(5 * (price.seconds - price.docking)), count, p.length], expected)
  const cheap = flightCost(
    courseReport(from, at, baseline, settings.hull, settings.arrival),
    settings.speed,
    settings.range,
  )
  assert(price.seconds <= cheap.seconds)
  let stage = 0
  for (const n of [from, ...p]) while (stops[stage] === n) stage++
  assert.equal(stage, stops.length)
  assert(!p.some((n) => settings.avoid?.has(n) || (settings.safe && !high(n))))
}
assert.deepEqual(fastest(0, 0, []), [])
assert.deepEqual(fastest(0, 0, [0, 0]), [])
for (const x of [-1, 1.5, 4096, NaN, undefined, '1', null]) {
  assert.equal(fastest(x, 0, [0]), null)
  assert.equal(fastest(0, x, [2]), null)
  assert.equal(fastest(0, 0, [x]), null)
}
assert.equal(fastest(0, 0, new Array(maxStops + 2).fill(1)), null)
assert.equal(fastest(0, 0, new Array(1)), null)
for (const invalid of [
  { speed: 0 },
  { speed: Infinity },
  { range: -2 },
  { range: NaN },
  { arrival: '0' },
  { arrival: 3 },
  { hull: -1 },
  { hull: warpSpeed.length },
  { hull: 8.5 },
]) {
  assert.equal(fastest(0, 0, [110], invalid), null)
}
verify(0, 0, [110], { safe: true, arrival: 0 })
verify(0, 0, [0, 16, 16, 0, 48, 0], { arrival: 18 })
verify(0, 0, [128, 350, 110], { avoid: new Set([526]), arrival: 0 })
verify(1, 0, [0], { safe: true })
verify(0, 0, [2], { safe: true, avoid: new Set(stars[0].links) })
verify(0, 0, [1], { safe: true })
verify(0, 0, [128, 350, 30, 110, 30, 350, 128, 0, 16, 0, 48, 16, 0], { safe: true, arrival: 0 })
for (const arrival of [
  { orbit: 32 },
  { orbit: 32, rangeKm: 21 },
  { orbit: 12 },
  { orbit: 4 },
  { orbit: 0, rangeKm: 3 },
]) {
  verify(0, 0, [80], { safe: true, arrival })
}
const chosen = compareFlights(0, 0, [110], { safe: true, arrival: 0 })
assert.deepEqual(chosen.short.path, [128, 350, 30, 110])
assert.deepEqual(chosen.quick.path, chosen.short.path)
assert.equal(chosen.short.time.seconds, 167.2)
assert.equal(chosen.quick.time.seconds, 167.2)
assert.equal(chosen.short.report.au.toFixed(2), '267.99')
// A shorter physical distance can still repay an extra departure.
verify(0, 0, [602], {safe:true,arrival:0})
const detour = compareFlights(0, 0, [602], {safe:true,arrival:0})
assert.equal(detour.quick.path.length, detour.short.path.length + 1)
assert.equal(detour.short.time.seconds, 473.6)
assert.equal(detour.quick.time.seconds, 464.8)
assert.equal(detour.quick.report.au.toFixed(2), '495.05')
assert.equal(compareFlights(0, 0, [110], { safe: true }).quick.path.length, 4)
const gate = gateWay(0, 16)
for (const distance of [0, 2.5, 2.51, 7.8, 12, 35]) {
  const result = compareFlights(0, gate, [16], { range: distance })
  assert.equal(result.short.report.au, 0)
  assert.equal(
    result.short.time.seconds,
    (1 + Math.max(1, Math.ceil(((distance - 2.5) * 5000) / 1800))) / 5,
  )
  verify(0, gate, [16, 0, 224], { range: distance, arrival: 0 })
}
let berths = 0
for (const a of stars)
  for (const p of portList(a.id)) {
    const [x, y] = berthPosition(a.id, p)
    assert.ok(Math.hypot(x, y) > 4 && Math.hypot(x, y) < 20)
    berths++
  }
assert.equal(berths, 15206)
for (let i = 0; i < warpSpeed.length; i++) {
  const from = (i * 237 + 3) % stars.length
  const g = stars[from].gates[0]
  const base = i % 3 ? g : 0
  const dest = (i * 181 + 433) % stars.length
  const move = leg(from, base, g, i)
  assert(move.au >= 0)
  verify(from, base, [dest], {
    hull: i,
    speed: 1230 + i * 60,
    range: i / 2,
    arrival: { orbit: i % 2 ? stars[dest].gates.at(-1) : 6 },
  })
  verify(from, base, [dest], {
    arrival: portList(dest).at(-1),
    hull: i,
    speed: 1230 + i * 60,
    range: i / 2,
  })
}
console.log(
  'PASS weighted paths vs FIFO reference, all hulls, 12 stops, reverse gates, exclusions and',
  berths,
  'berths',
)
