// Orthographic, in kilometres. The north-up plate is only used if the
// device cannot supply a WebGL2 context. All measurements follow the view.
import { observer, delta } from './orbitalframe.js'
import { facility } from './voyageframe.js'
import { dimensions } from './dimensions.js'
import { environment } from './regions.js'
import { atFacility } from './surveycraft.js'
import { shipLength } from './vessels.js'
import { sky, plate } from './skycontrol.js'
import { plateWidth } from './proportions.js'

export const metres = (km) => Math.round(km * 1000).toLocaleString('en-US') + ' m'
export function orientation(m, mode) {
  if (mode === 'plan') return [m.yaw, 0]
  if (mode === 'end') return [m.yaw + Math.PI / 2, Math.PI / 2]
  if (mode === 'front') return [m.yaw, Math.PI / 2 + (m.axis?.altitude ?? 0)]
  if (!m.gate && m.style === 3) return [m.yaw + 0.47, Math.PI / 2 + 0.27]
  return [
    m.yaw - (m.gate ? 0.16 : 0.245),
    Math.PI / 2 + (m.axis ? m.axis.altitude - 0.102 : m.style === 9 ? -0.423 : -0.235),
  ]
}
const font = '12px "SFMono-Regular",Consolas,monospace'
function segment(c, x, y, X, Y) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(X, Y)
  c.stroke()
}
// A ruler at a 1, 2 or 5 multiple stays legible at every magnification.
function interval(k, w) {
  const range = (1000 * w) / k
  const n = 10 ** Math.floor(Math.log10(range))
  return ((range >= n * 5 ? 5 : range >= n * 2 ? 2 : 1) * n) / 1000
}
function grid(c, w, h, k, x, y) {
  const unit = interval(k, Math.min(160, 0.24 * w))
  c.save()
  const p = (unit * k) / 4
  c.strokeStyle = '#8fd1ff15'
  for (let i = 0; i < 2; i++) {
    for (let v = (i ? y : x) % p; v < (i ? h : w); v += p) {
      if (i) segment(c, 0, v, w, v)
      else segment(c, v, 0, v, h)
    }
  }
  c.strokeStyle = '#c8eeff46'
  for (let a = x % (p * 4); a < w; a += p * 4) {
    for (let b = y % (p * 4); b < h; b += p * 4) {
      segment(c, a - 2, b, a + 2, b)
      segment(c, a, b - 2, a, b + 2)
    }
  }
  c.restore()
  return unit
}
function callout(c, x0, x1, y, start, txt, reverse) {
  c.save()
  const d = reverse ? -1 : 1
  c.lineWidth = 1
  c.strokeStyle = '#a6e2f597'
  c.setLineDash([3, 4])
  for (const i of [x0, x1]) segment(c, i, start + d * 5, i, y)
  c.setLineDash([])
  c.strokeStyle = '#b7ecffcc'
  const cx = (x0 + x1) / 2
  c.font = font
  const pad = c.measureText(txt).width / 2 + 8
  const room = x1 - x0 > 2 * pad + 16
  if (room) {
    segment(c, x0, y, cx - pad, y)
    segment(c, cx + pad, y, x1, y)
  } else segment(c, x0, y, x1, y)
  for (const i of [x0, x1]) {
    segment(c, i - 3, y + 4, i + 3, y - 4)
    segment(c, i - 3, y + 3, i + 3, y - 5)
  }
  c.fillStyle = '#d3f4ff'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.shadowColor = '#041222'
  c.shadowBlur = 4
  c.fillText(txt, cx, room ? y : y + d * 12)
  c.restore()
}
function ruler(c, x, y, n, pixels) {
  c.save()
  c.textAlign = 'left'
  c.fillStyle = '#bad4e2'
  c.font = font
  c.fillText(n >= 1 ? n + ' km' : metres(n), x, y - 12)
  c.strokeStyle = '#accbd3'
  segment(c, x, y, x + pixels, y)
  for (let i = 0; i <= 4; i++) {
    const dx = x + (i * pixels) / 4
    segment(c, dx, y, dx, y - (i % 4 === 0 ? 7 : 4))
  }
  c.restore()
}
function compare(c, x, y, k, scale, profile, ship, w, h) {
  const len = scale * k
  const span = (len * plateWidth('ship', profile)) / 10
  if (len > Math.min(h * 0.33, w * 0.35)) return
  const cx = x - len / 2
  const depth = 0.3 * span
  c.save()
  c.strokeStyle = '#eec387df'
  segment(c, x - len, y, x, y)
  for (const sx of [x - len, x]) segment(c, sx, y - 5, sx, y + 2)
  if (ship?.naturalWidth) {
    c.imageSmoothingQuality = 'high'
    c.drawImage(ship, cx - span / 2, y - span / 2 - depth - 4, span, span)
  }
  c.fillStyle = '#ffe5b8'
  c.font = '12px "PingFang SC",sans-serif'
  c.textAlign = 'right'
  c.fillText((w > 430 ? '本舰　' : '') + metres(scale), x - len - 10, y)
  c.restore()
}

