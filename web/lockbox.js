// The rectangle is a transient selection of visible bracket centres.
// A preview never writes sensor state or changes the pilot's focus.
import { shelter } from './tether.js'
import { pilotingPod } from './capspec.js'
import { panelBounds } from './contactlabels.js'
import { dist } from './icons.js'

const overlaps = (x, y, w, h, list) =>
  list.some((b) => x + w > b.left && x < b.right && y + h > b.top && y < b.bottom)
const corners = [
  [22, -22],
  [-22, -22],
  [22, 22],
  [-22, 22],
  [27, 0],
  [-27, 0],
  [0, -27],
  [0, 27],
]
function numberPlace(x, y, avoid) {
  for (const [dx, dy] of corners) {
    const left = x + dx - 11,
      top = y + dy - 10
    if (
      left < 1 ||
      top < 1 ||
      left + 22 >= innerWidth ||
      top + 20 >= innerHeight ||
      overlaps(left, top, 22, 20, avoid)
    )
      continue
    avoid.push({ left, top, right: left + 22, bottom: top + 20 })
    return [dx, dy]
  }
}

export function receiverWindow(s) {
  const m = s.self,
    sys = m.systems?.hull === (m.class || 0) ? m.systems : null
  const capacity = pilotingPod(s) ? 0 : (sys?.channels ?? s.brief?.channels ?? 0)
  const tracks = m.sensors?.tracks || []
  const slots = []
  for (let i = 0; i < capacity; i++) if (!tracks[i]?.id) slots.push(i + 1)
  const used = tracks.filter((t) => t?.id).length
  const range = (m.waves?.range ?? sys?.reach ?? 1000 * (s.brief?.stats?.receiver?.range || 0)) / 1000
  return { capacity, used, slots, open: slots.length, range }
}

function issue(s, e, rx, release) {
  const contact = s.sensorTrack(e.id)
  if (release) return contact ? '' : '未锁定'
  if (contact) return contact.left || contact.waiting ? '扫描中' : '已锁定'
  if (!rx.capacity) return '无感应器'
  if (shelter(s, e.id) || s.scene?.reception?.[e.id]) return '受保护'
  if (e.action === 'slip' || (e.maxHp > 0 && e.hp === 0)) return '不可锁定'
  if (e.distance > rx.range + 0.001) return '超距'
  const w = s.self.waves
  if (w?.blind) return '范围阻塞'
  if (w?.jammed && !w.in?.some((v) => v.id === e.id && v.effect === 'jammer')) return '受干扰'
  return ''
}

// Try designated enemies first, then nearer objects. Every eligible
// local contact (including a friendly, asteroid or wreck) can be locked.
// The ranking is only for filling scarce channels. It authorizes no fire.
function priority(e, marks) {
  if (
    e.kind === 'raider' ||
    e.kind === 'pirate' ||
    marks?.some((m) => m.id === e.id && (m.act === 'attack' || e.kind === 'warden'))
  )
    return 0
  return 1
}

export function boxOrders(s, inside, release = false) {
  const rx = receiverWindow(s)
  const rows = [],
    skip = new Map(),
    targets = []
  const marks = s.scene?.rift?.objective?.marks
  for (const e of s.entities) {
    if (!inside.has(e.id) || e.id === s.id || e.docked || e.action === 'cross') continue
    // The site's navigation beacon can bear the same name as the ship
    // it leads to. Keep direct locking available for deliberate use.
    if (!release && marks && e.kind === 'beacon' && !marks.some((m) => m.id === e.id)) continue
    rows.push({
      id: e.id,
      reason: issue(s, e, rx, release),
      distance: e.distance,
      priority: priority(e, marks),
    })
  }
  rows.sort((a, b) => a.priority - b.priority || a.distance - b.distance || a.id.localeCompare(b.id))
  for (const row of rows) {
    if (!row.reason && !release && targets.length >= rx.open) row.reason = '通道已满'
    if (row.reason) skip.set(row.reason, (skip.get(row.reason) || 0) + 1)
    else targets.push(row.id)
  }
  return { rx, rows, skip, targets }
}

