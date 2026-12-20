import { icon } from './icons.js'

// Durations arrive with the owner frame. There is deliberately no running
// browser timer that could release a vessel on a stale or suspended tab.
const seconds = (ticks) => ((ticks || 0) / 5).toFixed(1) + ' s'
const origin = {
  join: '加入舰队',
  leave: '离开舰队',
  team: '更换舰队',
  seat: '变更会合席位',
  bridge: '跃桥抵达',
  beacon: '跳跃引擎抵达',
  swap: '切换本站克隆',
  clone: '跨站转存',
  mobile: '移动克隆',
  medical: '医疗复苏',
  loss: '舰船被毁',
  pod: '转入太空舱',
  board: '载具换乘',
}
const handoff = (m) => Math.max(m?.gateWait || 0, m?.portClock?.hold || 0, m?.change?.left || 0)
const label = (m) => origin[m?.change?.cause] || (m?.gateWait ? '跨区通行' : '泊位交接')
export const coolingBerth = (s) => handoff(s.self)
export const portWarning = (s) => label(s.self) + ' · 还需 ' + seconds(coolingBerth(s))
export const crewWarning = (s) => (coolingBerth(s) ? portWarning(s) : '')
function display(m) {
  return { guard: m?.portClock?.guard, hold: handoff(m) }
}

function dial(label, ticks, span, kind, symbol) {
  const state =
    kind === 'safe'
      ? '保持航向或只停车即可保留保护'
      : '暂时不能过门、进出港、换乘或更换舰队。点击查看交接原因'
  return `<span class="mooring-${kind}" title="${state}">
    <i><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" opacity=".2"/>
    <circle cx="12" cy="12" r="10" pathLength="1" transform="rotate(-90 12 12)" stroke-dasharray="${(ticks / span).toFixed(4)} 1"/></svg>${icon(symbol, 11)}</i>
    <strong>${label}</strong><time>${seconds(ticks)}</time></span>`
}
export function portSeal(m) {
  const v = display(m)
  if (!v?.guard && !v?.hold) return ''
  const safe = v.guard ? dial('离港保护', v.guard, 150, 'safe', 'shield') : ''
  const rest = v.hold
    ? dial(m?.change?.cause ? label(m) : '交接', v.hold, 50, 'hold', m?.change?.cause ? 'clock' : 'dock')
    : ''
  return `<button id="mooring-seal" type="button" data-key="port-clock" popovertarget="mooring-detail" aria-label="查看交接与保护计时">${safe}${rest}${icon('down', 11)}</button>`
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
    const v = display(m)
    if (!v?.guard && !v?.hold) {
      if (detail.matches(':popover-open')) detail.hidePopover()
      return
    }
    mask.hidden = !!m.docked || (!v.guard && !m.portClock?.hold)
    const source = hold.querySelector('[data-origin]')
    if (source.textContent !== label(m)) source.textContent = label(m)
    const note = detail.querySelector('[data-limit]')
    const explanation = !v.hold
      ? '已经可以更换舰队或载具。离港保护单独计时。'
      : m.docked
        ? '暂时不能离港、换船、转存克隆或更换舰队和席位。仍可交易和整备。'
        : (m.change?.cause === 'loss' ? '太空舱可以立刻跃迁避险。' : '可以先向远处的泊位或星门航行。') +
          '交接结束后才能停靠、过门、换乘或更换舰队和席位。交接期间仍可能受到伤害。'
    if (note.textContent !== explanation) note.textContent = explanation
    progress(mask, v.guard, 150, '已解除')
    progress(hold, v.hold, 50, '已放行')
    place()
  }
}
