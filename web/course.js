import { bodyIndex } from './orbitaddress.js'
import { wayAt } from './galaxy.js'
// An orthographic navigator looking across the complete 3D leg.
// Screen +X follows the pilot. Neither an inclination nor the map's
// symbolic orbital offsets can foreshorten the measured distance.
import { dot, scale, delta, distance, waypoint, sum, systemPlane } from './orbitalframe.js'
import { KM_AU, profile, separation } from './astrometry.js'
const unit = (v) => scale(v, 1 / distance(v))
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const clamp = (x) => Math.min(1, Math.max(0, x))
export function courseFrame(star, from, to, roll = 0.51, pole = systemPlane(star)) {
  if (from === to || !wayAt(star, from) || !wayAt(star, to)) return null
  const a = waypoint(wayAt(star, from)),
    b = waypoint(wayAt(star, to)),
    v = delta(b, a)
  const km = distance(v)
  if (km <= 0) return null
  const right = unit(v)
  let side = cross(pole, right)
  if (distance(side) < 1e-7) side = cross(Math.abs(right[2]) < 0.96 ? [0, 0, 1] : [0, 1, 0], right)
  const flat = unit(side),
    normal = cross(right, flat)
  const down = sum(scale(flat, Math.cos(roll)), scale(normal, Math.sin(roll)))
  const toward = cross(right, down)
  const project = (p) => [dot(p, right), dot(p, down), dot(p, toward)]
  const frame = { right, down, toward, project }
  const at = (t) => (t === 0 ? a : t === 1 ? b : sum(a, scale(v, t)))
  const range = (p) => {
    const [x, y, z] = project(delta(p, a))
    return { x, y, z, along: x / km, offset: Math.hypot(y, z), fraction: clamp(x / km) }
  }
  return { star, from, to, a, b, km, frame, at, range }
}
export function coursePlot(leg, w, h, edges = 0) {
  const left = edges || Math.max(22, Math.min(46, w * 0.12))
  const right = w - left
  const y = h * 0.524
  const span = right - left
  const px = span / leg.km
  const x = (t) => left + t * span
  const point = (p) => {
    const r = leg.range(p)
    return { x: x(r.along), y: y + px * r.y, z: r.z }
  }
  const { x: ox, y: oy } = point([0, 0, 0])
  return { w, h, left, right, y, span, px, point, x, ox, oy }
}
// Mark intervals in physical length. Precision is chosen before
// formatting so a tick can never switch unit halfway along a ruler.
export function graduations(km, span) {
  const useAU = km >= 0.025 * KM_AU
  const unit = useAU ? KM_AU : 1
  const d = km / unit / Math.max(2.3, span / 59)
  const power = 10 ** Math.floor(Math.log10(d))
  const step = power * ([1, 2, 5, 10].find((x) => x * power >= d) || 10)
  const ticks = []
  for (let i = 1; i * step * unit < km * (1 - 1e-10); i++) {
    const length = i * step
    const fraction = (length * unit) / km
    ticks.push({
      km: length * unit,
      fraction,
      text: length.toLocaleString('en-US', { maximumFractionDigits: 5 }),
    })
  }
  return { unit: useAU ? 'AU' : 'km', step: step * unit, ticks }
}
export { timeAt } from './foldspeed.js'
export function coursePhase(leg, seconds, rate, phase, inbound) {
  const au = inbound?.metres > 0 ? inbound.metres / (KM_AU * 1000) : leg.km / KM_AU
  const { fraction, speed } = profile(au, seconds, rate, clamp(phase), inbound)
  return { fraction, speed, xyz: leg.at(fraction), elapsed: clamp(phase) * seconds }
}

// Use the residual returned by profile directly. Subtracting two
// astronomical-unit numbers loses precision close to the destination.
export function flightDistance(km) {
  if (km < 0.995) return Math.round(km * 1000) + ' m'
  if (km < 100) return km.toFixed(km < 10 ? 2 : 1) + ' km'
  return separation(km / KM_AU)
}
export function courseSpeed(auPerSecond) {
  const metres = auPerSecond * KM_AU * 1000
  if (metres >= 0 && metres < 1000) return Math.round(metres) + ' m/s'
  if (metres >= 1000 && metres < 10000) return (metres / 1000).toFixed(2) + ' km/s'
  return auPerSecond > 0.01
    ? auPerSecond.toFixed(2) + ' AU/s'
    : Math.round(auPerSecond * KM_AU).toLocaleString('en-US') + ' km/s'
}

