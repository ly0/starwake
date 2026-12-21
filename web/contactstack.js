import { stackMembers, stackOrder, stackPlace, countPlace } from './stacklayout.js'
import { scopeIdentity } from './scopeframe.js'
import { protectedMark, watchMark } from './watchplan.js'
import { contactStyle, bracketName, paintContactIcon, writeReading } from './ui.js'
import { attentionText, warrant, contactPressure } from './mandate.js'
import { icon, kinds, dist } from './icons.js'
import { altitude, levelText } from './spatial.js'
import { portActivity } from './harborcraft.js'
import { maskedPoint } from './contactlabels.js'

const identity = (e) => [e.kind, e.class || 0, e.variant || 0, e.principal || ''].join('/')
const groupIcon =
  '<svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17">' +
  '<path fill="none" stroke="currentColor" stroke-width="1.3" d="M2 7l8-4 8 4-8 4zM2 10.5l8 4 8-4M2 14l8 4 8-4"/></svg>'
const box = (el, r) => {
  el.style.transform = 'translate3d(' + r.left + 'px,' + r.top + 'px,0)'
  el.style.width = r.width + 'px'
  el.style.height = r.height + 'px'
}
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi))
const otherPanel =
  'dialog[open]:not(.folded),#context:not([hidden]),#sky-menu:not([hidden]),' +
  '#body-menu:not([hidden]),#helm-rose:not([hidden]),#disconnected:not([hidden])'

function makeRow(e) {
  const el = document.createElement('button')
  el.type = 'button'
  el.dataset.select = e.id
  el.innerHTML = '<i></i><span></span><small></small><b></b>'
  return { el, id: e.id, identity: identity(e) }
}
function refreshRow(s, item, e) {
  const { el } = item
  const [glyph, name, state, range] = el.children
  if (!e) {
    // Don't slide a different hull under a held pointer.
    el.disabled = true
    delete el.dataset.select
    delete el.dataset.slot
    el.removeAttribute('data-incoming')
    el.removeAttribute('data-scan')
    el.removeAttribute('aria-pressed')
    writeReading(state, '已离场')
    writeReading(range, '—')
    el.title = name.textContent + ' · 已离场'
    return
  }
  const channel = s.sensorTrack(e.id)
  const incoming = contactPressure(s, e)
  const legal = warrant(s, e)
  const mark = contactStyle(s, e, legal)
  const height = levelText(altitude(e, s.me)) || '同高'
  const distance = dist(e.distance)
  const lock =
    channel && (channel.waiting ? '待靠近' : channel.left ? (channel.left / 5).toFixed(1) + ' s' : '已锁定')
  paintContactIcon(glyph, mark, 16)
  if (item.tone !== mark.tone) el.style.setProperty('--ink', (item.tone = mark.tone) || '#b5ecf9')
  if (channel) {
    if (+el.dataset.slot !== channel.channel) el.dataset.slot = channel.channel
  } else if (el.dataset.slot) delete el.dataset.slot
  el.toggleAttribute('data-scan', !!(channel?.waiting || channel?.left))
  el.toggleAttribute('data-incoming', !!incoming)
  const active = String(s.selected === e.id)
  if (el.getAttribute('aria-pressed') !== active) el.setAttribute('aria-pressed', active)
  writeReading(name, bracketName(e))
  writeReading(range, distance)
  writeReading(
    state,
    lock ||
      (incoming ? { active: '来火', inbound: '在途', lock: '被锁定', chase: '追击' }[incoming] : height),
  )
  const title = [
    e.name,
    mark.vessel?.label || kinds[e.kind],
    legal?.short,
    portActivity(e),
    distance,
    height,
    attentionText[incoming],
    channel && '通道 ' + channel.channel + ' · ' + lock,
  ]
    .filter(Boolean)
    .join(' · ')
  if (el.title !== title) el.title = title
}

