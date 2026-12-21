// Weather is evaluated at an absolute planet position and server time.
// Flights starting at different instants share the same front. The
// visible drops are local and do not need a network particle stream.
import { dot3, unitPoint, smooth, mix, tau } from './geodesy.js'

export const hasRain = (chart) =>
  !!(chart && !chart.broken && chart.air > 0 && (chart.terrain === 7 || chart.terrain === 0))
export const trialSkies = { auto: '随行星', clear: '晴间多云', drizzle: '细雨', squall: '骤雨' }
const settings = { clear: [0, 0, 0], drizzle: [0.28, 0.64, 0.68], squall: [0.97, 0.984, 0.975] }
// Radians per metre along the three fixed axes. The two largest
// waves steer a belt, the two smaller ones break it into showers.
const axes = [
  [0.000638, 0.000282, -0.000451],
  [-0.001371, 0.001553, 0.000647],
  [0.004068, 0.001007, 0.00283],
  [0.006961, -0.01103, 0.008562],
]
const periods = [701, -367, 158, 71]
export const frontTerms = axes.map((a) => a.join(','))
function phaseAt(chart, at, seconds) {
  const p = unitPoint(at, chart.radius)
  let s = chart.seed >>> 0
  return axes.map((a, i) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return (dot3(a, p) + tau * (s / 4294967296 - (seconds % periods[i]) / periods[i])) % tau
  })
}
export function pressure([a, b, c, d]) {
  const { cos, sin } = Math
  return (
    0.474 +
    0.308 * sin(a + 0.34 * cos(b)) +
    0.179 * cos(b - 0.31 * sin(c)) +
    0.129 * sin(c + 0.3 * cos(d)) +
    0.049 * cos(d)
  )
}
function rain(p) {
  return smooth((p - 0.59) / 0.31)
}
function earlier(phase, age) {
  return pressure(phase.map((v, i) => v + (age * tau) / periods[i]))
}
export function groundWeather(chart, at, seconds) {
  const phase = phaseAt(chart, at, seconds)
  const p = pressure(phase)
  const strength = rain(p)
  const cloud = smooth((p - 0.358) / 0.431)
  // Retain water from the previous few minutes. Evaluate a decaying
  // history at the ground point, so turning, warping in or hiding the tab
  // doesn't dry the surface or drag a puddle behind the camera.
  let soak = 0
  for (let age = 0; age <= 225; age += 15) soak += rain(earlier(phase, age)) * Math.exp(-age / 85)
  return { seconds, phase, strength, cloud, wet: 1 - Math.exp(-soak * 0.65) }
}
const raining = (amount) => amount >= 0.018
export function rainfallLabel(amount, cloud) {
  if (!raining(amount)) return cloud > 0.72 ? '阴天' : cloud > 0.31 ? '多云' : '晴间多云'
  return amount < 0.36 ? '细雨' : amount < 0.72 ? '阵雨' : '骤雨'
}
export function localOutlook(w) {
  if (!w) return ''
  const label = rainfallLabel(w.strength, w.cloud)
  if (w.preset !== 'auto') return label + (w.wet > 0.28 ? ' · 地表湿润' : ' · 地表干燥')
  for (let lead = 15; lead <= 240; lead += 15) {
    const p = earlier(w.phase, -lead)
    if (raining(rain(p)) !== raining(w.strength)) {
      return label + ' · 原地约 ' + lead + ' 秒后' + (raining(w.strength) ? '停雨' : '有雨')
    }
  }
  return label + ' · 原地未来 4 分钟' + (raining(w.strength) ? '持续有雨' : '无雨')
}
// Blend the weather of a training flight without depending on display
// rate. Leaving a preview returns to the current moving field.
export function localWeather(chart) {
  if (!hasRain(chart)) return () => null
  let target, start, previous, last
  return (at, h, clock) => {
    if (!Number.isFinite(clock?.seconds)) return (last = null)
    const { seconds } = clock
    const mode = Object.hasOwn(settings, clock.preset) ? clock.preset : 'auto'
    if (mode !== target) {
      start = seconds
      previous = last
      target = mode
    }
    const w = groundWeather(chart, at, seconds)
    const u = previous ? smooth((seconds - start) / 3.4) : 1
    const values = settings[target]
    for (const [i, key] of ['strength', 'cloud', 'wet'].entries()) {
      const value = values ? values[i] : w[key]
      w[key] = u < 1 ? mix(previous[key], value, u) : value
    }
    w.field = mix(previous?.field ?? 0, values ? 0 : 1, u)
    w.preset = target
    w.falling = w.strength * (1 - smooth((h - 2370) / 1540))
    w.dim = w.cloud * (1 - smooth((h - 3190) / 3420))
    if (u === 1) previous = undefined
    last = w
    return w
  }
}
