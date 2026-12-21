import { roseOrders } from './roseorders.js'
import { roseView } from './roseview.js'

const events = { capture: true, passive: false }
const point = (e) => ({ x: e.clientX, y: e.clientY })
const keyTarget = (e) => e.target?.closest?.('input,select,textarea,[contenteditable]')
const chord = (e) => e.altKey || e.ctrlKey || e.metaKey || e.shiftKey
const cancel = (e) => {
  if (e.cancelable) e.preventDefault()
  e.stopImmediatePropagation()
}

export function commandRose(s, handlers) {
  const { toast, cue, view, targets } = handlers
  const root = document.getElementById('helm-rose')
  const opener = document.getElementById('rose-open')
  // Narrow layouts omit the selection title. Keep the same button,
  // listeners, accessible name and focus order in the overview toolbar.
  const wideAnchor = opener.nextElementSibling
  const narrowAnchor = document.getElementById('range-toggle')
  const compact = matchMedia('(max-width: 899px)')
  const place = () => (compact.matches ? narrowAnchor : wideAnchor).before(opener)
  compact.addEventListener('change', place)
  place()
  const menu = roseView(s, root, opener, cue)
  const actions = roseOrders(s, handlers)
  // Browser-assigned pointer IDs include 0 for touches on WebKit and Firefox.
  let pending,
    session,
    timer,
    refresh,
    swallow = null,
    clickUntil = 0
  function blocked() {
    return (
      !s.me ||
      !s.self ||
      s.self.docked ||
      !s.scene ||
      document.hidden ||
      document.body.classList.contains('cinema') ||
      document.querySelector(
        'dialog[open]:not(.folded), #disconnected:not([hidden]), #sky-menu:not([hidden]), #body-menu:not([hidden])',
      ) ||
      s.scope?.active() ||
      s.pointHelm?.active() ||
      s.panSearch?.active() ||
      s.vista?.active() ||
      s.lightDesk?.active() ||
      s.duty?.active() ||
      s.quay?.active?.() ||
      s.soundings?.current() ||
      targets.movingKey()
    )
  }
  function clear() {
    clearTimeout(timer)
    pending = null
  }
  function guard() {
    // Browsers can synthesise a click following pointerup even if the
    // element was removed. This token expires on the next genuine press.
    clickUntil = performance.now() + 690
  }
  function close(restore = false) {
    clear()
    if (!session) return
    const old = session
    session = null
    clearInterval(refresh)
    if (old.pointer != null) {
      swallow = old.pointer
      guard()
      if (root.hasPointerCapture(old.pointer)) root.releasePointerCapture(old.pointer)
    }
    menu.hide()
    if (restore && old.focus?.isConnected && old.focus !== document.body)
      old.focus.focus({ preventScroll: true })
  }
  function update() {
    if (!session) return
    const fresh = blocked() ? null : actions.at(session.ref)
    if (!fresh || !menu.refresh(fresh)) {
      close()
      if (fresh) toast('指令状态已变化，轮盘已收起', false)
    }
  }
  function open(start, p, ev) {
    const gesture = ev?.pointerId != null
    const touch = ev?.pointerType === 'touch' || matchMedia('(pointer: coarse)').matches
    clear()
    if (!start || session) return
    const { ref } = start
    const data = actions.at(ref)
    if (!data) return
    session = { ref, pointer: gesture ? ev.pointerId : null, touch, focus: document.activeElement }
    document.getElementById('context').hidden = true
    menu.show(data, p, !gesture, touch)
    if (gesture) {
      view.roseTake()
      // Screen readers and synthetic pen events may not have an active
      // platform pointer. Window-level handlers still handle the gesture.
      try {
        root.setPointerCapture(ev.pointerId)
      } catch {}
    }
    cue('click')
    refresh = setInterval(update, 180)
  }
  function fromSelected(ev) {
    if (session) return close(true)
    if (blocked()) return
    const start = actions.begin()
    if (!start) return toast('请先选择本地目标或远距航点', false)
    open(
      start,
      { x: innerWidth * (innerWidth > 1000 ? 0.51 : 0.5), y: innerHeight * 0.46 },
      { pointerType: ev?.pointerType },
    )
  }
  function submit(ev) {
    if (!session) return
    const order = menu.order()
    if (!order || blocked()) return close(true)
    const dial = menu.dial()
    const payload = { ref: session.ref, op: order.op, slot: menu.slot(), km: menu.km() }
    const anchor = { clientX: ev?.clientX ?? dial.x, clientY: ev?.clientY ?? dial.y }
    close()
    if (order.reason) return toast(order.reason, false)
    actions.commit(payload, anchor)
    cue('click')
  }
  function readSource(ev) {
    const node = ev.target
    const button = node.closest('button')
    if (button && !button.disabled) {
      const d = button.dataset
      if (d.opTarget && !button.disabled && button.matches('.op-pins .op-act:not(.op-cycle),.op-who[data-op-action=select]'))
        return { id: d.opTarget }
      if (button.closest('#markers,#rows,.aux-rows,#locks,#underfire,#local-scope,#contact-stack') && (d.entity || d.select))
        return { id: d.entity || d.select, preserve: !!button.closest('.aux-rows,#local-scope,#contact-stack') ||
          (!!button.closest('#markers') && !!s.overviewDesk?.independent()) }
      if (button.closest('#rows,.aux-rows') && d.hop != null) return { data: { hop: d.hop, navRef: d.navRef } }
      if (button.closest('#rows,.aux-rows') && d.address != null) return { data: { address: d.address, navRef: d.navRef }, preserve: !!button.closest('.aux-rows') }
    }
    if (node.closest('#subject') && (!button || button.matches('.subjectThumb'))) return {}
    if (!button && node.closest('#viewport') && !s.tactical && !s.rangeDial?.active()) {
      const id = view.rosePick(ev.clientX, ev.clientY)
      if (id) return { id }
    }
  }
  function press(ev) {
    const multi = pending || session?.pointer != null
    clear()
    clickUntil = 0
    swallow = null
    if (session) {
      if (multi || ev.button !== 0 || !ev.isPrimary) {
        cancel(ev)
        close()
        return
      }
      if (ev.target.closest('.cr-info,.cr-main')) return
      if (ev.target === root) {
        cancel(ev)
        guard()
        close()
        return
      }
    }
    if (
      multi ||
      ev.defaultPrevented ||
      ev.button !== 0 ||
      !ev.isPrimary ||
      chord(ev) ||
      !s.roseDelay ||
      keyTarget(ev) ||
      blocked()
    )
      return
    const source = readSource(ev)
    if (!source) return
    const start = actions.begin(source)
    if (!start) return
    const p = point(ev)
    pending = { p, pointer: ev.pointerId }
    timer = setTimeout(() => {
      if (!pending || blocked()) return clear()
      open(start, p, ev)
    }, s.roseDelay)
  }
  function drag(ev) {
    if (
      pending?.pointer === ev.pointerId &&
      Math.hypot(ev.clientX - pending.p.x, ev.clientY - pending.p.y) > (ev.pointerType === 'touch' ? 10 : 5)
    )
      clear()
    if (!session || ev.pointerId !== session.pointer) return
    cancel(ev)
    menu.move(point(ev))
  }
  function release(ev) {
    if (pending?.pointer === ev.pointerId) clear()
    if (swallow != null && ev.pointerId === swallow) {
      swallow = null
      guard()
      cancel(ev)
      return
    }
    if (!session || ev.pointerId !== session.pointer) return
    cancel(ev)
    guard()
    session.pointer = null
    if (ev.type !== 'pointerup' || chord(ev)) return close()
    menu.move(point(ev))
    if (menu.edge() || (session.touch && menu.slot() < 0)) return menu.pin()
    submit(ev)
  }
  function click(ev) {
    if (clickUntil && performance.now() <= clickUntil && ev.detail) return cancel(ev)
    if (!session || !root.contains(ev.target)) return
    if (ev.target === menu.slider) return
    cancel(ev)
    if (!menu.pinned()) return
    const button = ev.target.closest('button')
    if (button?.matches('.cr-center')) return close(true)
    if (button?.matches('.cr-confirm')) return submit()
    if (button?.dataset.delta) return menu.change(menu.km() + Number(button.dataset.delta))
    if (ev.target.closest('.cr-info')) return
    const k = button?.dataset.slot != null ? Number(button.dataset.slot) : menu.inSlot(ev.clientX, ev.clientY)
    if (k < 0) return close(true)
    const before = menu.slot()
    menu.aim(k)
    if (menu.order().reason) return
    if (before !== k && menu.order().range) return
    submit(ev)
  }
  function keydown(ev) {
    if (pending) clear()
    if (ev.isComposing || ev.keyCode === 229) return
    const openKey = ev.code === 'Backquote' && !chord(ev)
    if (!session) {
      if (!openKey || ev.defaultPrevented || keyTarget(ev) || blocked()) return
      cancel(ev)
      if (!ev.repeat) fromSelected()
      return
    }
    if (ev.key === 'Escape' || openKey) {
      cancel(ev)
      return close(true)
    }
    if (ev.key === 'Tab' && menu.pinned()) {
      const focus = [...root.querySelectorAll('button:not(:disabled),input')].filter(
        (node) => node.tabIndex >= 0 && node.offsetHeight > 0,
      )
      const i = focus.indexOf(document.activeElement)
      cancel(ev)
      const next = ev.shiftKey ? (i <= 0 ? focus.length - 1 : i - 1) : (i + 1) % focus.length
      focus[next]?.focus({ preventScroll: true })
      return
    }
    if (ev.metaKey || ev.altKey || ev.ctrlKey) return close()
    if (ev.target.closest?.('.cr-set') && ev.key !== 'Enter' && (ev.target === menu.slider || ev.key === ' '))
      return ev.stopImmediatePropagation()
    if (ev.key === 'Enter' && ev.target.closest?.('.cr-set button')) return ev.stopImmediatePropagation()
    cancel(ev)
    if (session.pointer != null || ev.key === 'Shift') return
    const index = menu.slot()
    if (ev.key === 'Enter' || ev.key === ' ') {
      if (!ev.repeat) {
        if (index < 0 && ev.target?.dataset?.slot != null) menu.aim(+ev.target.dataset.slot, true)
        else if (!menu.order()?.reason) submit()
      }
      return
    }
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      const delta = ev.key === 'ArrowRight' ? 1 : -1
      return menu.aim(index < 0 ? (delta === 1 ? 0 : 7) : (index + delta + 8) % 8, true)
    }
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')
      return menu.change(menu.km() + (ev.key === 'ArrowUp' ? 1 : -1) * (ev.shiftKey ? 5 : 1))
    if (ev.key === 'Home' || ev.key === 'End')
      return menu.change(menu.order()?.range?.[ev.key === 'Home' ? 'min' : 'max'])
    const next = menu.shortcut(ev.code || '')
    if (next != null) menu.aim(next, true)
  }

  opener.addEventListener('click', fromSelected)
  menu.slider.addEventListener('input', () => menu.change(+menu.slider.value))
  window.addEventListener('keydown', keydown, events)
  window.addEventListener('pointerdown', press, events)
  window.addEventListener('pointermove', drag, events)
  for (const name of ['pointerup', 'pointercancel']) window.addEventListener(name, release, events)
  window.addEventListener('click', click, events)
  window.addEventListener(
    'dblclick',
    (ev) => {
      if (session || performance.now() < clickUntil) cancel(ev)
    },
    events,
  )
  window.addEventListener(
    'contextmenu',
    (ev) => {
      if (ev.pointerType === 'touch' && (session || pending || performance.now() < clickUntil)) {
        cancel(ev)
        return
      }
      clear()
      if (session) {
        cancel(ev)
        close()
      }
    },
    events,
  )
  window.addEventListener(
    'wheel',
    (ev) => {
      clear()
      if (!session) return
      cancel(ev)
      menu.scroll(ev)
    },
    events,
  )
  window.addEventListener(
    'touchmove',
    (ev) => {
      if (session?.pointer != null && ev.cancelable) ev.preventDefault()
    },
    events,
  )
  window.addEventListener('dragstart', clear, true)
  document.getElementById('rows').addEventListener('scroll', clear)
  for (const name of ['blur', 'resize', 'pagehide']) window.addEventListener(name, () => close())
  document.addEventListener('visibilitychange', () => close())
  return { close, preview: menu.preview, active: () => !!session, sample: menu.sample }
}
