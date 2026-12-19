import { icon } from './icons.js'
import { cargoIcon } from './ui.js'
import { reserve } from './plating.js'
import { rosePrediction } from './roseorders.js'
import {
  clampDial,
  dialScale,
  dialSize,
  dialSlot,
  dragDistance,
  drawRuler,
  fillRose,
  roseMarkup,
  roseShortcuts,
} from './rosedial.js'

const put = (node, text) => {
  if (node.textContent !== text) node.textContent = text
}
const symbolOf = (entry) => entry.local?.kind || entry.remote?.symbol || 'location'
const kmText = (n) => (n === 0 ? '引航' : String(n) + ' km')

// A second view of the same sensor channel. Never extrapolate lock time
// or expose public-model health before the pilot's scan has completed.
function sensorHub(root, center) {
  const scope = document.createElement('div')
  scope.className = 'cr-instrument'
  scope.setAttribute('aria-hidden', 'true')
  scope.innerHTML =
    '<svg viewBox="0 0 100 100" fill="none"><circle class="cr-dots" cx="50" cy="50" r="48" pathLength="120" stroke-dasharray=".24 1.76"/>' +
    '<circle class="cr-sweep" cx="50" cy="50" r="48" pathLength="100" transform="rotate(-90 50 50)"/>' +
    [0, 1, 2]
      .map(
        (i) =>
          '<g class="cr-band" transform="rotate(' +
          i * 120 +
          ' 50 50)"><path d="M10.83 22.25a48 48 0 0 1 78.34 0" /><path pathLength="100" d="M10.83 22.25a48 48 0 0 1 78.34 0" /></g>',
      )
      .join('') +
    '</svg>'
  center.before(scope)
  const sweep = scope.querySelector('.cr-sweep')
  const rings = [...scope.querySelectorAll('.cr-band')]
  let portrait = '',
    lastGlyph
  function refresh(s, entry) {
    const entity = entry.local
    const active = entity && entry.field
    const t = active && s.sensorTrack?.(entity.id)
    const state = !active ? '' : !t ? 'contact' : t.waiting ? 'waiting' : t.left ? 'acquiring' : 'locked'
    root.dataset.sensor = state
    scope.hidden = !active
    portrait = active ? cargoIcon(entity) : ''
    if (!active) return
    const fraction = t?.left && !t.waiting && t.total ? clampDial(1 - t.left / t.total, 0, 1) : 0
    sweep.style.strokeDasharray = fraction * 100 + ' 100'
    root.style.setProperty('--scan-end', String(fraction))
    const data = state === 'locked' ? t.layers : null
    for (const [i, band] of rings.entries()) {
      const full = data?.max?.[i]
      band.style.display = full ? '' : 'none'
      band.lastChild.style.strokeDasharray = (full ? reserve(data.left[i], full) : 0) + ' 100'
    }
  }
  function draw(order, glyph) {
    const image = order?.range ? '' : portrait
    const id = image || glyph
    if (lastGlyph !== id) {
      center.firstChild.innerHTML = image || icon(glyph, 22)
      center.dataset.icon = glyph
      lastGlyph = id
    }
  }
  return { refresh, draw }
}

