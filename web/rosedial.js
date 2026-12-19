import { icon } from './icons.js'

export const clampDial = (n, a, b) => Math.max(a, Math.min(b, n))
const octant = Math.PI / 4
const unit = (n) => [Math.sin(octant * n), -Math.cos(octant * n)]
export function dialSize(w, h, x, y) {
  const radius = Math.max(80, Math.min(145, Math.floor((w - 18) / 2), Math.floor((h - 100) / 2)))
  const up = y >= h / 2
  const cx = clampDial(x, radius + 7, w - radius - 7)
  const cy = clampDial(y, radius + (up ? 7 + 81 : 7), h - radius - (up ? 7 : 7 + 81))
  return { x: cx, y: cy, radius, up }
}

// A few degrees of hysteresis at a boundary keep a slow mouse from
// repeatedly crossing it. The hub is always an escape route.
export function dialSlot(x, y, radius, prior = -1) {
  if (Math.hypot(x, y) < radius * 0.358) return -1
  const a = Math.atan2(x, -y) / octant
  if (prior >= 0 && Math.abs(((a - prior + 20) % 8) - 4) < 0.56) return prior
  return (Math.round(a) + 8) % 8
}

export function dialScale(dial, slot, w, h) {
  const [x, y] = unit(slot)
  const at = (c, d, bound) => (Math.abs(d) < 1e-6 ? Infinity : ((d > 0 ? bound - 7 : 7) - c) / d)
  const start = dial.radius * 0.965
  const room = Math.min(at(dial.x, x, w), at(dial.y, y, h)) - start
  return { start, length: clampDial(room, 46, 178), x, y }
}

export function dragDistance(range, scale, distance) {
  if (distance <= scale.start) return range.initial
  const position = clampDial((distance - scale.start) / scale.length, 0, 1)
  return range.min + Math.round(position * (range.max - range.min))
}

