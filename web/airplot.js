// The left half is measured speed. On the right show how much farther
// we would drift at zero thrust, not the active autopilot's trajectory.
import { coastDrive, coastTicks, glide, rangeLabel, tau, thresholdTime } from './propulsion.js'
import { speedMetres } from './vectorhelm.js'
import { coastFor } from './coast.js'

export function coasting(s) {
  const m = s.self,
    d = coastDrive(s.brief.stats?.drive, m)
  if (!d || m.docked || ['slip', 'cross'].includes(m.action)) return
  const speed = speedMetres(m),
    pulse = coastTicks(m) / 5
  const drift = coastFor(s.brief.stats?.drive, s.me, m) || glide(d, speed, pulse)
  return { speed, pulse, drift, d }
}

export function airTrace() {
  const trail = []
  let last, place
  function reset() {
    trail.length = 0
    last = place = null
  }
  return {
    reset,
    render(s) {
      const fix = coasting(s)
      if (!fix) {
        reset()
        return ''
      }
      const { speed, pulse, drift, d } = fix
      const frame = s.scene.frame,
        z = s.scene.sector,
        zone = `${z.id}/${z.orbit || 0}/${s.self.class}`
      if (zone !== place || last > frame || frame - last > 30) reset()
      place = zone
      if (last === frame) trail.pop()
      trail.push({ frame, speed })
      last = frame
      while (trail[0]?.frame < frame - 30) trail.shift()
      if (!speed && !trail.some((t) => t.speed)) {
        if (s.self.helm?.ballast)
          return `<button class="air-plot cold" data-air-trim title="查看实际质量和剩余周期 [Alt+A]"><span>推进锁定</span><span>航速 <b>0 m/s</b></span></button>`
        return `<div class="air-plot cold"><span>巡航 <b>${d.cruise} m/s</b></span><span>至 75% <b>${thresholdTime(d).toFixed(1)} s</b></span></div>`
      }
      const scale = Math.max(d.cruise, ...trail.map((f) => f.speed))
      const y = (v) => +(20 - (18 * v) / scale).toFixed(2)
      const history = trail
        .map(
          (f, i) =>
            (i && f.frame - trail[i - 1].frame === 1 ? 'L' : 'M') +
            (100 + 3 * (f.frame - frame)) +
            ' ' +
            y(f.speed),
        )
        .join('')
      const label = drift.contact
        ? '可能擦碰'
        : drift.boundary
          ? '触及边界'
          : s.self.action === 'idle'
            ? '滑行剩余'
            : '现在收油'
      let next = ''
      if (!drift.contact && !drift.boundary) {
        for (let j = 0; j <= 30; j++) {
          const t = j / 5,
            k = Math.min(t, pulse),
            v = speed * Math.exp(-k / tau(d, true) - (t - k) / tau(d))
          next += (j ? 'L' : 'M') + (100 + 3 * j) + ' ' + y(t >= drift.time ? 0 : v)
        }
      }
      const left = Math.round(speed) + ' m/s',
        right = rangeLabel(drift.metres) + ' · ' + drift.time.toFixed(1) + ' s'
      return `<button class="air-plot" data-air-trim title="查看推力台 [Alt+A]　前 6 秒实速与后 6 秒收油预测。滑行余程按当前读数估算，未计通信延迟。${s.self.helm?.ballast ? '按本轮结束后停机计算。' : ''}">
  <svg viewBox="0 0 200 23" preserveAspectRatio="none" aria-hidden="true"><path d="M10 20H190 M100 0V22M55 18v4M145 18v4" stroke="#698392"/><path d="${history}" stroke="#80efec" stroke-width="1.65"/><path d="${next}" stroke="#f6ca8b" stroke-dasharray="4 2" stroke-width="1.4"/><circle cx="100" cy="${y(speed)}" r="2.1" fill="#ccffff"/></svg>
  <span>${left}</span><span>${label} <b>${right}</b></span></button>`
    },
  }
}
