import { icon } from './icons.js'

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const preference = 'swHoldWindow.1'

// The detached hold shares its live content with the main cargo page.
// It never takes ownership of the chart, market form or renderer.
export function holdWindow({ expand, close, resized }) {
  const el = document.createElement('dialog')
  el.id = 'holdWindow'
  el.setAttribute('aria-labelledby', 'holdName')
  el.innerHTML = `<div class="hold-grip" title="拖动移动 · 双击恢复靠边停放">
    ${icon('cargo', 16)}<strong id="holdName">随舰货舱</strong><output></output>
    <button type="button" data-frame="reset" title="靠边停放" aria-label="靠边停放">${icon('reset', 15)}</button>
    <button type="button" data-frame="fold" title="收起或展开" aria-label="收起或展开">${icon('minus', 16)}</button>
    <button type="button" data-frame="expand" title="完整货舱" aria-label="完整货舱">${icon('expand', 15)}</button>
    <button type="button" data-frame="close" title="关闭货舱" aria-label="关闭货舱">${icon('close', 17)}</button>
  </div><div class="hold-seat"></div>`
  document.body.append(el)
  const root = document.documentElement
  const grip = el.firstElementChild
  const seat = el.querySelector('.hold-seat')
  const meter = el.querySelector('output')
  const panel = document.querySelector('#dialog')
  let desired = null,
    drag,
    folded = false,
    active = false
  try {
    const m = JSON.parse(localStorage.getItem(preference))
    if (m && [m.x, m.y, m.w, m.h].every(Number.isFinite)) desired = m
  } catch {}
  function save() {
    try {
      if (desired) localStorage.setItem(preference, JSON.stringify(desired))
      else localStorage.removeItem(preference)
    } catch {}
  }
  function fit() {
    const margin = 8
    const left = margin + (parseFloat(getComputedStyle(document.body).getPropertyValue('--rail')) || 0)
    const compact = innerWidth < 900
    const docked = !desired || compact
    const top = compact ? Math.min(innerHeight / 4, 58) : margin
    const width = innerWidth - left - margin
    const height = innerHeight - top - margin
    const w = clamp(
      docked ? (compact ? width : innerWidth * 0.24) : desired.w,
      Math.min(330, width),
      width,
    )
    const h = clamp(docked ? (compact ? height : 650) : desired.h, Math.min(355, height), height)
    const room = panel.open && !panel.classList.contains('folded')
    const narrow = room && (innerWidth < 1030 || panel.classList.contains('wide'))
    // Small viewports keep the title reachable without blocking the main
    // workspace. An explicit tap on it can temporarily cover that window.
    const small = folded || (narrow && !active)
    const x = docked ? innerWidth - margin - w : clamp(desired.x, left, innerWidth - margin - w)
    const y = docked
      ? compact || small
        ? top
        : (innerHeight - h) / 2
      : clamp(desired.y, top, innerHeight - margin - (small ? 36 : h))
    el.classList.toggle('hold-small', small)
    el.classList.toggle('hold-floating', !docked)
    el.querySelector('[data-frame=fold]').setAttribute('aria-expanded', String(!small))
    el.querySelector('[data-frame=reset]').hidden = !desired
    Object.assign(el.style, {
      left: Math.round(x) + 'px',
      top: Math.round(y) + 'px',
      width: Math.round(w) + 'px',
      height: Math.round(small ? 36 : h) + 'px',
    })
    root.style.setProperty('--hold-top', Math.round(y) + 42 + 'px')
    root.style.setProperty('--hold-span', Math.ceil(w + 2 * margin) + 'px')
    root.classList.toggle('hold-along', el.open && docked && !small && !narrow)
    root.classList.toggle('hold-bar', el.open && docked && small && narrow)
  }
  function home() {
    desired = null
    folded = active = false
    save()
    fit()
  }
  function fold() {
    folded = !el.classList.contains('hold-small')
    active = !folded
    if (!folded && !desired && innerWidth < 1030 && panel.open && !panel.classList.contains('folded')) {
      expand()
      return
    }
    fit()
    resized()
  }
  function start(e, edge) {
    if (e.button !== 0 || drag || e.target.closest('button') || innerWidth < 900) return
    const rect = el.getBoundingClientRect()
    drag = {
      edge,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      x0: rect.x,
      y0: rect.y,
      w: rect.width,
      h: rect.height,
      expanded: desired?.h || Math.min(630, innerHeight - 16),
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e) {
    if (!drag || drag.id !== e.pointerId) return
    const { edge, x0, y0, w, h } = drag
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.changed && Math.hypot(dx, dy) < 4) return
    drag.changed = true
    const l = edge.includes('w'),
      r = edge.includes('e')
    const t = edge.includes('n'),
      b = edge.includes('s')
    const left = (parseFloat(getComputedStyle(document.body).getPropertyValue('--rail')) || 0) + 8
    const w1 = clamp(w + (l ? -dx : r ? dx : 0), 330, l ? x0 + w - left : innerWidth - x0 - 8)
    const h1 = clamp(h + (t ? -dy : b ? dy : 0), 355, t ? y0 + h - 8 : innerHeight - y0 - 8)
    desired = {
      x: !edge ? clamp(x0 + dx, left, innerWidth - w - 8) : l ? x0 + w - w1 : x0,
      y: !edge ? clamp(y0 + dy, 8, innerHeight - h - 8) : t ? y0 + h - h1 : y0,
      w: !edge ? w : w1,
      h: !edge ? (drag.expanded && h < 42 ? drag.expanded : h) : h1,
    }
    fit()
  }
  function stop(e) {
    if (!drag || e.pointerId !== drag.id) return
    if (drag.changed) save()
    drag = null
  }
  for (const side of ['n', 's', 'e', 'w', 'ne', 'nw', 'sw', 'se']) {
    const edge = document.createElement('i')
    edge.className = 'hold-size'
    edge.dataset.edge = side
    edge.style.cursor = side + '-resize'
    edge.style.width = side.length === 2 ? '12px' : 'ew'.includes(side) ? '5px' : 'auto'
    edge.style.height = side.length === 2 ? '12px' : 'ns'.includes(side) ? '5px' : 'auto'
    for (const [dir, prop] of [
      ['n', 'top'],
      ['e', 'right'],
      ['s', 'bottom'],
      ['w', 'left'],
    ]) {
      const opp = { n: 's', s: 'n', e: 'w', w: 'e' }
      edge.style[prop] = side.includes(dir) ? '0' : side.includes(opp[dir]) ? 'auto' : '12px'
    }
    edge.addEventListener('pointerdown', (e) => start(e, side))
    el.append(edge)
  }
  grip.addEventListener('pointerdown', (e) => start(e, ''))
  grip.addEventListener('dblclick', (e) => {
    if (!e.target.closest('button')) home()
  })
  el.addEventListener('pointermove', move)
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, stop)
  grip.addEventListener('click', (e) => {
    const what = e.target.closest('button')?.dataset.frame
    if (what) ({ reset: home, fold, expand, close })[what]?.()
  })
  window.addEventListener('resize', () => {
    if (el.open) fit()
  })
  new MutationObserver(() => {
    if (!el.open) return
    active = false
    fit()
  }).observe(panel, { attributes: true, attributeFilter: ['open', 'class', 'data-page'] })
  // A detached window must permit bringing an overlapping workspace forward.
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (el.open) el.classList.toggle('hold-back', panel.contains(e.target) && !el.contains(e.target))
    },
    true,
  )
  return {
    el,
    seat,
    fold,
    meter(text) {
      if (meter.textContent !== text) meter.textContent = text
    },
    show() {
      if (!el.open) {
        el.show()
        el.classList.remove('hold-back')
        fit()
      }
    },
    reveal() {
      folded = false
      active = true
      el.classList.remove('hold-back')
      fit()
    },
    hide() {
      drag = null
      if (el.open) el.close()
      root.classList.remove('hold-along', 'hold-bar')
      root.style.removeProperty('--hold-span')
      root.style.removeProperty('--hold-top')
    },
    collapsed: () => el.classList.contains('hold-small'),
  }
}
