import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import * as T from 'three'
import { profile } from '../web/foldspeed.js'
import { KM_AU, leg, scheduledLeg } from '../web/astrometry.js'
import { stars, gateWay, portList, surveyChart, gateDest, companionGate } from '../web/galaxy.js'
import { transferAt, transferVisibility } from '../web/sightline.js'
import { pairSearch, pairedOrbit, pairObserver } from '../web/twinorbit.js'
import { orbitalPass } from '../web/orbitpass.js'
import { waypoint, delta, dot, distance, scale, sum } from '../web/orbitalframe.js'

const archive = stars.map((s) => surveyChart(s.id, true).ways.slice(0, s.gates[0] + s.gates.length))
assert.equal(
  createHash('sha256').update(JSON.stringify(archive)).digest('hex'),
  'd9ddfca3e87a8483ea17f2d5ec12eebecaf302f0354eae742f0b40505685b403',
)
assert.equal(pairSearch('双门', 0, 5000).length, 1651)
assert.equal(pairSearch('双门')[0].id, 160)
assert.equal(pairSearch('风筝座 双门')[0].way, 20)
assert.equal(pairSearch('松针洲 同星换门')[0].origin, 19)
assert.equal(pairSearch('双门 孤灯之冠')[0].km.toFixed(0), '16511')
assert.equal(pairSearch('曙光星系 双门').length, 0)
assert.equal(pairSearch('新星'), null)
let table
const folder = mkdtempSync(join(tmpdir(), 'chord-'))
try {
  const fileName = join(folder, 'reference')
  execFileSync('go', ['test', '-count=1', '-run', '^TestInterchangeProfiles$', './internal/sim'], {
    env: { ...process.env, SW_CHORD_OUTPUT: fileName },
  })
  table = readFileSync(fileName)
} finally {
  rmSync(folder, { recursive: true, force: true })
}
const rows = [
  [0, 0],
  [0, 0],
  [0, 0],
]
let read = 0,
  closest = Infinity,
  span = 0,
  changed = 0,
  pairs = 0,
  sights = 0,
  worst = 0,
  mismatch = 0
const pass = orbitalPass(),
  camera = new T.PerspectiveCamera(55, 1.6, 0.01, 480),
  pivot = new T.Vector3()
const xyz = (x, y, z) => [x, z, y]
for (const s of stars) {
  const id = s.id
  changed += Object.keys(s.originGates || {}).length
  const ports = portList(id)
  for (const i of s.gates) {
    const dest = stars[gateDest(s, i)]
    assert.equal(gateDest(dest, gateWay(dest.id, id)), id)
    assert.notEqual(archive[id][i][5], 1)
    const host = s.ways[i][2]
    const tier = s.group === dest.group ? 0 : s.region === dest.region ? 1 : 2
    rows[tier][+!!host]++
    const a = waypoint(s.ways[i])
    for (const j of ports) {
      assert.ok(!host || host !== s.ways[j][2])
      const au = distance(delta(a, waypoint(s.ways[j]))) / KM_AU
      assert.ok(au > 1.26)
      closest = Math.min(closest, au)
      span++
    }
    const p = pairedOrbit(s, i)
    for (const j of s.gates) if (j !== i && j !== p?.to) assert.ok(leg(id, i, j).au >= 0.5)
    if (!p) continue
    pairs++
    assert.equal(companionGate(s, p.to), i)
    const b = waypoint(s.ways[p.to])
    const v = delta(b, a)
    for (const body of s.bodies) {
      const u = Math.min(1, Math.max(0, dot(delta(body, a), v) / dot(v, v)))
      const near = distance(delta(sum(a, scale(v, u)), body))
      assert.ok(near > body[3], id + ' / ' + i + ' ray intersects body')
    }
    const view = pairObserver(p),
      proj = [a, b, p.center].map(view.project)
    assert.ok(Math.abs(Math.hypot(proj[0][0] - proj[1][0], proj[0][1] - proj[1][1]) - p.km) < 0.00001)
    assert.ok(Math.abs(proj[0][2] - proj[2][2]) < 0.00001)
    assert.ok(Math.abs(p.km - leg(id, i, p.to).au * KM_AU) < 0.00001)
    assert.ok(p.clearance >= 0.2 * p.radius)
    for (let step = 0; step <= 16; step++) {
      const trip = transferAt(id, i, p.to, step % 8, step / 16)
      const pos = xyz(
        table.readDoubleLE(read),
        table.readDoubleLE(read + 8),
        table.readDoubleLE(read + 16),
      )
      const timetable=scheduledLeg(id,i,p.to,0)
      const progress=profile(timetable.au,timetable.time-2.6,timetable.rate,step/16).fraction
      const scheduled=trip.left.map((x,k)=>x*(1-progress)+trip.right[k]*progress)
      assert.ok(distance(delta(pos,scheduled))<=.00002,'published timetable')
      assert.ok(Math.abs(table.readDoubleLE(read+24)-trip.fraction)<1e-9,'player acceleration')
      const ship=xyz(table.readDoubleLE(read+32),table.readDoubleLE(read+40),table.readDoubleLE(read+48))
      read+=56
      const error = distance(delta(ship, trip.observer))
      worst = Math.max(error, worst)
      assert.ok(error <= 0.00002)
      assert.equal(transferVisibility(id, trip.observer), 1)
      if (step < 4 || step > 12) continue
      const yaw = id * 0.091,
        pitch = 1.5 * Math.sin((i + id) * 0.73)
      const n = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]
      const f = { trip }
      assert.ok(pass(camera, pivot, 0.42, f, { yaw, pitch, n }, s.bodies[host - 1], 0))
      assert.ok(Math.abs(f.local.determinant() - 1) < 1e-12)
      assert.ok(
        new T.Vector3()
          .fromArray(trip.n)
          .applyMatrix3(f.local)
          .distanceTo(new T.Vector3().fromArray(n)) < 1e-12,
      )
      const center = new T.Vector3(...xyz(...p.center)).sub(new T.Vector3(...trip.observer))
      const r = center.length()
      const q = center.clone().applyMatrix3(f.local).applyMatrix3(f.inertial)
      mismatch = Math.max(mismatch, q.distanceTo(center))
      const radial = Math.hypot(trip.travelled - p.foot, p.miss)
      assert.ok(Math.abs(r - radial) < 0.00002)
      sights++
    }
  }
}
assert.deepEqual(rows, [
  [1384, 8210],
  [1366, 4],
  [124, 0],
])
assert.equal(read, table.length)
assert.equal(pairs, 3302)
assert.equal(read,56*pairs*17)
assert.equal(span, 42990)
assert.equal(changed, 8230)
assert.equal(closest.toFixed(6), '1.264328')
assert.ok(mismatch < 1e-8)
console.log('PASS gate sites, historical chart, interchange sky and server fixes', {
  rows,
  changed,
  pairs,
  span,
  closest,
  sights,
  samples: read / 56,
  worstMetres: 1000 * worst,
  mismatch,
})