// State is owned by one pointer from press through release. A dropped
// modifier or a Ctrl-click delivered as contextmenu on macOS must not
// turn selection into steering, a second lock or a camera drag.
export function lockBox(s, viewport, nodes, { enabled, pick, tap, submit }) {
  const layer = document.createElement('div')
  layer.id = 'lock-box'
  layer.hidden = true
  layer.innerHTML =
    '<div class="box-extent"></div><div class="box-picks"></div>' +
    '<output class="box-readout" aria-live="polite"><i></i><b></b><span></span><small></small></output>'
  viewport.append(layer)
  const [rect, picks, panel] = layer.children
  const [mark, title, free, notes] = panel.children
  const pool = []
  const marks = new Set()
  function highlight(targets, drop) {
    const next = new Set(targets)
    for (const node of marks) {
      const id = node.dataset.select || node.dataset.opTarget || node.dataset.contact
      if (!node.isConnected || !next.has(id)) {
        delete node.dataset.pendingLock
        marks.delete(node)
      }
    }
    if (!next.size) return
    for (const node of document.querySelectorAll(
      '#rows .row[data-select],.aux-rows .row[data-select],#incident .op-pins [data-op-target]:not(.op-cycle),#locks [data-contact]',
    )) {
      const id = node.dataset.select || node.dataset.opTarget || node.dataset.contact
      if (!next.has(id)) continue
      marks.add(node)
      const mode = drop ? 'release' : 'lock'
      if (node.dataset.pendingLock !== mode) node.dataset.pendingLock = mode
    }
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
  const label = (node, text) => {
    if (node.textContent !== text) node.textContent = text
  }
  let shot = null,
    blocked = null
  // The mission panel is patched between animation frames. Repaint the
  // existing proposal by contact ID without resampling, steering, or
  // issuing a second command. Cancel drops the proposal with the gesture.
  s.restoreBoxMarks = () => {
    if (shot?.drag && shot.proposal?.length && same()) highlight(shot.proposal, shot.drop)
  }
  let readoutHint,
    readoutHeight
  const accessible = () =>
    s.features?.lockBox &&
    s.self &&
    s.scene?.sector &&
    enabled() &&
    !s.self.docked &&
    !['slip', 'cross'].includes(s.self.action) &&
    !document.body.matches('.cinema,.vista-open,.quay-open,.light-training') &&
    !document.querySelector('dialog[open],#disconnected:not([hidden]),#context:not([hidden])')
  const same = () =>
    accessible() &&
    shot.pilot === s.id &&
    shot.grid === s.scene.sector.id &&
    shot.orbit === (s.scene.sector.orbit || 0) &&
    shot.hull === (s.self.class || 0) &&
    shot.tactical === s.tactical
  function cancel() {
    if (!shot) return
    const { pointer } = shot
    shot = null
    layer.hidden = true
    highlight([], false)
    viewport.removeAttribute('data-box')
    if (viewport.hasPointerCapture(pointer)) viewport.releasePointerCapture(pointer)
  }
  const consume = (ev) => {
    ev.preventDefault()
    ev.stopImmediatePropagation()
  }
  function position(node, x, y) {
    node.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)'
  }
  function update(final = false) {
    if (!shot) return
    if (!same()) return cancel()
    if (!shot.drag) return
    const { x, y, u, v, drop } = shot
    const l = Math.min(x, u),
      t = Math.min(y, v),
      r = Math.max(x, u),
      b = Math.max(y, v)
    const inside = new Map()
    for (const [id, n] of nodes) {
      if (
        n.hidden ||
        (!s.tactical && n.matches('.bearing,.labeled[data-mask]')) ||
        n.classList.contains('showing-projection')
      )
        continue
      const a = n._bracketX,
        c = n._bracketY
      if (!(a >= l && a <= r && c >= t && c <= b)) continue
      if (final && !shot.order?.targets.includes(id)) continue
      // A rectangle ending on top of the overview does not give orders
      // through it. Both tactical and perspective views share the HUD.
      const surface = document.elementFromPoint(a, c)
      if (!surface || !viewport.contains(surface)) continue
      inside.set(id, [a, c])
    }
    const order = boxOrders(s, inside, drop)
    if (final) {
      // Do not substitute another contact after the last visible preview.
      const wanted = new Set(order.targets)
      return shot.order?.targets.filter((id) => wanted.has(id)) || []
    }
    shot.order = order
    const { rows, targets, skip, rx } = order
    // Read before writing. Labels have already moved around the HUD;
    // avoid both their new positions and neighbouring contact centres.
    const windows = panelBounds(),
      avoid = windows.slice()
    for (const node of nodes.values()) {
      if (node.hidden) continue
      const x = node._bracketX,
        y = node._bracketY
      avoid.push({ left: x - 10, right: x + 10, top: y - 10, bottom: y + 10 })
      if (node.hasAttribute('data-stow')) continue
      const tag = node.querySelector('.tag').getBoundingClientRect()
      if (tag.width > 0 && tag.height > 0) avoid.push(tag)
    }
    shot.proposal = targets
    highlight(targets, drop)
    let count = 0
    for (const { id, reason } of rows) {
      const [px, py] = inside.get(id)
      let glyph = pool[count++]
      if (!glyph) {
        glyph = document.createElement('i')
        glyph.innerHTML = '<b></b>'
        pool.push(glyph)
        picks.append(glyph)
      }
      glyph.hidden = false
      position(glyph, px, py)
      const index = targets.indexOf(id)
      const name = index < 0 ? 'omitted' : 'proposed'
      if (glyph.className !== name) glyph.className = name
      const value = index < 0 ? '·' : drop ? '−' : String(rx.slots[index])
      const badge = glyph.firstElementChild
      const step = index < 0 ? null : numberPlace(px, py, avoid)
      badge.hidden = !step
      if (step) position(badge, ...step)
      label(badge, value)
      if (glyph.dataset.bracket !== id) glyph.dataset.bracket = id
      if (glyph.dataset.reason !== reason) glyph.dataset.reason = reason
    }
    for (; count < pool.length; count++) pool[count].hidden = true
    const action = drop ? '解除' : '锁定'
    const hint = Array.from(skip, ([reason, n]) => reason + ' ' + n)
    if (!drop && targets.length) {
      if (s.self.portClock?.guard) hint.unshift('将解除离港保护')
      else if (s.self.tether?.active) hint.unshift('将解除系留')
      else if (s.scene?.reception?.[s.id] || s.scene?.tethers?.[s.id]?.guard)
        hint.unshift('将解除抵达保护')
    }
    label(mark, drop ? '−' : '+')
    label(title, action + ' ' + targets.length)
    const left = drop ? rx.open + targets.length : rx.open - targets.length
    label(free, '余 ' + left + ' / ' + rx.capacity)
    label(
      notes,
      hint.join(' · ') ||
        (!rows.length
          ? '拖过目标标记 · Esc 取消'
          : drop
            ? '同时结束相关作业'
            : '锁距 ' + dist(rx.range) + ' · Esc 取消'),
    )
    if (layer.hidden) layer.hidden = false
    const mode = drop ? 'release' : 'lock'
    if (layer.dataset.mode !== mode) layer.dataset.mode = mode
    position(rect, l, t)
    rect.style.width = r - l + 'px'
    rect.style.height = b - t + 'px'
    // Most updates reuse the same one- or two-line note. Measure only if
    // its text changes, including the case where several reasons wrap.
    if (readoutHint !== notes.textContent) {
      readoutHint = notes.textContent
      readoutHeight = panel.offsetHeight + 3
    }
    const height = readoutHeight
    const anchors = [
      [16, 16],
      [-218, 16],
      [16, -height - 16],
      [-218, -height - 16],
      [-101, -height - 34],
      [-101, 40],
      [-218, -height - 65],
      [16, -height - 65],
      [-254, -height],
      [51, -height],
    ]
    const proposals = anchors.map(([dx, dy]) => [
      clamp(u + dx, 6, innerWidth - 208),
      clamp(v + dy, 6, innerHeight - height - 8),
    ])
    // A dense formation can fill the area beside the pointer. Before
    // obscuring its brackets, test nearby margins in increasing rings.
    const clear = ([x, y]) => !overlaps(x, y, 202, height, avoid)
    let place = proposals.find(clear)
    for (let r = 1; !place && r <= 5; r++) {
      for (const [dx, dy] of anchors) {
        const p = [
          clamp(u + dx + Math.sign(dx + 101) * 36 * r, 6, innerWidth - 208),
          clamp(v + dy + Math.sign(dy) * 28 * r, 6, innerHeight - height - 8),
        ]
        if (clear(p)) {
          place = p
          break
        }
      }
    }
    const near = proposals.find(([x, y]) => !overlaps(x, y, 202, height, windows))
    position(panel, ...(place || near || proposals[0]))
  }
  window.addEventListener(
    'pointerdown',
    (ev) => {
      blocked = null
      if (shot && ev.pointerId !== shot.pointer) cancel()
    },
    true,
  )
  viewport.addEventListener(
    'pointerdown',
    (ev) => {
      const marker = ev.target.closest('.marker[data-entity]')
      if (
        shot ||
        ev.defaultPrevented ||
        !ev.isPrimary ||
        ev.button !== 0 ||
        ev.pointerType === 'touch' ||
        (!ev.ctrlKey && !ev.metaKey) ||
        ev.altKey ||
        (!marker && ev.target.closest('button')) ||
        !accessible()
      )
        return
      const x = ev.clientX,
        y = ev.clientY
      const at = marker?.dataset.entity || (!s.tactical && pick(x, y))
      shot = {
        x,
        y,
        u: x,
        v: y,
        at,
        pointer: ev.pointerId,
        drop: ev.shiftKey,
        drag: false,
        grid: s.scene.sector.id,
        orbit: s.scene.sector.orbit || 0,
        hull: s.self.class || 0,
        pilot: s.id,
        tactical: s.tactical,
      }
      blocked = { id: ev.pointerId }
      viewport.setPointerCapture(ev.pointerId)
      consume(ev)
    },
    true,
  )
  viewport.addEventListener(
    'pointermove',
    (ev) => {
      if (!shot || shot.pointer !== ev.pointerId) return
      consume(ev)
      if (!(ev.buttons & 1)) return cancel()
      shot.u = ev.clientX
      shot.v = ev.clientY
      if (!shot.drag && Math.hypot(shot.x - shot.u, shot.y - shot.v) > 5) {
        shot.drag = true
        viewport.dataset.box = 'select'
      }
      update()
    },
    true,
  )
  viewport.addEventListener(
    'pointerup',
    (ev) => {
      if (!shot || shot.pointer !== ev.pointerId) return
      consume(ev)
      if (!same() || ev.button !== 0) return cancel()
      const { at, drag, x, y, drop } = shot
      const ids = drag ? update(true) : null
      cancel()
      if (drag) {
        if (ids?.length) submit(ids, drop)
      } else if (at && Math.hypot(ev.clientX - x, ev.clientY - y) <= 5) tap(at, drop)
    },
    true,
  )
  for (const name of ['lostpointercapture', 'pointercancel'])
    viewport.addEventListener(
      name,
      (ev) => {
        if (ev.target === viewport && shot?.pointer === ev.pointerId) cancel()
      },
      true,
    )
  for (const name of ['click', 'contextmenu', 'dblclick'])
    window.addEventListener(
      name,
      (ev) => {
        if (!blocked || !viewport.contains(ev.target) || ev.button !== 0) return
        if (!shot && (!blocked.released || performance.now() - blocked.released > 400)) return
        if (
          name === 'dblclick' ||
          ev.pointerId === blocked.id ||
          ev.pointerId == null ||
          ev.pointerId < 1
        )
          consume(ev)
      },
      true,
    )
  window.addEventListener(
    'pointerup',
    (ev) => {
      if (blocked?.id === ev.pointerId) blocked.released = performance.now()
    },
    true,
  )
  window.addEventListener(
    'keydown',
    (ev) => {
      if (!shot || ev.key !== 'Escape') return
      cancel()
      consume(ev)
    },
    true,
  )
  for (const event of ['blur', 'resize', 'pagehide']) window.addEventListener(event, cancel)
  document.addEventListener('visibilitychange', cancel)
  return { update, cancel }
}