// Both drawings use the same pixels per kilometre. The independent
// origins below only translate the two facilities on the inspection sheet.
function drawStructure(c, target, frame, catalog, k, w, h, x0, y0, now, redraw) {
  const { offset } = facility(target.spot, catalog)
  const screen = {
    frame, box: { w, h }, inspection: true, k,
    project(point) {
      const [a, b] = frame.project(delta(point.offset, offset))
      return { x: x0 + a * k, y: y0 + b * k }
    },
  }
  return atFacility(c, target.spot, screen, catalog, now / 1000, redraw)
}

// Two equal viewports. Reserve room for the larger structure's maximum
// chord even while rotating, so neither side "breathes" under the ruler.
export function pairedProjection(left, right, state, w, h, flat = false) {
  const { zoom, guides, yaw, tilt } = state
  const stacked = w < 524 && h > w * 1.15
  const width = stacked ? w : w / 2
  const height = stacked ? h / 2 : h
  const narrow = width < 310 || height < 390
  const top = narrow ? 54 : 94
  const bottom = guides ? (narrow ? 62 : 96) : 17
  const dy = (top - bottom) / 2
  const available = Math.max(14, Math.min(width * 0.91, height - top - bottom))
  const k = zoom * available / Math.max(left.span, right.span)
  const stations = [left, right].map((m, i) => {
    const frame = flat ? observer(0, 0) : observer(yaw - left.yaw + m.yaw, tilt)
    const box = dimensions(m.points, frame)
    return { m, box, frame, left: stacked ? 0 : i * width, top: stacked ? i * height : 0 }
  })
  const limit = (value, axis) => {
    const extent = Math.min(...stations.map(p => p.box[axis]))
    return Math.sign(value) * Math.min(Math.abs(value), extent * k * 0.45)
  }
  const panX = limit(state.panX, 'width')
  const panY = limit(state.panY, 'height')
  for (const item of stations) {
    item.x = item.left + width / 2 + panX
    item.y = item.top + height / 2 + dy + panY
  }
  return { width, height, stacked, narrow, k, dy, panX, panY, stations }
}

