import { envelope } from './baseline.js'
import { angle, offset } from './parallax.js'
import { KM_AU, orbitalAltitude } from './astrometry.js'

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (v) => {
  const d = Math.hypot(...v)
  return v.map((n) => n / d)
}
const combine = (a, u, b, v) => u.map((n, i) => a * n + b * v[i])
const normal = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

// Fit a small angular pair on one optical axis. The roll places the
// horizon on the left and the facility on the right. A transit or eclipse
// remains on the disk. A deep-space gate has no parent to fit.
export function focusPair(field, site, box, base) {
  const body = field.byKey.get(site.q.parent)
  if (!body || body.half > 0.24 || body.shadow?.full || (site.dark && site.dark !== body)) return
  const gap = offset(body.n, site.n)
  if (gap > 0.35) return
  const width = box.right - box.left,
    height = box.bottom - box.top
  if (width < 130 || height < 72) return
  const r = Math.max(site.limit, site.offset)
  const alpha = (Math.max(body.half, gap + r) - body.half) / 2
  const delta = dot(body.n, site.n)
  const across =
    gap < 1e-11
      ? unit(normal(body.n, Math.abs(body.n[1]) > 0.91 ? [0, 0, 1] : [0, 1, 0]))
      : unit(combine(1, site.n, -delta, body.n))
  const n = combine(Math.cos(alpha), body.n, Math.sin(alpha), across)
  const up = unit(normal(across, body.n)),
    right = unit(normal(n, up))
  const horizontal = Math.tan(alpha + body.half)
  const vertical = Math.tan(Math.max(body.half, r)) / Math.max(0.8, Math.cos(gap + r + body.half))
  const max = Math.min((0.36 * width) / horizontal, (0.32 * height) / vertical)
  const zoom = Math.min(32768, Math.floor(max / base))
  if (zoom < 1) return
  const focal = zoom * base
  const diskX = -Math.tan(alpha) * focal
  const siteX = Math.tan(gap - alpha) * focal
  const radius =
    (focal * Math.sin(body.half)) / Math.sqrt(Math.cos(alpha) ** 2 - Math.sin(body.half) ** 2)
  const altitude = orbitalAltitude(site.m.a, site.m.way)
  const transit = gap < body.half
  return { n, up, right, zoom, focal, diskX, siteX, radius, body, altitude, transit, gap }
}

export function projectedWindow(site, r, u, focal, axis = site.n) {
  const view = { local: (p) => [dot(p, r), dot(p, u), dot(p, axis)] }
  const b = envelope(view, site.body, site.vertices)
  const w = Math.atan(b.right) - Math.atan(b.left)
  const h = Math.atan(b.bottom) - Math.atan(b.top)
  return {
    left: b.left * focal,
    right: b.right * focal,
    top: b.top * focal,
    bottom: b.bottom * focal,
    diameter: Math.max(w, h),
    pixels: Math.max(b.right - b.left, b.bottom - b.top) * focal,
  }
}

// A straight ruler lies in the tangent plane through the *installation*,
// not on the surface of a body in front of or behind it.
export function focalRule(km, focal, maximum = 142) {
  const scale = km / focal
  const target = maximum * scale
  const unit = target > KM_AU * 0.02 ? KM_AU : target >= 1 ? 1 : 0.001
  const base = 10 ** Math.floor(Math.log10(target / unit))
  const d = target / (base * unit)
  const n = (d >= 5 ? 5 : d >= 2 ? 2 : 1) * base
  const size = n * unit
  const text =
    Number(n.toPrecision(4)).toLocaleString('en-US', { maximumFractionDigits: 5 }) +
    (unit === KM_AU ? ' AU' : unit === 1 ? ' km' : ' m')
  return { size, width: size / scale, text }
}

