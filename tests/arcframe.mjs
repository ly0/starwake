import assert from 'node:assert/strict'
import { stars, portList } from '../web/galaxy.js'
import { observer } from '../web/orbitalframe.js'
import { atlasView, safeFrame, solarModel, atlasChord, chartCeiling } from '../web/atlasfocus.js'
import { fieldBounds, followBounds } from '../web/watchframe.js'
import { pilotTrack, alongArc } from '../web/endpoints.js'
import { profile, leg, KM_UNIT } from '../web/astrometry.js'
const catalog = { sectors: [{ portClass: 0 }] }
let count = 0,
  legs = 0,
  near = 0,
  clipped = 0,
  min = Infinity,
  covered = 0
const sizes = [
  [282, 228],
  [347, 351],
  [850, 554],
  [1240, 746],
]
const poses = [observer(0, 0), observer(0.54, 0.88), observer(2.8, 1.57), observer(-1.3, -0.71)]
function check(model, from, to) {
  const { id } = model.star,
    z = (legs % 3) * 5 - 4
  const s = {
    catalog,
    id: 'wayfarer' + legs,
    me: { x: 2.04, y: 0.2, z },
    scene: { sector: { id } },
    self: {},
  }
  const path = pilotTrack(s, from, to)
  const trip = leg(id, from, to)
  const way = legs++
  for (let m = 0; m < 4; m++) {
    const box = safeFrame(...sizes[m])
    const frame = poses[(m + way) % poses.length]
    const full = atlasChord(model, from, to, frame, box)
    let last
    for (let j = 0; j <= 80; j++) {
      const clock = j / 80
      const progress = profile(trip.au, trip.time - 2.6, trip.rate, clock).fraction
      const point = alongArc(path, progress)
      const r = {
        key: 'me',
        id,
        own: true,
        flow: true,
        from,
        to,
        path,
        point,
        way: point.way,
        clock,
        progress,
      }
      const shot = followBounds(model, r, frame, box, full)
      const [x, y, k] = atlasView(box, frame, shot)
      const pos = point.base.map((v, i) => v + point.offset[i])
      const [u, v] = frame.project(pos)
      const px = box.w * 0.5 + (u / KM_UNIT - x) * k
      const py = box.h * 0.5 + (v / KM_UNIT - y) * k
      const margin = Math.min(px, box.w - px - box.right, py - box.top, box.h - py - box.bottom)
      if (margin < 0 && clipped++ < 4) console.log('clip', id, from, to, clock, m, px, py, margin)
      min = Math.min(margin, min)
      if (px < 144 && py < chartCeiling(box) - 0.1) covered++
      if (last !== undefined) {
        if (j <= 40) assert(shot.span + 0.0001 >= last)
        else assert(shot.span <= last + 0.0001)
      }
      if (j === 40) assert.equal(shot, full)
      if (j === 0 || j === 80) {
        assert.deepEqual(fieldBounds(model, r, 'auto', frame, box, catalog, false), full)
        assert.deepEqual(fieldBounds(model, r, 'leg', frame, box, catalog), full)
        assert(
          Math.abs(fieldBounds(model, r, 'site', frame, box, catalog).span - shot.span) < 0.00001,
        )
        near++
      }
      last = shot.span
      count++
    }
  }
}
for (const a of stars) {
  const pairs = a.gates.flatMap((i) =>
    a.gates
      .filter((j) => i < j && a.ways[i][2] && a.ways[j][2] === a.ways[i][2])
      .map((j) => [i, j]),
  )
  if (a.id === 0 || a.id % 48 === 3) {
    for (const i of [...a.gates, ...portList(a.id).filter(Boolean)]) {
      pairs.push([0, i], [i, 0])
    }
  }
  if (!pairs.length) continue
  const m = solarModel(a)
  for (const [i, j] of pairs) check(m, i, j)
}
console.log({ legs, count, near, clipped, min, covered })
assert.equal(clipped, 0)
assert.equal(covered, 0)
console.log('PASS automatic scale, stable exit, reduced motion, four sizes and orientations')
