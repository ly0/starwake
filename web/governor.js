import { tau, topSpeed } from './propulsion.js'
import { wingPace, circleBudget, powerNeeded } from './wingpace.js'
import { sectionOf, rim } from './spatial.js'

export const regulated = (s) =>
  s.features?.trim &&
  (['approach', 'orbit', 'hold'].includes(s.self?.action) ||
    (s.features.guidedDrive && s.self?.action === 'mine'))
export const selectedPower = (m, other = 0) =>
  m?.action === 'cruise' ? Number(m.target) : m?.helm?.percent || other
export function governorTitle(m) {
  if (m.action === 'orbit') return '环绕 ' + m.orbitKm + ' km'
  if (m.action === 'hold') return '保持 ' + m.orbitKm + ' km'
  if (m.action === 'mine') return m.sensors?.extracting ? '采矿作业' : '接近矿脉'
  return '接近目标'
}
// Circular steady state in m/s, including the reserve for vertical
// correction. This is for the plane of a fixed target in still space.
// The discrete solver in the simulator tracks a regular polygon.
export function circleStats(d, limit, radius, hot = false) {
  const k = tau(d, hot),
    r = radius * 1000
  const ratio = (k * limit) / r
  const aim = 0.96 * limit * Math.sqrt(2 / (1 + Math.sqrt(1 + 4 * ratio * ratio)))
  // Exact endpoint speed on the 5 Hz polygon. The approximated
  // tangential speed used to set angular pace is not its magnitude.
  const angle = (aim * 0.2) / r,
    coeff = 0.2 / -Math.expm1(-0.2 / k) - k
  const scale = Math.hypot(0.2 + coeff * (Math.cos(angle) - 1), coeff * Math.sin(angle))
  const speed = (r * 2 * Math.sin(angle / 2)) / scale
  const angular = (0.2 * Math.sin(angle)) / (scale * scale)
  return { speed, angular, period: (0.4 * Math.PI) / angle }
}
export function circlePace(d, limit, radius, hot = false) {
  return circleStats(d, limit, radius, hot).speed
}
export function controlAdvice(s) {
  const m = s.self
  const object = s.entities?.find((e) => e.id === m.target)
  const r = object && s.me ? Math.max(0, sectionOf(object, s.me).range - rim(object) - rim(s.me)) : null
  const range = r == null ? '' : '相距 ' + r.toFixed(2) + ' km　'
  const label = (text, shortfall = false) => ({ text: range + text, shortfall })
  const moving = wingPace(s, object)
  if (moving) {
    const peak = topSpeed(s)
    const cap = (peak * selectedPower(m, 100)) / 100
    const relative = object.vector?.speed
    const spare = circleBudget(moving, cap)
    if (m.action !== 'orbit' && relative < 1 && Math.abs(r - (m.action === 'hold' ? m.orbitKm : 1)) < 0.02)
      return label('已同速 · 保持间距')
    if (!spare) {
      const n = powerNeeded(moving, peak)
      return label(n > 100 ? '目标过快 · 无法追平' : '限速偏低 · 建议 ≥ ' + n + '%', true)
    }
    if (m.action === 'orbit') {
      const speed = circlePace(s.brief.stats.drive, spare, m.orbitKm + rim(object) + rim(s.me), m.boost > 0)
      return label('稳态相对约 ' + Math.round(speed) + ' m/s')
    }
    return label('目标航速 ' + Math.round(moving.speed) + ' m/s')
  }
  if (m.action === 'orbit') {
    const lift = Math.max(0, m.helm?.lift || 0)
    const slant = m.orbitKm + rim(object) + rim(s.me)
    const speed = Math.round(
      circlePace(
        s.brief.stats.drive,
        (topSpeed(s) * selectedPower(m, 100)) / 100,
        Math.sqrt(Math.max(0, slant ** 2 - (lift / 1000) ** 2)),
        m.boost > 0,
      ),
    )
    return label((lift ? '避让坞口 ↑ ' + lift + ' m · 稳态约 ' : '静止目标稳态约 ') + speed + ' m/s')
  }
  if (m.action === 'hold') return label('限速调整不改变保持距离')
  return label('到达前自动制动')
}
