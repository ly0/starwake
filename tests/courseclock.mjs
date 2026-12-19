// Cross-check the decoded chart, anonymous hull previews, the mounted-drive
// clock, the velocity timeline and the distance slider against server samples.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { arrivalPlan, arrivalRange, leg } from '../web/astrometry.js'
import {
  KM_AU,
  referenceCruise,
  profile,
  timeAt,
  crossingCurve,
  flightEnvelope,
} from '../web/foldspeed.js'
import { stars, wayAt, warpSpeed } from '../web/galaxy.js'
import { onChord } from '../web/midcourse.js'
import { afterWarp, velocityPlot, velocityStrip } from '../web/warpgraph.js'

for (const [gap, text] of [
  [610, '圈内可直接入港'],
  [1000, '圈内可直接入港'],
  [1001, '退出后接近约 1 m'],
  [2508, '退出后接近约 1.51 km'],
]) {
  const inbound = { kind: 'citadel', dock: true, gap }
  assert.equal(afterWarp(inbound), text)
  assert.equal(arrivalPlan({ inbound }), gap <= 1000 ? '停靠圈内 · 自动入港' : '自动停靠')
  inbound.dock = false
  assert.equal(afterWarp(inbound), '退出后留在站外')
  assert.equal(arrivalPlan({ inbound }), '仅折航 · 留在站外')
}
const boundary = { kind: 'citadel', dock: true, gap: 1000, edgeOutside: true }
assert.equal(afterWarp(boundary), '距停靠圈不足 1 m')
assert.equal(arrivalPlan({ inbound: boundary }), '自动停靠')
assert.equal(arrivalRange({ inbound: boundary }), '略超 1 km')
assert.equal(afterWarp({ ...boundary, dock: false }), '退出后留在站外')
const catalog = JSON.parse(readFileSync(new URL('../internal/sim/catalog.json', import.meta.url)))
assert.deepEqual(referenceCruise, [...catalog.hulls.map((h) => h.speed), 150])
assert.equal(referenceCruise.length, warpSpeed.length)
const metres = KM_AU * 1000
assert.equal(crossingCurve(149999 / metres, 4, 350), undefined)
assert.ok(crossingCurve(150000 / metres, 4, 350))
assert.ok(flightEnvelope(110000, 4, 350))
for (const n of [0, -1, Infinity, NaN]) {
  assert.equal(flightEnvelope(n, 4, 120), undefined)
  assert.equal(flightEnvelope(900000, n, 120), undefined)
  assert.equal(flightEnvelope(900000, 4, n), undefined)
}
assert.equal(velocityPlot({}), null)
assert.equal(velocityStrip(null), '')
const near = (a, b, tolerance = 1e-10) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b} ± ${tolerance}`)
let count = 0,
  coasting = 0
for (const [hull, cruise] of referenceCruise.entries()) {
  const rate = warpSpeed[hull]
  for (const au of [150000 / metres, 0.00001, 0.003, 0.32, 3, 4.1, 40, 206]) {
    const f = crossingCurve(au, rate, cruise)
    const { ticks, entry, exit, rise, coast, fall, peak } = f
    const seconds = ticks / 5
    assert.ok(ticks > 1 && seconds >= rise + coast + fall && seconds - (rise + coast + fall) < 0.200001)
    assert.ok(peak <= rate * metres && peak > entry)
    const integrate = (peak - entry) / rate + peak * coast + (peak - exit) / Math.min(2, rate / 3)
    near(integrate / (au * metres), 1)
    if (coast > 1e-8) coasting++
    const sample = (t) => profile(au, seconds, rate, t, f)
    near(sample(0).speed * metres, 0.75 * cruise, 1e-8)
    near(sample(1).speed * metres, Math.min(100, cruise / 2), 1e-8)
    const g = velocityPlot(f)
    assert.equal(g.stage, 'rise')
    near(velocityPlot(f, 1).y, 29)
    assert.equal(velocityPlot(f, 1).stage, 'fall')
    near(velocityPlot(f, g.up).y, 5)
    near(velocityPlot(f, g.down).y, 5)
    if (coast > 1e-8) assert.equal(velocityPlot(f, (g.up + g.down) / 2).stage, 'coast')
    const logSpeed = (v) => 29 - (24 * Math.log(v / exit)) / Math.log(peak / exit)
    let last = -1
    for (let j = 0; j <= 32; j++) {
      const t = j / 32
      const s = sample(t)
      near(velocityPlot(f, t).y, logSpeed(s.speed * metres), 1e-7)
      assert.ok(s.fraction > last && s.fraction >= 0 && s.fraction <= 1)
      near((s.at + s.left) / au, 1)
      last = s.fraction
      const u = timeAt(au, seconds, rate, t, f) / seconds
      near(sample(u).fraction, t, 1e-11)
    }
    count++
  }
}
assert.ok(coasting > 0 && coasting < count)
const tmp = mkdtempSync(join(tmpdir(), 'distance-samples-'))
let rows = 0,
  maxDelta = 0
try {
  const data = join(tmp, 'catalogue.jsonl')
  execFileSync('go', ['test', '-count=1', '-run', '^TestDistanceClock$', './internal/sim'], {
    env: { ...process.env, SW_DISTANCE_SAMPLES: data },
    encoding: 'utf8',
  })
  for (const line of readFileSync(data, 'utf8').trim().split('\n')) {
    const [id, a, b, hull, key, x, y, z, tick, u, ticks, speed, rate, cruise] = JSON.parse(line)
    assert.ok(Number.isSafeInteger(key * stars.length + id) && onChord(key))
    const point = wayAt(stars[id], key)
    const delta = Math.hypot(x - point[0], y - point[1], z - point[6])
    assert.ok(delta <= 0.00001, `${id} / ${key} offset ${delta} km`)
    maxDelta = Math.max(maxDelta, delta)
    const v = leg(id, a, b, hull, undefined, rows % 2 ? { warp: rate, cruise } : undefined)
    assert.equal(v.inbound.ticks, ticks)
    const s = profile(v.au, v.time - 2.6, v.rate, tick / ticks, v.inbound)
    near(s.fraction, u, 1e-10)
    near((s.speed * metres) / speed, 1, 1e-10)
    rows++
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
assert.equal(rows, stars.length * 4)
console.log(
  'PASS',
  referenceCruise.length,
  'hulls,',
  count,
  'curves,',
  rows,
  'server samples, maximum anchor offset',
  maxDelta,
  'km',
)
