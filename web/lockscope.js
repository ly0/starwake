import { icon, escapeHTML as esc } from './icons.js'
import { cargoIcon } from './ui.js'
import { reserve } from './plating.js'
import { shortReason } from './volley.js'

// The right-hand scales run from one to five o'clock. An absent layer
// has no rail. Never infer private armour from a public hull total.
const layers = [45, 39, 33].map(r => {
  const x = 50 + r / 2, y = r * Math.sin(Math.PI / 3)
  const path = 'M' + x + ' ' + (50-y).toFixed(2) + 'A' + r + ' ' + r + ' 0 0 1 ' + x + ' ' + (50+y).toFixed(2)
  return '<g class="sight-layer"><path d="' + path + '"/><path pathLength="100" d="' + path + '"/></g>'
}).join('')

const optics =
  '<svg class="sight-dial" viewBox="0 0 100 100" fill="none" aria-hidden="true">' +
    '<circle class="sight-rim" cx="50" cy="50" r="45"/>' +
    '<circle class="sight-ticks" cx="50" cy="50" r="42" pathLength="120" stroke-dasharray=".36 1.64"/>' +
    '<path class="sight-cross" d="M2 50h8m80 0h8M50 2v8m0 80v8M15 15l5 5m60 60 5 5M15 85l5-5m60-60 5-5"/>' +
    '<circle class="sight-scan" cx="50" cy="50" r="45" pathLength="100" stroke-dashoffset="100" transform="rotate(-90 50 50)"/>' +
    '<path class="sight-index" fill="#fffade" d="M48.7 .8h2.6v10h-2.6z"/>' +
    layers +
    '<path class="sight-threat" d="M11 41l7 9-7 9zM18 43l6 7-6 7z"/>' +
    '<path class="sight-cursor" d="M1 40l5 10-5 10zM99 40l-5 10 5 10zM44 1h12l-6 4z"/>' +
    '<g class="sight-firing">' +
    [0,120,240].map(a => '<g transform="rotate(' + a + ' 50 50)">' +
      '<path class="sight-vane" d="M22 7a51 51 0 0 1 19-7l.5 2A49 49 0 0 0 25 8zm56 0A51 51 0 0 0 59 0l-.5 2A49 49 0 0 1 75 8z"/>' +
      '<path class="sight-tip" d="M42-4l8 2 8-2-8 9z"/></g>').join('') + '</g>' +
  '</svg>'

export function instrument(e) {
  const id = esc(e.id)
  return '<button type="button" class="subject" data-select="' + id + '">' +
    '<span class="lockThumb">' + cargoIcon(e) + optics + '</span>' +
    '<span class="sight-info"><b></b><small></small></span><i></i>' +
    '<u class="contact-bands" hidden aria-hidden="true"><em></em><em></em><em></em></u></button>' +
    '<button type="button" data-unlock="' + id + '">' + icon('close', 14) + '</button>' +
    '<div class="sight-orders" hidden role="group" aria-label="' + esc(e.name) + ' · 已分配的设备"></div>' +
    '<output hidden class="sight-hit" aria-live="off"></output>' +
    '<button type="button" class="sight-handle" aria-label="移动锁定栏" ' +
      'title="拖动或用方向键移动锁定栏 · 双击或按 Home 复位"></button>'
}