export function drawRule(c, pose, box, blocks) {
  const { x, y, foot, site, focal, pair } = pose
  const { left, right, top, bottom } = foot
  const w = box.right - box.left
  const h = box.bottom - box.top
  const compact = w < 490
  // Keep marker tags clear of the silhouette and off its scale.
  const l = x + Math.min(-23, left - 14),
    r = x + Math.max(23, right + 14)
  const a = y + Math.min(-23, top - 14),
    b = y + Math.max(23, bottom + 14)
  blocks.push({ x: l, y: a, w: r - l, h: b - a })
  if (w < 115 || h < 65) return
  const tone = site.dark ? '#ffbf83' : site.m.gate ? '#86f2e1' : '#f6d099'
  const length = Math.min(145, Math.max(88, w * 0.34))
  const rule = focalRule(site.km, focal, length)
  const round = (q) => Math.floor(q) + 0.5
  c.save()
  c.lineWidth = 1
  c.strokeStyle = tone
  c.fillStyle = '#edfaff'
  c.shadowColor = '#000e16'
  c.shadowBlur = 4
  // Four corners enclose the hull. There is no artificial minimum
  // apparent size and no silhouette drawn through a foreground limb.
  if (
    foot.pixels >= 12 &&
    !site.dark &&
    l > box.left &&
    r < box.right &&
    a > box.top &&
    b < box.bottom
  ) {
    c.globalAlpha = 0.72
    c.beginPath()
    const size = foot.pixels > 80 ? 14 : 7
    for (const x0 of [l, r])
      for (const y0 of [a, b]) {
        c.moveTo(round(x0 + (x0 === l ? size : -size)), round(y0))
        c.lineTo(round(x0), round(y0))
        c.lineTo(round(x0), round(y0 + (y0 === a ? size : -size)))
      }
    c.stroke()
  }
  c.globalAlpha = 0.92
  const label = site.dark ? '视线受阻' : site.m.gate ? '门体角宽' : '站体角宽'
  const subtitle = site.dark ? site.dark.name : angle(foot.diameter)
  const gap = compact ? 12 : 19
  const lengthText = '目标处  ' + rule.text
  c.font = '12px system-ui, sans-serif'
  const wide = Math.max(c.measureText(lengthText).width, rule.width)
  const info = pair ? pair.zoom + '×  ·  ' + subtitle : label + '  ' + subtitle
  const details = c.measureText(info).width
  const needs = wide + details + gap * 3
  if (pair) {
    const cx = x + pair.diskX,
      cy = y
    const q = pair.body
    blocks.push({
      x: cx - pair.radius - 5,
      y: cy - pair.radius - 5,
      w: 2 * pair.radius + 10,
      h: 2 * pair.radius + 10,
    })
    const words =
      q.name + ' · 轨道高度 ' + Math.round(pair.altitude.altitude).toLocaleString('en-US') + ' km'
    c.textAlign = 'center'
    c.fillStyle = '#bde4fb'
    const title = pair.radius < 20 || compact ? q.name : words
    const span = c.measureText(title).width
    const ty = round(cy - pair.radius - 23)
    const tx = Math.max(box.left + span / 2, Math.min(cx, box.right - span / 2))
    if (ty >= box.top + 6 && span < w) {
      c.fillText(title, tx, ty)
      c.strokeStyle = '#a5cce7'
      c.beginPath()
      c.moveTo(round(cx), ty + 6)
      c.lineTo(round(cx), ty + 16)
      c.stroke()
      blocks.push({ x: tx - span / 2 - 4, y: ty - 16, w: span + 8, h: 31 })
    }
    c.strokeStyle = tone
    c.fillStyle = '#edfaff'
  }
  const dual = needs <= w
  const breadth = dual ? wide + details + gap * 2 : wide + 6
  const xx = round(x - breadth * 0.5 + wide * 0.5)
  const end = round(x + breadth * 0.5)
  const before = pair ? Math.max(pair.radius, 22) : 0
  const low = Math.max(y + before, b)
  const high = Math.min(y - before - (pair ? 42 : 0), a)
  const safe = (row) =>
    row < box.bottom + 1 &&
    row - 25 > box.top &&
    !blocks.some(
      (rect) =>
        rect.x + rect.w + 6 > xx - wide / 2 &&
        rect.x < end + 6 &&
        rect.y + rect.h > row - 27 &&
        rect.y < row + 5,
    )
  let yy = round(Math.max(low + 52, y + Math.min(163, 0.33 * h)))
  if (!safe(yy)) yy = round(low + 40)
  if (!safe(yy)) yy = round(high - 17)
  if (!safe(yy)) yy = round(box.bottom - 9)
  if (!safe(yy)) {
    c.restore()
    return
  }
  function line() {
    c.textAlign = 'center'
    c.fillText(lengthText, xx, yy - 10)
    c.beginPath()
    c.moveTo(xx - rule.width * 0.5, yy)
    c.lineTo(xx + rule.width * 0.5, yy)
    for (let i = 0; i <= 10; i++) {
      const step = round(xx + rule.width * (i * 0.1 - 0.5))
      c.moveTo(step, yy)
      c.lineTo(step, yy - (i % 5 ? 3 : 6))
    }
    c.stroke()
  }
  line()
  blocks.push({ x: xx - wide * 0.5 - 5, y: yy - 25, w: wide + 10, h: 36 })
  if (dual) {
    c.textAlign = 'right'
    c.fillText(info, end, yy - 6)
    blocks.push({ x: end - details - 6, y: yy - 25, w: details + 12, h: 36 })
  }
  c.restore()
}
