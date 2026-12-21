// A gesture owns the positions on screen when it began. Keep using fresh
// samples for those IDs, including distances, instead of freezing telemetry.
// Never move a local arrival into the middle of a row of fold addresses.
export function holdPositions(previous, live) {
  if (!previous.length) return live
  const items = new Map(live.map((item) => [item.id, item]))
  const result = previous.map((old) => {
    const next = items.get(old.id)
    if (!next)
      return old.lost
        ? old
        : { id: old.id, name: old.name, kind: old.kind, group: old.group, lost: true, joined: old.joined }
    items.delete(old.id)
    return old.joined ? { ...next, joined: true } : next
  })
  for (const item of items.values()) result.push({ ...item, joined: true })
  return result
}

// One set of keyboard listeners per overview. Release the hold in every
// visible pane before repainting once, within the original event. That
// ensures a departed pilot is gone before the next click can be dispatched.
const groups = new WeakMap()
function groupFor(s, refresh) {
  const members = groups.get(refresh)
  if (members) return members
  const set = new Set()
  groups.set(refresh,set)
  const run = (key, ev) => {
    let changed = false
    for (const member of set) if (member[key](ev)) changed = true
    if (changed && s.self && s.scene) refresh()
  }
  window.addEventListener('keydown', (ev) => {
    if (ev.repeat || ev.isComposing || ev.altKey ||
        !['Control','Meta','Shift','q','w','e','s'].includes(
          ev.key.length === 1 ? ev.key.toLowerCase() : ev.key)) return
    if (ev.target.closest?.('input,textarea,select,[contenteditable],dialog') ||
        document.querySelector('dialog[open]')) return
    // Read layout before setting any classes in the group.
    const visible = [...set].filter(member=>member.enabled())
    for (const member of visible) member.hold(ev.code || ev.key)
  }, true)
  window.addEventListener('keyup',ev=>run('lift',ev),true)
  window.addEventListener('blur',()=>run('dismiss'))
  document.addEventListener('visibilitychange',()=>run('dismiss'))
  document.addEventListener('focusin',ev=>{
    if (ev.target.closest?.('dialog, input, textarea, select, [contenteditable]')) run('dismiss')
  })
  return set
}

// Cover both event orders (including releasing Ctrl / Q before mouseup).
// A click fires after pointerup, so unlock on the next task. No modifier
// tracking while typing, in a dialog, or on the address-only directory.
export function contactOrder(s, rows, refresh, { signal, filter = () => s.filter } = {}) {
  const panel = rows.closest('#overview, .aux-overview')
  const capture = { capture: true, signal }
  const held = new Set(),
    pointers = new Set()
  let last = [],
    context = '',
    aimingUntil = 0,
    visibleTimer,
    releaseTimer,
    pending = false
  const active = () => held.size > 0 || pointers.size > 0 || pending
  function indicate() {
    if (active()) panel.classList.add('fixed-order')
  }
  const clear = () => {
    clearTimeout(visibleTimer)
    clearTimeout(releaseTimer)
    held.clear()
    pointers.clear()
    aimingUntil = 0
    pending = false
    if (panel.classList.contains('fixed-order')) panel.classList.remove('fixed-order')
  }
  const enabled = () =>
    s.self &&
    s.scene &&
    filter() !== 'system' &&
    !s.self.docked &&
    !s.passing?.active() &&
    !panel.classList.contains('collapsed') &&
    !panel.classList.contains('in-transit') &&
    !!panel.offsetWidth
  const group = groupFor(s,refresh)
  const member = {
    enabled,
    hold(k) {
      held.add(k)
      indicate()
    },
    lift(ev) {
      if (!held.delete(ev.code || ev.key) || active()) return false
      clear()
      return true
    },
    dismiss() {
      if (!active() && !aimingUntil) return false
      clear()
      return true
    },
  }
  group.add(member)
  // A ship overtaking the intended row between mouse arrival and the
  // press should not inherit that press. Only real pointer movement
  // renews the brief grace period. A resort can synthesize pointerover.
  const stopAiming = () => { aimingUntil = 0 }
  rows.addEventListener('pointermove', (ev) => {
    if (ev.pointerType === 'touch' || ev.buttons || active()) return
    aimingUntil = ev.target.closest('[data-select],[data-hop]') ? performance.now() + 650 : 0
  }, capture)
  for (const name of ['pointerleave', 'wheel', 'scroll'])
    rows.addEventListener(name, stopAiming, { passive: true, signal })
  rows.addEventListener(
    'pointerdown',
    (ev) => {
      if (!ev.target.closest('[data-select],[data-hop]') || !enabled()) return
      clearTimeout(releaseTimer)
      clearTimeout(visibleTimer)
      pending = false
      pointers.add(ev.pointerId)
      visibleTimer = setTimeout(indicate, 220)
    },
    capture,
  )
  function release(ev) {
    if (!pointers.delete(ev.pointerId) || pointers.size) return
    pending = true
    releaseTimer = setTimeout(() => {
      pending = false
      if (active()) return
      clear()
      if (s.self && s.scene) refresh()
    }, 0)
  }
  window.addEventListener('pointerup', release, capture)
  window.addEventListener('pointercancel', release, capture)
  signal?.addEventListener('abort', () => {
    group.delete(member)
    clear()
  }, { once: true })
  return {
    apply(key, live) {
      if (key !== context) {
        clear()
        context = key
      }
      if (aimingUntil && aimingUntil <= performance.now()) stopAiming()
      last = active() || aimingUntil ? holdPositions(last, live) : live
      return last
    },
    reset() {
      clear()
      last = []
      context = ''
    },
  }
}