const quietHits = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)')
export function reportHit(node, volley, saver = false) {
  const hit = node.querySelector('.sight-hit')
  clearTimeout(hit._timer)
  hit._flash?.cancel()
  hit.replaceChildren()
  const add = (key, text) => {
    if (!text) return
    const n = document.createElement('span')
    n.className = 'hit-' + key
    n.textContent = text
    hit.append(n)
  }
  if (volley.loss) add('loss', '−' + volley.loss)
  if (volley.repair) add('repair', '+' + volley.repair)
  add('blocked', shortReason(volley))
  hit.title = volley.details.join(' · ')
  hit.setAttribute('aria-label', hit.title)
  hit.dataset.hit = volley.loss ? 'loss' : volley.repair ? 'repair' : 'blocked'
  hit.hidden = false
  // A fast cycle may replace a previous report before its 1.32 s timer.
  // Always start from visible text, even after a quiet-mode change.
  if (!saver && !quietHits?.matches) {
    hit._flash = hit.animate(
      [
        { transform: 'translateY(1px)', opacity: 0.86 },
        { offset: 0.12, transform: 'translateY(0)', opacity: 1 },
        { offset: 0.78, transform: 'translateY(0)', opacity: 1 },
        { transform: 'translateY(-3px)', opacity: 0 },
      ],
      { duration: 1320, fill: 'forwards' },
    )
  }
  hit._timer = setTimeout(() => {
    hit.hidden = true
    hit._flash?.cancel()
    hit._flash = null
  }, 1320)
}

function dash(rail, percent) {
  const remaining = String(100 - Math.round(percent))
  if (rail.style.strokeDashoffset !== remaining) rail.style.strokeDashoffset = remaining
}

export function readInstrument(node, track, fraction, groups) {
  const plate = node.querySelector('.sight-dial')
  node.style.setProperty('--scan-end', String(fraction))
  node.toggleAttribute('data-waiting', !!track.waiting)
  const data = track.layers
  plate.querySelectorAll('.sight-layer').forEach((rail, index) => {
    const max = data?.max[index]
    rail.classList.toggle('available', !!max)
    if (max) {
      const left = data.left[index]
      dash(rail.lastChild, reserve(left, max))
      rail.classList.toggle('depleted', !left)
    }
  })
  // Preserve pointer capture and keyboard focus throughout the cycle.
  const orders = node.querySelector('.sight-orders')
  orders.hidden = !groups.length
  for (const child of Array.from(orders.children)) {
    if (!groups.some(g => g.slot === Number(child.dataset.stopGroup) &&
      (g.serial || 0) === Number(child.dataset.serial))) child.remove()
  }
  if (!groups.length) return
  orders.classList.toggle('cluster', groups.length > 2)
  for (const g of groups) {
    let button = orders.querySelector('[data-stop-group="' + g.slot + '"]')
    if (!button) {
      button = document.createElement('button')
      button.type = 'button'
      button.dataset.stopGroup = g.slot
      button.dataset.serial = g.serial || 0
      button.innerHTML = g.graphic + '<span>' + esc(g.key) + '</span>'
      const next = [...orders.children].find(b => Number(b.dataset.stopGroup) > g.slot)
      orders.insertBefore(button, next || null)
    }
    const status = g.state.pending ? g.state.label : g.within ? g.state.label : '射程外'
    button.disabled = !!g.last
    const title = g.name + ' · ' + g.key + ' · ' + status +
      (g.state.remaining ? ' ' + (g.state.remaining / 5).toFixed(1) + ' s' : '') +
      (g.serial ? (g.last ? ' · 本轮结束后关闭' : ' · 点击取消待机或在本轮结束后关闭') :
        ' · 射程 ' + g.range + ' km · 点击停止本组，保留锁定')
    if (button.title !== title) button.title = title
    button.setAttribute('aria-label', '停止 ' + g.key + ' · ' + status)
    button.dataset.state = g.state.pending ? 'pending' : g.within ? 'active' : 'outside'
    button.style.setProperty('--cycle', (100 * g.state.fraction).toFixed(1) + '%')
  }
}

