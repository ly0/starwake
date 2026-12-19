import { citadelRunIn, outsideEdge } from './astrometry.js'

export function afterWarp(f) {
  if (f.dock && outsideEdge(f)) return '距停靠圈不足 1 m'
  const metres = citadelRunIn(f)
  if (metres === 0) return '圈内可直接入港'
  if (metres > 0)
    return '退出后接近约 ' + (metres < 1000 ? metres + ' m' : (metres / 1000).toFixed(2) + ' km')
  if (f.dock) return '退出后接近泊位'
  if (f.kind === 'citadel' && f.stand > 0) return '预选 ' + f.stand + ' km · 留在站外'
  if (['station', 'citadel'].includes(f.kind)) return '退出后留在站外'
  return '准备退出'
}

// A logarithmic velocity plot preserves the last few hundred metres per
// second on the same strip as interplanetary speeds. Its X coordinate is
// the authoritative tick fraction, independent of the chart's distance axis.
export function velocityPlot(f, phase = 0) {
  if (!(
    f?.entry > 0 &&
    f.exit > 0 &&
    f.rise > 0 &&
    f.coast >= 0 &&
    f.fall > 0 &&
    f.peak > Math.max(f.entry, f.exit) &&
    f.ticks > 0
  ))
    return null
  const total = f.rise + f.coast + f.fall
  const up = f.rise / total,
    down = (f.rise + f.coast) / total
  const at = Math.max(0, Math.min(1, phase))
  const low = Math.log(Math.min(f.entry, f.exit)),
    high = Math.log(f.peak)
  const level = (v) => 29 - (24 * (Math.log(v) - low)) / (high - low)
  const a = level(f.entry),
    b = level(f.exit)
  const y = at < up ? a + ((5 - a) * at) / up : at > down ? 5 + ((b - 5) * (at - down)) / (1 - down) : 5
  const stage = at < up ? 'rise' : at < down ? 'coast' : 'fall'
  return { up, down, at, y, a, b, stage, seconds: (f.ticks / 5) * Math.max(0, down - at) }
}

export function velocityStrip(f) {
  const g = velocityPlot(f)
  if (!g) return ''
  const line = `M0 ${g.a}L${300 * g.up} 5H${300 * g.down}L300 ${g.b}`
  return `<div class="warp-timeline" data-step="rise" role="group" aria-label="跃迁速度曲线"
    title="横轴是跃迁用时，纵轴是速度的对数。亮点是本舰，金线起点是减速时刻。上方航迹按实际距离绘制。">
    <div class="warp-line"><svg viewBox="0 0 300 34" preserveAspectRatio="none" aria-hidden="true">
      <path class="warp-scale" d="M0 29H300 M0 17H300 M0 5H300"/>
      <path class="warp-area" d="${line}V30H0Z"/>
      <path class="warp-climb" d="M0 ${g.a}L${300 * g.up} 5H${300 * g.down}"/>
      <path class="warp-drop" d="M${300 * g.down} 5L300 ${g.b}"/>
      <path class="warp-cut" d="M${300 * g.down} 3V31"/>
    </svg><i></i><b></b></div>
    <div class="warp-notes"><strong></strong><span></span><em>退出 ${Math.round(f.exit)} m/s</em></div>
  </div>`
}

const refs = new WeakMap()
export function syncVelocity(root, f, phase) {
  if (!f?.ticks) return
  const strip = root.querySelector('.warp-timeline')
  if (!strip) return
  let ui = refs.get(strip)
  if (!ui) {
    ui = { stage: strip.querySelector('strong'), next: strip.querySelector('span') }
    refs.set(strip, ui)
  }
  const g = velocityPlot(f, phase)
  if (!g) return
  if (strip.dataset.step !== g.stage) strip.dataset.step = g.stage
  strip.style.setProperty('--time-at', (g.at * 100).toFixed(3) + '%')
  strip.style.setProperty('--speed-at', ((g.y * 100) / 34).toFixed(2) + '%')
  const stage = g.stage === 'rise' ? '加速' : g.stage === 'coast' ? '巡航' : '减速'
  const next = g.stage === 'fall' ? afterWarp(f) : Math.max(0.1, g.seconds).toFixed(1) + ' s 后减速'
  if (ui.stage.textContent !== stage) ui.stage.textContent = stage
  if (ui.next.textContent !== next) ui.next.textContent = next
}
