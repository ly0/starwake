// The chart measures a line between orbital markers. Live optics follow
// the pilot's different endpoints, including the two terminal bends.
// All lengths are kilometres in the east, south, zenith chart frame.
import { stars, wayAt, bodyName, pigments, starTints } from './galaxy.js'
import { stellarRadius } from './parallax.js'
import { dot, distance, delta, unit, scale } from './orbitalframe.js'
import { clearanceVector } from './endpoints.js'
import { crossings, timeAt } from './course.js'

export const passName = (a, way) => (way === 4 ? a.name + '主星' : bodyName(a.id, way))
export const passTint = (a, way) => (way === 4 ? starTints[a.star] : pigments[wayAt(a, way)[4]])
export function passLength(t) {
  if (t >= 1) return t.toFixed(3) + ' s'
  if (t >= 0.001) return (t * 1e3).toFixed(2) + ' ms'
  if (t >= 1e-6) return (t * 1e6).toFixed(2) + ' μs'
  return (t * 1e9).toFixed(1) + ' ns'
}
const timed = (cuts, star, spec) => {
  const clock = (f) => timeAt(spec.au, spec.time - 2.6, spec.rate, f, spec.inbound)
  return cuts.map((cut) => {
    const enter = clock(cut.first),
      leave = clock(cut.last)
    return { ...cut, enter, leave, span: leave - enter, tint: passTint(star, cut.way) }
  })
}
export function chartPasses(course, spec) {
  return timed(crossings(course, stellarRadius[course.star.star]), course.star, spec)
}

// A continuous signed separation f(r) changes by at most 3dr here. The
// clearance swing is a quintic in ln(r): its largest angular gradient
// times r is 1.875*pi/ln(10), making sqrt(1+slope²) < 3. This lets us
// reject entire intervals, yet retain an entry AND exit on the same bend
// even when the two end tests alone show clear space.
function bend(side, along, limit, eye, radius, record) {
  if (!side || distance(eye) > radius + limit) return
  function height(r) {
    const b = clearanceVector(side, along, r, limit)
    return Math.hypot(eye[0] - r * b[0], eye[1] - r * b[1], eye[2] - r * b[2]) - radius
  }
  function visit(a, b) {
    const mid = (a + b) / 2,
      gap = height(mid)
    if (gap > 1.5 * (b - a)) return
    if (gap < -1.5 * (b - a) || b - a < 0.00005) {
      if (gap < 0) record(a, b)
      return
    }
    visit(a, mid)
    visit(mid, b)
  }
  visit(0, limit)
}
export function trackPasses(path, spec) {
  const { id, start, end, a, b, km, travel, out, back } = path,
    star = stars[id]
  const axis = unit(travel),
    reverse = scale(axis, -1)
  const limit = Math.min(2400, km * 0.3)
  const result = []
  function sweep(point, radius, way) {
    const left = delta(delta(point, start), a)
    const right = delta(delta(point, end), b)
    const x = dot(left, axis)
    const normal = delta(left, scale(axis, x))
    const offset = distance(normal)
    const intervals = []
    const record = (u, v) => {
      if (v > u) intervals.push([u, v])
    }
    bend(out, axis, limit, left, radius, record)
    if (offset < radius) {
      const half = Math.sqrt((radius - offset) * (radius + offset))
      record(Math.max(out ? limit : 0, x - half), Math.min(back ? km - limit : km, x + half))
    }
    bend(back, reverse, limit, right, radius, (u, v) => record(km - v, km - u))
    if (!intervals.length) return
    intervals.sort((m, n) => m[0] - n[0])
    let current = null
    for (const [low, high] of intervals) {
      if (current && low - current.last * km < 0.00006) current.last = high / km
      else {
        current = {
          way,
          point,
          radius,
          offset,
          x,
          normal:
            offset > 1e-6
              ? [normal[0] / offset, normal[2] / offset, normal[1] / offset]
              : [0, 1, 0],
          first: low / km,
          last: high / km,
        }
        result.push(current)
      }
    }
  }
  sweep([0, 0, 0], stellarRadius[star.star], 4)
  star.bodies.forEach((body, i) => sweep(body, body[3], i + 5))
  return timed(
    result.sort((a, b) => a.first - b.first),
    star,
    spec,
  )
}
const smooth = (x) => (x >= 1 ? 1 : x <= 0 ? 0 : x * x * (3 - 2 * x))
// Lobes extend the visual response either side of contact. A thin chord
// produces a dim glint, never a single-frame full-screen pulse. The
// optical shutter and the logged timestamps still use the true limb.
export function passageLight(cuts, elapsed) {
  let best = null
  for (const cut of cuts) {
    const { enter, leave, span, way, offset, radius, tint } = cut
    const fringe = 0.24 + 0.08 * smooth(span / 0.25)
    const before = elapsed - enter,
      after = leave - elapsed
    if (before <= -fringe || after <= -fringe) continue
    const gain = smooth(1 + Math.min(before, after) / fringe) * smooth(span / 0.035)
    if (gain <= 0.0001 || (best && best.gain >= gain)) continue
    const sweep = (before - after) / (span + 0.16)
    best = {
      way,
      gain,
      tint,
      sweep,
      normal: cut.normal,
      miss: Math.min(offset / radius, 1),
      inside: before >= 0 && after >= 0,
    }
  }
  return best
}
