// Independent plane-free oracle and inverse timeline for station/gate transits.
import assert from 'node:assert/strict'
import { stars, gateDest } from '../web/galaxy.js'
import { courseFrame, passageWindow, coursePhase } from '../web/course.js'
import { leg } from '../web/astrometry.js'
import { arc, alongArc } from '../web/endpoints.js'
import { stellarRadius } from '../web/parallax.js'
import { trackPasses, chartPasses, passageLight } from '../web/bodypass.js'
const zero = [0, 0, 0]
let worst = 0,
  maxError = 0,
  events = 0,
  lines = 0,
  shadow = 0,
  multi = 0,
  triple = 0,
  suns = 0,
  briefest = 1,
  closest,
  curved = 0
const near = (v, r, e = 0.0001) =>
  assert(Math.abs(v - r) < e, v + ' vs ' + r + ' (tolerance ' + e + ')')
const drop = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
const norm = (v) => Math.hypot(...v)
const normalize = (v) => {
  const d = norm(v)
  return v.map((x) => x / d)
}
// Compute the closest distance with a cross product, independent of
// both the rolled orthonormal chart frame and the in-flight solver.
function impacts(c) {
  const v = drop(c.b, c.a)
  const result = []
  for (const [n, p] of [
    [4, [0, 0, 0, stellarRadius[c.star.star]]],
    ...c.star.bodies.map((p, i) => [5 + i, p]),
  ]) {
    const [a, b, d] = drop(p, c.a),
      [e, f, g] = v
    const t = (a * e + b * f + d * g) / (c.km * c.km)
    if (t <= 0 || t >= 1) continue
    const miss = Math.hypot(b * g - d * f, d * e - a * g, a * f - b * e) / c.km
    if (miss >= p[3]) continue
    result.push({ n, t, extent: Math.sqrt(p[3] ** 2 - miss ** 2) })
  }
  return result.sort((a, b) => a.t - b.t)
}
function checkStar(c, l) {
  lines++
  const { star: a, from, to } = c
  const expected = impacts(c)
  const cuts = chartPasses(c, l)
  const live = trackPasses(arc(a.id, from, to, zero, zero), l)
  assert.deepEqual(
    expected.map((x) => x.n),
    cuts.map((x) => x.way),
  )
  assert.equal(live.length, cuts.length)
  if (!cuts.length) return
  shadow++
  events += cuts.length
  if (cuts.length > 1) multi++
  if (cuts.length === 3) triple++
  for (let i = 0; i < cuts.length; i++) {
    const r = cuts[i],
      match = expected[i],
      p = live[i]
    if (r.way === 4) suns++
    if (r.span < briefest) {
      briefest = r.span
      closest = [a.id, from, to, r.way]
    }
    const w = passageWindow(c, r)
    assert(w.first >= 0 && w.last <= 1 + 1e-15 && w.first < r.first && w.last > r.last)
    assert(p.enter >= 0 && p.span > 0 && p.leave <= l.time - 2.6)
    near(match.extent, r.chord, 0.0005)
    near(p.first * c.km, r.first * c.km)
    near(p.last * c.km, r.last * c.km)
    assert.equal(p.way, r.way)
    const check = passageLight([p], (p.enter + p.leave) / 2)
    if (p.span > 0.035) assert(check.inside && check.gain === 1 && Math.abs(check.sweep) < 1e-10)
    assert(!passageLight([p], p.enter - 0.34))
    assert(!passageLight([p], p.leave + 0.34))
    for (const [t, k] of [
      [r.first, r.enter],
      [r.last, r.leave],
    ]) {
      const { fraction, xyz } = coursePhase(c, l.time - 2.6, l.rate, k / (l.time - 2.6), l.inbound)
      worst = Math.max(worst, Math.abs(t - fraction) * c.km)
      near(norm(drop(xyz, r.point)), r.radius, 0.0006)
      near(w.position(w.station(w.position(t))), w.position(t), 0.000001)
      maxError = Math.max(maxError, norm(drop(w.section.at(w.position(t)), c.at(t))))
    }
  }
}
for (const a of stars) {
  const gates = a.gates
  for (const [from, w] of a.ways.entries()) {
    if (!w[5]) continue
    for (const to of gates) {
      assert(gateDest(a, to) != null)
      checkStar(courseFrame(a, from, to), leg(a.id, from, to))
    }
  }
}
console.log({ shadow, events, lines, multi, triple, suns, briefest, closest, worst, maxError })
assert.deepEqual([lines, shadow, events, multi, triple], [42990, 12083, 12678, 587, 8])
assert(worst < 0.0006 && maxError < 0.0001)
function height(path, body, u) {
  const { base, offset } = alongArc(path, u)
  return norm(drop(drop(body, base), offset)) - body[3]
}
// Offset and rotate both local approaches. Check every boundary against
// the rendered path as well as direct samples either side of each bend.
const trips = [
  [0, 0, 18],
  [0, 12, 34],
  [0, 12, 32],
  [0, 0, 19],
  [1574, 1, 6],
  [291, 13, 22],
  [386, 5, 24],
  [2164, 13, 33],
]
for (const [id, i, j] of trips)
  for (const [from, to] of [
    [i, j],
    [j, i],
  ])
    for (let m = 0; m < 8; m++) {
      const path = arc(
        id,
        from,
        to,
        [5.34, -2.17, m * 4],
        [m * -8, 4, 7],
        normalize([1, Math.sin(m), Math.cos(m)]),
        normalize([Math.sin(m), Math.cos(m), 0.66]),
      )
      const cuts = trackPasses(path, leg(id, from, to, m))
      const A = stars[id]
      const ls = [[0, 0, 0, stellarRadius[A.star]], ...A.bodies]
      for (const q of cuts) {
        const b = ls[q.way - 4]
        for (const u of [q.first, q.last]) near(height(path, b, u), 0, 0.0005)
        if (q.first * path.km < 2400 || (1 - q.last) * path.km < 2400) curved++
        assert(height(path, b, (q.first + q.last) / 2) < 0)
      }
      for (let k = 0; k <= 100; k++) {
        const u = k / 100
        for (const v of [u, (u * 2400) / path.km, 1 - (u * 2400) / path.km].filter(
          (f) => f >= 0 && f <= 1,
        )) {
          const min = Math.min(...ls.map((q) => height(path, q, v)))
          if (Math.abs(min) < 0.0005) continue
          assert.equal(
            cuts.some((q) => q.first <= v && q.last >= v),
            min < 0,
          )
        }
      }
    }
assert(curved > 0)
console.log(
  'PASS station–gate chords, luminous primaries, playback times, real three-dimensional pilots and terminal turns',
  curved,
)
