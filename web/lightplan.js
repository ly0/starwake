// All distances here are metres, elapsed time is in server steps.
// The preview is an instrument, never a client-supplied flight path.
import { glide, step, tau, stopFloor } from './propulsion.js'

export const beacons = ['初灯', '慢行水道', '越潮']
export const payment = [1200, 2200, 3200]
export const ribbons = ['未达标', '铜标', '银标', '金标']
export const flyingLights = (r) => r?.stage === 'power' || r?.stage === 'glide'

const empty = () => ({ mark: 0, min: 0 })
const stepsFor = (s) => Math.ceil(5 * s - 1e-9)
function integrate(state, d, n, pct, hot) {
  const dt = n * step,
    T = tau(d, hot)
  const want = (hot ? d.peak : d.cruise) * pct * 0.01
  const delta = -(want - state.v) * Math.expm1(-dt / T)
  state.x += want * dt - delta * T
  state.v += delta
}
export function lightPlan(d, index) {
  const gates = [empty(), empty()]
  if (!index)
    return {
      index,
      target: 10800,
      gates: [
        { mark: 4050, min: Math.min(280, Math.floor((d.cruise * 65) / 100), Math.floor(4800 / tau(d))) },
        empty(),
      ],
      cost: 0,
    }
  const b = { x: 0, v: 0 }
  if (index === 1) {
    const k = tau(d)
    const full = stepsFor(Math.max(3.4, k * 1.25)),
      slow = stepsFor(Math.max(3.4, k * 1.7))
    integrate(b, d, full, 100, false)
    gates[0] = { mark: Math.round(b.x), min: Math.floor(b.v * 0.88) }
    integrate(b, d, 5, 100, false)
    integrate(b, d, slow, 45, false)
    gates[1] = {
      mark: Math.round(b.x),
      min: Math.floor(b.v - 0.09 * d.cruise),
      max: Math.ceil(b.v + 0.09 * d.cruise),
    }
    return {
      index,
      target: Math.floor((d.cruise * ((full + 5) * 100 + (slow + 17) * 45) + 250) / 500),
      gates,
      cost: 0,
    }
  } else {
    integrate(b, d, 23, 100, true)
    gates[0] = { mark: Math.round(b.x), min: Math.floor(b.v * 0.87) }
    integrate(b, d, 7, 100, true)
    integrate(b, d, 18, 100, false)
  }
  return { index, target: Math.round(b.x + b.v * tau(d)), gates, cost: index === 2 ? d.cost : 0 }
}
export function hasPassed(g, v) {
  return v > 0 && v >= g.min && (!g.max || v <= g.max)
}
// Predict a cut at one of the next whole steps. The requested power
// remains constant until the cut, even as a pulse expires. Rounding the
// HUD speed to whole m/s here could shift the predicted stop by metres.
export function lightForecast(r, d, speed, percent, pulse) {
  const current = { x: r.at * 0.001, v: speed }
  const k = tau(d)
  const t = glide(d, speed, pulse / 5)
  const projected = current.x + t.metres
  const now = { point: projected, offset: projected - r.target, coast: t.metres, seconds: t.time }
  if (r.stage !== 'power' || !percent) return now
  const cut = Object.assign({}, current)
  const stopAt = (n) => {
    cut.x = current.x
    cut.v = current.v
    const active = Math.min(n, pulse)
    if (active) integrate(cut, d, active, percent, true)
    if (n > active) integrate(cut, d, n - active, percent, false)
    return cut.x + glide(d, cut.v, Math.max(0, pulse - n) / 5).metres
  }
  // After the pulse the continuous asymptote advances by commanded
  // speed per second. Solve directly for long slow runs, or bisect if
  // the cut falls in the pulse. The terminal threshold is checked below.
  let n = 0
  if (projected < r.target) {
    const end = stopAt(pulse)
    if (end <= r.target) {
      n = pulse + Math.floor((r.target - cut.x - k * cut.v) / (step * d.cruise * percent * 0.01))
    } else {
      let a = 0,
        b = pulse
      while (b - a > 1) {
        const m = (a + b) >> 1
        if (stopAt(m) < r.target) a = m
        else b = m
      }
      n = a
    }
  }
  // Cutting the exponential tail below the stop threshold removes up
  // to tau * stopFloor metres. At e.g. 1% thrust on a heavy hauler that
  // corresponds to more than two whole commands after the asymptote.
  const tail = Math.ceil((k * stopFloor) / (step * d.cruise * percent * 0.01))
  let best = Infinity
  for (let i = Math.max(n - 1, 0); i <= Math.max(1, n + 2 + tail); i++) {
    const point = stopAt(i)
    const miss = Math.abs(point - r.target)
    if (miss < best) {
      best = miss
      now.left = i
      now.cut = cut.x
      now.closest = point
      now.peak = cut.v
    }
  }
  return now
}
