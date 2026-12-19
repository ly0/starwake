import { stationDesignCount as yardCount } from '../web/harbours.js'
// Projection, clipping and private surface loading, without WebGL.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { burnTrace, drawBurn } from '../web/thrustline.js'
import { flightSite, helmWatch } from '../web/helmwatch.js'
import { fairway } from '../web/motioncast.js'
const pass = (p) => p
const center = { x: 500, y: 400 }
const through = (course, opts = {}) =>
  burnTrace(
    { course: [center, ...course], cutUntil: opts.until },
    pass,
    opts.from ?? center,
    opts.w ?? 1300,
    opts.h ?? 890,
    opts.right ?? 1050,
    opts.panel,
    opts.flat ?? false,
  )
const path = Array.from({ length: 30 }, (_, i) => ({ x: center.x + (i + 1) * 14, y: center.y }))
const run = through(path, { until: 14 })
assert.equal(run.legs[0][0], center.x + 890 * 0.086)
assert.deepEqual(
  run.marks.map((q) => q.tick),
  [14, 10, 15, 20, 25],
)
assert.equal(run.marks.filter((q) => q.release).length, 1)
assert.deepEqual(run.final, { x: 920, y: 400, theta: 0, clipped: false })
const near = through(path, { until: 19 })
assert(near.marks.every((m) => m.tick !== 30))
const panel = { left: 784, right: 878, top: 380, bottom: 465 }
const got = through(path, { panel })
assert.equal(got.final.x, panel.left - 16)
assert(got.final.clipped && got.marks.every((m) => m.x < got.final.x - 11))
assert.equal(through(path, { panel: { ...panel, left: 410 } }), undefined)
assert.equal(through(path, { from: { ...center, back: true } }), undefined)
assert.equal(through([{ x: 501, y: 400 }]), undefined)
assert.equal(through([{ x: NaN, y: 400 }]), undefined)
assert.equal(through([{ x: 1000, y: 800, depth: 2 }]), undefined)
assert.equal(through([{ x: 1800, y: 800, depth: 2 }]).final.x, 900)
const behind = through([{ x: -450, y: -400, depth: -1 }])
assert(behind.final.clipped && behind.final.x === 1037)
const portrait = through([{ x: -250, y: 320 }], { w: 390, h: 844, from: { x: 186, y: 320 }, right: 375 })
assert(portrait.final.clipped && portrait.final.x === 14)
const back = through(
  [
    { x: 840, y: 400 },
    { x: 190, y: 400 },
  ],
  { flat: true },
)
assert.equal(back.legs.length, 3)
assert.equal(back.legs[1][2], 511)
assert.equal(back.legs[2][0], 489)
const compressed = through(
  Array.from({ length: 30 }, (_, i) => ({ x: 600 + i, y: 400 })),
  { until: 14 },
)
assert.deepEqual(
  compressed.marks.map((t) => t.tick),
  [14],
)
// Every emitted leg must stay outside the ship and in front of the
// instrument panel, even on paths that reverse or cross the eye plane.
let visible = 0
for (let angle = 0; angle < 360; angle++)
  for (let trial = 0; trial < 18; trial++) {
    const flat = trial % 2 === 0
    const heading = (angle * Math.PI) / 180
    const route = path.map((_, i) => {
      const t = (i + 1) / 30
      const x = 500 + 1100 * Math.cos(heading) * t
      const y = 400 + 990 * Math.sin(heading) * t
      const depth = 1 - (trial % 3 === 1 ? 1.8 : 0) * t
      return { x: x + (depth - 1) * 500, y: y + (depth - 1) * 400, depth }
    })
    if (trial % 3 === 2) route.reverse()
    const line = through(route, { flat, panel, until: trial })
    if (!line) continue
    for (const [ax, ay, bx, by] of line.legs) {
      const dx = bx - ax,
        dy = by - ay
      const t = Math.max(0, Math.min(1, ((500 - ax) * dx + (400 - ay) * dy) / (dx * dx + dy * dy)))
      assert(Math.hypot(ax + dx * t - 500, ay + dy * t - 400) >= (flat ? 11 : 890 * 0.086) - 1e-6)
      assert(bx >= 68 - 1e-6 && bx <= 1037 + 1e-6 && by >= 72 - 1e-6 && by <= 743 + 1e-6)
      assert(!(bx > 768 + 1e-6 && bx < 894 - 1e-6 && by > 362 + 1e-6 && by < 483 - 1e-6))
      visible++
    }
  }
