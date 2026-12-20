import { icon } from './icons.js'

// Durations arrive with the owner frame. There is deliberately no running
// browser timer that could release a vessel on a stale or suspended tab.
const seconds = (ticks) => ((ticks || 0) / 5).toFixed(1) + ' s'
export const coolingBerth = (s) => s.self?.portClock?.hold || 0
export const portWarning = (s) => '泊位交接中 · 还需 ' + seconds(coolingBerth(s))

function dial(label, ticks, span, kind, symbol) {
  const state = kind === 'safe' ? '保持航向或只停车即可保留保护' : '临时限制换船和进出港，查看交接详情'
  return `<span class="mooring-${kind}" title="${state}">
    <i><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" opacity=".2"/>
    <circle cx="12" cy="12" r="10" pathLength="1" transform="rotate(-90 12 12)" stroke-dasharray="${(ticks / span).toFixed(4)} 1"/></svg>${icon(symbol, 11)}</i>
    <strong>${label}</strong><time>${seconds(ticks)}</time></span>`
}
export function portSeal(m) {
  const v = m?.portClock
  if (!v?.guard && !v?.hold) return ''
  const safe = v.guard ? dial('离港保护', v.guard, 150, 'safe', 'shield') : ''
  const rest = v.hold ? dial('交接', v.hold, 50, 'hold', 'dock') : ''
  return `<button id="mooring-seal" type="button" data-key="port-clock" popovertarget="mooring-detail" aria-label="查看出入港计时">${safe}${rest}${icon('down', 11)}</button>`
}

export function portDisplay() {
  const detail = document.querySelector('#mooring-detail')
  if (!detail) return () => {}
  const mask = detail.querySelector('[data-guard]')
  const hold = detail.querySelector('[data-handoff]')
  const progress = (el, n, total, otherwise) => {
    const time = el.querySelector('time')
    const value = n ? seconds(n) : otherwise
    if (time.textContent !== value) time.textContent = value
    el.querySelector('i').style.setProperty('--left', (100 * (n || 0)) / total + '%')
    el.classList.toggle('spent', !n)
  }
  function place() {
    const anchor = document.querySelector('#mooring-seal')
    if (!anchor || !detail.matches(':popover-open')) return
    const rect = anchor.getBoundingClientRect()
    const x = Math.min(innerWidth - detail.offsetWidth - 9, Math.max(9, rect.left))
    const bottom = rect.bottom + 7
    const y =
      bottom + detail.offsetHeight > innerHeight - 10 ? rect.top - detail.offsetHeight - 7 : bottom
    detail.style.left = Math.max(4, x) + 'px'
    detail.style.top = Math.max(4, y) + 'px'
  }
  detail.addEventListener('toggle', place)
  window.addEventListener('resize', place)
  return (m) => {
    const v = m?.portClock
    if (!v?.guard && !v?.hold) {
      if (detail.matches(':popover-open')) detail.hidePopover()
      return
    }
    mask.hidden = !!m.docked
    const note = detail.querySelector('[data-limit]')
    const explanation = m.docked
      ? '暂时不能换船、离舰或再次离港。交易和整备仍可用。'
      : '交接结束后可再次停靠或弹射。飞向远处的泊位可以先下达航行指令。'
    if (note.textContent !== explanation) note.textContent = explanation
    progress(mask, v.guard, 150, '已解除')
    progress(hold, v.hold, 50, '已放行')
    place()
  }
}
