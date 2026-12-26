// Resolve each surveyed direction against the local relief. The ship
// still flies to the same marker with its usual landing restrictions.
// Only the optical subject can move. Use a slightly lower eye than the
// arrival hover to allow for braking over sloping ground.
import { offsetPoint, rangeBearing } from './geodesy.js'

const radians = Math.PI / 180
const span = (d) => Math.min(5.8, 3150 / d)
const bearings = [0, 12, -12, 24, -24, 41, -41, 63, -63, 87, -87, 117, -117, 151, -151, 180]

function sightLine(c, at, eye, az) {
  const R = c.R
  const e = Math.sin(az),
    n = Math.cos(az)
  const xy = (r) => offsetPoint(at, r * e, r * n, R)
  function slope(r, h) {
    const half = Math.sin((0.5 * r) / R)
    return (h - eye - 2 * (R + h) * half * half) / ((R + h) * Math.sin(r / R))
  }
  function clear(r, s) {
    // An intermediate post is in front of the crosshair when it has a
    // higher apparent elevation, including the curvature of the planet.
    // A picked rock can fall between metre marks. Check the last
    // metre at both ends so an overhanging lip cannot hide the subject.
    if (slope(r - 0.25, c.level(xy(r - 0.25))) > s + 1e-7) return false
    for (let m = Math.ceil(r - 1e-6) - 1; m > 0; m -= m > r - 17 ? 1 : 3) {
      if (slope(m, c.level(xy(m))) > s + 1e-7) return false
    }
    return true
  }
  function point(r) {
    const at = xy(r),
      h = c.level(at)
    return { at, h, range: r, s: slope(r, h) }
  }
  return { point, xy, clear }
}

// Probe across the waterline in both directions. Locate the depth
// contour in the continuous height field instead of rounding to the
// nearest texel of a map. The inset keeps us away from the beach lip.
function shoal(c, line, wanted) {
  const depth = (r) => c.at(line.xy(r))
  function candidate(r, h) {
    if (h > -0.38 || h < -2.63) return
    const p = line.point(r)
    if (Math.abs(p.h) < 1e-3 && line.clear(r, p.s)) return p
  }
  const h = depth(wanted)
  const anchor = candidate(wanted, h)
  if (anchor) return anchor
  for (const dir of [1, -1]) {
    let a = wanted,
      b = h
    for (let r = wanted + dir * 32; r >= 102 && r <= 551; r += dir * 32) {
      const d = depth(r)
      const picked = candidate(r, d)
      if (picked) return picked
      if ((b + 1.45) * (d + 1.45) < 0) {
        let lo = a,
          hi = r
        for (let k = 0; k < 6; k++) {
          const m = (lo + hi) * 0.5
          const q = depth(m)
          if ((b + 1.45) * (q + 1.45) > 0) lo = m
          else hi = m
        }
        const middle = (lo + hi) * 0.5
        const p = candidate(middle, depth(middle))
        if (p) return p
      }
      a = r
      b = d
    }
  }
}

// Search one ridge profile for a front face. A succession of record
// angles is visible from the viewer. Keep enough distance for a wide
// shot, then refine on the terrain before sighting the lens.
function headland(line, wanted) {
  const p = line.point(wanted)
  if (p.h > 55 && line.clear(wanted, p.s)) return p
  let best,
    score = -Infinity,
    high = -Infinity
  for (let r = 12; r <= wanted * 1.24; r += 12) {
    const q = line.point(r)
    if (q.s <= high) continue
    high = q.s
    if (q.h <= 18 || r < wanted * 0.47) continue
    const distance = Math.abs(r - wanted) / wanted
    const value = Math.min(q.h, 210) - 162 * distance + 57 * Math.min(q.s, 0.24)
    if (value > score) {
      best = q
      score = value
    }
  }
  if (!best) return
  for (let r = best.range; r >= best.range - 36; r -= 2) {
    const p = line.point(r)
    if (p.h > 12 && line.clear(r, p.s)) return p
  }
}

export function resolveCoast(c, guide) {
  const eye = c.level(guide.at) + 76
  const { range, az } = rangeBearing(guide.at, guide.focus.at, c.R)
  const reef = guide.key.startsWith('reefview')
  let best,
    bestScore = -Infinity
  for (const angle of bearings) {
    const line = sightLine(c, guide.at, eye, az + angle * radians)
    const sample = reef ? shoal(c, line, range) : headland(line, range)
    if (!sample) continue
    const quality = reef ? 1 : Math.min(1, sample.h / 80)
    const score = quality - 0.01 * Math.abs(angle) - 0.24 * Math.abs(1 - sample.range / range)
    if (score > bestScore) {
      best = sample
      bestScore = score
    }
    if (quality === 1) break
  }
  if (!best) return
  const at = best.at
  return {
    ...guide,
    focus: { at, h: best.h },
    az: rangeBearing(guide.at, at, c.R).az,
    scale: span(best.range),
  }
}