// The scale is a screen-space ruler, separate from the physical preview
// in space. Keyboard, wheel, and the pinned slider all use integer km.
export function drawRuler(canvas, dial, slot, setting, km, enabled) {
  if (!enabled) {
    canvas.hidden = true
    return
  }
  const g = dialScale(dial, slot, innerWidth, innerHeight)
  const ratio = Math.min(2, devicePixelRatio || 1)
  const edge = Math.ceil(2 * (dial.radius + g.length + 28))
  const n = Math.round(edge * ratio)
  if (canvas.width !== n || canvas.hidden) {
    canvas.width = canvas.height = n
    canvas.style.width = canvas.style.height = edge + 'px'
  }
  canvas.hidden = false
  const c = canvas.getContext('2d')
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  c.clearRect(0, 0, edge, edge)
  c.translate(edge / 2, edge / 2)
  const extent = setting.max - setting.min
  const place = (offset, d = 0) => [g.x * (g.start + offset) - g.y * d, g.y * (g.start + offset) + g.x * d]
  const line = (from, to, color, width) => {
    c.beginPath()
    c.moveTo(...from)
    c.lineTo(...to)
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  c.lineCap = 'round'
  const mark = g.length * ((km - setting.min) / Math.max(1, extent))
  line(place(0), place(g.length), '#031322e6', 13)
  line(place(0), place(g.length), '#7da3b9', 1)
  line(place(0), place(mark), '#f6ce90', 2.5)
  const major = g.length < 90 ? 2 : 4
  const count = major * (g.length < 90 ? 4 : 5)
  for (let i = 0; i <= count; i++) {
    const d = (g.length * i) / count
    const span = i % (count / major) ? 2 : 4.5
    line(place(d, -span), place(d, span), d <= mark ? '#ffdda1' : '#9cbbcf', 1)
  }
  c.fillStyle = '#ffce82'
  c.beginPath()
  c.arc(...place(mark), 6.5, 0, 2 * Math.PI)
  c.fill()
  c.strokeStyle = '#201709'
  c.lineWidth = 2
  c.stroke()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'bold 11px system-ui, sans-serif'
  c.lineWidth = 3
  c.strokeStyle = '#081321'
  for (const [d, k] of [
    [6, setting.min],
    [g.length - 7, setting.max],
  ]) {
    const p = place(d, g.y > 0 ? -17 : 17)
    c.strokeText(String(k), ...p)
    c.fillText(String(k), ...p)
  }
}

const slots = Array.from({ length: 8 }, (_, i) => i)
function polar(a, r) {
  return unit(a)
    .map((x) => (x * r).toFixed(2))
    .join(' ')
}
function fan(i, inner, outer, gap) {
  const a = i - 0.5 + gap,
    b = i + 0.5 - gap
  return (
    'M' +
    polar(a, inner) +
    'L' +
    polar(a, outer) +
    'A' +
    outer +
    ' ' +
    outer +
    ' 0 0 1 ' +
    polar(b, outer) +
    'L' +
    polar(b, inner) +
    'A' +
    inner +
    ' ' +
    inner +
    ' 0 0 0 ' +
    polar(a, inner) +
    'Z'
  )
}

export function roseMarkup() {
  const slices = slots
    .map(
      (i) =>
        '<g data-arc="' +
        i +
        '"><path class="cr-blade" d="' +
        fan(i, 52, 126, 0.016) +
        '"/><path class="cr-edge" d="' +
        fan(i, 126, 128.5, 0.017) +
        '"/><path class="cr-drag" d="' +
        fan(i, 132, 134, 0.34) +
        '"/><path class="cr-notch" transform="rotate(' +
        i * 45 +
        ')" d="M-4 -131L0 -136L4 -131"/></g>',
    )
    .join('')
  const marks = Array.from({ length: 120 }, (_, n) => {
    const a = n / 15
    return 'M' + polar(a, n % 5 ? 137 : 135) + 'L' + polar(a, 139)
  }).join('')
  const buttons = slots
    .map((i) => {
      const [x, y] = unit(i)
      return (
        '<button type="button" class="cr-slot" data-slot="' +
        i +
        '" tabindex="-1" style="left:' +
        (50 + 31.55 * x) +
        '%;top:' +
        (50 + 31.55 * y) +
        '%"><span></span><b></b></button>'
      )
    })
    .join('')
  return (
    '<canvas class="cr-ruler" hidden aria-hidden="true"></canvas>' +
    '<div class="cr-main"><svg aria-hidden="true" class="cr-wheel" viewBox="-145 -145 290 290">' +
    '<defs><radialGradient id="helm-alloy" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="127"><stop offset=".4" stop-color="#0c1e2d"/><stop offset=".49" stop-color="#112535"/><stop offset=".83" stop-color="#183040"/><stop offset=".97" stop-color="#0c1c2c"/><stop offset="1" stop-color="#1c354a"/></radialGradient></defs>' +
    '<circle class="cr-face" r="129"/><circle class="cr-hub" r="51"/>' +
    '<path d="' +
    marks +
    '" class="cr-marks"/>' +
    slices +
    '<circle r="119" class="cr-vernier" pathLength="240" stroke-dasharray=".23 1.77"/>' +
    '<circle r="131" class="cr-lip" pathLength="160" stroke-dasharray="17 3" transform="rotate(26 0 0)"/>' +
    '</svg>' +
    buttons +
    '<button type="button" class="cr-center" tabindex="-1" aria-label="收起航行轮盘">' +
    '<span></span><b></b><small></small></button></div>' +
    '<section class="cr-info"><header><b id="cr-name"></b><span></span></header>' +
    '<div class="cr-detail"></div><div class="cr-hint"></div>' +
    '<div class="cr-set" hidden><button type="button" data-delta="-1" aria-label="减少一公里">−</button>' +
    '<input type="range" aria-label="本次机动距离，公里" step="1"/>' +
    '<button type="button" data-delta="1" aria-label="增加一公里">+</button>' +
    '<button type="button" class="cr-confirm">执行</button></div></section>' +
    '<span class="cr-a11y" aria-live="polite" aria-atomic="true"></span>'
  )
}

// When there is no adjustable arrival, S and D both go to the
// destination. V keeps its camera function instead of selecting travel.
export function roseShortcuts(orders) {
  const fixed = orders[7].op === 'locateSky'
  return { D: 0, Q: 1, W: 3, L: 4, E: 5, V: fixed ? 7 : 6, S: fixed ? 0 : 7 }
}
export function fillRose(root, orders) {
  const shortcuts = Object.entries(roseShortcuts(orders))
  const bars = [...root.querySelectorAll('[data-arc]')]
  const keys = [...root.querySelectorAll('[data-slot]')]
  for (const [i, a] of orders.entries()) {
    const el = keys[i]
    if (el.dataset.symbol !== a.glyph) {
      el.dataset.symbol = a.glyph
      el.firstChild.innerHTML = icon(a.glyph, 21)
    }
    if (el.lastChild.textContent !== a.label) el.lastChild.textContent = a.label
    el.dataset.op = a.op
    if (i === 0)
      bars[0].dataset.field = ['fieldStart', 'fieldShift'].includes(a.op)
        ? 'attack'
        : a.op === 'fieldCease'
          ? 'cease'
          : ''
    const hotkey = shortcuts
      .filter(([, n]) => i === n)
      .map(([k]) => k)
      .join(' ')
    if (hotkey) el.setAttribute('aria-keyshortcuts', hotkey)
    else el.removeAttribute('aria-keyshortcuts')
    el.setAttribute('aria-disabled', String(!!a.reason))
    el.setAttribute('aria-label', a.label + ' · ' + (a.reason || a.detail))
    bars[i].classList.toggle('ranged', !!a.range && !a.reason)
    bars[i].classList.toggle('muted', !!a.reason)
  }
}
