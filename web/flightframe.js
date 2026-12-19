// The default position follows the chat and route panels. A manually placed
// control stays within the usable window, even if its roster grows mid-drag.
const preference = 'swFlightPanel.1'
const clamp = (value, low, high) => Math.max(low, Math.min(Math.round(value), high))

export function flightFrame(panel, refresh) {
  let saved,
    drag,
    bounds,
    moved = false
  try {
    const p = JSON.parse(localStorage.getItem(preference))
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) saved = p
  } catch {}
  const detached = () => !!(drag?.position || saved)
  function layout(left, bottom, room) {
    bounds = { left, bottom, room }
    const p = drag?.position || saved
    const style = panel.style
    style.maxHeight = (p ? Math.min(innerHeight - 16, 472) : room) + 'px'
    if (p) {
      style.bottom = 'auto'
      style.left = clamp(p.x, 8, innerWidth - panel.offsetWidth - 8) + 'px'
      style.top = clamp(p.y, 8, innerHeight - panel.offsetHeight - 8) + 'px'
    } else {
      style.top = 'auto'
      style.left = left + 'px'
      style.bottom = bottom + 'px'
    }
  }
  function commit(p) {
    saved = p
    try {
      if (saved) localStorage.setItem(preference, JSON.stringify(saved))
      else localStorage.removeItem(preference)
    } catch {}
    refresh()
  }
  const grip = (e) => e.target.closest('[data-flight-grip]')
  panel.addEventListener('pointerdown', (e) => {
    const g = grip(e)
    if (!g || !e.isPrimary || e.button !== 0 || drag) return
    const r = panel.getBoundingClientRect()
    moved = false
    drag = { id: e.pointerId, g, x: e.clientX, y: e.clientY, left: r.x, top: r.y }
    g.setPointerCapture(e.pointerId)
  })
  panel.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || panel.hidden || !bounds) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!moved && Math.hypot(dx, dy) < 4) return
    moved = true
    drag.position = { x: drag.left + dx, y: drag.top + dy }
    layout(bounds.left, bounds.bottom, bounds.room)
  })
  function end(e) {
    if (!drag || (e.pointerId != null && e.pointerId !== drag.id)) return
    const { g, id, position } = drag
    drag = null
    if (g.hasPointerCapture(id)) g.releasePointerCapture(id)
    if (!position) return
    if (e.type === 'pointerup' && !panel.hidden) {
      const { x, y } = panel.getBoundingClientRect()
      commit({ x, y })
    } else refresh()
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) panel.addEventListener(event, end)
  window.addEventListener('blur', end)
  window.addEventListener('resize', end)
  panel.addEventListener('click', (e) => {
    if (!grip(e)) return
    if (!moved || !e.detail) commit(null)
    moved = false
  })
  panel.addEventListener('keydown', (e) => {
    if (!grip(e) || drag || e.metaKey || e.ctrlKey || e.altKey) return
    const by = e.shiftKey ? 48 : 8
    const step = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[e.key]
    if (!step && e.key !== 'Home') return
    e.preventDefault()
    e.stopPropagation()
    const r = panel.getBoundingClientRect()
    commit(step ? { x: r.x + step[0], y: r.y + step[1] } : null)
  })
  return { layout, detached }
}