// A cut line at an instrument edge must produce a chevron, never a
// false contact marker. Verify balanced 2D transforms in both states.
let seals = 0,
  depth = 0
const ctx = new Proxy(
  {
    save() {
      depth++
    },
    restore() {
      depth--
    },
    arc() {
      seals++
    },
  },
  { get: (a, k) => a[k] ?? (() => {}) },
)
const plan = { cut: '擦碰', course: [center, ...path], cutUntil: 14 }
drawBurn(ctx, plan, pass, center, 1300, 890, 1050, panel, false)
assert.equal(seals, 0)
drawBurn(ctx, plan, pass, center, 1300, 890, 1050, null, false)
assert.equal(seals, 1)
assert.equal(depth, 0)
console.log(
  'PASS trace ends, reversals, one-second marks, release, depth, phone and instrument clipping',
  visible,
)
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const jobs = []
let redraws = 0
const watch = helmWatch(
  () => redraws++,
  (model, signal) => new Promise((yes, no) => jobs.push({ model, signal, yes, no })),
)
const check = (orbit, power = 100, dx = 0, hull = 0, active = true) => {
  const pt = flightSite(0, orbit, catalog)
  const [x, y, z] = pt?.center ?? [0, 0, 0]
  return watch.inspect(
    {
      me: { x: x + dx, y, z },
      scene: { sector: { id: 0, orbit } },
      catalog,
      self: { speed: 0, class: hull },
      features: { solidApproach: active },
    },
    { cruise: 1800, peak: 3700 },
    power,
  )
}
const flush = () => new Promise((ok) => setImmediate(ok))
const raw = (k) => inflateSync(readFileSync('web/media/fairways/site-' + k + '.bin'))
const file = (k) => fairway(k, raw(k))
assert.throws(() => fairway(2, raw(0)))
assert.throws(() => fairway(0, raw(0).subarray(1)))
assert.throws(() => fairway(0, new Uint8Array(3)))
assert.equal(flightSite(-1, 0, catalog), null)
assert.equal(flightSite(0, 900, catalog), null)
assert.deepEqual(check(1), {})
assert.deepEqual(check(0, 0), {})
// A six-second 1.8 km/s burn at 35 km now reaches the primary station.
assert.deepEqual(check(0, 100, 39), {})
assert.deepEqual(check(0, 100, 0, 0, false), {})
assert.equal(jobs.length, 0)
assert.equal(check(0, 100, 35).status, '读取轮廓中')
assert.equal(check(0).status, '读取轮廓中')
assert.equal(jobs.length, 1)
assert.equal(check(34).status, '读取轮廓中')
assert(jobs[0].signal.aborted)
jobs[0].yes(file(0))
await flush()
assert.equal(redraws, 0)
assert.equal(jobs[1].model, yardCount)
jobs[1].yes(file(yardCount))
await flush()
assert.equal(redraws, 1)
assert(check(34).gate && typeof check(34).probe === 'function')
for (let id = 0; id < catalog.hulls.length; id++) assert.equal(typeof check(34, 100, 0, id).probe, 'function')
assert.equal(check(34, 100, 0, catalog.hulls.length).status, '轮廓不可用')
assert.deepEqual(check(34, 1, 10, 1), {})
assert.equal(typeof check(34, 1, 10, 199).probe, 'function')
assert.deepEqual(check(34, 1, 25, 199), {})
assert.equal(check(0).status, '读取轮廓中')
jobs.at(-1).no(new Error('failed load'))
await flush()
assert.equal(check(0).status, '轮廓不可用')
assert.equal(jobs.length, 3)
watch.clear()
for (const [index, orbit] of [
  [3, 0],
  [4, 5],
  [5, 34],
]) {
  assert.equal(check(orbit).status, '读取轮廓中')
  assert.equal(jobs.length, index + 1)
  jobs.at(-1).yes(file(jobs.at(-1).model))
  await flush()
  assert.equal(typeof check(orbit).probe, 'function')
}
assert.equal(check(32).status, '读取轮廓中')
watch.clear()
assert(jobs.at(-1).signal.aborted)
jobs.at(-1).no(new Error('stale reply'))
await flush()
assert.equal(redraws, 5)
assert.equal(typeof check(34).probe, 'function')
assert.equal(jobs.length, 7)
console.log(
  'PASS near-only chart load, coalescing, retry after reset, aborted port and gate replies, two-model cache',
)
