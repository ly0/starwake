// Dry districts and their wet counterparts share the pressure field.
// The airborne load is distinct from cloud shading and precipitation.
import { mix, smooth, unitPoint, tau, basis } from './geodesy.js'
import { groundWeather } from './rainfield.js'

export const windSkies = { auto: '随行星', clear: '无沙尘', drift: '贴地扬沙', gust: '浓沙幕' }
const densities = { clear: 0, drift: 0.446, gust: 1 }
export const hasSand = (chart) => !!(chart && chart.terrain === 5 && chart.air > 0 && !chart.broken)
export function sandReport(s, detail = false) {
  const air = s.load < 0.064 ? '空气清澈' : s.load < 0.369 ? '轻尘' : s.load < 0.707 ? '贴地扬沙' : '浓沙幕'
  if (!detail) return s.above ? '近地 · ' + air : air
  return (s.preset === 'auto' ? '行星实况' : '演习预设') + ' · ' + air
}
// Move the large swirls by rotating a field on the sphere. The axis
// shares the planet's north pole, so advection stays finite at latitude
// 90 degrees and the two copies of the date line join exactly.
// The smaller eddies break up in the local surface wind.
export function dustFrame(chart, at, seconds) {
  const phase = tau * ((chart.seed >>> 0) / 4294967296)
  const speed = 2.6 + 4.7 * Math.min(1, chart.air)
  const period = (tau * chart.radius) / speed
  const offset = (seconds % period) * speed + 12.33 * Math.sin(0.157 * seconds + phase)
  const point = [at[0], at[1] - offset / chart.radius]
  const frame = basis(point)
  const center = unitPoint(point, chart.radius)
  return { origin: center.map((x) => x % 2048), e: frame.e, n: frame.n, u: frame.u }
}

export function sandBelt(chart) {
  if (!hasSand(chart)) return null
  let before = 0,
    target,
    start,
    last
  return (at, h, clock, wind) => {
    if (!Number.isFinite(clock?.seconds)) return null
    const { seconds } = clock
    const mode = Object.hasOwn(densities, clock.preset) ? clock.preset : 'auto'
    if (mode !== target || (last && seconds < last.seconds)) {
      before = last?.load
      start = seconds
      target = mode
    }
    const front = groundWeather(chart, at, seconds)
    const auto = Math.min(
      1,
      (0.085 + 0.427 * front.cloud + 0.445 * front.strength) * Math.min(1, chart.air * 2.37),
    )
    const load = mix(
      before ?? densities[target] ?? auto,
      densities[target] ?? auto,
      smooth((seconds - start) / 3.4),
    )
    last = { sand: true, seconds, preset: target, load, wind: wind || [0, 0], above: h > 3550, rain: 0 }
    return last
  }
}
