// Kilometres. A browser has one active server connection. Keep every
// plotting tool, draft validation and arrival button on the same edition
// of the flight envelope, including reconnects to pre-extension servers.
// The server uses full 3D precision. A public anchor and the observing
// ship can each have up to 5 metres of rounding error on each axis.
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
