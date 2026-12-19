import { localBounds, unobstructed } from './localorbit.js'
import { orbitOf, underway } from './astrometry.js'
import { kinds } from './aidlog.js'

// A framing request is local to this camera. Keep its original membership
// for the shot. Changing selection must never turn the camera, lock a ship
// or move anyone. A pilot who leaves cannot reappear on a stale ID.
export function aidOptic(s, { view, makeSpace, local, toolbar, window: box, log, visible, toast }) {
  const root = document.createElement('div')
  root.className = 'aw-labels'
  root.setAttribute('aria-hidden', 'true')
  document.body.appendChild(root)
  const own = document.createElement('i')
  own.textContent = '本舰'
  let capture = null,
    panelBox
  const labels = new Map()
  function reset(restore = true) {
    if (!capture) return
    if (restore && view.wingFocus() === capture.primary) view.leaveWorld()
    capture = null
    labels.clear()
    root.replaceChildren()
    toolbar.setAttribute('aria-pressed', 'false')
    toolbar.textContent = '编队同框'
    toolbar.title = '让同场队友与本舰一起入镜，不影响锁定'
  }
  function choices() {
    return s.fleet.members
      .map((m) => m.id)
      .filter((id) => visible(id) && local(id))
      .sort()
  }
  function refresh() {
    const current = view.wingFocus()
    if (capture) {
      if (capture.primary !== current) reset(false)
      else if (!local(current)) reset()
      else {
        for (const id of capture.ids)
          if (!local(id)) {
            capture.ids.delete(id)
            labels.get(id)?.remove()
            labels.delete(id)
          }
      }
    }
    if (box.hidden || box.classList.contains('collapsed') || document.hidden) return
    toolbar.hidden = !view.available
    toolbar.disabled =
      !capture && (!choices().length || underway(s) || ['align', 'jump'].includes(s.self?.action))
  }
  function toggle() {
    if (capture) {
      reset()
      return
    }
    if (!view.available || underway(s) || !s.scene || ['align', 'jump'].includes(s.self?.action)) return
    const ids = choices()
    if (!ids.length) return toast('暂无可同框的队友', false)
    const primary = ids.includes(s.selected) ? s.selected : ids[0]
    view.leaveWorld()
    makeSpace()
    capture = { primary, ids: new Set(ids) }
    root.append(own)
    own.hidden = true
    view.pair(s.scene.sector.id, orbitOf(s), primary)
    toolbar.setAttribute('aria-pressed', 'true')
    toolbar.textContent = '退出同框'
    toolbar.title = '返回舰船视角 [Shift+V]'
  }
  function members(id) {
    return id && id === capture?.primary ? capture.ids : null
  }
  // The observer fires when a call grows or shrinks the panel. A drag
  // may change its position without changing its size.
  const moved = () => {
    panelBox = undefined
  }
  new MutationObserver(moved).observe(box, {
    attributes: true,
    attributeFilter: ['style', 'hidden', 'class'],
  })
  window.addEventListener('resize', moved)
  function viewport(w, h, bounds) {
    if (box.hidden || box.classList.contains('collapsed')) return bounds
    panelBox ??= box.getBoundingClientRect()
    const limit = bounds ?? localBounds(w, h)
    if (w < 670) {
      const room = limit.bottom - panelBox.bottom
      const bottom = panelBox.bottom + Math.max(0, Math.min(39, room - 155))
      const aboveHud = Math.min(limit.bottom, h - 212)
      return (
        unobstructed(
          { ...limit, bottom: Math.max(limit.top + 64, aboveHud) },
          { left: panelBox.left, right: panelBox.right, top: panelBox.top, bottom },
        ) ||
        unobstructed(limit, panelBox) ||
        bounds
      )
    }
    return unobstructed(limit, panelBox) || bounds
  }
  function project(anchors, bounds) {
    if (!capture) return
    if (!anchors || !bounds) {
      root.hidden = true
      return
    }
    root.hidden = false
    const pads = []
    const pilot = anchors.find((v) => v.id === s.id)
    const size = pilot ? Math.round(Math.min(64, Math.max(17, pilot.radius * 1.3))) : 0
    // Keep a small locator on distant and visually ambiguous hulls.
    // Leave a nearby ship's profile unobstructed in a tight shot.
    own.hidden =
      !pilot ||
      pilot.z > 1 ||
      pilot.z < -1 ||
      pilot.radius > 53 ||
      pilot.x < bounds.left ||
      pilot.x > bounds.right ||
      pilot.y < bounds.top ||
      pilot.y > bounds.bottom
    if (!own.hidden) {
      const dir = pilot.y + size + 24 < bounds.bottom ? 1 : -1
      const y = Math.round(pilot.y + dir * (size + 9))
      own.style.transform = 'translate3d(' + Math.round(pilot.x) + 'px,' + y + 'px,0) translate(-50%,-50%)'
      own.classList.toggle('above', dir < 0)
      pads.push({ x: pilot.x, y, width: 64 })
    }
    const visible = new Set()
    // Priority is selected ship, outstanding calls, then a stable order.
    // The caller supplies centres and radii projected from the actual
    // scene camera, including during its transition. Omit crowded tags.
    const score = (t) => Number(t.id === s.selected) * 2 + Number(log.live.has(t.id))
    for (const point of [...anchors].sort((a, b) => score(b) - score(a))) {
      const { id, x, y, radius, z } = point
      if (id === s.id || !capture.ids.has(id) || z > 1 || z < -1 || !Number.isFinite(x + y + radius)) continue
      const row = local(id)
      if (!row || x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) continue
      const call = log.live.get(id)
      const text = row.name + (call ? ' · ' + kinds.get(call.kind)[0] : '')
      const compact = innerWidth < 680
      const width = Math.min(compact ? 95 : 144, Math.max(50, 18 + text.length * (compact ? 11 : 12)))
      const top = Math.round(radius + (compact ? 12 : 15))
      const px = Math.round(Math.max(bounds.left + width / 2, Math.min(bounds.right - width / 2, x)))
      for (const py of [Math.round(y + top), Math.round(y - top - 26), Math.round(y - top)]) {
        if (
          py < bounds.top + 10 ||
          py > bounds.bottom - 10 ||
          pads.some((a) => Math.abs(px - a.x) < (width + a.width) / 2 + 5 && Math.abs(py - a.y) < 24) ||
          anchors.some(
            (q) =>
              q.id !== id && Math.abs(q.x - px) < width / 2 + q.radius && Math.abs(q.y - py) < q.radius + 12,
          )
        )
          continue
        let label = labels.get(id)
        if (!label) {
          label = document.createElement('span')
          root.append(label)
          labels.set(id, label)
        }
        visible.add(id)
        label.hidden = false
        if (label.textContent !== text) label.textContent = text
        label.classList.toggle('focus', s.selected === id)
        if (label.dataset.kind !== (call?.kind || '')) label.dataset.kind = call?.kind || ''
        label.style.width = width + 'px'
        label.style.transform = 'translate3d(' + px + 'px,' + py + 'px,0) translate(-50%,-50%)'
        pads.push({ x: px, y: py, width })
        break
      }
    }
    for (const [id, label] of labels) if (!visible.has(id)) label.hidden = true
  }
  return { toggle, members, project, moved, viewport, refresh, reset }
}