export function contactStack(s, viewport, markers, panelBounds, sensors, reserveShip) {
  const launch = document.createElement('button')
  launch.id = 'stack-count'
  launch.type = 'button'
  launch.hidden = true
  launch.innerHTML = groupIcon + '<span></span>'
  launch.setAttribute('aria-controls', 'contact-stack')
  const root = document.createElement('section')
  root.id = 'contact-stack'
  root.hidden = true
  root.setAttribute('aria-label', '重叠目标')
  root.innerHTML =
    '<div class="cs-head">' +
    groupIcon +
    '<strong>重叠目标</strong><span></span><small>距离</small>' +
    '<button aria-label="收起重叠目标" type="button">' +
    icon('close', 14) +
    '</button></div>' +
    '<div class="cs-list"></div><div class="cs-hint"></div>'
  const [head, list, hint] = root.children
  const wire = document.createElement('div')
  wire.id = 'stack-leader'
  wire.hidden = true
  wire.setAttribute('aria-hidden', 'true')
  viewport.after(wire, launch, root)
  const coarse = matchMedia('(pointer: coarse)')
  let page,
    session,
    waiting,
    press,
    idle,
    lastBadge = 0,
    badge,
    measured,
    dismissed,
    pressedBadge
  const mobile = () => coarse.matches || innerWidth < 680
  function key() {
    const id = scopeIdentity(s)
    return id && [id, s.tactical, s.scene?.rift?.objective?.id || ''].join('/')
  }
  function unavailable(scope = key()) {
    return (
      !scope ||
      s.minimal ||
      document.hidden ||
      s.self.action === 'slip' ||
      s.descent?.active() ||
      s.vista?.active() ||
      s.quay?.active() ||
      s.lightDesk?.active() ||
      s.soundings?.current() ||
      s.scope?.active() ||
      s.wayGlass?.active() ||
      s.finder?.active() ||
      s.panSearch?.active() ||
      s.gateWatch?.open() ||
      viewport.hasAttribute('data-box') ||
      document.body.matches('.cinema,.vista-open,.quay-open,.light-training')
    )
  }
  const hideCount = () => {
    if (badge) wire.hidden = true
    badge = undefined
    if (!launch.hidden) launch.hidden = true
  }
  function close(restore = false) {
    waiting = undefined
    stay()
    if (!session) return
    const previous = session.previous
    mark('')
    session = undefined
    root.hidden = wire.hidden = true
    list.replaceChildren()
    lastBadge = 0
    if (restore && previous?.isConnected && !previous.hidden) previous.focus({ preventScroll: true })
  }
  function clear() {
    close()
    hideCount()
    page = undefined
    measured = undefined
    press = pressedBadge = dismissed = undefined
  }
  function check() {
    if (!session && !waiting && !badge) return
    const scope = key()
    if (page?.key !== scope || unavailable(scope)) clear()
  }
  function live(item, entities) {
    if (!session || item.el.disabled) return
    const e = entities ? entities.get(item.id) : s.entities.find((e) => e.id === item.id)
    if (!e || e.docked || e.remote || e.action === 'cross' || e.id === s.id || identity(e) !== item.identity)
      return
    const lens = s.overviewDesk?.lens()
    const important = protectedMark(s, e)
    if (lens ? important || lens(e) : watchMark(s.watchlist?.current(), s, e, important)) return e
  }
  // Highlight only existing rows. Never reveal contacts outside a pane's
  // own filter, scroll the pane, or change the current weapons director.
  function mark(id) {
    if (session.lit === id && session.linkedRead === s.self) return
    for (const el of session.linked || []) el.removeAttribute('data-stack-focus')
    session.lit = id
    session.linkedRead = s.self
    session.linked = []
    if (!id) return
    const match = '[data-select="' + CSS.escape(id) + '"]'
    session.linked = document.querySelectorAll(
      '#rows .row' + match + ',.aux-rows .row' + match + ',#locks > [data-contact="' + CSS.escape(id) + '"]',
    )
    for (const el of session.linked) el.setAttribute('data-stack-focus', '')
  }
  function highlight() {
    if (!session) return
    const { rect, anchor } = session
    const row = list.querySelector('button:hover') || list.querySelector('button:focus-visible')
    const id = row ? row.dataset.select : anchor
    mark(row?.dataset.select || '')
    const p = page.points.find((v) => v.e.id === id && v.inFrame)
    if (!p || maskedPoint(p.x, p.y, panelBounds(page.t, page.w, page.h), 0)) {
      wire.hidden = true
      return
    }
    connector(p, rect, row?.style.getPropertyValue('--ink'))
  }
  function connector(p, rect, ink, count = false) {
    const x = Math.round(p.x),
      y = Math.round(p.y)
    const dx = clamp(x, rect.left, rect.left + rect.width) - x
    const dy = clamp(y, rect.top + 7, rect.top + rect.height - 7) - y
    const len = Math.hypot(dx, dy)
    wire.hidden = len < (count ? 45 : 18)
    if (wire.hidden) return
    wire.toggleAttribute('data-count', count)
    wire.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
    wire.style.setProperty('--cs-angle', Math.atan2(dy, dx) + 'rad')
    wire.style.setProperty('--cs-length', Math.round(len) - 14 + 'px')
    wire.style.color = ink || '#a7e7fc'
  }
  function position() {
    if (!session) return
    const { rect, rows } = session
    const slots = (rect.height - (mobile() ? 72 : 60)) / rect.row
    const top = Math.floor(list.scrollTop / rect.row)
    const end = Math.min(rows.size, slots + Math.ceil(list.scrollTop / rect.row))
    writeReading(
      head.children[2],
      rows.size > slots ? top + 1 + '–' + end + ' / ' + rows.size : String(rows.size),
    )
  }
  list.addEventListener('scroll', position, { passive: true })
  function refresh() {
    if (!session) return
    if (session.key !== key()) return close()
    const entities = new Map(s.entities.map((e) => [e.id, e]))
    let alive = 0
    for (const item of session.rows.values()) {
      if (item.el.disabled) continue
      const e = live(item, entities)
      refreshRow(s, item, e)
      if (e) alive++
    }
    if (!alive) return close()
    session.read = s.self
    session.selected = s.selected
    session.entities = s.entities
  }
  function open(id, cursor, manual, keyboard = false) {
    waiting = undefined
    if (!page || unavailable() || key() !== page.key || document.querySelector(otherPanel)) return
    const { points, w, h, t } = page
    const panels = panelBounds(t, w, h)
    const bundle = stackMembers(points, id, cursor, panels)
    if (!bundle) return
    const { anchor, group } = bundle
    const focus = cursor || anchor
    // Even a small frigate with no collision radius can fill a good
    // part of the display. Measure it once, when the list unfolds.
    const hull = !s.tactical && reserveShip()
    const room = clearance(points)
    const avoid =
      hull && hull.right - hull.left < w * 0.78 && hull.bottom - hull.top < h * 0.78 ? [...room, hull] : room
    const rect = stackPlace(focus, group, w, h, panels, manual, mobile(), avoid)
    if (!rect) return
    close()
    hideCount()
    const rows = new Map()
    const previous = [...markers.children].find((b) => b.dataset.entity === anchor.e.id)
    session = {
      rect,
      area: {
        left: rect.left,
        top: rect.top,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
      },
      anchor: anchor.e.id,
      key: page.key,
      previous,
      focus,
      rows,
      manual,
      lens: s.overviewDesk?.lens(),
      plan: s.watchlist?.current(),
    }
    for (const { e } of stackOrder(group, s.selected)) {
      const item = makeRow(e)
      rows.set(e.id, item)
      list.append(item.el)
    }
    writeReading(
      hint,
      mobile() ? (s.roseDelay ? '点选目标　长按打开轮盘' : '点选目标') : 'Ctrl / ⌘ 点击锁定　双击接近',
    )
    box(root, rect)
    root.toggleAttribute('data-touch', mobile())
    root.hidden = false
    list.scrollTop = 0
    position()
    refresh()
    if (keyboard) list.querySelector('button:enabled')?.focus({ preventScroll: true })
    highlight()
  }
  function clearance(points) {
    if (page.labels) return page.labels
    if (!s.tactical || !s.selected) return []
    const p = points.find((v) => v.e.id === s.selected && v.inFrame)
    if (!p) return []
    // The standard chart has a fixed caption above the selection. Other
    // modes supply their actual reservations from the label solver.
    return [{ left: p.x - 81, right: p.x + 81, top: p.y - 93, bottom: p.y - 17 }]
  }
  function count(t) {
    if (t < lastBadge && measured === s.selected && lastBadge - t < 0.15) {
      if (badge) {
        const p = page.points.find((v) => v.e.id === s.selected)
        if (!p?.inFrame) return hideCount()
        badge.rect.left = Math.round(p.x + badge.rect.offset[0])
        badge.rect.top = Math.round(p.y + badge.rect.offset[1])
        box(launch, badge.rect)
        connector(p, badge.rect, null, true)
      }
      return
    }
    measured = s.selected
    lastBadge = t + 0.1
    const { w, h, points } = page
    const panels = panelBounds(t, w, h)
    const bundle = stackMembers(points, s.selected, null, panels)
    if (!bundle || document.querySelector(otherPanel)) return hideCount()
    const { anchor, group } = bundle
    const pos = countPlace(
      anchor,
      w,
      h,
      page.labels || [...panels, ...clearance(points)],
      points,
      mobile(),
      badge?.id === s.selected ? badge.rect.offset : null,
    )
    if (!pos) return hideCount()
    badge = { id: s.selected, rect: pos }
    box(launch, pos)
    connector(anchor, pos, null, true)
    writeReading(launch.lastElementChild, String(group.length))
    const label = '展开重叠目标 · ' + group.length
    if (launch.title !== label) launch.title = label
    if (launch.getAttribute('aria-label') !== label) launch.setAttribute('aria-label', label)
    launch.hidden = false
  }
  function frame(points, t, w, h, special, labels) {
    const scope = key()
    if (special || unavailable(scope)) return clear()
    page = { key: scope, w, h, points, t, labels }
    if (session) {
      if (
        session.key !== page.key ||
        session.plan !== s.watchlist?.current() ||
        session.lens !== s.overviewDesk?.lens() ||
        document.querySelector(otherPanel)
      )
        return close()
      if (session.read !== s.self || session.selected !== s.selected || session.entities !== s.entities)
        refresh()
      highlight()
      return
    }
    if (waiting && performance.now() >= waiting.at) open(waiting.id, waiting, false)
    if (session) return
    if (!s.selected) return hideCount()
    count(t)
  }
  function leave() {
    if (!session || session.manual || idle || list.querySelector('button:focus-visible')) return
    const old = session
    idle = setTimeout(() => {
      idle = undefined
      if (session === old) {
        const resume = waiting
        close()
        waiting = resume
      }
    }, 240)
  }
  function stay() {
    waiting = undefined
    clearTimeout(idle)
    idle = undefined
  }
  window.addEventListener(
    'pointermove',
    (ev) => {
      const { clientX: x, clientY: y } = ev
      if (
        press &&
        ev.pointerId === press.pointer &&
        Math.hypot(x - press.x, y - press.y) > (ev.pointerType === 'touch' ? 10 : 5)
      )
        press.dragged = true
      if (ev.buttons || ev.pointerType === 'touch') return
      if (session) {
        const f = session.focus
        if (root.contains(ev.target) || Math.hypot(x - f.x, y - f.y) < 27) return stay()
        leave()
        if (!idle) return
      }
      if (
        !page ||
        !viewport.contains(ev.target) ||
        ev.ctrlKey ||
        ev.metaKey ||
        ev.altKey ||
        ev.shiftKey ||
        ev.target.closest('.bearing,.showing-projection')
      ) {
        waiting = undefined
        return
      }
      const id = ev.target.closest('.marker:not(.bearing)')?.dataset.entity
      if (!waiting || waiting.id !== id || Math.hypot(x - waiting.x, y - waiting.y) > 6)
        waiting = { x, y, id, at: performance.now() + 220 }
    },
    { capture: true, passive: true },
  )
  viewport.addEventListener(
    'wheel',
    () => {
      waiting = undefined
    },
    { passive: true },
  )
  viewport.addEventListener('pointerleave', () => {
    waiting = undefined
  })
  root.addEventListener('pointerenter', stay)
  root.addEventListener('pointerleave', leave)
  head.querySelector('button').onclick = (ev) => close(ev.detail === 0)
  launch.onclick = (ev) => {
    if (badge && badge.id === s.selected && (!ev.detail || pressedBadge === badge.id))
      open(s.selected, null, true, ev.detail === 0)
  }
  window.addEventListener(
    'keydown',
    (ev) => {
      if (
        !page ||
        ev.isComposing ||
        ev.altKey ||
        ev.metaKey ||
        ev.ctrlKey ||
        ev.target.closest?.('input,textarea,select,[contenteditable]') ||
        document.querySelector(otherPanel)
      )
        return
      const marker = ev.target.closest?.('#markers .marker')
      if (marker && !session && ev.key === 'ArrowDown') {
        open(marker.dataset.entity, null, true, true)
        if (!session) return
      } else if (session && ev.key === 'Escape') {
        close(true)
        if (sensors.movingKey() || document.body.hasAttribute('data-assigning')) return
      } else if (session && ['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(ev.key)) {
        const choices = [...list.querySelectorAll('button:enabled')]
        const i = choices.indexOf(document.activeElement)
        const next =
          ev.key === 'Home'
            ? 0
            : ev.key === 'End' || (i === -1 && ev.key === 'ArrowUp')
              ? choices.length - 1
              : (i + (ev.key === 'ArrowUp' ? -1 : 1) + choices.length) % choices.length
        choices[next]?.focus({ preventScroll: true })
        choices[next]?.scrollIntoView({ block: 'nearest' })
        session.manual = true
      } else return
      ev.preventDefault()
      ev.stopImmediatePropagation()
    },
    true,
  )
  function guard(ev) {
    if (ev.type === 'pointerdown') {
      waiting = press = undefined
      pressedBadge = launch.contains(ev.target) ? badge?.id : undefined
      dismissed = undefined
      if (!root.contains(ev.target)) {
        if (
          session?.manual &&
          ev.button === 0 &&
          ev.isPrimary &&
          viewport.contains(ev.target) &&
          !ev.target.closest('button') &&
          !ev.ctrlKey &&
          !ev.metaKey &&
          !sensors.movingKey()
        )
          dismissed = ev.pointerId
        close()
      }
    }
    const el = ev.target.closest?.('#contact-stack [data-select]')
    if (!el) return
    const item = session?.rows.get(el.dataset.select)
    const stale = !item || item.el !== el || unavailable() || session.key !== key() || !live(item)
    const drag =
      press &&
      ev.pointerId === press.pointer &&
      (ev.type === 'pointerup' || (ev.type === 'click' && ev.detail)) &&
      (press.el !== el || press.dragged)
    if (stale || drag) {
      ev.preventDefault()
      if (stale) {
        if (item) refreshRow(s, item)
        refresh()
      }
      if (ev.type !== 'pointerup' && ev.type !== 'pointerdown') ev.stopImmediatePropagation()
      return
    }
    if (ev.type === 'pointerdown' && ev.button === 0)
      press = { el, pointer: ev.pointerId, x: ev.clientX, y: ev.clientY }
  }
  for (const type of ['pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu'])
    window.addEventListener(type, guard, true)
  window.addEventListener(
    'pointercancel',
    () => {
      press = pressedBadge = undefined
    },
    true,
  )
  for (const type of ['blur', 'resize', 'pagehide']) window.addEventListener(type, clear)
  document.addEventListener('visibilitychange', clear)
  return { check, clear, frame, reserve: () => session?.area, dismissed: (ev) => dismissed === ev.pointerId }
}
