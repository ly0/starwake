import { strict as assert } from 'node:assert'
import {
  stars,
  edgeLength,
  gateDest,
  gateWay,
  portList,
  groups,
  constellationSpan,
} from '../web/galaxy.js'
import { route, courseReport } from '../web/graph.js'
import { leg, KM_AU } from '../web/astrometry.js'
import {
  location,
  move,
  relativeTo,
  midpoint,
  approachVector,
  itinerary,
  doorway,
  KM_LY,
  constellation,
} from '../web/lightyear.js'
import { viewingBox, getFrame, motion, pivotFor, screenSpace, zoomAt } from '../web/voyageframe.js'
import { distance, delta, scale, observer } from '../web/orbitalframe.js'
const catalog = { sectors: Array.from({ length: 16 }, (_, i) => ({ portClass: i % 6 })) }
const sizes = [
  [1472, 807],
  [970, 601],
  [375, 610],
  [312, 468],
].map((pair) => viewingBox(...pair))
const pilot = 'p0071'
let links = 0,
  views = 0,
  largest = 0,
  travel = 0,
  high = 0,
  deep = 0,
  spans = 0,
  vectors = 0,
  entries = 0
const eps = (v, max = 0.00005) => {
  if (Math.abs(v) > max || !Number.isFinite(v)) throw Error('error ' + v + ' above ' + max)
  largest = Math.max(largest, Math.abs(v))
}
for (const a of stars) {
  for (const w of a.gates) {
    const dest = gateDest(a, w)
    const b = stars[dest],
      opposite = gateWay(dest, a.id)
    const trace = doorway(a.id, w)
    const jump = trace.shots.find((s) => s.type === 'link')
    assert.equal(trace.jumps, 1)
    assert.equal(jump.p.way, w)
    assert.equal(jump.p.id, a.id)
    assert.equal(jump.b.id, b.id)
    assert.equal(jump.b.way, opposite)
    assert.ok(trace.comparison)
    eps(jump.ly - edgeLength(a, b), 1e-12)
    const diff = relativeTo(jump.p, jump.b)
    const mid = midpoint(jump.p, jump.b)
    eps(distance(delta(diff, scale(relativeTo(mid, jump.b), 2))), 0.03)
    eps(distance(delta(diff, scale(relativeTo(jump.b, jump.p), -1))), 0.03)
    for (const q of [jump.p, jump.b]) {
      const v = [0.1253, 0.008, -0.0048]
      eps(distance(delta(relativeTo(q, move(q, v)), v)), 1e-13)
      vectors++
    }
    eps(distance(approachVector(pilot, 12)) - 12, 1e-12)
    for (let i = 0; i < trace.shots.length; i++) {
      const shot = trace.shots[i]
      assert.equal(shot.index, i)
      if (shot.type === 'deep') deep++
      if (shot.type === 'orbit' && shot.gate) high++
      if (shot.type === 'site' && shot.role === 'in') {
        assert.equal(shot.drop, 12)
        entries++
      }
      if (shot.type === 'warp') {
        const span = leg(shot.p.id, shot.p.way, shot.b.way)
        eps(shot.km - span.au * KM_AU)
        assert.equal(shot.time, span.time)
        travel++
      }
      const box = sizes[(a.id + i) % sizes.length]
      const frame = getFrame(shot, box, catalog, pilot)
      const cam = screenSpace(frame, box)
      const p = cam.project(shot.p)
      for (const subject of [shot.p, shot.b].filter(Boolean)) {
        const { x, y } = cam.project(subject)
        if (!(x >= 0 && x < box.w && y >= 0 && y < box.h))
          throw Error(JSON.stringify({ box, shot, x, y }))
      }
      const scaled = screenSpace(zoomAt(frame, box, 2.76, p.x, p.y, shot.p), box).project(shot.p)
      eps(scaled.x - p.x)
      eps(scaled.y - p.y)
      views++
    }
    links++
  }
}
assert.equal(entries, 11088)
assert.equal(links, 11088)
assert.equal(high, 8214 * 2)
assert.equal(deep, 2874 * 2)
console.log('PASS all directional crossings', {
  views,
  links,
  deep,
  high,
  vectors,
  travel,
  entries,
  largest,
})
for (const i of stars.keys()) {
  const path = route(0, i)
  const landing = portList(i).at(-1)
  const report = courseReport(0, 0, path, 2, landing)
  const plans = itinerary(0, 0, report, 2)
  assert.equal(path.length, plans.jumps)
  assert.ok(!plans.comparison)
  assert.equal(plans.end, landing)
  const included = plans.shots.filter((s) => s.type === 'warp')
  const au = included.reduce((sum, s) => sum + s.au, 0)
  eps(au - report.au, 1e-8)
  assert.equal(included.length, report.warps)
  if (i % 32 !== 0) continue
  const box = sizes[(i >> 5) % sizes.length]
  const stage = plans.shots.map((s) => getFrame(s, box, catalog, pilot))
  for (const [j, b] of stage.entries()) {
    const a = stage.at(j - 1)
    const pivot = pivotFor(plans.shots.at(j - 1), plans.shots[j])
    const trip = motion(a, b, pivot, box)
    const p0 = trip.at(0),
      p1 = trip.at(1)
    eps(distance(relativeTo(p0.point, a.point)))
    eps(distance(relativeTo(p1.point, b.point)))
    eps(p0.span - a.span)
    eps(p1.span - b.span)
    for (const t of [0.01, 0.08, 0.23, 0.43, 0.5, 0.66, 0.89, 0.9999999]) {
      const u = trip.at(t)
      assert.ok(u.span > 0 && Number.isFinite(u.span))
      const d =
        Math.min(distance(relativeTo(u.point, a.point)), distance(relativeTo(u.point, b.point))) /
        u.span
      if (trip.pivot) {
        const q = screenSpace(u, box).project(pivot)
        assert.ok(
          Math.abs(q.x - box.cx) < box.width * 0.481 && Math.abs(q.y - box.cy) < box.height * 0.481,
        )
      } else assert.ok(d < 1.7, d)
      spans++
    }
  }
}
const b = viewingBox(1000, 600)
const home = { point: location(0, 0), span: KM_LY * 75, frame: observer(1.3, 0.2) }
const exit = { point: location(4095, 18), span: 0.5, frame: observer(-1.4, 0.91) }
const sweep = motion(home, exit)
for (let i = 0; i <= 5000; i++) {
  const v = sweep.at(i / 5000)
  const q = screenSpace(v, b).project(exit.point)
  assert.ok(Number.isFinite(q.x + q.y + q.z))
}
console.log('PASS 4096 terminal port routes, flight durations, lens interpolation', spans)

