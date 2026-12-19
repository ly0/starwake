// A server receipt reports a completed flight. A hangar shot can never
// prolong docking, block services, move the player or issue a new order.
import { icon } from './icons.js'

const metres = (n) => n.toLocaleString('en-US') + ' m'
const seconds = (n) => (n / 5).toFixed(1) + ' s'

// Only sum phases attached to the same accepted order. An earlier
// warp, passenger transfer or local docking command is a separate trip.
export function entryClock(q) {
  if (!q?.automatic) return null
  const ticks = [q.alignTicks, q.warpTicks, q.ticks]
  if (!ticks.every((n) => Number.isSafeInteger(n) && n > 0)) return null
  const total = ticks.reduce((a, b) => a + b, 0)
  if (!Number.isSafeInteger(total)) return null
  return { total: seconds(total), ticks, parts: ticks.map(seconds) }
}
function orderClock(d) {
  if (!d.clock) return ''
  const { parts, ticks, total } = d.clock
  const names = ['校准', '折航', d.phase === '圈内接入' ? '接入' : '接近']
  return `<section class="dock-clock" aria-label="本次航程分段用时">
    <header>本次航程<b>${total}</b></header>
    <div aria-hidden="true">${ticks.map(n => `<i style="flex-grow:${n}"></i>`).join('')}</div>
    <ol>${parts.map((v, i) => `<li>${names[i]}<b>${v}</b></li>`).join('')}</ol>
  </section>`
}

export function describeEntry(q) {
  const edge = q.citadel && q.gap === 1000 && q.edgeOutside
  const ring = !!q.citadel && !edge && q.gap <= 1000 && q.final <= 1000 && q.ticks <= 1
  const label = q.automatic ? '折航并停靠' : '停靠'
  const end = q.automatic ? '退出折航' : '请求停靠'
  const start = q.citadel ? '距外缘' : '距泊位'
  const phase = ring ? '圈内接入' : q.automatic ? '自动接近' : '接近泊位'
  const info = ring
    ? '已在外缘 1 km 的停靠圈内，可直接接入。想看站外，请选「仅折航」。'
    : q.citadel
      ? '先接近城塞，进入外缘 1 km 内后获准停靠。'
      : '在空间站泊位完成进港。'
  const duration = seconds(q.ticks)
  const clock = entryClock(q)
  const initial = edge ? '略超 1 km' : metres(q.gap)
  const line =
    label +
    ' · ' +
    end +
    '时' +
    start +
    ' ' +
    initial +
    '，航速 ' +
    q.speed +
    ' m/s · ' +
    phase +
    ' ' +
    duration +
    ' · 停靠时' +
    start +
    ' ' +
    metres(q.final) +
    (ring ? ' · 想留在外面可选「仅折航」' : '') +
    (clock ? ' · 校准 ' + clock.parts[0] + ' · 折航 ' + clock.parts[1] + ' · 全程 ' + clock.total : '')
  return { label, end, start, phase, info, duration, line, initial, clock }
}
export function resetPort(s) {
  s.passengerRecord = null
  s.entryRecord = null
  s.entryShot = null
  s.showEntry = false
}
export function readEntry(s, before, ship, line) {
  const id = ship.class || 0
  if (
    s.entryRecord &&
    (!ship.docked ||
      !before?.docked ||
      before.id !== ship.id ||
      (before.class || 0) !== id ||
      before.citadel !== ship.citadel)
  )
    resetPort(s)
  if (
    !before ||
    before.docked ||
    !ship.docked ||
    !ship.dockEntry ||
    before.id !== ship.id ||
    (before.class || 0) !== id ||
    !s.ownerReady
  )
    return
  const q = ship.dockEntry
  const text = describeEntry(q)
  const name = ship.dockName || s.entities?.find((e) => e.kind === 'station')?.name || '空间站'
  s.entryRecord = { id, q, text }
  line('log', '入港', name + ' · ' + text.line)
  if (
    s.portFilm &&
    !s.tactical &&
    !document.hidden &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    s.entryShot = { id, frame: q.frame, since: performance.now(), replay: false }
  }
}

export function entryPanel(s) {
  if (!s.entryRecord || s.self.shuttle || !s.self.docked || s.entryRecord.id !== (s.self.class || 0)) return ''
  const { q, text: d } = s.entryRecord
  const canView = !s.tactical && !s.self.shuttle && !matchMedia('(prefers-reduced-motion: reduce)').matches
  const open = s.showEntry
  return `<section class="dock-memo${s.entryRecord.full ? ' expanded' : ''}">
  <button type="button" data-act="bay-memo" aria-expanded="${!!open}" title="${d.line}">
    ${icon('dock', 14)}<b>入港记录</b><small>${d.phase} · ${d.duration}</small>${icon(open ? 'down' : 'right', 13)}
  </button>
  <button type="button" data-act="bay-services">展开服务</button>${
    open
      ? `<div>
    <strong>${d.label}</strong>${s.features?.portbook ? '<button type="button" class="portbook-link" data-act="port-book" title="Alt + M · 航迹簿">到港记录 ›</button>' : ''}
    ${orderClock(d)}
    <span>${d.end}时${d.start}<b>${d.initial}</b></span>
    <span>当时航速<b>${q.speed} m/s</b></span>
    <span>停靠时${d.start}<b>${metres(q.final)}</b></span>
    <p>${d.info}</p>
    ${canView ? `<button type="button" data-act="bay-replay" title="仅重播泊位镜头，舰船留在机库">${icon('focus', 13)} 回看入库镜头</button>` : ''}
  </div>`
      : ''
  }</section>`
}
