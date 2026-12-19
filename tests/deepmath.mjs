// Compare the heliocentric coordinates rebuilt from each private address.
// No server state, live profiles or public waypoint arrays are modified.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import {
  stars,
  wayAt,
  inDeep,
  midRoute,
  orbitalCode,
  portAt,
  gateDest,
  isPort,
} from '../web/galaxy.js'
import { leg, KM_AU, manifest, orbitalAltitude, bearingName } from '../web/astrometry.js'
import { pinDestination } from '../web/mooring.js'
import { travelKind } from '../web/traveldata.js'
import { validArrival } from '../web/destination.js'
import { location } from '../web/lightyear.js'
const tmp = mkdtempSync(join(tmpdir(), 'midcourse-'))
const file = join(tmp, 'mid.jsonl')
let lines = ''
try {
  execFileSync('go', ['test', './internal/sim', '-run', '^TestMidcourseAllSystems$', '-count=1'], {
    env: { ...process.env, SW_MIDPOINT_DATA: file },
  })
  lines = readFileSync(file, 'utf8').trim().split('\n')
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
assert.ok(lines.length > 29800)
let max = 0,
  at,
  off = 0,
  n = 0
const full = stars.map((a) => a.ways.length)
const catalog = { sectors: [{ portClass: 0 }] }
for (const s of lines) {
  const [id, way, from, to, portion, x, y, z, au, ticks, hull] = JSON.parse(s)
  const a = stars[id]
  const ref = midRoute(a, way),
    chart = wayAt(a, way)
  assert.ok(inDeep(way) && ref && chart)
  assert.equal(from, ref.a)
  assert.equal(to, ref.b)
  if (Math.abs(ref.u - portion) > 1e-11) throw Error('trajectory ' + s + ' ' + ref.u)
  const error = Math.hypot(x - chart[0], y - chart[1], z - chart[6])
  if (error > max) {
    max = error
    at = [id, way, from, to]
  }
  const course = leg(id, way, 0, hull)
  off = Math.max(off, Math.abs(au - course.au) * KM_AU)
  assert.equal(Math.round(5 * course.time), ticks + 13)
  assert.equal(orbitalCode(a, way), '深空')
  assert.equal(orbitalAltitude(a, way), null)
  assert.equal(gateDest(a, way), null)
  assert.ok(!isPort(portAt(id, way)))
  assert.equal(travelKind({ from: id, to: portAt(id, way) }), -1)
  assert.match(bearingName({ catalog }, way, id), /深空/)
  assert.equal(a.ways.length, full[id])
  assert.equal(a.ways[way], undefined)
  assert.equal(validArrival(id, { orbit: way }), false)
  const mark = { name: '冷岸', id, orbit: way, x: -3.061234, y: 4.3, z: -1 }
  assert.ok(validArrival(id, pinDestination(mark, 0, 'atlas')))
  const place = location(id, way)
  assert.ok(place.base.every(Number.isFinite))
  const f = manifest({
    id: 'atlas',
    scene: { sector: { id } },
    self: { class: hull, action: 'cross', phase: 0.45, target: 'way-' + way, fix: mark },
    me: { x: 0, y: 0, z: 0 },
    catalog,
  })
  assert.ok(f.path && Number.isFinite(f.remaining) && f.at > 0 && f.left > 0)
  n++
}
console.log({ n, maxOriginMM: max * 1e6, maxLengthMM: off * 1e6, at })
assert.ok(max < 0.00001 && off < 0.00002)
console.log('PASS all system pilots, private addresses, profile and chart precision')
