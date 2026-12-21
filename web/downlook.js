// Advisory instruments. The server decides actual skid contact and whether
// the site is clear. Neither rendering nor this estimate can command flight.
import { basis, headingDelta, polar, rangeBearing, flightSpan, skidHeight } from './geodesy.js'
import { surveyRadius } from './standlimits.js'
const { sin, cos, atan2, abs, max, min, hypot, round } = Math

// The nose vector is not necessarily the track. Lateral jets, reverse
// thrust and the wind in flight_controls.go all matter here.
export function groundCourse(s, c) {
  const a = s.yaw
  if (!['air', 'orbit'].includes(s.phase) || s.groundSpeed < 0.7) return a
  const f = s.speed || 0,
    d = s.side || 0
  const k =
    s.auto || s.phase === 'orbit'
      ? 0
      : min(1, abs(f) / 47) * c.chart.air * Math.exp(-max(0, s.height) / 11500)
  const east = sin(a) * f + cos(a) * d + (s.wind?.[0] || 0) * k
  const north = cos(a) * f - sin(a) * d + (s.wind?.[1] || 0) * k
  return hypot(east, north) < 0.3 ? a : atan2(east, north)
}
export function steering(s, c) {
  if (s.recall || s.legs || !s.focus?.at || !['air', 'orbit'].includes(s.phase)) return null
  const { range, az } = rangeBearing(s.at, s.focus.at, c.R)
  if (range < 20) return null
  const angle = headingDelta(az, s.yaw)
  const course = groundCourse(s, c)
  const closing = s.groundSpeed * cos(az - course)
  const degrees = round((abs(angle) * 180) / Math.PI)
  return { az, range, angle, course, closing, degrees }
}

export function surveyTrack(c, s, field) {
  if (!c.solid || s.phase !== 'air' || s.height > 6000 || s.groundSpeed < 12) return null
  const speed = s.groundSpeed,
    distance = min(3400, speed * 6),
    duration = distance / speed
  const n = max(36, Math.ceil(distance / 14))
  const step = distance / n,
    dt = duration / n
  const course = groundCourse(s, c)
  const { u, e, n: north } = basis(s.at)
  const along = e.map((v, i) => v * sin(course) + north[i] * cos(course))
  const right = e.map((v, i) => v * cos(course) - north[i] * sin(course))
  const ss = sin(flightSpan / c.R),
    cc = cos(flightSpan / c.R)
  const samples = []
  const base = s.height - skidHeight
  const rise = s.vs || 0
  // Sample the centreline and both wingtips along a great circle. Keep
  // the local frame parallel transported across meridians and both poles.
  for (let i = 0; i <= n; i++) {
    const angle = (i * step) / c.R,
      k = cos(angle),
      l = sin(angle)
    const p = u.map((v, j) => v * k + along[j] * l)
    let surface = c.level(polar(p))
    for (const sign of [-1, 1]) {
      const edge = p.map((v, j) => cc * v + sign * ss * right[j])
      surface = max(surface, c.level(polar(edge)))
    }
    samples.push({ surface, ceiling: surface, kind: -1, flight: base + rise * i * dt })
  }
  // Reuse the worker's whole populated area, including the port buildings.
  // Reject a late field from a different district or a distant older chart.
  const complete = !!field && rangeBearing(s.at, field.at, c.R).range + distance + 64 <= surveyRadius
  if (complete) {
    const p = field.points
    for (let i = 0; i < p.length; i += 6) {
      const side = right[0] * p[i] + right[1] * p[i + 1] + right[2] * p[i + 2]
      const radius = flightSpan + p[i + 4]
      if (abs(side) > radius) continue
      const forward = along[0] * p[i] + along[1] * p[i + 1] + along[2] * p[i + 2]
      const vertical = u[0] * p[i] + u[1] * p[i + 1] + u[2] * p[i + 2]
      const center = c.R * atan2(forward, vertical)
      // Expand the projected chord to the nearest sample on each side.
      // A narrow outcrop between two samples must not be lost.
      const half = Math.sqrt(max(0, radius * radius - side * side))
      if (center + half < 0 || center - half > distance) continue
      const lo = max(0, round((center - half) / step)),
        hi = min(n, round((center + half) / step))
      for (let j = lo; j <= hi; j++) {
        const q = samples[j]
        if (p[i + 3] <= q.ceiling) continue
        q.ceiling = p[i + 3]
        q.kind = p[i + 5]
      }
    }
  }
  const first = samples[0]
  if (s.surface?.ceiling > first.ceiling) {
    first.ceiling = s.surface.ceiling
    first.kind = 6
  }
  let least = Infinity,
    closest = 0,
    hit = -1
  for (const [i, q] of samples.entries()) {
    q.clearance = q.flight - q.ceiling
    if (q.clearance < least) {
      least = q.clearance
      closest = i
    }
    if (hit < 0 && q.clearance <= 0) hit = i
  }
  return { distance, duration, samples, least, closest, hit, step, dt, complete, course }
}

export function landingChecks(s) {
  return [
    ['净空', s.skids <= 180],
    ['水平', s.groundSpeed <= 150],
    ['升降', abs(s.vs) <= 22],
    ['姿态', abs(s.bank) <= 0.37 && abs(s.pitch) <= 0.33],
    ['地面', !s.surface?.block && s.height <= 6000],
  ]
}