// A flight log stores observed endpoint transitions, not a speculative
// arrival or a waypoint visited in a preview. Retain only the current
// browser session. Cancelled alignments and gate handovers are excluded.
export function ledger() {
  let next = 0,
    pending
  const records = new Map()
  function update(info, hull) {
    if (!info || info.aligning) return
    const { a, from, to } = info
    if (!pending || pending.id !== a.id || pending.from !== from || pending.to !== to) {
      pending = {
        id: a.id,
        from,
        to,
        hull: hull || 0,
        ...(info.shiftM ? { shiftM: info.shiftM } : {}),
        ...(info.group ? { group: info.group, pace: info.pace } : {}),
        ...(info.rangeKm ? { rangeKm: info.rangeKm } : {}),
        ...(info.lane ? { lane: info.lane } : {}),
        ...(info.fix ? { fix: { ...info.fix } } : {}),
      }
    }
    // Keep the actual arrival instruction after a change in flight. The
    // command receipt is transient and never belongs to the replay.
    if (info.inbound && (!pending.inbound || pending.inbound.dock !== info.inbound.dock)) {
      const copy = { ...info.inbound }
      delete copy.order
      pending.inbound = Object.freeze(copy)
    }
  }
  function reset() {
    pending = null
  }
  function land(id, start, finish) {
    const a = pending
    reset()
    if (!a || a.id !== id || a.from !== start || a.to !== finish) return
    const key = ++next
    records.set(key, Object.freeze({ ...a, recorded: true, key }))
    if (records.size > 120) records.delete(records.keys().next().value)
    return records.get(key)
  }
  return { land, update, reset, read: (k) => records.get(k), last: () => records.get(next) }
}

// Expand a physically short stretch without altering the length of the
// main route. Keep about five host radii (from beacon to centre) in view
// for local systems and switch to a million km in deep space.
export function flightSegment(course, part = 'all') {
  const { star, km, a, b } = course
  const back = part === 'depart',
    forward = part === 'approach'
  const end = back ? a : b,
    i = back ? course.from : course.to
  const anchor = wayAt(star, i)
  const host = anchor[2] ? star.bodies[bodyIndex(star, i)] : null
  const radius = host ? distance(delta(end, host)) : 200000
  const limit = Math.min(km * 0.27, 1e6)
  const near = Math.min(limit, radius * 5)
  const factor = 10 ** Math.floor(Math.log10(near))
  const lengths = [1, 2, 5, 10].map((n) => n * factor).filter((n) => n <= limit)
  const size =
    back || forward
      ? lengths.reduce((x, y) =>
          Math.abs(Math.log(x / near)) <= Math.abs(Math.log(y / near)) ? x : y,
        )
      : km
  return courseWindow(course, back || forward ? part : 'all', size, forward ? km - size : 0)
}

// Keep endpoint values exact, even in a window only a few thousand km
// wide at the far end of a multi-AU journey.
function courseWindow(course, part, size, start) {
  const width = size / course.km
  const first = part === 'approach' ? 1 - width : start / course.km
  const last = part === 'approach' ? 1 : first + width
  const station = (position) =>
    position === 0 ? first : position === 1 ? last : first + position * width
  const position = (fraction) =>
    fraction === first ? 0 : fraction === last ? 1 : (fraction - first) / width
  if (part === 'all') return { part: 'all', section: course, first: 0, last: 1, station, position }
  const origin = course.at(first)
  const range = (p) => {
    const [x, y, z] = course.frame.project(delta(p, origin))
    return { x, y, z, along: x / size, offset: Math.hypot(y, z), fraction: clamp(x / size) }
  }
  const section = {
    ...course,
    part,
    km: size,
    range,
    a: origin,
    b: course.at(last),
    at: (k) => course.at(station(k)),
  }
  return { part, section, first, last, station, position }
}

// Frame the whole chord of one transit, with context on both sides.
// Do this in kilometres so genuinely short events do not collapse on a
// 100,000-step full-route scrubber.
export function passageWindow(course, cut) {
  const half = cut.chord
  const padding = Math.max(1, half * 0.65)
  const left = Math.max(0, cut.x - half - padding),
    right = Math.min(course.km, cut.x + half + padding)
  return courseWindow(course, 'pass', right - left, left)
}

// Project the straight fold onto each solid sphere. The sign of the
// discriminant, not overlap in the compressed chart, determines a cut.
export function crossings(course, sunRadius) {
  const out = []
  const add = (point, radius, way) => {
    const { x, offset } = course.range(point)
    if (offset >= radius) return
    const chord = Math.sqrt((radius - offset) * (radius + offset))
    if (x + chord <= 0 || x - chord >= course.km) return
    const first = clamp((x - chord) / course.km),
      last = clamp((x + chord) / course.km)
    out.push({ point, radius, offset, way, x, chord, first, last })
  }
  if (sunRadius) add([0, 0, 0], sunRadius, 4)
  course.star.bodies.forEach((point, i) => add(point, point[3], i + 5))
  return out.sort((a, b) => a.first - b.first)
}
