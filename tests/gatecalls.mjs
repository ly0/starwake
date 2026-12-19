import { strict as assert } from 'node:assert'
import { stars, gateWay, gateKey, portList } from '../web/galaxy.js'
import { scheduledLeg } from '../web/astrometry.js'
import { phase } from '../web/timetable.js'
import { watchAxis, linkHere, crossings, nextGateCall } from '../web/gateevents.js'

// A deterministic scheduling oracle for locating a real public service in a
// short browser test. The browser independently receives the server timetable.
export function intersystemLines() {
  let serial = 0
  const services = []
  for (const star of stars) {
    const a = star.id
    for (const b of star.links) {
      if (a >= b) continue
      serial++
      const outward = (i) => Math.round(5 * scheduledLeg(i, 0, gateWay(i, i === a ? b : a), 2).time) - 13
      const span = [40, 30, outward(a), 26, 36, outward(b), 30]
      const duration = span.reduce((x, y) => x + y, 0)
      const epoch = (serial * 257 + a * 47 + b * 113) % (2 * duration)
      const code = 'T' + serial.toString(16).toUpperCase().padStart(4, '0')
      services.push({ a, b, epoch, duration, code, span })
    }
    // New companion berths were appended in a separate pass to preserve
    // every established packet ID. Match only the original feeder block.
    serial += portList(a).filter((i) => i > 0 && i < star.gates[0]).length
  }
  return services
}
if (process.argv[1]?.endsWith('/gatecalls.mjs')) {
  const now = 8983979964
  let n = 0
  for (const l of intersystemLines()) {
    const { a, b, span, epoch, duration } = l
    const src = epoch + span[0] + span[1] + span[2] + span[3]
    const dst = epoch + duration + span[0] + span[1] + span[5] + span[3]
    for (const t of [src - 1, src, dst - 1, dst, now]) {
      const A = nextGateCall(l, a, t),
        B = nextGateCall(l, b, t)
      const q = phase(l, t + A.left)
      assert(A.left > 0 && A.left <= 2 * duration)
      assert.equal(q.at, 0)
      assert.equal(q.stage, 4)
      assert.equal(phase(l, t + A.left - 1).stage, 3)
      assert.equal(A.arriving, q.to === a)
      assert.equal(B.arriving, !A.arriving)
      assert.equal(A.left, B.left)
    }
    for (const [id, remote] of [
      [a, b],
      [b, a],
    ]) {
      const g = { id: gateKey(id, remote), variant: remote + 1, kind: 'gate', x: -7.8, y: 10.4 }
      const orbit = gateWay(id, remote)
      const prev = {
        sector: { id, orbit },
        entities: [g, { id: 'u', kind: 'player', name: '天岚' }],
        lines: [l],
        frame: 233,
        sampled: now * 200,
      }
      const confirmed = { at: (now + 2) * 200, km: 2.5, ship: 'u', x: -6.3, y: 8.4, frame: 235 }
      const next = {
        ...prev,
        frame: 238,
        sampled: (now + 5) * 200,
        entities: [g],
        pulses: [
          confirmed,
          confirmed,
          { ...confirmed, ship: 'own' },
          { ...confirmed, frame: 233 },
          { ...confirmed, frame: 239 },
          { ...confirmed, arriving: true },
          { ...confirmed, x: -1 },
          {
            ...confirmed,
            ship: 'pc' + l.code,
            km: 12,
            x: -0.6,
            y: 0.8,
            arriving: true,
            packet: true,
          },
        ],
      }
      const site = linkHere(next)
      assert.equal(site.line, l)
      for (const packet of [false, true]) {
        const q = watchAxis(site, packet)
        assert(Math.abs(Math.hypot(q.x, q.y, q.z) - 1) < 1e-8)
        assert(Number.isFinite(q.yaw))
      }
      const events = crossings(prev, next, 'own', 210)
      assert.equal(events.length, 2)
      assert.equal(events[0].label, '天岚')
      assert.equal(events[1].label, '远帆 · ' + l.code)
      assert.equal(events[0].at, 209.4)
      assert.equal(events[1].sampled, (now + 2) * 200)
      assert.deepEqual(crossings(null, next, 'own', 210), [])
      assert.deepEqual(crossings(next, next, 'own', 210), [])
      assert.deepEqual(crossings({ ...prev, frame: 210 }, next, 'own', 210), [])
      assert.deepEqual(crossings({ ...prev, sector: { id, orbit: 0 } }, next, 'own', 210), [])
      n++
    }
  }
  assert.equal(n, 11088)
  console.log(
    'PASS',
    n,
    'gate endpoints, both timetable directions, range filters and duplicate suppression',
  )
}
