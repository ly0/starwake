import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { stars, gateDest } from '../web/galaxy.js'
import { finalApproach, landingFrame, approachTime } from '../web/approachplan.js'
import { approachVector } from '../web/lightyear.js'

const catalog = { sectors: [{ portClass: 0 }] }
const digest = createHash('sha256')
const buffer = Buffer.alloc(8192)
const round = (n) => Math.sign(n) * Math.round(Math.abs(n) * 1000)
let size = 0,
  gates = 0,
  ports = 0,
  n = 0,
  other = 0
let worst = 0
for (const a of stars) {
  for (let to = 0; to < a.ways.length; to++) {
    const gate = gateDest(a, to) != null
    if (gate) gates++
    else if (a.ways[to][5]) ports++
    else {
      other++
      assert.equal(finalApproach(a.id, to, 'North', catalog), null)
      continue
    }
    for (const pilot of ['North', '方舟', 'Gate-2']) {
      const plan = finalApproach(a.id, to, pilot, catalog)
      assert.equal(plan.gate, gate)
      assert.equal(plan.limit, gate ? 2.5 : 1)
      const { x, y } = plan.hub
      if (gate) {
        const origin = plan.point(7.8)
        const [dx, dy] = approachVector(pilot, 7.8 + plan.rim)
        assert(Math.abs(origin.x - x - dx) < 1e-10 && Math.abs(origin.y - y + dy) < 1e-10)
      }
      for (let km = plan.min; km <= plan.max; km++) {
        const q = plan.point(km)
        const distance = Math.hypot(q.x - x, q.y - y) - plan.rim
        if (Math.abs(distance - km) > 1e-10 || Math.abs(q.x) > 192 || Math.abs(q.y) > 192)
          throw Error('predicted outside arrival lane')
        worst = Math.max(worst, Math.abs(distance - km))
        if (size === buffer.length) {
          digest.update(buffer)
          size = 0
        }
        buffer.writeInt32LE(round(q.x), size)
        buffer.writeInt32LE(round(q.y), size + 4)
        n++
        size += 8
      }
    }
  }
}
digest.update(buffer.subarray(0, size))
const predicted = digest.digest('hex')
const verification = execFileSync(
  'go',
  ['test', '-count=1', '-run', '^TestLandingVolumes$', '-v', './internal/sim'],
  { encoding: 'utf8' },
)
const [, answer, hash] = verification.match(/Landing points (\d+) ([a-f\d]{64})/)
assert.equal(+answer, n)
assert.equal(hash, predicted, 'server lane and UI prediction at metre precision')
assert.equal(gates, 11088)
assert.equal(ports, 15206)
for (const way of [0, 18, 34, 35]) {
  const plan = finalApproach(0, way, 'North', catalog)
  for (const w of [300, 350, 420, 440, 460, 560]) {
    for (const h of [157, 185, 225, 236]) {
      for (let km = plan.min; km <= 100; km++) {
        const { left, seconds } = approachTime(plan, km, 1800)
        assert.equal(left, Math.max(0, km - plan.limit))
        assert(seconds * 1.8 >= left - 1e-8 && (seconds - 0.2) * 1.8 < left)
        const { x, edge, end, k, reach } = landingFrame(plan, km, w, h)
        assert(
          x > 22 &&
            end < w - 21 &&
            Math.abs(edge - x - plan.rim * k) < 1e-9 &&
            Math.abs(end - edge - km * k) < 1e-9 &&
            Math.abs(reach - edge - plan.limit * k) < 1e-9,
        )
      }
    }
  }
}
console.log('PASS all landing radii and ship lanes', { ports, gates, other, n, predicted, worst })
