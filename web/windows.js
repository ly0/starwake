import { guideBoxes } from './windowguides.js'
// Desktop panel geometry is opt-in. Until the first drag or resize, the
// stylesheet controls position, width and height, including collapsed panels.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const minWidth = 244
const interactive = 'button, a, input, select, textarea, [contenteditable]'
const hint = '拖动标题移动 · 拖动边缘缩放 · 双击收起或展开 · Shift + 双击复位 · Shift 联动相邻窗口 · Alt 暂停吸附'

function read(key) {
  try {
    const box = JSON.parse(localStorage.getItem(key))
    if (
      box &&
      [box.x, box.y, box.w].every(Number.isFinite) &&
      (box.h === null || Number.isFinite(box.h))
    )
      return box
  } catch {}
  return null
}

export function installWindows() {
  const desktop = matchMedia('(min-width: 900px)')
  const instances = new Map()
  let front = null
  function install(id, bar, content, collapse, initial, neighbours = []) {
    const controller = new AbortController()
    const on = (node, event, fn) => node.addEventListener(event, fn, { signal: controller.signal })
    const panel = document.getElementById(id)
    const handle = panel.querySelector(':scope > ' + bar)
    const scroll = panel.querySelector(content)
    const key = (panel.dataset.storage || 'swPanel.') + id
    const savedTitle = handle.title
    const collapsed = () => panel.classList.contains('collapsed')
    const locked = () => panel.classList.contains('position-locked')
    let box = read(key), gesture = null
    let automatic = !!initial && !box
    if (automatic) box = initial()

    // Narrow edge targets all share the same pointer handler. Leave the
    // scrollbar usable by reserving only the outermost pixels on the sides.
    const edges = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((direction) => {
      const el = document.createElement('div')
      el.dataset.resize = direction
      el.setAttribute('aria-hidden', 'true')
      el.title = hint
      const corner = direction.length === 2
      const has = (s) => direction.includes(s)
      const width = corner ? '12px' : has('e') || has('w') ? '4px' : 'auto'
      const height = corner ? '12px' : has('n') || has('s') ? '5px' : 'auto'
      const inset = (edge, opposite) => (has(edge) ? '0' : has(opposite) ? 'auto' : '12px')
      Object.assign(el.style, {
        position: 'absolute',
        zIndex: 2,
        width,
        height,
        touchAction: 'none',
        cursor: direction + '-resize',
        top: inset('n', 's'),
        right: inset('e', 'w'),
        bottom: inset('s', 'n'),
        left: inset('w', 'e'),
      })
      panel.append(el)
      return el
    })

    function clearGeometry() {
      for (const prop of ['left', 'right', 'top', 'bottom', 'height', 'width', 'max-height', 'z-index'])
        panel.style.removeProperty(prop)
      for (const prop of ['height', 'min-height', 'max-height']) scroll.style.removeProperty(prop)
    }

    // Retain preferred dimensions across viewport changes. Derive the actual
    // body height from rendered chrome, including changes in compact mode.
    function apply() {
      const active = desktop.matches
      const hideEdges = !active || collapsed() || locked()
      for (const e of edges) if (e.hidden !== hideEdges) e.hidden = hideEdges
      handle.style.cursor = active && !locked() ? 'move' : ''
      handle.style.touchAction = active ? 'none' : ''
      const title = active ? locked() ? '位置已锁定 · 双击收起或展开' : hint : savedTitle
      if (handle.title !== title) handle.title = title
      if (!active || !box) {
        if (!active) finish()
        clearGeometry()
        if (active && instances.size > 2 && front === panel) panel.style.zIndex = '7'
        return
      }
      const margin = 4 + (parseFloat(getComputedStyle(panel).getPropertyValue('--rail')) || 0)
      const w = clamp(box.w, minWidth, innerWidth - 4 - margin)
      Object.assign(panel.style, {
        width: w + 'px',
        height: 'auto',
        maxHeight: 'none',
        right: 'auto',
        bottom: 'auto',
        zIndex: front === panel ? '7' : '6',
      })
      if (!collapsed() && box.h !== null) {
        const chrome = panel.offsetHeight - scroll.offsetHeight
        const height = Math.max(0, Math.min(innerHeight - 8 - chrome, Math.max(64, box.h - chrome)))
        Object.assign(scroll.style, { height: height + 'px', minHeight: '0', maxHeight: 'none' })
      }
      panel.style.left = clamp(box.x, margin, innerWidth - w - 4) + 'px'
      panel.style.top = clamp(box.y, 4, innerHeight - panel.offsetHeight - 4) + 'px'
    }
    function save() {
      try {
        if (box && !automatic) localStorage.setItem(key, JSON.stringify(box))
        else localStorage.removeItem(key)
      } catch {}
    }
    function raise() {
      if (front === panel || !desktop.matches) return
      if (front) front.style.zIndex = front.style.width ? '6' : ''
      front = panel
      if (box || instances.size > 2) panel.style.zIndex = '7'
    }
    function reset() {
      if (locked()) return
      automatic = !!initial
      box = initial?.() || null
      save()
      apply()
    }
    function snapshot() {
      if (!desktop.matches || !panel.offsetWidth || !panel.offsetHeight) return
      const rect = panel.getBoundingClientRect()
      return {
        id, rect, locked: locked(), collapsed: collapsed(),
        h: collapsed() ? (box?.h ?? null) : rect.height,
        minW: minWidth, minH: Math.min(rect.height, rect.height - scroll.offsetHeight + 64),
        move: (b) => { box = b; apply() },
        commit: () => {
          if (!box) return
          automatic = false
          box.x = panel.offsetLeft
          box.y = panel.offsetTop
          save()
        },
      }
    }
    on(handle, 'dblclick', (ev) => {
      if (!desktop.matches || ev.target.closest(interactive)) return
      ev.preventDefault()
      if (ev.shiftKey) reset()
      else if (typeof collapse === 'function') collapse()
      else handle.querySelector('[data-act="' + collapse + '"]')?.click()
    })

    on(panel, 'pointerdown', (ev) => {
      if (!desktop.matches || !ev.isPrimary || ev.button !== 0) return
      raise()
      if (locked() || ev.target.closest(interactive)) return
      const edge = ev.target.dataset.resize || ''
      if (!edge && !handle.contains(ev.target)) return
      const root = snapshot()
      if (!root) return
      const margin = 4 + (parseFloat(getComputedStyle(panel).getPropertyValue('--rail')) || 0)
      gesture = {
        pointer: ev.pointerId, owner: ev.target, edge,
        x: ev.clientX, y: ev.clientY, shift: ev.shiftKey, root,
        limits: { left: margin, right: innerWidth - 4, top: 4, bottom: innerHeight - 4 },
        others: [...instances.values()].filter((item) => item.id !== id).map((item) => item.snapshot()).filter(Boolean),
      }
      ev.target.setPointerCapture(ev.pointerId)
    })
    on(panel, 'pointermove', (ev) => {
      if (gesture?.pointer !== ev.pointerId) return
      // A mouse released outside the window can return without a pointerup.
      // End that resize before the next control receives a press.
      if (ev.pointerType === 'mouse' && !(ev.buttons & 1)) return finish(ev)
      const { edge, root, others, limits, shift } = gesture
      const dx = ev.clientX - gesture.x, dy = ev.clientY - gesture.y
      if (Math.abs(dx) + Math.abs(dy) < 3 && !gesture.moves) return
      gesture.moves = guideBoxes(root, others, limits, edge, shift, dx, dy, ev.altKey)
      for (const [item, next] of gesture.moves) item.move(next)
    })
    function finish(ev) {
      if (!gesture || (ev && gesture.pointer !== ev.pointerId)) return
      const { pointer, owner, moves } = gesture
      gesture = null
      if (owner.hasPointerCapture(pointer)) owner.releasePointerCapture(pointer)
      if (moves) for (const item of moves.keys()) item.commit()
    }
    on(window, 'blur', () => finish())
    window.addEventListener('pointerdown', finish, { capture: true, signal: controller.signal })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on(panel, type, finish)

    // classList.remove can report a mutation even when the class was
    // already absent. Do not force another layout for a duplicate state.
    let lastBody = document.body.className, lastPanel = panel.className
    const observer = new MutationObserver(() => {
      if (lastBody === document.body.className && lastPanel === panel.className) return
      lastBody = document.body.className
      lastPanel = panel.className
      apply()
    })
    for (const el of [document.body, panel])
      observer.observe(el, { attributes: true, attributeFilter: ['class'] })
    // The first server frame fills in the target summary after prefs load.
    const selection = panel.querySelector('.selection')
    const size = new ResizeObserver((changes) => {
      // A companion panel can finish layout after the viewport's resize
      // event. Respect manual positions, even while the window is moving.
      if (automatic && !gesture && desktop.matches && changes.some(({ target }) => neighbours.includes(target)))
        box = initial()
      apply()
    })
    for (const el of neighbours) size.observe(el)
    if (selection) size.observe(selection)
    for (const item of panel.querySelectorAll('#watch-fields, #watch-tabs, .columns, .aux-fields, .aux-directory')) size.observe(item)
    function place(point) {
      if (!box) return
      automatic = false
      box = { ...box, x: point.x, y: point.y }
      apply()
      save()
    }
    on(window, 'resize', () => {
      finish()
      if (automatic && desktop.matches) box = initial()
      apply()
    })
    const api = { id, raise, reset, apply, place, snapshot, dispose }
    instances.set(id, api)
    apply()
    return api
    function dispose(forget = false) {
      if (!instances.delete(id)) return
      finish()
      controller.abort()
      if (front === panel) front = null
      if (forget) { box = null; save() }
      observer.disconnect()
      size.disconnect()
      for (const edge of edges) edge.remove()
      handle.style.cursor = ''
      handle.style.touchAction = ''
      handle.title = savedTitle
      clearGeometry()
      if (instances.size === 2) for (const w of instances.values()) w.apply()
    }
  }
  const primary = install('overview', '.heading', '#rows', 'collapseList')
  install('radio', '.tabs', '#messages', 'collapseChat')
  return { primary, install, dispose: () => { for (const w of instances.values()) w.dispose() } }
}
