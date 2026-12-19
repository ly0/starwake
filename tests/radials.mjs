import { referenceHost } from './referencehost.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { stars, gateDest, gateWay, portList } from '../web/galaxy.js'
import { finalApproach } from '../web/approachplan.js'
import { radialFrame } from '../web/radialframe.js'
import { relativeTo, location } from '../web/lightyear.js'
import { laneEndpoint } from '../web/flyby.js'
import { approachOffset } from '../web/arrivalview.js'
import { range3 } from '../web/spatial.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const server = execFileSync(
  'go',
  ['test', '-v', '-count=1', '-run', '^TestRadialVolumes$', './internal/sim'],
  { encoding: 'utf8' },
)
const [, digest, ...serverCounts] = server.match(
  /RADIAL-CHECK ([a-f0-9]{64}) directions=(\d+) points=(\d+) limited=(\d+) rejected=(\d+)/,
)
console.log(server.split('\n').find((s) => s.includes('RADIAL-CHECK')))
const hash = createHash('sha256'),
  buf = Buffer.alloc(12288)
let cursor = 0,
  axes = 0,
  n = 0,
  bad = 0,
  limited = 0,
  worst = 0,
  views = 0,
  high = null,
  low = null
const rounded = (x) => Math.sign(x) * Math.round(Math.abs(x) * 1000)
const main = process.env.SW_RADIAL_SWEEP
for (const star of stars) {
  const id = star.id
  for (const to of [...portList(id), ...star.gates].sort((a, b) => a - b)) {
    const dest = gateDest(star, to),
      gate = dest != null,
      b = star.ways[to]
    const site = location(id, to)
    for (const lane of [1, 2, 3, 4]) {
      for (let from = 0; from < star.ways.length; from++) {
        if (from === to) continue
        axes++
        const plan = finalApproach(id, to, 'Star', catalog, from, lane)
        assert(plan.max === 100)
        assert.equal(plan.min, gate ? 2 : 1)
        if (plan.max < 100) limited++
        const ref =
          lane === 1
            ? relativeTo(site, location(id, from))
            : lane === 2
              ? [0, 0, 1]
              : lane === 3
                ? [0, 0, -1]
                : gate
                  ? relativeTo(site, location(dest, gateWay(dest, id)))
                  : star.bodies[referenceHost(star, b) - 5]
                      .slice(0, 3)
                      .map((p, i) => p - site.base[i])
        const d = Math.hypot(...ref)
        assert(d > 0)
        const err = Math.hypot(plan.dx - ref[0] / d, plan.dy + ref[1] / d, plan.dz - ref[2] / d)
        assert(err < 2e-12)
        if (lane === 1 || lane === 4) {
          if (!low || low.dz > plan.dz) low = plan
          if (!high || high.dz < plan.dz) high = plan
        } else assert.equal(plan.bearing, null)
        for (let km = plan.min; km <= 100; km++) {
          const p = plan.point(km)
          const z = p.z || 0
          const inside = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(z)) <= 192
          if (km > plan.max) {
            assert(!inside)
            bad++
            continue
          }
          if (!inside) throw Error('clamped ' + id + '/' + to + '/' + lane + '/' + km)
          worst = Math.max(worst, Math.abs(range3(p, plan.hub) - km))
          buf.writeInt32LE(rounded(p.x), cursor)
          buf.writeInt32LE(rounded(p.y), cursor + 4)
          buf.writeInt32LE(rounded(z), cursor + 8)
          cursor += 12
          if (cursor === buf.length) {
            hash.update(buf)
            cursor = 0
          }
          n++
        }
        if (main || axes % 223 === 0 || (id === 0 && [0, 34].includes(to))) {
          const km = axes % 2 ? plan.max : plan.min
          const predicted = laneEndpoint(id, to, 'Star', catalog, null, km, from, lane)
          const { dx, dy, dz } = approachOffset(plan, km)
          assert(
            Math.hypot(
              predicted.beacon[0] + dx,
              predicted.beacon[1] + (dz || 0),
              predicted.beacon[2] + dy,
            ) < 1e-10,
          )
          for (const [w, h] of [
            [300, 132],
            [481, 172],
            [546, 222],
          ]) {
            const screen = radialFrame(plan, km, w, h, catalog)
            const { x, y, k, u, v } = screen
            assert(Math.abs(Math.hypot(x - u, y - v) / k - (km+plan.rim)) < 1e-9)
            assert(Math.abs((y - v) / k - (km+plan.rim) * plan.dz) < 1e-9)
            assert(Math.abs((u - x) / k - (km+plan.rim) * plan.run) < 1e-9)
            for (const [i, j] of [...screen.points, [0, 0], [plan.run * (km+plan.rim), -plan.dz * (km+plan.rim)]]) {
              assert(
                x + k * i >= 22 && x + k * i <= w - 22 && y + k * j >= 33 && y + k * j <= h - 33,
              )
            }
            views++
          }
        }
        if (lane !== 1) break
      }
    }
  }
}
hash.update(buf.subarray(0, cursor))
const got = hash.digest('hex')
console.log({ got, n, axes, limited, bad, views, worst })
assert.equal(got, digest)
// Every direction has room for the complete 100 km selectable chord.
// Compare every landing with the Go solver at metre precision.
assert.deepEqual([axes, n, limited, bad], serverCounts.map(Number))
assert.deepEqual([axes, n, limited, bad], [799959, 79657428, 0, 0])
assert(worst < 1e-10)
for (const p of [high, low])
  console.log('extreme', p.id, p.from, p.to, p.lane, (p.pitch * 180) / Math.PI)
for (const k of [-1, 1, 5, 55, 2.5])
  assert.equal(finalApproach(0, 34, 'Star', catalog, 34, k), null)
console.log(
  'PASS radial points, opposite gates, parent bodies, signed height, true scale and limits',
)
