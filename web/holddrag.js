import { num } from './icons.js'
import { good } from './ui.js'
import { freeUnits, selection, maxUnits } from './holdplan.js'

// One captured pointer on the stable rack, never on a stack that a server
// refresh can replace. Touch gestures retain native vertical scrolling.
export function holdDrag(el, read, { drop, message, finish }) {
  let gesture,
    suppressed = 0
  const ghost = document.createElement('div')
  ghost.id = 'holdGhost'
  ghost.hidden = true
  ghost.setAttribute('aria-hidden', 'true')
  document.body.append(ghost)
  const bin = (side) => el.querySelector('[data-bin="' + side + '"]')
  function start(e) {
    if (gesture || !e.isPrimary || e.button || e.pointerType === 'touch') return
    suppressed = 0
    const tile = e.target.closest('.hold-stack')
    if (!tile) return
    const { v, d, busy } = read()
    if (!v || !v.docked || busy) return
    const side = tile.closest('[data-bin]').dataset.bin
    const i = +tile.dataset.item
    if (!freeUnits(v, side, i)) return
    const ids = d.side === side && d.ids.includes(i) ? d.ids.slice() : [i]
    const order = selection(v, side, ids)
    gesture = {
      base: v,
      order,
      ids,
      side,
      i,
      shift: e.shiftKey,
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
    }
  }
  function aim(e) {
    const g = gesture
    if (!g || g.id !== e.pointerId) return
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return
      if (!el.isConnected || (!el.hasPointerCapture(g.id) && !e.buttons)) return cancel()
      el.setPointerCapture(g.id)
      g.moved = true
      el.classList.add('hold-dragging')
      ghost.hidden = false
      ghost.innerHTML = good(g.i) + '<strong></strong>'
      bin(g.side)
        ?.querySelectorAll('.hold-stack')
        .forEach((t) => t.classList.toggle('in-drag', g.ids.includes(+t.dataset.item)))
    }
    const dest = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-bin]')
    const target = g.side === 'ship' ? 'vault' : 'ship'
    const { order } = g
    const on = !!dest && dest === bin(target)
    const max = g.ids.length === 1 ? maxUnits(g.base, g.side, g.i) : 0
    const split = max > 0 && (g.shift || e.shiftKey || !!order.reason)
    const bad = !split && !!order.reason
    const amount = order.load || order.unload
    const action = split ? '拆分数量' : bad ? order.reason : target === 'ship' ? '装船' : '存入本港'
    const label = num(amount) + ' m³　' + action
    ghost.lastElementChild.textContent = label
    ghost.classList.toggle('impossible', bad)
    ghost.style.transform = `translate(${Math.max(2, Math.min(innerWidth - ghost.offsetWidth - 4, e.clientX + 12))}px,${Math.max(2, Math.min(innerHeight - ghost.offsetHeight - 4, e.clientY + 15))}px)`
    g.on = on
    g.split = split
    const zone = bin(target)
    if (!zone) return cancel()
    zone.classList.add('hold-dest')
    zone.classList.toggle('hold-over', on)
    zone.classList.toggle('hold-bad', bad)
    zone.querySelector('.hold-target').textContent = action
    const band = bin('ship').querySelector('.hold-meter u')
    const used = g.base.used,
      cap = g.base.capacity
    const after = split ? used + (target === 'ship' ? max : -max) : order.after
    band.style.left = Math.max(0, (Math.min(used, after) / cap) * 100) + '%'
    band.style.width = (Math.abs(used - Math.min(cap, Math.max(0, after))) / cap) * 100 + '%'
    band.className = bad ? 'bad' : target === 'ship' ? '' : 'out'
  }
  function cancel() {
    const g = gesture
    if (!g) return
    gesture = null
    if (el.hasPointerCapture(g.id)) el.releasePointerCapture(g.id)
    if (!g.moved) return
    suppressed = performance.now() + 320
    ghost.hidden = true
    el.classList.remove('hold-dragging')
    for (const n of el.querySelectorAll('.hold-dest,.in-drag'))
      n.classList.remove('hold-dest', 'hold-bad', 'hold-over', 'in-drag')
    const band = el.querySelector('.hold-meter u')
    if (band) {
      band.removeAttribute('style')
      band.className = ''
    }
    finish()
  }
  function lift(e) {
    const g = gesture
    if (!g || e.pointerId !== g.id) return
    if (g.moved) aim(e)
    cancel()
    if (!g.moved || !g.on) return
    if (g.order.reason && !g.split) return message(g.order.reason)
    drop(g)
  }
  el.addEventListener('pointerdown', start)
  window.addEventListener('pointermove', aim)
  window.addEventListener('pointerup', lift, true)
  window.addEventListener('pointercancel', (e) => {
    if (e.pointerId === gesture?.id) cancel()
  })
  window.addEventListener('blur', cancel)
  window.addEventListener('resize', cancel)
  el.addEventListener('lostpointercapture', (e) => {
    if (e.pointerId === gesture?.id && e.target === el) cancel()
  })
  el.addEventListener(
    'click',
    (e) => {
      if (suppressed > performance.now() && e.detail) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    true,
  )
  return { cancel, active: () => !!gesture, moving: () => !!gesture?.moved }
}
