// Check the old-format server and the new chart can be served by a
// single client. Removing the append-only layer must reproduce all of
// the old sky (including source gates, belts and berth numbers).
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { beforeHubs, beforeFeeders } from './origin-chart.mjs'

const file = process.argv[2] || fileURLToPath(new URL('../internal/sim/galaxy.json', import.meta.url))
const chart = JSON.parse(readFileSync(file))
const a = beforeHubs(chart)
// Three previous releases may still be serving a live client. Check each
// against its own immutable survey before peeling off the next layer.
// Report just the failure. Printing a diff of entire charts can use GBs.
let prior = null
if (process.argv[3]) {
  prior = JSON.parse(readFileSync(process.argv[3]))
  if (prior.stars.some((s) => s.formerHub)) {
    assert.ok(isDeepStrictEqual(beforeFeeders(chart), prior), 'previous feeder survey does not match')
    console.log('PASS previous orbital survey before 623 local gate moves')
    prior = null
  } else if (prior.stars.some((s) => s.companion)) {
    assert.ok(isDeepStrictEqual(a, prior), 'previous harbour survey does not match')
    console.log('PASS previous orbital survey before 2,154 height changes')
    prior = null
  }
}
const groups = new Set()
let oldWays = 0
for (const s of a.stars) {
  if (s.companion) {
    const [first, last] = s.companion
    assert(!groups.has(s.group))
    groups.add(s.group)
    assert(last === s.ways.length - 1 && last === s.gates.at(-1) + 1)
    const w = s.ways.pop()
    assert(first >= 0 && first < s.gates[0] && s.ways[first][5])
    assert(w[5] && !s.ways.some((q) => q[5] === w[5]))
    assert.deepEqual(w.slice(2, 5), s.ways[first].slice(2, 5))
    assert(w.length === 7 && w.every(Number.isSafeInteger))
    const length = (q) => Math.hypot(w[0] - q[0], w[1] - q[1], w[6] - q[6])
    assert(length(s.ways[first]) >= 500 && length(s.ways[first]) <= 50000)
    for (const i of s.gates) assert(length(s.ways[i]) >= 1.3 * 149597870.7)
    delete s.companion
  }
  oldWays += s.ways.length
}
assert.equal(oldWays, 115264)
assert.equal(groups.size, 448)
const digest = 'e61e96c57b25d914bbe3e96eaefb451872167ec5adc04158903947a014423c45'
assert.equal(createHash('sha256').update(JSON.stringify(a)).digest('hex'), digest)
if (prior) assert.ok(isDeepStrictEqual(a, prior), 'founding survey does not match')
console.log(
  'PASS restored pre-altitude survey and all',
  oldWays,
  'old waypoints with',
  groups.size,
  'new berths',
)