let memberViews = 0,
  pairs = 0,
  stable = 0
let minimum = Infinity
for (const group of groups) {
  const peek = constellation({ p: location(group.members[0], 0) })
  eps(peek.ly - constellationSpan(group), 1e-10)
  eps(distance(relativeTo(peek.a, peek.b)) / KM_LY - peek.ly, 1e-10)
  for (const i of group.members) {
    for (const j of group.members) {
      if (i === j) continue
      const selected = constellation({ p: location(i, 0) }, j)
      assert.ok(selected.selected)
      assert.equal(selected.a.id, i)
      assert.equal(selected.b.id, j)
      assert.equal(selected.direct, stars[i].links.includes(j))
      eps(selected.ly - edgeLength(stars[i], stars[j]), 1e-10)
      pairs++
    }
  }
  for (const box of sizes) {
    const angle = getFrame(peek, box, catalog, pilot)
    const frame = screenSpace(angle, box)
    minimum = Math.min(minimum, angle.gap)
    for (const id of group.members) {
      const { x, y } = frame.project(location(id))
      assert.ok(Math.abs(x - box.cx) < box.width * 0.38 && Math.abs(y - box.cy) < box.height * 0.38)
      memberViews++
    }
  }
}
for (const star of stars) {
  const box = sizes[star.id % sizes.length]
  const list = doorway(star.id, star.gates[0]).shots
  let view = getFrame(list[0], box, catalog, pilot)
  for (let n = 1; n < list.length; n++) {
    const pivot = pivotFor(list[n - 1], list[n])
    const next = getFrame(list[n], box, catalog, pilot)
    const turn = motion(view, next, pivot, box)
    assert.ok(turn.pivot, JSON.stringify({ star: star.id, n, type: list[n].type }))
    for (const f of [0.08, 0.24, 0.42, 0.68, 0.91]) {
      const v = turn.at(f),
        q = screenSpace(v, box).project(pivot)
      assert.ok(
        Math.abs(q.x - box.cx) < box.width * 0.481 && Math.abs(q.y - box.cy) < box.height * 0.481,
      )
      stable++
    }
    view = next
  }
}
console.log('PASS all constellation spans, selected pairs, framed turns', {
  memberViews,
  pairs,
  minimum,
  stable,
})
