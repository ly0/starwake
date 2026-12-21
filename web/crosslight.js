// Pointing at a contact is a local, transient visual aid. No selection,
// command, fire preview request or camera callback is available here.
import { at } from './shipdevices.js'
import { waveRun } from './waves.js'
import { orderTrace } from './ordertrace.js'

const entries = [
  '#rows .row[data-select]',
  '.aux-rows .row[data-select]',
  '#locks > [data-contact]',
  '#underfire [data-select]',
  '#local-scope [data-select]',
  '#contact-stack [data-select]',
  '#fleet-bar:not([hidden]) [data-call-target]',
  '#fleet-calls:not([hidden]) [data-call-target]',
  '#receivers .ew-row[data-source]',
  '#incident .op-pins [data-op-target]:not(.op-cycle)',
  '#incident .op-who[data-op-target]',
  '#incident [data-gun-focus]',
  '#mission-contact .cc-pick[data-select]',
  '#mission-contact .cc-lock[data-lock-only]',
  '#overview [data-contact-mode=selected] #subject',
  '#overview [data-contact-mode=selected] .cc-state',
  '#modules .fc-cell[data-flight]',
].join(',')
const contacts = entries + ',#markers .marker[data-entity]'
const ignore = '.sight-handle,input,textarea,dialog,[contenteditable]'
function contactId(s, node) {
  const d = node.dataset
  if (d.flight !== undefined) {
    // Only assigned equipment gets a link. Shooting at contact A while
    // inspecting B must never make B look like the recipient of fire.
    const i = Number(d.flight)
    const me = s.self
    if (!me || node.matches('.offline,.passive')) return ''
    if (d.act === 'attack') return me.sensors?.runs?.[i === 27 ? 8 : i]
    if (d.act === 'mine') return me.action === 'mine' && me.target
    if (d.act === 'module-3') return me.sensors?.link
    return at(s, i)?.target || waveRun(me, i)?.target
  }
  if (node.id === 'subject' || node.classList.contains('cc-state')) return s.selected
  return d.contact || d.select || d.entity || d.source || d.opTarget || d.gunFocus || d.lockOnly || d.callTarget
}
function available(s, id) {
  if (!id || s.minimal || !s.fireControl?.inOperation()) return false
  if (!s.scene.rift.objective.marks?.some((m) => m.id === id)) return false
  return (
    s.entities.some((e) => e.id === id && !e.docked && e.action !== 'cross') &&
    !document.body.matches('.cinema,.vista-open,.quay-open,.light-training') &&
    !document.querySelector('dialog[open],#context:not([hidden]),#disconnected:not([hidden]),.fc-menu')
  )
}
const scope = (s) =>
  [s.id, s.self.class, s.scene.sector.id, s.scene.sector.orbit, s.scene.rift.objective.id].join('/')

// While flying with a wing the distance sort may put every hostile below
// the fold. Borrow the two column captions, never a scroll position or
// a hit area. A row excluded by the pilot's filter is never observed.
function clippedRows() {
  let linked,
    hints = new Set(),
    frame
  const clear = (head) => {
    head.children[0]?.removeAttribute('data-find-side')
    head.children[1]?.removeAttribute('data-find-contact')
  }
  function print() {
    frame = null
    const next = new Map()
    for (const row of linked) {
      if (!row.isConnected || !row.classList.contains('row')) continue
      const list = row.parentElement
      const b = row.getBoundingClientRect()
      const clip = list.getBoundingClientRect()
      if (
        !b.height ||
        !clip.height ||
        (b.top >= clip.top - b.height * 0.4 && b.bottom <= clip.bottom + b.height * 0.4)
      )
        continue
      const panel = list.parentElement
      const head =
        panel.querySelector(':scope > .watch-grid:not([hidden])') ||
        panel.querySelector(':scope > .columns')
      if (!head || head.children.length < 2) continue
      const channel = row.dataset.sensor
      const name = row.querySelector('.name').textContent.split(' · ').at(-1)
      next.set(head, {
        side: b.top < clip.top ? '↑' : '↓',
        label: (channel ? channel + '　' : '') + name,
      })
    }
    for (const head of hints) if (!next.has(head)) clear(head)
    for (const [head, { side, label }] of next) {
      const [type, title] = head.children
      if (type.dataset.findSide !== side) type.dataset.findSide = side
      if (title.dataset.findContact !== label) title.dataset.findContact = label
    }
    hints = new Set(next.keys())
  }
  function schedule() {
    if (linked?.size && !frame) frame = requestAnimationFrame(print)
  }
  // A fast scroll or sort can move a row past the entire viewport
  // without ever crossing an observed visibility threshold.
  document.addEventListener('scroll', schedule, true)
  return (rows) => {
    linked = rows
    if (rows.size) return schedule()
    if (frame) cancelAnimationFrame(frame)
    frame = null
    for (const head of hints) clear(head)
    hints.clear()
  }
}

