import { attentionText } from './mandate.js'
import { icon, color, kinds } from './icons.js'
import { flightDistance } from './course.js'
import { scanFraction } from './scanclock.js'
import { bearingText, placeChannels, stepScale, scopeIdentity } from './scopeframe.js'

const setText = (el, value) => {
  if (el.textContent !== value) el.textContent = value
}
const set = (el, key, value) => {
  if (el.getAttribute(key) !== value) el.setAttribute(key, value)
}
export const scopeColor = (p) => {
  if (['ally', 'cargo', 'clear'].includes(p.role)) return '#83e1cc'
  if (['warden', 'pirate', 'raider'].includes(p.e.kind)) return '#ff8a79'
  return color[p.e.kind] || '#8edcec'
}
const shape = (p) =>
  p.role === 'medic'
    ? 'repair'
    : p.role === 'node'
      ? 'node'
      : p.role === 'core'
        ? 'core'
        : ['raider', 'pirate', 'warden'].includes(p.e.kind)
          ? 'interceptor'
          : p.e.kind
const symbols = {
  node: 'M8 2h8l6 10-6 10H8L2 12ZM8 12h8',
  core: 'M12 1 23 12 12 23 1 12ZM8 12h8M12 8v8',
  repair: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7Z',
  interceptor: 'M2 6l10 5 10-5-10 14Z',
  player: 'M12 3l9 16-9-4-9 4Z',
}
const glyph = (name) =>
  symbols[name]
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + symbols[name] + '"/></svg>'
    : icon(name)
const short = (p) => p.e.name?.split(' · ').at(-1) || kinds[p.e.kind] || '目标'
const height = (p) =>
  Math.abs(p.dz) < 0.0005 ? '同高' : (p.dz < 0 ? '↓' : '↑') + flightDistance(Math.abs(p.dz))
const describe = (p) => {
  const l = p.lock
  const lock =
    l &&
    '通道 ' +
      l.channel +
      ' · ' +
      (l.waiting ? '等待靠近' : l.left ? '扫描 ' + (l.left / 5).toFixed(1) + ' 秒' : '已锁定')
  return [
    p.e.name || short(p),
    bearingText(p),
    height(p),
    flightDistance(p.range),
    p.outside && '圈外',
    attentionText[p.pressure],
    lock,
  ]
    .filter(Boolean)
    .join(' · ')
}
const identity = (e) => [e.kind, e.class || 0, e.variant || 0].join('/')

// A live hull has its own button. Never rebind a focused, held or hovered
// button to a different hull, even if a pilot has reappeared in a pod.
function contact(parent, p, list) {
  const el = document.createElement('button')
  el.type = 'button'
  el.dataset.select = p.e.id
  el.innerHTML = list
    ? '<span><b hidden></b><i></i><em></em></span><span></span><span></span><span></span>'
    : '<i></i>'
  const sign = el.querySelector('i')
  const number = el.querySelector('b')
  let textColor, left, top
  const read = (p, selected, place) => {
    const tint = scopeColor(p)
    const name = shape(p)
    if (sign.dataset.symbol !== name) {
      sign.innerHTML = glyph(name)
      sign.dataset.symbol = name
    }
    if (textColor !== tint) {
      textColor = tint
      el.style.setProperty('--ls-tint', tint)
    }
    const description = describe(p)
    set(el, 'aria-label', description)
    set(el, 'title', description + ' · Ctrl / ⌘ 点击锁定')
    set(el, 'aria-pressed', String(selected))
    el.toggleAttribute('data-beyond', p.outside)
    el.toggleAttribute('data-attack', p.pressure === 'active' || p.pressure === 'inbound')
    if (p.lock) set(el, 'data-slot', String(p.lock.channel))
    else el.removeAttribute('data-slot')
    const scanning = !!(p.lock && (p.lock.left || p.lock.waiting))
    el.toggleAttribute('data-scanning', scanning)
    if (scanning) el.style.setProperty('--scan-end', String(scanFraction(p.lock)))
    if (list) {
      number.hidden = !p.lock
      if (p.lock) setText(number, String(p.lock.channel))
      setText(el.querySelector('em'), (p.outside ? '圈外　' : '') + short(p))
      setText(el.children[1], bearingText(p))
      setText(el.children[2], height(p))
      setText(el.children[3], flightDistance(p.range))
    } else {
      const x = (50 + place.x / 4.8).toFixed(3) + '%',
        y = (50 + place.y / 3).toFixed(3) + '%'
      if (left !== x) el.style.left = left = x
      if (top !== y) el.style.top = top = y
    }
  }
  parent.append(el)
  return { el, read, body: identity(p.e) }
}
function reconcile(host, cells, records, selected, positions) {
  const stale = new Set(cells.keys())
  for (const p of records) {
    const id = p.e.id
    const slot = positions?.get(id)
    if (positions && !slot) continue
    stale.delete(id)
    let item = cells.get(id)
    if (!item || item.body !== identity(p.e)) {
      item?.el.remove()
      cells.set(id, (item = contact(host, p, !positions)))
    }
    item.read(p, id === selected, slot)
  }
  for (const id of stale) {
    cells.get(id).el.remove()
    cells.delete(id)
  }
}

