// Compare the server and chart in kilometres. Sweep the two local
// regions as well as the middle of the same segment. No live game needed.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { pilotTrack, alongArc, offsetAt, endPoint } from '../web/endpoints.js'
import { stars, gateDest } from '../web/galaxy.js'
import { distance, delta, sum } from '../web/orbitalframe.js'
import { transferAt, aimAt } from '../web/sightline.js'
import { makeTrack } from '../web/flyby.js'
import { installation } from '../web/installation.js'
import { manifest, distanceDuring, KM_AU } from '../web/astrometry.js'
import { ownShip } from '../web/chartships.js'
const tmp = mkdtempSync(join(tmpdir(), 'sw-approach-'))
const file = join(tmp, 'pairs.dat')
const preceding = process.env.SW_PREVIOUS_GRID
let data
try {
  const stdout = execFileSync(
    'go',
    ['test', '-count=1', '-v', '-run', '^TestPilotArc$', './internal/sim'],
    {
      cwd: preceding || process.cwd(),
      encoding: 'utf8',
      env: { ...process.env, STARWAKE_PILOT_CHECK: file },
    },
  )
  console.log(stdout.split('\n').find((l) => l.includes('PILOT-ARC')))
  data = readFileSync(file)
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
const catalog = { sectors: [{ portClass: 0 }] }
const record = 8 + 13 * 24
let worst = 0,
  n = 0,
  errors = 0,
  handover = 0,
  views = 0,
  edge = 0
const cases = Array(7).fill(0)
for (let offset = 0; offset < data.byteLength; offset += record, n++) {
  const id = data.readUInt32LE(offset),
    from = data[offset + 4],
    to = data[offset + 5],
    mode = data[offset + 6]
  cases[mode]++
  const actor = 'ship-' + n
  const me = {
    id: actor,
    x: (((n * 7) % 41) - 20) * 0.5,
    y: (((n * 13) % 61) - 30) * 0.5,
    z: (((n * 5) % 13) - 6) * 0.5,
  }
  const self = { id: actor, action: 'cross', target: 'way-' + to, class: 0, phase: 0 }
  if (mode === 6) self.fix = { id, orbit: to, x: 3.75, y: -4.22, z: 7.37 }
  else if (mode) Object.assign(self, { orbitKm: 7, lane: mode - 1 })
  const s = {
    id: actor,
    me,
    self,
    catalog,
    features: preceding ? {} : { gateCenter: true },
    scene: { sector: { id, orbit: from } },
    entities: [],
  }
  const track = pilotTrack(s, from, to)
  const { km } = track,
    values = [0, 0.2, 13, 50, 164, 707, km * 0.5, km - 707, km - 164, km - 50, km - 13, km - 0.2, km]
  for (let j = 0; j < values.length; j++) {
    const fix = alongArc(track, values[j] / km)
    const got = sum(fix.base, fix.offset),
      at = offset + 8 + j * 24
    const expected = [data.readDoubleLE(at), data.readDoubleLE(at + 8), data.readDoubleLE(at + 16)]
    const err = distance(delta(got, expected))
    if (err > 0.0001 && errors++ < 8)
      console.log('deviation', n, id, from, to, mode, j, err, got, expected)
    worst = Math.max(worst, err)
    if (j === 0 || j === values.length - 1) edge = Math.max(edge, err)
  }
  if (n % 37 !== 0) continue
  const a = stars[id],
    first = installation(a, from, catalog),
    last = installation(a, to, catalog)
  s.entities = [first, me]
  const pt = endPoint(id, from, to, actor, catalog, self)
  const start = offsetAt(me, first),
    finish = offsetAt(pt, last)
  const v = aimAt(id, from, to)
  const lens = makeTrack(s, id, from, to, v, v)
  for (const phase of [0, 0.01, 0.03, 0.5, 0.961, 0.99, 1]) {
    s.self.phase = phase
    const r = manifest(s)
    const q = transferAt(id, from, to, 0, phase, track)
    const hot = ownShip(s, to)
    assert.deepEqual(hot.point, q.place)
    const deltaToGate = distance(delta(sum(hot.point.base, hot.point.offset), track.end))
    assert(Math.abs(distanceDuring(r, to) * KM_AU - deltaToGate) < 0.0001)
    assert.deepEqual(q.observer, [q.heliocentric[0], q.heliocentric[2], q.heliocentric[1]])
    const pose = lens.frame(q, phase)
    if (phase === 0 || phase === 1) {
      const loc = phase === 0 ? start : finish
      assert(distance(delta(hot.point.offset, loc)) < 1e-8)
      if (pose.site) assert(distance(delta(pose.site.delta, pose.shift)) < 1e-9)
      handover++
    }
    views++
  }
}
console.log({ n, samples: n * 13, worst, edge, cases, handover, views, errors })
// Two hub legs per address, six arrivals at each other port or gate,
// then both directions of every same-planet inter-gate route.
const total = stars.reduce((sum, s) => {
  const gates = s.gates
  const ports = s.ways.filter((w) => w[5]).length
  const short = gates.reduce(
    (k, i) => k + gates.filter((j) => i !== j && s.ways[i][2] && s.ways[i][2] === s.ways[j][2]).length,
    0,
  )
  return sum + 2 * (s.ways.length - 1) + 6 * (ports + gates.length - 1) + short
}, 0)
assert.equal(
  total,
  stars.some((s) => s.feederSurvey) ? 359722 : stars.some((s) => s.companion) ? 359302 : 355718,
)
assert.equal(n, total)
assert.equal(errors, 0)
assert(worst < 0.0001)
console.log(
  'PASS live offsets at both ends, tangent steering, projected scene, ship chart and contact distance',
)
