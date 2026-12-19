// Immutable snapshots for fitting rehearsals. Velocities and distances
// here are m/s and m. Like the helm, this bench never updates pilot state.
import { step, tau, rangeLabel } from './propulsion.js'

const angles = 180 / Math.PI
const floor = 0.5
const time = (t) => t.toFixed(1) + ' s'
const speed = (v) => Math.round(v).toLocaleString('en-US') + ' m/s'
const turn = (p) => Math.atan2(Math.abs(p.vx), p.vy) * angles
const rounded = (d) => Math.ceil(d / step - 1e-8) / 5
export const scenarios = {
  start: {
    title: '起步',
    description: '从静止全推力起步。圆点标记达到各自巡航上限 75% 的时刻。',
    duration: (k) => Math.max(6, k * 3.8),
    heading: '至 75%',
    event: (p, d) => p.vx >= d.cruise * 0.75,
  },
  coast: {
    title: '断推',
    description: '从各自巡航上限切断推力。余速低于 0.5 m/s 后静止。',
    duration: (k, d) => k * Math.log(d.cruise / floor) + step,
    heading: '滑行余程',
    event: (p) => p.speed === 0,
    value: (p) => rangeLabel(p.walk),
  },
  surge: {
    title: '增压',
    description: '从静止全推力起步并增压六秒。进入常规推进后，质量和速度上限一起恢复。',
    duration: (k) => Math.max(12, 6 + 3.25 * k),
    heading: '第 6 秒',
    event: (p) => p.t >= 6,
    value: (p) => speed(p.speed),
  },
  reverse: {
    title: '掉头',
    description: '满速时反向全推。纵轴表示原方向上的速度，负值表示已掉头。',
    duration: (k) => Math.max(6, k * 3.8),
    heading: '反向至 75%',
    event: (p, d) => p.vx <= -0.75 * d.cruise,
  },
  corner: {
    title: '转向 90°',
    description: '由东向北转弯。两轴等比例，圆点标记航速方向进入正北 5° 以内的位置。',
    duration: (k) => Math.max(6, k * 3.35),
    heading: '转向至 5°',
    event: (p) => turn(p) <= 5,
  },
}

export function bench(d, mode, duration) {
  const spec = scenarios[mode]
  let vx = ['start', 'surge'].includes(mode) ? 0 : d.cruise,
    vy = 0,
    x = 0,
    y = 0,
    walk = 0
  let at,
    peak = 0
  const points = []
  const corner = mode === 'corner'
  const ticks = Math.round(duration / step)
  for (let i = 0; i <= ticks; i++) {
    const hot = mode === 'surge' && i < 30
    const limit = hot ? d.peak : d.cruise
    const ux = mode === 'coast' || corner ? 0 : mode === 'reverse' ? -limit : limit,
      uy = corner ? limit : 0
    const k = tau(d, hot)
    const v = Math.hypot(vx, vy)
    const p = { x, y, vx, vy, t: i / 5, walk, speed: v, hot }
    if (!at && spec.event(p, d)) at = p
    peak = Math.max(peak, v)
    points.push(p)
    // Integrate each independent axis once for a constant order over
    // this step. A boost that ends at t=6 s changes the NEXT impulse.
    const response = -Math.expm1(-step / k)
    const ax = (ux - vx) * response,
      ay = (uy - vy) * response
    const dx = ux * step - k * ax,
      dy = uy * step - k * ay
    x += dx
    y += dy
    walk += Math.hypot(dx, dy)
    vx += ax
    vy += ay
    if (mode === 'coast' && vx < floor) vx = 0
  }
  return { points, d, peak, at, metric: spec.value ? spec.value(at) : time(at.t) }
}

export function compareProfiles(baseline, fitting, mode) {
  const spec = scenarios[mode]
  const end = rounded(Math.max(...[baseline, fitting].map((d) => spec.duration(tau(d), d))))
  const traces = [bench(baseline, mode, end), bench(fitting, mode, end)]
  return {
    mode,
    end,
    traces,
    spec,
    ticks: Math.round(end * 5),
    max: Math.max(...traces.map((t) => t.peak)),
  }
}

export function readout(p, mode) {
  if (mode === 'corner') return [speed(p.speed), turn(p).toFixed(1) + '°', rangeLabel(Math.abs(p.x))]
  if (mode === 'reverse')
    return [speed(p.vx), p.vx < 0 ? '已掉头' : '原航向', (p.x < 0 ? '−' : '') + rangeLabel(Math.abs(p.x))]
  return [
    speed(p.speed),
    mode === 'surge'
      ? p.hot
        ? '增压'
        : '常规'
      : p.speed === 0
        ? '静止'
        : mode === 'start'
          ? '加速'
          : '滑行',
    rangeLabel(p.x),
  ]
}
