// Kilometres. A browser has one active server connection. Keep every
// plotting tool, draft validation and arrival button on the same edition
// of the flight envelope, including reconnects to pre-extension servers.
// The server uses full 3D precision. A public anchor and the observing
// ship can each have up to 5 metres of rounding error on each axis.
import { inRuinRange, ruinNumber } from './berthspec.js'
import { complex, reachKind } from './reach.js'
import { onChord } from './midcourse.js'
import { positionLimitKM, positionEnvelope } from './positionlimit.js'
export const slipSpan = 150
export const jumpRange = 2.5

// Close to the boundary, a one-decimal place label alone could imply
// immediate transit on both sides of the sphere. Keep the user's action
// available for automatic approach. A server tick makes the final decision.
export function gateReadout(e, ticks = 0) {
  if (!e?.rimM || e.kind !== 'gate' || !Number.isFinite(e.distance)) return null
  const left = Math.max(0, e.distance - jumpRange)
  const inside = left <= .000001
  const metre = (km) => Math.max(1,Math.round(km * 1000)) + ' m'
  const range = Math.abs(e.distance - jumpRange) <= .05 || Math.abs(e.distance - slipSpan) <= .05
    ? e.distance.toFixed(3) + ' km' : e.distance.toFixed(2) + ' km'
  const status = inside ? '已进门区' : '还差 ' + (left < 1 ? metre(left) : left.toFixed(2) + ' km')
  const next = ticks ? '返跳等待 ' + (ticks/5).toFixed(1) + ' 秒' : inside ? '可以过门' :
      e.distance >= slipSpan ? '先校准滑跃，再过门' : '先接近，再过门'
  return {
    state: inside ? ticks ? 'waiting' : 'inside' : 'approach',
    line: '距门缘 ' + range + (e.distance <= 3.5 ? ' · ' + status : ''),
    detail: ['距门缘 ' + range,'过门范围 2.50 km',status,next].join(' · '),
  }
}
export function slipBlock(e, energy, orbit=0) {
  if (complex(orbit) || reachKind(orbit)===11) return '局域干涉 · 无法在区域内滑跃'
  if (e.kind === 'asteroid' && !(e.hp > 0)) return '矿脉已枯竭'
  // Gate coordinates are exactly representable in the coarse grid.
  // Near the two thresholds the server also supplies our mm-level fix.
  const uncertainty = e.kind === 'gate' && e.rimM ? .000001 : .018
  if (!(e.distance >= slipSpan - uncertainty)) return '滑跃至少需要 150 km，按 Q 接近'
  if (energy < 35) return '滑跃需要 35 点能量'
  return ''
}
// One local action on every input surface. The short warp deliberately
// uses a 2 km arrival even if S has been preset for a distant orbit.
// Reaching the wreck only enables inspection. Loading still needs a quote.
export function ruinOrder(m, e) {
  if (!ruinNumber(e)) return
  if (e.badge === '已拾空') return { label: '已拾空', why: '现场物资已拾空' }
  if (m?.docked) return { label: '离港', why: '拾取前请先离港' }
  if (m?.action === 'slip') return { label: '滑跃中', why: '抵达后才能拾取' }
  if (inRuinRange(e)) return { label: '拾取', op: 'open', detail: '查看废墟中的物资，确认后装入本舰' }
  const fixed = Math.ceil((m?.systems?.anchor || 0) / 5)
  if (fixed > 0) return { label: '固定中', why: '舰体固定，' + fixed + ' 秒后可推进', seconds: fixed }
  if (m?.target === e.id && m.action === 'align') {
    const seconds = Math.ceil((m.alignment?.left || 0) / 5)
    return { label: '校准中', why: '正在校准滑跃' + (seconds ? '，约 ' + seconds + ' 秒后起跳' : ''), seconds }
  }
  if (m?.target === e.id && m.action === 'approach')
    return { label: '接近中', why: '距废墟外缘 2,500 米内可拾取' }
  if (e.distance >= slipSpan)
    return { label: '抵近', op: 'slip', detail: '滑跃至废墟外缘 2 km，消耗 35 能量' }
  return { label: '抵近', op: 'approach', detail: '常规推进至废墟外缘 1 km，2,500 米内可拾取' }
}

export let localLimitKM = 192
export let maxArrivalKM = 100
// Structural envelope in whole metres, matched against all three
// compiled gate meshes in tests/gatevolume.mjs. A live grid sends
// its own rimM, older servers use the historical centre datum.
export const gateRadii = Object.freeze([1333,2085,2287])
export let gateRim = true
export let solidApproach = true
export let gradualBerth = true
export function serverBounds(features, chart, system) {
  gateRim = !!features?.gateRim
  solidApproach = !!features?.solidApproach
  gradualBerth = !!features?.berthing
  localLimitKM = features?.outerRange ? 192 : 48
  const way = system?.orbit ?? 0
  if (chart && system && system.id >= 0 && system.id < chart.stride && (way < 48 || onChord(way))) {
    const radius = (way < 48 ? chart.inset?.[system.id + way * chart.stride] : undefined) ?? chart.maximum
    if (Number.isInteger(radius) && radius >= 192 && radius <= positionLimitKM) localLimitKM = radius
  }
  const bound = positionEnvelope(way)
  if (bound > positionLimitKM && system.id >= 0 && system.id < chart?.stride
    && Number.isInteger(chart.harbor) && chart.harbor >= 192 && chart.harbor <= bound) {
    localLimitKM = chart.harbor
  }
  maxArrivalKM = features?.outerRange ? 100 : 40
}