// Zoom and opening the report are local display operations. Contact orders
// go through the same data-select handlers as the independent overviews.
export function scopePanel(canvas) {
  const root = canvas.closest('#local-scope')
  const panel = root.querySelector('#ls-panel')
  const pins = root.querySelector('#ls-targets')
  const info = root.querySelector('#ls-read')
  const detail = root.querySelector('#ls-detail')
  const list = root.querySelector('#ls-list')
  const toggle = root.querySelector('#ls-size')
  const mode = root.querySelector('#ls-mode')
  const off = root.querySelector('#ls-out')
  const total = root.querySelector('.ls-tools span')
  const table = new Map(),
    signs = new Map()
  let width = canvas.clientWidth,
    expanded = false,
    setting = 'auto',
    extent = 30,
    pending = true
  let positions = new Map(),
    hover,
    wheel = 0,
    last = 0,
    state,
    grid
  const frames = () => {
    pending = true
  }
  const scale = (next) => {
    setting = next
    pending = true
  }
  const step = (out) => scale(stepScale(typeof setting === 'number' ? setting : extent, out))
  function expand(value) {
    if (value === expanded) return
    expanded = value
    root.toggleAttribute('data-open', value)
    detail.hidden = !value
    const title = value ? '收起航区雷达' : '展开航区雷达'
    set(toggle, 'aria-label', title)
    set(toggle, 'title', title)
    set(toggle, 'aria-expanded', String(value))
    toggle.innerHTML = icon(value ? 'close' : 'expand', 14)
    if (!value) {
      list.replaceChildren()
      table.clear()
    }
    positions.clear()
    hover = null
    pending = true
  }
  function clear() {
    expand(false)
    state = grid = undefined
    panel.hidden = true
    delete root.dataset.local
    pins.replaceChildren()
    signs.clear()
    positions.clear()
    hover = null
    setting = 'auto'
    wheel = 0
    pending = true
  }

  const observe = document.querySelector('#overview')
  // A taller selected-object card must not cover the north edge of the
  // instrument. The network row's top edge stays fixed below it.
  function fit() {
    const bottom = observe.getBoundingClientRect().bottom
    const room = root.parentElement.querySelector('.network').getBoundingClientRect().top - bottom - 5
    root.style.setProperty('--ls-fit', Math.max(0, Math.floor(room * 1.6)) + 'px')
    pending = true
  }
  const sizes = new ResizeObserver(fit)
  sizes.observe(observe)
  sizes.observe(root.parentElement.querySelector('.network'))
  window.addEventListener('resize', fit)
  const bounds = new ResizeObserver((entries) => {
    width = entries[0].contentRect.width
    if (!width) {
      expand(false)
      panel.hidden = true
    }
    root.toggleAttribute('data-tight', width < 164)
    positions.clear()
    pending = true
  })
  bounds.observe(canvas)
  mode.addEventListener('click', () => scale(setting === 'auto' ? 'all' : 'auto'))
  off.addEventListener('click', () => scale('all'))
  toggle.addEventListener('click', () => expand(!expanded))
  for (const b of detail.querySelectorAll('[data-span]')) {
    b.addEventListener('click', () => {
      const which = b.dataset.span
      if (which === 'auto' || which === 'all') scale(which)
      else step(which === 'out')
    })
  }
  root.querySelector('.ls-frame').addEventListener(
    'wheel',
    (ev) => {
      if (panel.hidden || ev.ctrlKey || ev.metaKey || !ev.deltaY) return
      ev.preventDefault()
      if (ev.timeStamp - last > 180) wheel = 0
      last = ev.timeStamp
      wheel += ev.deltaY * (ev.deltaMode ? 24 : 1)
      if (Math.abs(wheel) < 45) return
      step(wheel > 0)
      wheel = 0
    },
    { passive: false },
  )
  root.addEventListener('pointerover', (ev) => {
    if (ev.pointerType === 'touch') return
    hover = ev.target.closest('[data-select]')
    frames()
  })
  root.addEventListener('pointerleave', () => {
    hover = null
    frames()
  })
  root.addEventListener('focusin', frames)
  root.addEventListener('focusout', frames)
  // A new world or ship can arrive between the last paint and the next
  // input. Reject stale contacts before targeting and the command wheel.
  // Keep a tap attached to a moving label, cancelling deliberate drags.
  let press
  const moved = (ev) =>
    Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > (ev.pointerType === 'touch' ? 10 : 5)
  root.addEventListener(
    'pointermove',
    (ev) => {
      if (press?.pointer === ev.pointerId && ev.buttons && moved(ev)) press.dragged = true
    },
    true,
  )
  window.addEventListener('pointercancel', () => {
    press = undefined
  })
  const guard = (ev) => {
    if (ev.type === 'pointerdown') press = undefined
    const el = ev.target.closest?.('#local-scope [data-select]')
    if (!el) return
    const id = el.dataset.select
    const item = (pins.contains(el) ? signs : table).get(id)
    const e = state?.entities.find((t) => t.id === id)
    const stale =
      !e ||
      e.docked ||
      e.remote ||
      e.action === 'cross' ||
      scopeIdentity(state) !== grid ||
      item?.el !== el ||
      item.body !== identity(e)
    const drag =
      (ev.type === 'pointerup' || (ev.type === 'click' && ev.detail)) &&
      press?.pointer === ev.pointerId &&
      (press.el !== el || press.dragged || moved(ev))
    if (stale || drag) {
      ev.preventDefault()
      // Let the command wheel handle a drag/release. A deferred sensor
      // press also sees the cancelled release and drops its pending lock.
      if (ev.type !== 'pointerup') ev.stopImmediatePropagation()
      frames()
      return
    }
    if (ev.type === 'pointerdown' && ev.button === 0) {
      press = { pointer: ev.pointerId, x: ev.clientX, y: ev.clientY, el }
      if (!pins.contains(el) || el.hasPointerCapture(ev.pointerId) || !ev.isTrusted) return
      el.setPointerCapture(ev.pointerId)
    }
  }
  for (const type of ['pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu'])
    window.addEventListener(type, guard, true)
  document.addEventListener(
    'pointerdown',
    (ev) => {
      if (expanded && !root.contains(ev.target) && !ev.target.closest('#context,#helm-rose')) expand(false)
    },
    true,
  )
  window.addEventListener(
    'keydown',
    (ev) => {
      if (
        !expanded ||
        ev.key !== 'Escape' ||
        document.querySelector('dialog[open],#context:not([hidden]),#helm-rose:not([hidden])')
      )
        return
      ev.preventDefault()
      ev.stopPropagation()
      expand(false)
      toggle.focus({ preventScroll: true })
    },
    true,
  )

  function display(s, plan, goal, key) {
    state = s
    grid = key
    pending = false
    extent = goal
    if (!root.hasAttribute('data-local')) {
      root.dataset.local = ''
      fit()
    }
    if (!width) return positions
    if (panel.hidden) panel.hidden = false
    const active =
      root.contains(document.activeElement) && document.activeElement.matches(':focus-visible')
        ? document.activeElement.dataset.select
        : hover?.isConnected && hover.matches(':hover') && hover.dataset.select
    const pointed = active || s.combatLinks?.current()
    const near = setting === 'auto',
      full = setting === 'all'
    setText(mode.firstElementChild, near ? '自动' : full ? '全域' : '固定')
    setText(mode.lastElementChild, Number(plan.extent.toFixed(1)) + ' km')
    set(mode, 'title', near ? '查看全航区 · 滚轮调整量程' : '恢复自动量程 · 滚轮调整量程')
    set(mode, 'aria-label', mode.title + ' · 当前 ' + mode.textContent)
    off.hidden = !plan.outside
    if (!off.hidden) {
      setText(off, '+' + plan.outside)
      const threats = plan.contacts.filter((p) => p.outside && p.pressure)
      off.toggleAttribute('data-urgent', !!threats.length)
      const alert = threats.length ? ' · 其中 ' + threats.length + ' 个正在威胁本舰' : ''
      set(off, 'title', '圈外 ' + plan.outside + ' 个目标' + alert + ' · 查看全域')
      set(off, 'aria-label', off.title)
    }
    const picked = (pointed && plan.contacts.find((p) => p.e.id === pointed)) || plan.focus
    plan.reading = picked
    if (picked) {
      const service = picked.service && !pointed
      const name = service
        ? picked.e.kind === 'gate'
          ? '距星门'
          : '距引航标'
        : short(picked) + (expanded ? '　' + bearingText(picked) : '')
      setText(info.firstElementChild, (picked.outside ? '圈外 · ' : '') + name)
      setText(
        info.lastElementChild,
        flightDistance(picked.range) +
          (service
            ? '　' + (picked.e.kind === 'gate' ? '过门 ' : '停靠 ') + picked.service + ' km'
            : '　' + height(picked)),
      )
    } else {
      const face = s.me?.face?.[0]
      setText(info.firstElementChild, '本地 ' + plan.contacts.length)
      setText(
        info.lastElementChild,
        face ? '舰首 ' + String(Math.round(face / 100) % 360).padStart(3, '0') + '°' : '本地航区',
      )
    }
    if (expanded) {
      setText(total, '圈内 ' + (plan.contacts.length - plan.outside) + ' / ' + plan.contacts.length)
      for (const btn of detail.querySelectorAll('[data-span]')) {
        if (btn.dataset.span === 'all' || btn.dataset.span === 'auto')
          set(btn, 'aria-pressed', String(btn.dataset.span === setting))
        else btn.disabled = stepScale(extent, btn.dataset.span === 'out') === extent
      }
      // Sort only at insertion. Changing relative velocity cannot transfer
      // pointer focus or keyboard focus to another contact.
      const rows = plan.contacts
        .slice()
        .sort((a, b) => Number(b.active) - Number(a.active) || a.range - b.range)
      reconcile(list, table, rows, s.selected)
    }
    const next = placeChannels(plan, width, expanded, positions, pointed)
    const k = 480 / width
    for (const slot of next.values()) {
      slot.x *= k
      slot.y *= k
    }
    if (next.size) pins.style.setProperty('--ls-pin', next.values().next().value.size + 'px')
    reconcile(pins, signs, plan.contacts, s.selected, next)
    positions = next
    if (signs.size || table.size) s.alignScans?.()
    return positions
  }
  return { clear, display, mode: () => setting, dirty: () => pending, large: () => expanded }
}