// Offsets are measured from the normal top-right anchorage. Re-clamp them
// on every change of viewport or channel count, without storing contact IDs.
export function positionControls(box, restoreOrder) {
  const storage = 'sw.sight-position.1'
  let saved = [0, 0]
  try {
    const pair = JSON.parse(localStorage.getItem(storage))
    if (Array.isArray(pair) && pair.length === 2 && pair.every(Number.isFinite)) saved = pair
  } catch { /* Session-only positioning when storage is unavailable. */ }
  // A rack change only moves these instruments. Putting the offsets on
  // body makes every contact in the fleet inherit a new value on first fire.
  const banner = document.querySelector('#banner')
  const toasts = document.querySelector('#toasts')
  function align(key, pixels) {
    const value = pixels + 'px'
    box.style.setProperty(key, value)
    banner.style.setProperty(key, value)
    if (key === '--sight-extra') toasts.style.setProperty(key, value)
  }
  let offset = [0, 0], drag
  function move([x, y]) {
    const width = box.offsetWidth
    if (!width || box.parentNode !== document.body || innerWidth < 900) return
    const rect = box.getBoundingClientRect()
    const left = Math.max(0, rect.left + offset[0] - 99)
    const upper = Math.max(0, innerHeight - (rect.top - offset[1]) - rect.height - 345)
    const next = [Math.round(Math.min(left, Math.max(0, x))), Math.round(Math.min(upper, Math.max(0, y)))]
    if (next[0] === offset[0] && next[1] === offset[1]) return
    offset = next
    align('--sight-x', offset[0])
    align('--sight-y', offset[1])
  }
  function save() {
    saved = offset.slice()
    try { localStorage.setItem(storage, JSON.stringify(saved)) } catch { /* optional */ }
  }
  const reset = () => {
    if (box.hasAttribute('data-fixed')) return
    restoreOrder?.()
    move([0, 0])
    save()
  }
  function end(commit) {
    if (!drag) return
    const { id } = drag
    drag = null
    box.removeAttribute('data-dragging')
    if (box.hasPointerCapture(id)) box.releasePointerCapture(id)
    if (commit) save()
    else move(saved)
  }
  box.addEventListener('pointerdown', ev => {
    if (drag || ev.button !== 0 || box.hasAttribute('data-fixed') || !ev.target.closest('.sight-handle')) return
    ev.stopPropagation()
    ev.preventDefault()
    if (ev.detail > 1) return
    drag = { id: ev.pointerId, x: ev.clientX + offset[0], y: ev.clientY - offset[1] }
  })
  window.addEventListener('pointermove', ev => {
    if (ev.pointerId !== drag?.id) return
    const next = [drag.x - ev.clientX, ev.clientY - drag.y]
    if (!box.hasAttribute('data-dragging')) {
      if (Math.hypot(next[0] - offset[0], next[1] - offset[1]) < 4) return
      box.setPointerCapture(ev.pointerId)
      box.setAttribute('data-dragging','')
    }
    move(next)
  })
  window.addEventListener('pointerup', ev => { if (ev.pointerId === drag?.id) end(box.hasAttribute('data-dragging')) })
  window.addEventListener('pointercancel', () => end(false))
  window.addEventListener('blur', () => end(false))
  box.addEventListener('dblclick', ev => { if (ev.target.closest('.sight-handle')) reset() })
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && drag) return end(false)
    if (!ev.target.closest?.('.sight-handle')) return
    const delta = { ArrowLeft: [12,0], ArrowRight: [-12,0], ArrowUp: [0,-12], ArrowDown: [0,12] }[ev.key]
    if (!delta && !['Home','Enter',' '].includes(ev.key)) return
    ev.stopPropagation()
    ev.preventDefault()
    if (box.hasAttribute('data-fixed')) return
    if (!delta) return reset()
    move([offset[0] + delta[0], offset[1] + delta[1]])
    save()
  }, true)
  let extra = 0
  const adjust = () => {
    // Groups can wrap on a six-contact rack. Make room for the tallest
    // actual device row, including the space it needs after a resize.
    const subject =
      innerWidth >= 900 && box.parentNode === document.body && box.querySelector('.subject')
    const height = subject ? Math.max(0, box.offsetHeight - subject.offsetHeight) : 0
    if (height !== extra) {
      extra = height
      align('--sight-extra', extra)
    }
    if (!drag) move(saved)
  }
  window.addEventListener('resize', adjust)
  new ResizeObserver(adjust).observe(box)
}
