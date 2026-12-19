// Check the server and flight-table geometry at the same four ticks
// on every leg. A flight in a linked system must never be counted twice.
import { inspectLines } from './testlines.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gateWay, portAt, systemOf, gridOf } from '../web/galaxy.js'
import { scheduledLeg } from '../web/astrometry.js'
import { ferryShip, interpolated, parcelFix } from '../web/chartships.js'
import { publicFix } from '../web/broadcast.js'
import { phase } from '../web/timetable.js'

const dir = mkdtempSync(join(tmpdir(), 'ship-positions-'))
const file = join(dir, 'coordinates.bin')
let server,
  observed,
  peak = 0,
  bad = 0,
  bins = 0
try {
  server = execFileSync(
    'go',
    ['test', '-v', '-count=1', '-run', '^TestRadioSweepTraffic$', './internal/sim'],
    { encoding: 'utf8', env: { ...process.env, STARWAKE_POSITION_CHECK: file } },
  )
  observed = readFileSync(file)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
const want = server.match(/PULSE-CHECK ([a-f0-9]{64})/)[1]
console.log(server.split('\n').find((s) => s.includes('PULSE-CHECK')))
const hash = createHash('sha256'),
  buf = Buffer.alloc(16)
const tick = (id, way) => Math.round(5 * scheduledLeg(systemOf(id), gridOf(id), way, 2).time) - 13
let n = 0,
  serial = 0,
  local = 0,
  transfer = 0
function inspect(a, b, number) {
  const same = systemOf(a) === systemOf(b)
  const span = [
    40,
    30,
    tick(a, same ? gridOf(b) : gateWay(a, b)),
    same ? 0 : 26,
    same ? 0 : 36,
    same ? 0 : tick(b, gateWay(b, a)),
    30,
  ]
  const duration = span.reduce((v, x) => v + x, 0)
  serial++
  const code = (same ? 'C' : 'T') + number.toString(16).toUpperCase().padStart(4, '0')
  const epoch = (number * 257 + a * 47 + b * 113) % (2 * duration)
  const line = { a, b, epoch, code, span, duration }
  for (const [origin, port, start] of [
    [a, b, epoch],
    [b, a, epoch + duration],
  ]) {
    const depart = start + span[0],
      due = start + duration
    const ticket = { origin, port, id: serial, code, depart, due }
    const u = { scene: { sector: { id: -1 } }, entities: [] }
    for (const time of [depart - 1, depart, due - 1, due, due + span[0] + span[1] + 1]) {
      const ferry = ferryShip(u, line, time)
      const x = parcelFix(ferry, ticket, time)
      assert(x)
      if (time < depart || time >= due) {
        assert.equal(x.stage, time < depart ? 'waiting' : 'delivered')
        assert.equal(portAt(x.id, x.way), time < depart ? origin : port)
        assert.equal(x.near, 0)
      } else {
        assert.equal(x.point, ferry.point)
        assert.equal(x.schedule.from, origin)
        assert.equal(x.schedule.to, port)
      }
      if (time === depart) {
        // Wrong departure, route and date are never matched by code alone.
        assert.equal(parcelFix(ferry, { ...ticket, depart: depart + 1, due: due + 1 }, time), null)
        assert.equal(parcelFix(ferry, { ...ticket, origin: port, port: origin }, time), null)
        assert.equal(parcelFix(ferry, { ...ticket, due: due + 1 }, time), null)
      }
    }
  }
  for (let j = 0; j < duration * 2;) {
    const t = epoch + j
    const state = phase(line, t)
    assert.equal(state.at, 0)
    const m = state.span[state.stage]
    for (const k of new Set([0, Math.floor(m / 3), Math.floor(m / 2), m - 1])) {
      const p = publicFix(line, t + k)
      const s = { scene: { sector: { id: -1 } }, entities: [] }
      const r = ferryShip(s, line, t + k)
      const at = n * 32
      const xyz = [0, 1, 2].map((i) => observed.readDoubleLE(at + 8 + i * 8))
      const difference = Math.hypot(...xyz.map((v, i) => v - p.point[i]))
      peak = Math.max(peak, difference)
      const round = (v) => Math.sign(v) * Math.round(Math.abs(v) / 100)
      if (xyz.some((v, i) => round(v) !== round(p.point[i])) && bins++ < 3)
        console.log('cell', code, state.stage, t + k, xyz, p.point, difference)
      if (difference > 0.0002 && bad++ < 3)
        console.log('error', code, t + k, state.stage, xyz, p.point, difference)
      assert.equal(p.id, observed.readUInt32LE(at))
      assert.equal(p.way, observed.readInt32LE(at + 4))
      assert.equal(p.id, r.id)
      assert.equal(r.entity, null)
      assert.equal(r.flow, p.way < 0)
      if (!r.flow) assert.equal(r.way, p.way)
      for (let j = 0; j < 3; j++)
        assert.ok(Math.abs(p.point[j] - r.point.base[j] - r.point.offset[j]) < 0.00003)
      assert(r.left >= 0 && r.km > 0)
      if (k === 0) {
        const prev = ferryShip(s, line, t - 1)
        assert.equal(interpolated(r, prev, 0.5), r)
      }
      if (r.flow && k > 0) {
        const prev = ferryShip(s, line, t + k - 1)
        const drawing = interpolated(r, prev, 0.5)
        assert(drawing.progress >= prev.progress - 1e-10 && drawing.progress <= r.progress + 1e-10)
        const half = publicFix(line, t + k - 0.5)
        for (let j = 0; j < 3; j++)
          assert.ok(
            Math.abs(half.point[j] - drawing.point.base[j] - drawing.point.offset[j]) < 0.00015,
          )
      }
      if (p.way < 0) transfer++
      else local++
      buf.writeUInt32LE(p.id, 0)
      p.point.forEach((v, i) =>
        buf.writeInt32LE(Math.sign(v) * Math.round(Math.abs(v) / 100), 4 + i * 4),
      )
      hash.update(buf)
      n++
    }
    j += m
  }
}
inspectLines(inspect)
const got = hash.digest('hex')
console.log({ n, serial, local, transfer, peak, bins, bad, got })
assert.equal(observed.length, n * 32)
assert.equal(bad, 0)
assert.equal(got, want)
assert.equal(serial, 16934)
assert.equal(transfer, 179824)
assert.equal(local, 495120)
console.log('PASS both sides of every line, public signatures in 100 km cells')