export function lens(cvs, catalog, hull, redraw) {
  const c = cvs.getContext('2d', { alpha: false })
  const ship = plate('plan/ship' + hull, redraw)
  const length = shipLength(hull, catalog) / 1000
  let flat = false
  function render(m, state, now) {
    const { yaw, tilt, zoom, guides, panX, panY } = state
    const w = cvs.clientWidth,
      h = cvs.clientHeight
    if (w < 1 || h < 1) return
    const dpr = Math.min(2, window.devicePixelRatio || 1, 3620 / Math.max(w, h))
    const u = Math.round(dpr * w),
      v = Math.round(dpr * h)
    if (cvs.width !== u || cvs.height !== v) {
      cvs.width = u
      cvs.height = v
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (state.peer) {
      const pair = pairedProjection(m, state.peer, state, w, h, flat)
      const { stations, stacked, width, height, k, narrow } = pair
      sky(c, w, h, plate(environment(m.id).sky, redraw), 0.32)
      const unit = guides ? grid(c, w, h, k, w / 2, h / 2 + pair.dy) : 0
      for (const item of stations) {
        const { x, y, frame, box } = item
        c.save()
        c.beginPath()
        c.rect(item.left, item.top, width, height)
        c.clip()
        const site = drawStructure(c, item.m, frame, catalog, k, w, h,
          x - box.cx * k, y - box.cy * k, now, redraw)
        if (site && !site.real && !flat) {
          c.restore()
          flat = true
          return render(m, state, now)
        }
        if (guides) {
          const right = x + box.width * k / 2
          const left = x - box.width * k / 2
          const base = y + box.height * k / 2
          const yBar = base + (narrow ? 14 : 28)
          if (left > item.left + 6 && right < item.left + width - 6 &&
              yBar + (narrow ? 36 : 49) < item.top + height) {
            callout(c, left, right, yBar, base, metres(box.width))
          }
        }
        c.restore()
      }
      c.save()
      c.strokeStyle = '#b2d5e657'
      if (stacked) segment(c, 0, height, w, height)
      else segment(c, width, 0, width, h)
      c.restore()
      if (guides) {
        const gap = narrow ? 12 : 24
        ruler(c, gap, h - gap, unit, unit * k)
        compare(c, w - gap, h - gap, k, length, hull, ship, w, h)
      }
      return { box: stations[0].box, peerBox: stations[1].box, k, length, flat,
        stacked, dx: 0, dy: pair.dy, panX: pair.panX, panY: pair.panY }
    }
    const tight = w < 590 || h < 434
    const side = tight ? 24 : 53
    const base = tight ? 28 : 53
    const frame = flat ? observer(0, 0) : observer(yaw, tilt)
    const box = dimensions(m.points, frame)
    // The farthest hull chord always fits the safe frame at 1x, so a
    // rotation cannot enlarge a structure or send the edge off the sheet.
    const top = tight ? 54 : Math.min(116, Math.max(85, 0.065 * h + 33))
    const bottom = guides ? (tight ? 45 : 76) : base
    const safeWidth = Math.max(20, w - 3 * side)
    const safeHeight = Math.max(20, h - top - bottom)
    const k = (zoom * Math.min(safeWidth, safeHeight)) / m.span
    // Pan in the envelope of the newly projected hull. On a tall page a
    // narrow end-on view can otherwise disappear entirely during rotation.
    const shift = (value, extent) => Math.sign(value) * Math.min(Math.abs(value), extent * k * 0.45)
    const dx = side * 0.41,
      dy = (top - bottom) / 2
    const x = w / 2 + dx + shift(panX, box.width),
      y = h / 2 + dy + shift(panY, box.height)
    const x0 = x - box.cx * k,
      y0 = y - box.cy * k
    sky(c, w, h, plate(environment(m.id).sky, redraw), 0.35)
    const unit = guides ? grid(c, w, h, k, x, y) : interval(k, 140)
    const site = drawStructure(c, m, frame, catalog, k, w, h, x0, y0, now, redraw)
    if (site && !site.real && !flat) {
      flat = true
      return render(m, state, now)
    }
    if (guides) {
      const l = x - (box.width * k) / 2,
        r = x + (box.width * k) / 2,
        t = y - (box.height * k) / 2,
        b = y + (box.height * k) / 2
      const q = tight ? 15 : 27
      if (l > 15 && r < w - 9 && t > 11 && b < h - 13) {
        const up = t - top > h - b + 10
        if ((up ? t : h - b) > q + 13)
          callout(c, l, r, up ? t - q : b + q, up ? t : b, metres(box.width), up)
        if (l > q + 10) {
          c.save()
          c.rotate(-Math.PI / 2)
          callout(c, -b, -t, l - q, l, metres(box.height), true)
          c.restore()
        }
      }
      const gap = tight ? 12 : 26
      ruler(c, gap, h - gap * 0.84, unit, unit * k)
      compare(c, w - gap, h - gap * 0.84, k, length, hull, ship, w, h)
    }
    return { box, k, flat, x, y, length, dx, dy, panX: x - w / 2 - dx, panY: y - h / 2 - dy }
  }
  return render
}
