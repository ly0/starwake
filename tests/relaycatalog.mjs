import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { stars, warpSpeed, midRoute, portList } from '../web/galaxy.js'
import { KM_AU, leg } from '../web/astrometry.js'
import { relayKey, relayWindow, relayPay, nearbyJobs, jobsAt, relayMarker } from '../web/blindleg.js'
const reference = execFileSync('go', ['test', '-run', '^TestRelayAtlas$', '-count=1', '-v', './internal/sim'], {
  encoding: 'utf8',
})
const server = reference.match(/Relay samples SHA256 ([0-9a-f]{64})/)?.[1]
assert(server, 'missing server relay samples')
const digest = createHash('sha256')
const recordBytes = Buffer.alloc(28)
const speeds = [...new Set(warpSpeed.slice(8))].sort((x, y) => x - y)
assert.deepEqual(speeds, [1.5, 2.5, 3, 3.5, 4, 4.5, 5])
let historicSites = 0,
  fleetSites = 0,
  fleetShared = 0,
  legacyMin = Infinity
const all = new Set(),
  ports = new Set(),
  offerStars = new Set()
let sites = 0,
  min = Infinity,
  maxHops = 0,
  remote = 0
for (const a of stars) {
  const id = a.id
  const rows = jobsAt(id)
  for (const port of portList(id)) {
    for (const gate of a.gates) {
      const length = (x) => x.reduce((t, i) => t + (a.ways[port][i] - a.ways[gate][i]) ** 2, 0)
      const distance = Math.sqrt(length([0, 1, 6])) / KM_AU
      const key = relayKey(id, port, gate)
      const record = rows.find((q) => q.key === key)
      assert.equal(!!record, distance >= 30 && distance <= 42)
      if (!record) continue
      assert(Math.abs(record.au - distance) < 1e-9)
      assert.equal(key >> 12, id)
      assert.equal((key >> 6) & 63, port)
      assert.equal(key & 63, gate)
      assert(!all.has(key))
      offerStars.add(id)
      all.add(key)
      ports.add(id * 64 + port)
      const { start, end, gap } = relayWindow(distance)
      assert(Math.abs(start + end - distance) < 1e-8)
      assert(end - start >= 5.99999 && Math.abs(distance - gap - 24) < 1e-8)
      for (const [h, speed] of warpSpeed.entries()) {
        const frames = 15 + Math.ceil(5 * (1.8 + distance / speed))
        for (const step of [Math.floor(frames / 2), Math.ceil(frames / 2)]) {
          // Server flightMark reserves reversed pairs for surveyed gates
          // and index 63 for the current central port after relocation.
          const low = Math.min(port, gate),
            high = Math.max(port, gate)
          const moved = a.feederSurvey?.includes(gate)
          const prefix = moved ? high * 64 + low : (low === 0 && a.formerHub ? 63 : low) * 64 + high
          const base = prefix * 8192
          // Classes 8+ use a separate page with three speed bits. An
          // exact halfway mark has no speed bits on either generation.
          const half = step * 2 === frames
          const newer = h >= 8 && !half
          const code = newer ? speeds.indexOf(speed) : h
          const orbit = 2 ** 25 + base + (newer ? 2 ** 26 : 0) +
            (half ? 0 : code * 1024 + (port < gate ? step : frames - step))
          for (const [i, v] of [id, port, gate, h, step, frames, orbit].entries())
            recordBytes.writeUInt32LE(v, i * 4)
          digest.update(recordBytes)
          const node = midRoute(a, orbit)
          assert(node && node.a === Math.min(port, gate) && node.b === Math.max(port, gate))
          assert(!node.oldA && !node.oldB)
          assert(relayMarker({ id, orbit }, record))
          const p = leg(id, orbit, port).au,
            g = leg(id, orbit, gate).au
          assert(Math.abs(p + g - distance) < 1e-7)
          const margin = Math.min(p - start, end - p, g - start, end - g)
          min = Math.min(min, margin)
          if (h < 8) {
            legacyMin = Math.min(legacyMin, margin)
            historicSites++
          } else if (half) fleetShared++
          else fleetSites++
          sites++
        }
      }
    }
  }
  const list = nearbyJobs(id, 0, [])
  assert(list.jobs.length > 0)
  if (rows.length > 0) assert.equal(list.hops, 0)
  else remote++
  maxHops = Math.max(maxHops, list.hops)
  if (rows.some((r) => r.port === 0)) assert.equal(list.jobs[0].port, 0)
}
assert.equal(nearbyJobs(0, 0, []).jobs[0].key, 35)
assert.equal(nearbyJobs(0, 0, [35]).jobs[0].gate, 38)
assert.equal(nearbyJobs(0, 0, [...all]).jobs.length, 0)
assert.equal(relayPay(leg(0, 0, 35).au), 1680)
assert.equal(digest.digest('hex'), server, 'ordered server and client relay addresses')
assert.deepEqual([all.size, ports.size, offerStars.size, historicSites], [4628, 3464, 1855, 74048])
assert.equal(sites, 2 * warpSpeed.length * all.size)
assert.equal(fleetSites + fleetShared, sites - historicSites)
assert(fleetSites > 0 && fleetShared > 0)
assert(legacyMin > 2.23238 && legacyMin < 2.23239)
assert(min > 2.23238 && min < 2.23239, 'fleet relay clearance')
console.log('PASS relay catalog', {
  orders: all.size,
  ports: ports.size,
  systems: offerStars.size,
  sites,
  fleetSites,
  fleetShared,
  server,
  min,
  maxHops,
  remote,
})
