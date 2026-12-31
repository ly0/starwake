import { ruinNumber } from './berthspec.js'
import { labModel, operationModel } from './sortietags.js'
import { stationRadii, stationElevations, serviceBay } from './stationgauge.js'
// Shared drawing conventions for the external camera and the local map.
// Gameplay still measures the distance to the port beacon or gate entrance.
const radii = {
  fieldProbe: .001,bomb:.004,defender:.0016,
  ferry: 0.35,
  beacon: 0.19,
  siphon: 0.46,
  gate: 1.45,
  asteroid: 0.63,
  echo: 0.21,
  breach: 2.94,
  wreck: 0.27, flotsam:.17,
  drone: 0.034,
  hole: 1.92,
  rail: 1.4,
  pylon:1.67,
  coffer:.38,remnant:.3,
  archive:.62,
  quarry:.52,
  cloud:2.4,
  relay: 0.66,
}
const facilityScales = [1, 3.1, 3, 4.2, 3.68, 2.85]
const tiers = [0.924, 1.093, 1.164]
export const initialYaw = 0.65
export const isFighterWing = e => e.kind === 'drone' && e.variant >= 6713 && e.variant < 6807
// Distance to the tangent of a sphere. Pixel sizes refer to the unobscured
// operator viewport, even when the renderer fills a larger canvas.
export function wingRange(radius, height, aperture, fov) {
  const focal = 0.5 * height / Math.tan(fov * Math.PI / 360)
  return radius * Math.hypot(1, 2 * focal / Math.max(1, aperture))
}
export function objectScale(e, tier = e.kind === 'station' ? (e.style ?? e.variant ?? 0) : 0) {
  if (labModel(e)) return (e.rimM || 285) / 1000
  if (operationModel(e)) return (e.rimM||240)/1000
  if (e.kind === 'station') return stationRadii[tier] * 0.001
  if (e.kind === 'beacon' && (e.variant === 7316 || e.variant === 7317)) return .89
  if(e.kind==='billow')return (e.livery||9)*.86
  if (e.kind==='habitat'||e.kind==='depot'||ruinNumber(e))return Math.max(.05,(e.rimM||650)/1000)
  if (e.kind==='drone'&&e.variant>=5000)return isFighterWing(e) ? .082 : .028
  if (e.kind === 'gate') return radii.gate * tiers[tier]
  if (e.kind === 'landmark') return facilityScales[e.variant] || 1
  return radii[e.kind] || 0.2
}
export function installedYaw(e, sector, way) {
  if (e.kind === 'beacon' && e.variant === 9182) return 0
  if((e.kind==='habitat' || ruinNumber(e)) && e.variant>=5332 && e.variant<=5343 && e.face?.[0]) return Math.PI - e.face[0] * Math.PI / 18000
  if (e.kind === 'station') {
    const x = Math.sign(e.x)*Math.round(Math.abs(e.x)*100)
    const y = Math.sign(e.y)*Math.round(Math.abs(e.y)*100)
    return x === -700 && y === 500 ? initialYaw : Math.atan2(-x, y)
  }
  return initialYaw
}
// Ship, station and chart coordinates meet at the transponder. Return
// the installed outward normal in camera coordinates (east, up, south).
export function portNormal(e, tier = e.style ?? e.variant ?? 0) {
  const yaw = installedYaw(e)
  const pitch = stationElevations[tier] * Math.PI / 180
  const c = Math.cos(pitch)
  return [Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c]
}
const axis = [-2.43, 0.44, -1.74]
const zero = [0, 0, 0]
export function modelOffset(e, tier) {
  if (e.kind === 'station') {
    const range = objectScale(e, tier) + (serviceBay.lead - serviceBay.setback) * .001
    return portNormal(e, tier).map(n => -n * range)
  }
  if (e.kind === 'landmark') {
    const scale = e.variant === 3 ? 1.86 : 1.24
    return [axis[0] * scale, e.variant === 4 ? 1.05 : 0.62, axis[2] * scale]
  }
  return zero
}
export function plateWidth(kind, i) {
  if (kind === 'port') return 2.68
  if (kind === 'gate') return 2.75
  if (kind === 'site') return i === 1 ? 9.4 : 3.25
  return 12.5
}

// The gate's illuminated disk lies in the assembly's XZ plane. Share
// the actual assembly angles with the desk's default camera.
export function archAngles(tier) {
  return [-Math.PI / 2 + [0.082, -0.14, 0.11][tier], 0.068, [0.41, 0.42, -0.16][tier]]
}
export function archNormal(tier, yaw) {
  const [a, b, c] = archAngles(tier)
  const x = -Math.sin(c) * Math.cos(b)
  const y = Math.cos(c) * Math.cos(a) - Math.sin(c) * Math.sin(b) * Math.sin(a)
  const z = Math.cos(c) * Math.sin(a) + Math.sin(c) * Math.sin(b) * Math.cos(a)
  return [x * Math.cos(yaw) + z * Math.sin(yaw), y, z * Math.cos(yaw) - x * Math.sin(yaw)]
}