export function combatLinks(s) {
  const headers = clippedRows()
  const line = orderTrace(s)
  let origin,
    device,
    keyboard = false,
    id = '',
    site,
    pending = false
  let lit = new Set()
  function clear() {
    if (!id) return
    id = ''
    origin = null
    device = null
    line.clear()
    for (const el of lit) el.removeAttribute('data-linked')
    lit.clear()
    headers(lit)
  }
  function update() {
    pending = false
    if (!id) return
    // A sorted row can now represent a different ship. Do not transfer a
    // pointer or a keyboard highlight to a new occupant of the same slot.
    if (
      !origin.isConnected ||
      !origin.matches(contacts) ||
      contactId(s, origin) !== id ||
      !available(s, id) ||
      site !== scope(s) ||
      (keyboard ? !origin.contains(document.activeElement) : !origin.matches(':hover'))
    )
      return clear()
    const next = new Set()
    for (const el of document.querySelectorAll(entries)) {
      if (contactId(s, el) !== id) continue
      next.add(el)
      el.toggleAttribute('data-linked', true)
    }
    for (const el of lit) if (!next.has(el)) el.removeAttribute('data-linked')
    lit = next
    headers(lit)
    line.show(device, lit)
  }
  function point(target, focus = false) {
    if (!(target instanceof Element) || !s.scene?.rift?.objective || target.closest(ignore))
      return clear()
    const el = target.closest(contacts)
    const key = el && contactId(s, el)
    if (!available(s, key)) return clear()
    const control = target.closest('#locks [data-stop-group],#modules .fc-cell[data-flight]')
    if (el === origin && key === id && keyboard === focus && device === control) return
    device = control
    id = key
    origin = el
    site = scope(s)
    keyboard = focus
    update()
  }
  const leave = (ev) => {
    if (origin && !keyboard && !origin.contains(ev.relatedTarget)) clear()
  }
  document.addEventListener(
    'pointerover',
    (ev) => {
      if (!keyboard && !ev.buttons && ev.pointerType !== 'touch') point(ev.target)
    },
    true,
  )
  document.addEventListener(
    'pointermove',
    (ev) => {
      if ((!origin || keyboard) && !ev.buttons && ev.pointerType !== 'touch') point(ev.target)
    },
    true,
  )
  document.addEventListener('pointerout', leave, true)
  document.addEventListener('focusin', (ev) => {
    if (ev.target.matches(':focus-visible')) point(ev.target, true)
  })
  document.addEventListener('focusout', () => {
    if (keyboard) clear()
  })
  document.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key === 'Escape') clear()
    },
    true,
  )
  for (const type of ['pointerdown', 'pointercancel', 'dragstart', 'visibilitychange'])
    document.addEventListener(type, clear, true)
  window.addEventListener('blur', clear)
  return {
    current: () => id,
    onMarker: () => !!origin?.dataset.entity,
    // A snapshot may patch several of these views synchronously.
    refresh() {
      if (!id || pending) return
      pending = true
      queueMicrotask(update)
    },
  }
}
