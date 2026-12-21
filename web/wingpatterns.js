// The helm predicts local offsets only. The server computes every seat
// again at release and may translate the fleet for receiving traffic.
import { cross, delta, distance, dot, unit, waypoint } from './orbitalframe.js'
export const wingShapes = ['集结', '球阵', '平阵', '幕墙', '箭阵', '保持相对位置']
export const wingSteps = [1, 2, 3, 4, 5, 10]
export const wingCount = 12
export const grades = ['0', 'I', 'II', 'III', 'IV', 'V']
export const fixedPitch = (n) => n >= 2 && n <= 4

export function wingPreset(v) {
  const shape = wingShapes[v.wingShape] ? Number(v.wingShape) : 0
  const size = wingSteps.includes(v.wingSize / 10) ? v.wingSize : 10
  const gap = wingSteps.includes(v.wingGap) ? v.wingGap : 1
  if (shape === 1) return { shape, size }
  if (fixedPitch(shape)) return { shape, size, gap }
  return { shape }
}
export function wingLevel(q) {
  return Math.max(0, wingSteps.indexOf(q.size / 10), wingSteps.indexOf(q.gap))
}
export function wingTraining(q, ranks) {
  if (!q.shape) return ''
  if (!ranks) return '正在读取领航技能'
  if (q.shape > ranks[0]) return '需要阵型领航 ' + grades[q.shape]
  const n = wingLevel(q)
  return n > ranks[1] ? '需要阵列统筹 ' + grades[n] : ''
}
export function wingLabel({ shape, size, gap }) {
  return [wingShapes[shape], size && size + ' km', gap && '间距 ' + gap + ' km'].filter(Boolean).join(' · ')
}
export function wingStamp(plan) {
  return [plan.shape, plan.size || 0, plan.gap || 0].join('/')
}

function closeSeat(i) {
  const sign = i % 2 ? 1 : -1,
    pair = Math.floor((i - 1) / 2)
  const angle = sign * ([0.202, 0.403, 0.606, 0.204, 0.408][pair] || 0)
  const rise = i === 0 ? 0.145 : i === 11 ? -0.145 : [0.229, 0.312, 0.396, -0.22, -0.295][pair]
  return [Math.cos(rise) * Math.sin(angle), Math.sin(rise), Math.cos(rise) * Math.cos(angle)].map(
    (x) => x * 7.8,
  )
}

export function wingOffset({ shape, size, gap: g }, i) {
  if (!i) return [0, 0, 0]
  const s = size / 2,
    sign = i % 2 ? 1 : -1
  if (shape === 1) {
    const n = wingCount - 1,
      k = ((i - 1) * 5) % n,
      y = 1 - (2 * k + 1) / n,
      phi = k * Math.PI * (3 - Math.sqrt(5))
    const xz = Math.sqrt(1 - y * y),
      r = s * Math.cbrt((1 + ((i * 7) % n)) / n)
    return [xz * Math.cos(phi) * r, y * r, xz * Math.sin(phi) * r]
  }
  if (shape === 2 || shape === 3) {
    const span = Math.max(s, 2 * g)
    const [x, t] = [
      [span, 0],
      [span, -span],
      [span, span],
      [span - g, -span],
      [span - g, span],
      [0, span],
    ][Math.floor((i - 1) / 2)]
    return shape === 3 ? [sign * x, -t, 0] : [sign * x, 0, t]
  }
  if (shape === 4) {
    if (i === wingCount - 1) return [0, 0, Math.max(s, g * 5)]
    const row = Math.ceil(i / 2)
    return [sign * row * Math.max(g / 2, s / 5), 0, row * Math.max(g, (s / 5) * 0.65)]
  }
  if (shape === 5) return null
  return delta(closeSeat(i), closeSeat(0))
}

// The grid's second axis points north, the orbital chart's points south.
export function relativeSeat(star, leg, origin, target) {
  if (!origin || !target) return null
  const axis = delta(waypoint(star.ways[leg.from]), waypoint(star.ways[leg.to]))
  axis[1] *= -1
  const aft = unit(axis)
  const right = Math.hypot(aft[0], aft[1]) < 1e-9 ? [1, 0, 0] : unit([-aft[1], aft[0], 0])
  const offset = [target.x - origin.x, target.y - origin.y, (target.z || 0) - (origin.z || 0)]
  return [dot(offset, right), dot(offset, cross(aft, right)), dot(offset, aft)]
}

export function relativeJoinHint(s, route) {
  if (route.formation?.shape !== 5 || !route.ref || route.members.some((r) => r.pilot === s.id)) return ''
  const leader = route.members[0]?.pilot
  const origin = s.scene.entities?.find((e) => e.id === leader)
  const self = s.scene.entities?.find((e) => e.id === s.id)
  if (!origin || !self) return ''
  const km = Math.hypot(self.x - origin.x, self.y - origin.y, (self.z || 0) - (origin.z || 0))
  return km > 200 ? '距领航舰 ' + Math.ceil(km * 10) / 10 + ' km · 请先接近至 200 km 内' : ''
}

export function wingDots(s, star, route, plan) {
  const trip = route.trip ? s.self.wing : null,
    signed = trip?.seats || route.members || []
  const active = Boolean(route.ref || trip)
  const own = signed.findIndex((q) => q.pilot === s.id)
  const me = active
    ? own >= 0
      ? own
      : route.countdown ||
          route.system !== s.scene.sector.id ||
          route.from !== (s.scene.sector.orbit || 0) ||
          s.self.docked
        ? -1
        : signed.length
    : 0
  const live = plan.shape === 5
  const index = new Map(s.scene.entities?.map((e) => [e.id, e]))
  const crew = s.fleet.members || []
  const owner = signed[0]?.pilot || s.id
  const offsets = (trip?.plot || s.fleet.wingPlot)?.offsets
  const candidates = active
    ? []
    : crew
        .filter((x) => x.id !== s.id && index.has(x.id) && !index.get(x.id).docked)
        .sort((a, b) => a.seat - b.seat)
  const n = active ? Math.max(signed.length, me + 1) : live ? candidates.length + 1 : wingCount
  const used = new Set(signed.map((d, i) => d.number || i + 1))
  let next = 1
  while (used.has(next)) next++
  const dots = []
  for (let i = 0; i < Math.min(wingCount, n); i++) {
    const id = signed[i]?.pilot || (i === me ? s.id : live ? candidates[i - 1]?.id : null)
    const slot = (signed[i]?.number || (active && i >= signed.length ? next : i + 1)) - 1
    let at = wingOffset(plan, slot)
    if (live && i) {
      at = offsets?.[i]?.map((x) => x / 1000) || relativeSeat(star, route, index.get(owner), index.get(id))
      if (!at) continue
    }
    dots.push({
      i: slot,
      at,
      name: crew.find((e) => e.id === id)?.name || index.get(id)?.name || '',
      self: i === me,
      pending: active && i >= signed.length,
      vacant: !active && i > 0 && !live,
      ready: signed[i]?.ready || !!trip,
      far: live && distance(at) > 200,
    })
  }
  return dots
}
