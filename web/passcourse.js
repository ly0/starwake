// Relative flight geometry. All public course points in km, velocities
// in m/s. A contact's future steering is never available to the observer.
import { step, pulseLeft } from './propulsion.js'
import { helmVector, proposedCruise, speedForecast } from './speedforecast.js'
import { localLimitKM } from './flightbounds.js'

const flying = new Set(['player', 'guard', 'trader', 'pirate', 'raider', 'warden'])
export const trackedVessel = (e) =>
  !!e && flying.has(e.kind) && !e.docked && !['slip', 'cross'].includes(e.action)
export const span = 6

// Closest point of approach for the overview. Ignore the present minimum
// on separating paths, and never show a distant extrapolation as imminent.
export function straightPass(range, vector) {
  if (
    !vector ||
    !(range > 0) ||
    !(vector.speed > 0) ||
    !(vector.radial < 0) ||
    !Number.isFinite(vector.cross)
  )
    return
  const time = (-1000 * range * vector.radial) / (vector.speed * vector.speed)
  if (!(time > 0 && time <= 60)) return
  return { time, range: (range * vector.cross) / vector.speed }
}

export function velocitySample(e, old, dt, reported) {
  if (!trackedVessel(e)) return null
  if (e.wake) return { v: [e.wake[0] * 0.1, e.wake[1] * 0.1, e.wake[2] * 0.1], estimated: false }
  if (old?.wake || (reported && e.kind === 'player')) return { v: [0, 0, 0], estimated: false }
  if (!old || !(dt > 0) || !trackedVessel(old)) return null
  // Scheduled shuttles can lack an end-velocity packet. A chord is an
  // estimate only. Never turn it into an automatic velocity order.
  const n = 1000000 / dt
  return { v: [(e.x - old.x) * n, (e.y - old.y) * n, ((e.z || 0) - (old.z || 0)) * n], estimated: true }
}
export function matchOrder(d, m, sample) {
  const velocity = sample?.v
  if (!d || !m || !velocity || sample.estimated || !velocity.every(Number.isFinite)) return null
  const speed = Math.hypot(...velocity)
  const limit = pulseLeft(m) > 0 ? d.peak : d.cruise
  if (!(speed > 0) || !(limit > 0)) return null
  const value = Math.min(100, Math.round((100 * speed) / limit))
  if (!value) return null
  return {
    value,
    axis: velocity.map((v) => v / speed),
    speed,
    cap: limit * value * 0.01,
    short: speed > limit + 0.5,
    cold: d.cruise * value * 0.01,
  }
}

// Ask the surface loader for enough reach to cover each displayed
// profile. A 40% cruise is still 40% when the booster comes on. Using
// 100% here can flash a loading state for structures far beyond reach.
export function surveyPower(d, m, sample) {
  const current = m?.action === 'cruise' ? Number(m.target) || 0 : 0
  return Math.max(1, current, matchOrder(d, m, sample)?.value || 0)
}

const coords = (e) => ({ x: e.x, y: e.y, z: e.z || 0 })
const moved = (e, v, t) => ({
  x: e.x + v[0] * t * 0.001,
  y: e.y + v[1] * t * 0.001,
  z: e.z + v[2] * t * 0.001,
})
const diff = (p, q) => [p.x - q.x, p.y - q.y, p.z - q.z]
const blend = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t })
const dot = (v, q) => v[0] * q[0] + v[1] * q[1] + v[2] * q[2]
export function constantTrack(start, v, bound = localLimitKM) {
  const course = [coords(start)]
  for (let i = 1; i <= Math.round(span / step); i++) {
    const a = moved(course[0], v, i * step)
    if (Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(a.z)) > bound) return { course, cut: '触边' }
    course.push(a)
  }
  return { course, cut: '' }
}

// Compare simultaneous positions. A pair that misses vertically must not
// become a crossing just because the two traces intersect on the screen.
// On an invalidated tick (e.g. contact) the endpoint may have a sub-tick
// timestamp. Discard it instead of pairing it with a full peer tick.
export function passingSample(a, b) {
  if (!a?.course?.length || !b?.course?.length) return null
  const endA = a.course.length - (a.cut && a.at ? 1 : 0),
    endB = b.course.length - (b.cut && b.at ? 1 : 0)
  const length = Math.min(endA, endB)
  if (!length) return null
  let closestSq = Infinity,
    near = 0,
    own,
    other,
    prev
  const gaps = []
  for (let i = 0; i < length; i++) {
    const p = a.course[i],
      q = b.course[i]
    const v = diff(p, q)
    gaps.push(Math.hypot(...v))
    if (!prev) {
      closestSq = dot(v, v)
      own = p
      other = q
    } else {
      const delta = v.map((x, k) => x - prev[k])
      const d = dot(delta, delta)
      if (d > 1e-18) {
        const t = Math.min(1, Math.max(0, -dot(prev, delta) / d))
        const vMin = prev.map((x, j) => x + t * delta[j])
        const n = dot(vMin, vMin)
        if (n < closestSq) {
          closestSq = n
          near = (i - 1 + t) * step
          own = blend(a.course[i - 1], p, t)
          other = blend(b.course[i - 1], q, t)
        }
      }
    }
    prev = v
  }
  return {
    gaps,
    own,
    other,
    near,
    range: Math.sqrt(closestSq),
    end: (length - 1) * step,
    cut: endA <= endB ? a.cut || b.cut : b.cut,
  }
}

export function comparison(d, m, me, e, sample, probe, bound = localLimitKM) {
  if (
    !d ||
    !me ||
    !trackedVessel(e) ||
    !sample ||
    !m ||
    m.docked ||
    ['slip', 'cross', 'receive'].includes(m.action)
  )
    return null
  const h = m.helm
  if (m.speed && !h?.motion) return null
  const pos = helmVector(h, 'position')
  const base = pos ? { x: pos[0] * 0.001, y: pos[1] * 0.001, z: pos[2] * 0.001 } : coords(me)
  const order = matchOrder(d, m, sample)
  const target = constantTrack(e, sample.v, bound)
  const mode = m.action === 'idle' ? 'coast' : m.action === 'cruise' ? 'cruise' : 'straight'
  const brake = speedForecast(d, { ...m, action: 'idle' }, me, 0, bound, undefined, true)
  const now =
    mode === 'coast'
      ? brake
      : mode === 'cruise'
        ? speedForecast(d, m, me, Number(m.target), bound, probe)
        : constantTrack(base, helmVector(h, 'motion') || [0, 0, 0], bound)
  const planned = order
    ? speedForecast(d, proposedCruise(m, order.axis), me, order.value, bound, probe)
    : null
  const entry = (path) => {
    if (!path) return null
    const measure = passingSample(path, target)
    if (!measure) return null
    return { path, ...measure }
  }
  const current = entry(now)
  if (!current) return null
  return {
    current,
    brake: entry(brake),
    matched: entry(planned),
    order,
    target,
    mode,
    estimated: sample.estimated,
  }
}
