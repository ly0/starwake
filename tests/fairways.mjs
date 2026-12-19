import { inspectLines } from './testlines.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { gateWay, portAt, systemOf, gridOf } from '../web/galaxy.js'
import { scheduledLeg } from '../web/astrometry.js'
import { phase } from '../web/timetable.js'
import { watchAxis } from '../web/gateevents.js'
import { freightLane, expected, nextTraffic } from '../web/fairway.js'
import { berthPosition } from '../web/installation.js'
import { sub } from '../web/pilotspace.js'

const server = execFileSync(
  'go',
  ['test', '-v', '-count=1', '-run', '^TestPacketFairways$', './internal/sim'],
  { encoding: 'utf8' },
)
const digest = server.match(/FAIRWAY-CHECK ([a-f0-9]{64})/)[1]
console.log(server.split('\n').find((s) => s.includes('FAIRWAY-CHECK')))
const results = createHash('sha256')
const buf = Buffer.alloc(16)
const tick = (id, way) => Math.round(5 * scheduledLeg(systemOf(id), gridOf(id), way, 2).time) - 13
const gate = { x: -7.8, y: 10.4 }
let serial = 0,
  count = 0,
  stations = 0,
  gates = 0
const at = (id, way) => {
  const [x, y] = berthPosition(id, way)
  return { x, y }
}
const high = []
function inspect(a, b, number) {
  const local = systemOf(a) === systemOf(b)
  const first = local ? gridOf(b) : gateWay(a, b)
  const span = [
    40,
    30,
    tick(a, first),
    local ? 0 : 26,
    local ? 0 : 36,
    local ? 0 : tick(b, gateWay(b, a)),
    30,
  ]
  const duration = span.reduce((v, x) => v + x, 0)
  serial++
  const code = (local ? 'C' : 'T') + number.toString(16).toUpperCase().padStart(4, '0')
  const epoch = (number * 257 + a * 47 + b * 113) % (2 * duration)
  const l = { a, b, epoch, code, span, duration }
  const inbound = local ? null : gateWay(b, a)
  const sites = [
    [systemOf(a), gridOf(a), at(systemOf(a), gridOf(a))],
    ...(local
      ? []
      : [
          [a, first, gate],
          [b, inbound, gate],
        ]),
    [systemOf(b), gridOf(b), at(systemOf(b), gridOf(b))],
  ]
  const lanes = sites.map(([id, way, anchor]) => {
    const lane = freightLane(id, way, l, anchor)
    const e = portAt(id, way)
    if (anchor === gate) {
      const q = watchAxis({ id, orbit: way, gate }, true)
      assert(Math.hypot(...sub([q.x, q.y, q.z], lane.n)) < 1e-9)
      gates++
      high.push({ id, way, code, l, pitch: lane.pitch })
    } else stations++
    return { lane, id, way, e }
  })
  for (let n = 0; n < 2 * duration; n++) {
    const now = epoch + n
    const q = phase(l, now)
    let j = [0, 0, -1, 1, 2, -1, sites.length - 1][q.stage]
    if (j < 0) continue
    if (q.from === b) j = sites.length - 1 - j
    const { lane, id, way, e } = lanes[j]
    const p = expected(lane, q)
    if (q.at === 0 || q.left === 1) {
      const next = nextTraffic(id, way, l, now)
      assert.equal(next.stage, q.stage)
      assert.equal(next.start, now - q.at)
      assert.equal(next.stop, now + q.left)
      const future = nextTraffic(id, way, l, next.stop)
      assert(future.start >= next.stop)
    }
    buf.writeInt32LE(Math.round(p.x * 1000), 0)
    buf.writeInt32LE(Math.round(p.y * 1000), 4)
    buf.writeInt32LE(Math.round((p.z || 0) * 1000), 8)
    buf.writeUInt32LE(e, 12)
    results.update(buf)
    count++
  }
}
inspectLines(inspect)
const got = results.digest('hex')
console.log({ serial, stations, gates, count, got })
assert.equal(gates, 11088)
assert.equal(serial, 16934)
assert.equal(count, 4074256)
assert.equal(got, digest)
high.sort((a, b) => a.pitch - b.pitch)
for (const spot of [high[0], high.at(-1)])
  console.log('steep', spot.id, spot.way, spot.code, (spot.pitch * 180) / Math.PI)