export function roseView(s, root, opener, cue) {
  root.innerHTML = roseMarkup()
  const $ = (q) => root.querySelector(q)
  const ruler = $('.cr-ruler'),
    name = $('#cr-name'),
    distance = $('.cr-info header span')
  const main = $('.cr-main'),
    center = $('.cr-center'),
    live = $('.cr-a11y')
  const slider = $('input'),
    controls = $('.cr-set')
  const detail = $('.cr-detail'),
    hint = $('.cr-hint')
  const keys = [...main.querySelectorAll('[data-slot]')]
  const bars = [...main.querySelectorAll('[data-arc]')]
  let dial,
    data,
    slot = -1,
    km,
    pinned,
    edge,
    textKey = '',
    tap,
    input,
    wheel = 0
  const hub = sensorHub(root, center)
  const order = () => data?.choices[slot]
  function show(entry, point, stay, touch) {
    data = entry
    dial = dialSize(innerWidth, innerHeight, point.x, point.y)
    pinned = stay
    edge = !pinned && Math.hypot(point.x - dial.x, point.y - dial.y) > dial.radius * 0.28
    tap = touch
    slot = -1
    km = input = undefined
    wheel = 0
    root.style.setProperty('--cr-x', dial.x + 'px')
    root.style.setProperty('--cr-y', dial.y + 'px')
    root.style.setProperty('--cr-r', dial.radius + 'px')
    const middle = clampDial(
      dial.x,
      Math.min(145, innerWidth / 2),
      Math.max(innerWidth - 145, innerWidth / 2),
    )
    root.style.setProperty('--cr-readout', middle + 'px')
    root.classList.toggle('up', dial.up)
    root.classList.toggle('short', dial.radius < 121)
    root.classList.toggle('tiny', dial.radius < 97)
    root.dataset.mode = edge ? 'edge' : stay ? 'click' : 'hold'
    root.dataset.target = entry.local?.id || 'way-' + entry.remote.i
    opener.setAttribute('aria-expanded', 'true')
    root.hidden = false
    refresh(entry)
    s.alignScans?.()
    if (stay) root.focus({ preventScroll: true })
  }
  function hide() {
    root.hidden = true
    opener.setAttribute('aria-expanded', 'false')
    data = dial = null
    textKey = ''
    live.textContent = ''
    slot = -1
    wheel = 0
    delete root.dataset.target
    delete root.dataset.active
    delete root.dataset.km
  }
  function pin() {
    pinned = true
    edge = false
    root.dataset.mode = 'click'
    root.focus({ preventScroll: true })
    paint()
  }
  function refresh(entry) {
    const prev = order()
    data = entry
    const next = order()
    // Do not turn an unavailable gesture into a live order mid-drag,
    // e.g. when a ship crosses the minimum warp distance.
    if (prev && (prev.op !== next.op || (!pinned && !!prev.reason !== !!next.reason))) return false
    const sig = data.choices
      .map((a) => [a.op, a.label, a.detail, a.reason, a.range?.initial].join('/'))
      .join('|')
    if (sig !== textKey) {
      textKey = sig
      fillRose(root, data.choices)
    }
    hub.refresh(s, entry)
    put(name, data.name)
    put(distance, data.distance)
    paint()
    return true
  }
  function paint() {
    const a = order()
    const range = !a?.reason && a?.range
    if (range && km == null) km = range.initial
    const value = range ? kmText(km) : ''
    const contact = data.field && s.sensorTrack?.(data.local.id)
    const state = !contact
      ? '未锁定'
      : contact.waiting
        ? '等待进入射程'
        : contact.left
          ? (contact.left / 5).toFixed(1) + ' s'
          : '已锁定 ' + contact.channel
    const title = a ? value || a.label : data.field ? state : data.place
    const advice = a
      ? rosePrediction(s, data, a, km)
      : edge
        ? '松开后点选指令'
        : pinned
          ? '点选指令 · 点击圆心收起'
          : '拖向指令，松开执行'
    const how = edge
      ? '点击空白处取消'
      : !a
        ? pinned
          ? tap
            ? '带金色刻度的指令可调整距离'
            : '← → 选择　↑ ↓ 调距　回车执行'
          : tap
            ? '轻触可点选 · 向外拖动调距'
            : '向外拖动调距 · 回到中心取消'
        : a.reason
          ? '当前无法执行'
          : range
            ? tap
              ? '滑动选距 · 松手执行'
              : '向外拖动或滚轮调距 · 松手执行'
            : pinned
              ? tap
                ? '点选执行 · 点击空白处取消'
                : '回车执行 · Esc 取消'
              : '松开执行 · 回到中心取消'
    const shape = a?.glyph || symbolOf(data)
    hub.draw(a, shape)
    put(center.children[1], title)
    put(
      center.lastChild,
      range
        ? a.label
        : a?.reason
          ? '不可用'
          : a
            ? pinned
              ? tap
                ? '点选执行'
                : '回车执行'
              : '松开执行'
            : data.field
              ? contact?.left && !contact.waiting
                ? '锁定中'
                : data.distance
              : '航行',
    )
    put(detail, advice)
    if (pinned) put(live, [a?.label || data.name, value, advice].filter(Boolean).join(' '))
    const op = a?.op || ''
    if (root.dataset.active !== op) root.dataset.active = op
    root.classList.toggle('unavailable', !!a?.reason)
    root.classList.toggle('aiming', !!a)
    for (let i = 0; i < 8; i++) {
      const chosen = slot === i
      bars[i].classList.toggle('hot', chosen)
      keys[i].classList.toggle('hot', chosen)
      const tab = pinned && (chosen || (slot < 0 && i === 0)) ? 0 : -1
      if (keys[i].tabIndex !== tab) keys[i].tabIndex = tab
    }
    if (range && root.dataset.km !== String(km)) root.dataset.km = String(km)
    else if (!range && root.dataset.km != null) delete root.dataset.km
    const adjust = pinned && !!range
    controls.hidden = !adjust
    hint.hidden = !!adjust
    if (adjust) {
      if (slider.min !== String(range.min)) slider.min = String(range.min)
      if (slider.max !== String(range.max)) slider.max = String(range.max)
      if (slider.value !== String(km)) slider.value = String(km)
      if (slider.getAttribute('aria-valuetext') !== value) slider.setAttribute('aria-valuetext', value)
      put($('.cr-confirm'), a.label)
      $('[data-delta="-1"]').disabled = km <= range.min
      $('[data-delta="1"]').disabled = km >= range.max
    } else put(hint, how)
    drawRuler(ruler, dial, slot, range, km, !!range && !pinned && !edge)
  }
  function aim(next, focus = false) {
    if (slot !== next) {
      slot = next
      km = input = undefined
      wheel = 0
      if (slot >= 0) cue('select')
    }
    if (slot >= 0 && focus) keys[slot].focus({ preventScroll: true })
    paint()
  }
  function change(next) {
    const a = order()
    if (!a?.range || a.reason || !Number.isFinite(next)) return
    km = clampDial(Math.round(next), a.range.min, a.range.max)
    paint()
  }
  function move(point) {
    if (edge) return
    const x = point.x - dial.x,
      y = point.y - dial.y
    const k = dialSlot(x, y, dial.radius, slot)
    if (k !== slot) aim(k)
    const a = order()
    if (!a?.range || a.reason || pinned) return
    const radius = Math.hypot(x, y)
    if (input != null && Math.abs(input - radius) < 5) return
    input = null
    const scale = dialScale(dial, k, innerWidth, innerHeight)
    const value = dragDistance(a.range, scale, radius)
    if (km !== value) change(value)
  }
  function scroll(ev) {
    if (!order()?.range || !ev.deltaY) return
    input = Math.hypot(ev.clientX - dial.x, ev.clientY - dial.y)
    wheel += ev.deltaY * (ev.deltaMode ? 34 : 1)
    if (Math.abs(wheel) >= 12) {
      change(km - Math.sign(wheel))
      wheel = 0
    }
  }
  return {
    show,
    hide,
    refresh,
    // Keep the centre on the owner's clock without reassigning wedges
    // underneath a held pointer. Order validation stays in commandRose.
    sample() {
      if (!data?.field) return
      hub.refresh(s, data)
      paint()
    },
    move,
    aim,
    change,
    scroll,
    pin,
    shortcut: (code) =>
      code.startsWith('Key') ? roseShortcuts(data.choices)[code.slice(3)] : undefined,
    slot: () => slot,
    dial: () => dial,
    km: () => km,
    order,
    pinned: () => pinned,
    edge: () => edge,
    slider,
    inSlot: (x, y) =>
      Math.hypot(x - dial.x, y - dial.y) <= dial.radius
        ? dialSlot(x - dial.x, y - dial.y, dial.radius)
        : -1,
    preview() {
      const a = order()
      if (
        !data?.local ||
        !a ||
        a.reason ||
        edge ||
        !['orbit', 'hold', 'slip', 'approach'].includes(a.op)
      )
        return
      return { ...dial, id: data.local.id, op: a.op, km: km ?? (a.op === 'slip' ? 2 : 1) }
    },
  }
}
