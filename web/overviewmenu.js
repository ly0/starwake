import { icon, escapeHTML as esc } from './icons.js'

// Context menus only own input while visible. Keep Enter, Space, Escape
// and the helm hotkeys out of the game when navigating with the keyboard.
export function overviewMenu() {
  const el = document.createElement('section')
  el.id = 'overview-menu'
  el.className = 'glass'
  el.setAttribute('role', 'menu')
  el.hidden = true
  document.body.append(el)
  let trigger
  function hide(focus = false) {
    if (el.hidden) return
    el.hidden = true
    if (trigger?.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'false')
    if (focus && trigger?.isConnected) trigger.focus({ preventScroll: true })
    el.replaceChildren()
    trigger = null
  }
  function open(button, point, title, entries) {
    hide()
    trigger = button
    if (button.hasAttribute('aria-expanded')) button.setAttribute('aria-expanded', 'true')
    el.setAttribute('aria-label', title)
    el.innerHTML = `<header>${icon('watchWindows', 16)}<b>${esc(title)}</b></header>`
    for (const entry of entries) {
      if (typeof entry === 'string') {
        const section = document.createElement('div')
        section.className = 'section-name'
        section.textContent = entry
        el.append(section)
        continue
      }
      const [id, text, glyph, run, note = '', checked] = entry
      const item = document.createElement('button')
      item.type = 'button'
      item.dataset.windowOp = id
      item.setAttribute('role', checked == null ? 'menuitem' : 'menuitemcheckbox')
      if (checked != null) item.setAttribute('aria-checked', String(checked))
      item.tabIndex = -1
      item.disabled = !run
      item.innerHTML =
        icon(glyph, 15) +
        '<span>' +
        esc(text) +
        '</span>' +
        (checked != null ? '<i></i>' : '<small>' + esc(note) + '</small>')
      item.onclick = (e) => {
        e.stopPropagation()
        hide(true)
        run()
      }
      el.append(item)
    }
    el.hidden = false
    el.scrollTop = 0
    const b = button.getBoundingClientRect()
    let x = point?.x ?? b.left
    let y = point?.y ?? b.bottom + 3
    if (!point && y + el.offsetHeight > innerHeight - 6 && b.top > el.offsetHeight + 6)
      y = b.top - el.offsetHeight - 3
    el.style.left = Math.max(6, Math.min(innerWidth - el.offsetWidth - 6, x)) + 'px'
    el.style.top = Math.max(6, Math.min(innerHeight - el.offsetHeight - 6, y)) + 'px'
    el.querySelector('button:enabled')?.focus({ preventScroll: true })
  }
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (!el.hidden && !el.contains(e.target)) hide()
    },
    true,
  )
  window.addEventListener(
    'focusin',
    (e) => {
      if (!el.hidden && !el.contains(e.target)) hide()
    },
    true,
  )
  for (const type of ['resize', 'blur']) window.addEventListener(type, () => hide())
  el.oncontextmenu = (e) => e.preventDefault()
  window.addEventListener(
    'keydown',
    (e) => {
      if (el.hidden) return
      e.stopImmediatePropagation()
      if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault()
        return hide(true)
      }
      const choices = [...el.querySelectorAll('button:enabled')]
      const start = choices.indexOf(document.activeElement)
      const go = { ArrowDown: start + 1, ArrowUp: start - 1, Home: 0, End: -1 }[e.key]
      if (Number.isInteger(go) && choices.length) {
        e.preventDefault()
        const target = choices[(go + choices.length) % choices.length]
        target.focus({ preventScroll: true })
        target.scrollIntoView({ block: 'nearest' })
      } else if (e.key !== 'Enter' && e.code !== 'Space' && !e.metaKey && !e.ctrlKey) e.preventDefault()
    },
    true,
  )
  return { open, hide }
}
