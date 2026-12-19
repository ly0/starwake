import { pulseLeft, step, tau } from './propulsion.js'
import { helmVector, proposedCruise, speedForecast } from './speedforecast.js'
import { indicatedAxis } from './vectorhelm.js'
import { range3 } from './spatial.js'

// A single, manual change of heading. Fixed pulse centre, spherical range.
// The provider advances the hull once before evaluating each pulse tick.
// No collision or damage decision here. All working distances in metres.
export function flightOut(d, m, me, r, probe) {
  if (
    !d ||
    !me ||
    !m ||
    m.docked ||
    !r?.pulse ||
    r.pulse < 1 ||
    r.pulse > 21 ||
    !Number.isInteger(r.pulse) ||
    !(r.radius > 0) ||
    !['idle', 'cruise', 'approach', 'hold', 'orbit', 'attack'].includes(m.action)
  )
    return null
  if (m.speed && !m.helm?.motion) return null
  const pos = helmVector(m.helm, 'position') || [me.x * 1000, me.y * 1000, (me.z || 0) * 1000]
  const drift = helmVector(m.helm, 'motion') || [0, 0, 0]
  const offset = [r.x, r.y, r.z || 0].map((x, i) => pos[i] - 1000 * x)
  const now = Math.hypot(...offset) - 1000 * r.radius
  const time = step * r.pulse
  // For a fixed thrust direction u, the final offset is A + B u.
  // A is the exponentially damped drift (including hot mass on expiry)
  // and B is nonnegative and independent of u. The maximum distance
  // is attained by steering along A, even on a crossing trajectory.
  const hot = Math.min(time, pulseLeft(m))
  const carry = (k, span) => -k * Math.expm1(-span / k)
  const travel =
    (hot ? carry(tau(d, true), hot) : 0) +
    (hot ? Math.exp(-hot / tau(d, true)) : 1) * carry(tau(d), time - hot)
  const aim = offset.map((v, i) => v + travel * drift[i])
  const length = Math.hypot(...aim)
  // A parked ship may only have its 10 m public cell. At the centre,
  // do not allow that rounding error to choose an arbitrary direction.
  const precision = m.helm?.position ? 0.002 : Math.sqrt(75)
  const face = indicatedAxis(me.face) || { x: 0, y: 1, z: 0 }
  const axis = length > precision ? aim.map((x) => x / length) : [face.x, face.y, face.z]
  if (![...axis, now].every(Number.isFinite)) return null
  const preview = speedForecast(d, proposedCruise(m, axis), me, 100, undefined, probe)
  if (!preview) return null
  if (preview.at <= r.pulse) return { now, precision, cut: preview.cut }
  const end = preview.course[r.pulse]
  const margin = (range3(end, r) - r.radius) * 1000
  return { now, precision, axis, margin, end }
}

export function pulseCourse(s) {
  const r = s.scene?.rift,
    drive = s.brief?.stats?.drive
  if (!r?.pulse || !drive || !s.features?.inertia || !s.throttle || !s.me) return null
  const local = s.throttle.inspect(s, drive, 100)
  if (local.status) return { cut: local.status }
  return flightOut(drive, s.self, s.me, r, local.probe)
}

export function turnOut(s, toast) {
  const plan = pulseCourse(s)
  if (!plan?.axis) return toast(plan?.cut || '脉冲已结束或当前无法改变航向', false)
  if (s.throttle.parallel(plan.axis, 100)) toast('向外全速巡航 · 按空格收回推力')
}
// At the start of a 21-tick warning, from rest and on a clear line.
// This uses the same fitted drive and full-power integration as flightOut.
// It neither engages the drive nor simulates enemy actions.
export function pulseTrial(d, level) {
  if (!d || ![1, 2, 3].includes(level)) return null
  const center = { x: 0, y: 0, z: 0 },
    radius = 4100 + 600 * level
  const r = { ...center, radius: radius / 1000, pulse: 21 }
  const result = (boostTicks) => {
    const plan = flightOut(d, { action: 'idle', boostTicks }, center, r)
    if (!plan) return null
    return { margin: plan.margin, metres: radius + plan.margin }
  }
  const free = result(0),
    boost = result(30)
  if (!free || !boost) return null
  return { radius, free, boost, cost: d.cost }
}
