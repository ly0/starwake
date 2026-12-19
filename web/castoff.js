import { icon } from './icons.js'
import { dockingTicks } from './berthtime.js'

// Both a berth approach and an unobstructed outbound track start at rest
// and use a tapered arrival. The port only permits a quarter drive here.
// Once underway the HUD shows the live plan, including any pulse.
export function castoffTicks(drive) {
  if (!drive) return null
  return dockingTicks({ ...drive, cruise: drive.cruise * 0.25 }, 3800)
}

export function castoffKey(drive) {
  const ticks = castoffTicks(drive)
  const time = ticks ? (ticks / 5).toFixed(1) + ' s' : ''
  const detail = ticks
    ? ' · 本舰预计 ' + time + '，' + (drive.cruise * 0.25).toFixed(0) + ' m/s 上限'
    : ''
  return `<button data-act="castoff" aria-label="引导离港" title="引导离港 [Shift+E] · 沿灯带航行 3.8 km，推力上限 25%${detail}。按空格收油或随时接管">${icon('castoff', 17)}<span>引导离港<small><i>3.8 km · </i>${time || '25%'}</small></span></button>`
}

const phases = { push: '起步', run: '巡航', brake: '制动' }
export function outboundReading(h) {
  const a = h.departure
  const km = (v) => Math.hypot(...v.map((n, i) => n - a.end[i])) / 1e6
  const left = km(h.position)
  const distance = left >= 1 ? left.toFixed(2) + ' km' : (left * 1000).toFixed(left < 0.01 ? 1 : 0) + ' m'
  const phase = phases[a.phase] || '离港'
  const fraction = Math.max(0, Math.min(1, 1 - left / km(a.start)))
  return {
    distance,
    phase,
    fraction,
    number: String(a.number).padStart(2, '0'),
    eta: a.ticks ? (a.ticks / 5).toFixed(1) + ' s' : '',
  }
}

export function castoffBar(lens) {
  return `<div class="berth-bar castoff-bar">
    <div class="apron-call" aria-live="polite">${icon('castoff', 17)}<b></b></div>
    <span class="apron-distance" title="距航道末端的等候位"></span>
    <span class="apron-rate" title="港内推力上限">25% 推力</span>
    <span class="apron-clock" title="预计停稳时间"></span>
    ${lens ? `<button type="button" data-act="castoffCamera" aria-label="切换离港镜头">${icon('focus', 15)}<span>港侧</span></button>` : ''}
    <button type="button" data-act="stop" aria-label="中止离港引导" title="解除引导，收油滑行 [Space]">中止</button>
  </div>`
}

export function syncCastoff(node, s, view) {
  const el = node.querySelector('.castoff-bar')
  const h = s.self?.helm
  if (!el || !h?.departure) return
  const { phase, distance, number, eta, fraction } = outboundReading(h)
  const set = (selector, text) => {
    const item = el.querySelector(selector)
    if (item.textContent !== text) item.textContent = text
  }
  if (el.dataset.phase !== h.departure.phase) el.dataset.phase = h.departure.phase
  set('b', number + ' · ' + phase)
  set('.apron-distance', distance)
  set('.apron-clock', eta)
  el.toggleAttribute('data-timed', !!eta)
  el.style.setProperty('--covered', (fraction * 100).toFixed(3) + '%')
  el.title =
    number +
    ' 号出港道 · 距等候位 ' +
    distance +
    ' · 推力上限 ' +
    h.percent +
    '%' +
    (eta ? ' · 预计 ' + eta + ' 后停稳' : '')
  const btn = el.querySelector('[data-act=castoffCamera]')
  if (btn) {
    const n = view.castoffCamera()
    const labels = ['自由', '港侧', '前向']
    btn.title = labels[n] + '镜头 · 点击切换至' + labels[(n + 1) % 3] + '镜头，拖动或缩放自由观察'
    btn.setAttribute('aria-pressed', String(!!n))
    set('[data-act=castoffCamera] span', labels[n])
  }
}
