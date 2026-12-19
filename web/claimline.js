import { escapeHTML as esc } from './icons.js'
import { carriedAt, hotkey } from './fitdata.js'

// The client never advances capture on its own. In particular, the local
// module clock can continue while the owner changes or a lock is lost.
function span(ticks) {
  const seconds = Math.max(0, Math.ceil((ticks || 0) / 5))
  return (Math.floor(seconds / 60) + '').padStart(2, '0') + '∶' + String(seconds % 60).padStart(2, '0')
}
function own(s) {
  const hull = s.self?.class || 0
  for (let i = 0; i < 8; i++) {
    const a = carriedAt(s, hull, i)
    if (a?.role === 'mandate') return { product: a.id, sysSlot: i }
  }
  return { product: 8112 }
}
export function claimCourse(s) {
  return { tab: 'shipSystems', sysTab: 'rack', ...own(s) }
}
const sign = `<svg width="23" height="23" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M5 17V8l9-5 9 5v9m-18 2 9 6 9-6M9 17l5-9 5 9-5 3z"/><path d="M14 8V2m-5 15-8 4m18-4 8 4"/><circle cx="14" cy="15" r="1.3" fill="currentColor"/></svg>`

export function relayPlate(s, chain, run) {
  if (!chain?.need) return ''
  const done = chain.done || 0
  const pct = Math.floor((done * 1000) / chain.need) / 10
  const stalled = chain.factions > 1
  const reverse = chain.status === '清除对方进度'
  const waiting = chain.until > s.now()
  const tuned = run && !run.cold && run.tuned
  const lost = !!run?.cold
  const timing = waiting ? span((chain.until - s.now()) * 5) : span(reverse ? done : chain.need - done)
  const eta = waiting
    ? '锚定剩余'
    : stalled
      ? '进度冻结'
      : reverse
        ? '清除剩余'
        : chain.factions
          ? '完成剩余'
          : '接管所需'
  const tag = chain.holding ? '[' + esc(chain.holding) + ']' : ''
  const status = esc(chain.status)
  const desc = run
    ? (lost ? '本舰已断开' : tuned ? '本舰已接入' : '本舰校准') + '　' + span(run.left)
    : '校准 ' + (chain.tuning || 0) + '　接入 ' + (chain.active || 0)
  const detail = stalled
    ? chain.factions + ' 方对峙'
    : run && !lost
      ? run.repeat
        ? '自动续燃'
        : '本轮停机'
      : tag || '无人控制'
  return `<div class="mt-signal" data-tone="${stalled || reverse || lost ? 'alert' : chain.factions ? 'live' : 'hold'}" data-done="${done}">
 <div class="mt-caption">${sign}<strong>${status}</strong><span>${eta}</span><b>${stalled ? '—' : timing}</b></div>
 <div class="mt-segments" role="progressbar" aria-label="${tag}接管进度" aria-valuemin="0" aria-valuemax="${chain.need}" aria-valuenow="${done}"><i style="width:${pct}%"></i></div>
 <div class="mt-facts"><span>${desc}</span><span>${detail}</span><b>${pct.toFixed(1)}%</b></div></div>`
}
export function claimIndicator(s, selected) {
  const hud = document.querySelector('#claim-readout')
  const glance = document.querySelector('#claim-glance')
  const run = s.self?.systems?.runs?.find((r) => r.id >= 8111 && r.id <= 8116 && r.left)
  const current = selected?.chain ? selected : run && s.entities.find((e) => e.id === run.target)
  if (!current?.chain || s.self?.docked) {
    if (!hud.hidden) hud.hidden = true
    if (!glance.hidden) glance.hidden = true
    return
  }
  const detail = relayPlate(s, current.chain, run?.target === current.id ? run : null)
  const copy = hud.firstElementChild
  if (copy.lastSignal !== detail) {
    copy.innerHTML = detail
    copy.lastSignal = detail
  }
  const { sysSlot } = own(s)
  const label = sysSlot == null ? '装配' : hotkey(sysSlot)
  const button = hud.lastElementChild
  if (button.textContent !== label) button.textContent = label
  button.dataset.id = current.id
  button.title = current.name + ' · 打开主权接管链'
  if (hud.hidden) hud.hidden = false
  const c = current.chain
  const link = run?.target === current.id && !run.cold && !run.tuned
  const pct = Math.floor(((c.done || 0) * 1000) / c.need) / 10
  const brief = c.status + '　' + (link ? span(run.left) : pct.toFixed(1) + '%')
  if (glance.textContent !== brief) glance.textContent = brief
  glance.style.setProperty('--claim-pct', pct + '%')
  glance.dataset.id = current.id
  glance.title = button.title
  if (glance.hidden) glance.hidden = false
}
