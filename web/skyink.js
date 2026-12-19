import { stars, starTints, KM_LY } from './galaxy.js'
import { skyArc } from './hammer.js'
import { radians } from './parallax.js'
export const localDoor = 'exit',
  localPort = 'station'
const localKeys = (points) => [localDoor, localPort].filter((n) => points[n])
const amber = '#ffce85',
  cyan = '#78e5ec',
  ice = '#d8ecff'
const scaleText = (c, size, bold = 450) => (c.font = bold + ' ' + size + 'px system-ui,sans-serif')
const ring = (c, p, r) => {
  c.beginPath()
  c.arc(p.x, p.y, r, 0, Math.PI * 2)
  c.stroke()
}
const overlap = (a, b, d = 0) =>
  a.x < b.x + b.w + d && a.x + a.w + d > b.x && a.y < b.y + b.h + d && a.y + a.h + d > b.y
const distance = (p, q) => Math.hypot(q.x - p.x, q.y - p.y)
const inFrame = (p, l) => p.x >= 0 && p.y >= 0 && p.x <= l.width && p.y <= l.height

function grid(c, l) {
  c.save()
  c.lineWidth = 0.75
  const step =
    l.zoom >= 32 ? 1 : l.zoom >= 16 ? 2 : l.zoom >= 8 ? 5 : l.zoom >= 4 ? 10 : l.zoom >= 2 ? 15 : 30
  // Only draw meridians in the field for high magnification.
  const mid = l.yaw / radians,
    high = l.pitch / radians
  const half = Math.min(180, 198 / l.zoom)
  const yawSpan =
    Math.abs(high) + half >= 90
      ? 180
      : Math.min(180, half / Math.cos((Math.abs(high) + half) * radians))
  const lo = Math.max(-90, high - half),
    hi = Math.min(90, high + half)
  function line(left, right, vertical, fixed) {
    c.beginPath()
    let prev
    const count = Math.max(12, Math.ceil((right - left) * Math.sqrt(l.zoom)))
    for (let i = 0; i <= count; i++) {
      const t = left + ((right - left) * i) / count
      const a = (vertical ? fixed : t) * radians,
        b = (vertical ? t : fixed) * radians
      const q = l.project([Math.cos(b) * Math.sin(a), Math.sin(b), -Math.cos(b) * Math.cos(a)])
      if (!prev || Math.abs(q.lon - prev.lon) > Math.PI) c.moveTo(q.x, q.y)
      else c.lineTo(q.x, q.y)
      prev = q
    }
    c.strokeStyle = fixed % 360 === 0 ? '#92c5df69' : '#a2c4eb38'
    c.stroke()
  }
  for (let a = Math.ceil((mid - yawSpan) / step) * step; a < mid + yawSpan; a += step)
    line(lo, hi, true, a)
  for (let b = Math.ceil(lo / step) * step; b < hi; b += step)
    line(mid - yawSpan, mid + yawSpan, false, b)
  c.restore()
}

function routes(c, l, points, state, id) {
  c.save()
  for (const [a, b] of state.links) {
    const selected = id === a || id === b
    c.beginPath()
    for (const part of skyArc(l, points[a].n, points[b].n)) {
      c.moveTo(part[0].x, part[0].y)
      for (let i = 1; i < part.length; i++) c.lineTo(part[i].x, part[i].y)
    }
    c.setLineDash([])
    c.lineWidth = selected ? 2.6 : 1.95
    c.strokeStyle = '#0212218c'
    c.stroke()
    c.lineWidth = selected ? 1.3 : 0.95
    c.strokeStyle = selected ? '#ffce8bd1' : '#86c7eccf'
    c.setLineDash(selected ? [6, 3] : [2, 3.5])
    c.stroke()
  }
  c.restore()
}
function glyph(c, p, home, chosen, tone) {
  const { x, y } = p
  c.save()
  c.strokeStyle = tone
  c.lineWidth = chosen ? 1.6 : 1.2
  c.shadowColor = '#02090f'
  c.shadowBlur = 4
  if (p.cover) c.setLineDash([2.6, 2.5])
  if (p.id === localPort) {
    c.strokeRect(x - 6.5, y - 6.5, 13, 13)
    c.setLineDash([])
    c.fillStyle = tone
    c.fillRect(x - 1.5, y - 1.5, 3, 3)
  } else if (p.id === localDoor) {
    // Angular gate marker, never a scaled-up model in the distance.
    c.beginPath()
    for (let i = 0; i < 6; i++) {
      const t = (Math.PI * i) / 3
      c.lineTo(x + 9 * Math.cos(t), y + 9 * Math.sin(t))
    }
    c.closePath()
    c.stroke()
    c.setLineDash([])
    ring(c, p, 3)
  } else if (chosen) {
    c.beginPath()
    c.moveTo(x, y - 11)
    c.lineTo(x + 11, y)
    c.lineTo(x, y + 11)
    c.lineTo(x - 11, y)
    c.closePath()
    c.stroke()
    c.strokeStyle = tone + '78'
    ring(c, p, 15.5)
  } else {
    ring(c, p, home ? 7 : 4.5)
    if (home) {
      ring(c, p, 10)
      c.fillStyle = tone
      c.fillRect(x - 1.4, y - 1.4, 2.8, 2.8)
    }
  }
  c.restore()
}

// Markers do not move. Only the labels find a free position. Keep an
// exact hit box for each drawn label and each true point of light.
function legends(c, l, points, state, id, hover, home) {
  const order = [...new Set([id, ...localKeys(points), home, ...state.peers])]
  const marks = order.map((i) => points[i]).filter((q) => inFrame(q, l))
  const large = l.width >= 840
  const compact = l.width < 505
  const font = large ? 13 : compact ? 10.5 : 12
  const boxes = marks.map((p) => ({ x: p.x - 8, y: p.y - 8, w: 16, h: 16 }))
  boxes.push(...(l.reserved || []))
  const labels = []
  const tone = (p) =>
    p.id === localPort
      ? '#aabaff'
      : p.id === localDoor
        ? p.cover
          ? '#ffc693'
          : '#70f0c4'
        : p.id === id
          ? amber
          : p.id === home
            ? cyan
            : p.cover
              ? '#a1b0be'
              : ice
  c.save()
  for (const p of marks) {
    const chosen = p.id === id,
      own = p.id === home
    glyph(c, p, own, chosen, tone(p))
    scaleText(c, font, chosen || own ? 600 : 500)
    const exit = p.id === localDoor
    const berth = p.id === localPort
    const name = berth
      ? state.portLabel
      : exit
        ? p.cover
          ? '门址 · 遮挡'
          : stars[state.first].name + '门'
        : stars[p.id].name
    const more = berth
      ? state.portRange
      : exit
        ? state.folded
        : own
          ? '本地'
          : p.cover
            ? '遮挡'
            : (p.distance / KM_LY).toFixed(2) + ' ly'
    const w =
      Math.ceil(Math.max(c.measureText(name).width, large ? c.measureText(more).width : 0)) + 11
    const h = large ? 36 : compact ? 17 : 21
    let label
    for (let d = 0; d < (large ? 72 : 38); d += large ? 12 : 8) {
      const y = p.y - h / 2,
        gap = chosen ? 19 : exit || berth || own ? 15 : 11
      const candidates = [
        [p.x + gap + d, y],
        [p.x - w - gap - d, y],
        [p.x - w / 2, p.y - gap - h - d],
        [p.x - w / 2, p.y + gap + d],
        [p.x + gap, y - h * 0.75 - d],
        [p.x - w - gap, y - h * 0.75 - d],
        [p.x + gap, y + h * 0.75 + d],
        [p.x - w - gap, y + h * 0.75 + d],
      ]
      for (const [x, y] of candidates) {
        const box = { x: Math.round(x), y: Math.round(y), w, h, id: p.id }
        if (box.x < 2 || box.y < 2 || box.x + w > l.width - 2 || box.y + h > l.height - 2) continue
        if (boxes.some((r) => overlap(box, r, 2))) continue
        label = box
        break
      }
      if (label) break
    }
    if (!label) continue
    boxes.push(label)
    labels.push(label)
    const { x, y } = label
    const q = { x: Math.max(x, Math.min(x + w, p.x)), y: Math.max(y, Math.min(y + h, p.y)) }
    const d = distance(p, q)
    const t = (chosen ? 15 : own || exit || berth ? 10 : 6) / d
    c.beginPath()
    c.moveTo(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t)
    c.lineTo(q.x, q.y)
    c.strokeStyle = tone(p) + '94'
    c.lineWidth = 1
    c.stroke()
    c.fillStyle = chosen ? '#251b16d9' : hover === p.id ? '#14304bea' : '#050d19bf'
    c.fillRect(x, y, w, h)
    if (chosen || own || exit || berth) {
      c.fillStyle = tone(p)
      c.fillRect(x, y + 2, 1.4, h - 4)
    }
    c.textBaseline = 'middle'
    c.fillStyle = tone(p)
    c.fillText(name, x + 5, y + (large ? 11 : h * 0.5))
    if (large) {
      scaleText(c, 11)
      c.fillStyle = p.cover ? '#e5a679' : '#abc4d3'
      c.fillText(more, x + 5, y + 26)
    }
  }
  c.restore()
  return { marks, labels }
}

// Celestial background for machines where the camera context was lost.
function fallback(c, l, points, eye) {
  c.fillStyle = '#060d18'
  c.fillRect(0, 0, l.width, l.height)
  for (const p of points) {
    if (p.cover || !inFrame(p, l)) continue
    c.fillStyle = starTints[stars[p.id].star]
    c.globalAlpha = Math.max(0.24, 1 / (1 + (p.distance / KM_LY) * 0.08))
    c.fillRect(p.x - 0.75, p.y - 0.75, 1.5, 1.5)
  }
  c.globalAlpha = 1
  // Use the same spherical outline as the solid camera, including a
  // split limb when a body straddles the meridian.
  for (const disk of eye.discs) {
    if (disk.half * l.focal < 1) continue
    const a = disk.yaw,
      b = disk.pitch
    const p = disk.n.map((n) => n * Math.cos(disk.half))
    const r = [Math.cos(a), 0, Math.sin(a)]
    const u = [-Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b)]
    let prev
    c.beginPath()
    for (let i = 0; i <= 192; i++) {
      const t = (Math.PI * i) / 96
      const q = l.project(
        p.map((v, k) => v + (r[k] * Math.cos(t) + u[k] * Math.sin(t)) * Math.sin(disk.half)),
      )
      if (!prev || Math.abs(prev.lon - q.lon) > Math.PI) c.moveTo(q.x, q.y)
      else c.lineTo(q.x, q.y)
      prev = q
    }
    c.strokeStyle = '#76b7dfaa'
    c.stroke()
  }
}
export function skyInk(c, l, points, state, id, hover, tags, outline) {
  const { width: w, height: h, zoom } = l
  c.clearRect(0, 0, w, h)
  c.save()
  c.beginPath()
  c.ellipse(w / 2, h / 2, (w / 2) * zoom, (h / 2) * zoom, 0, 0, 2 * Math.PI)
  c.clip()
  if (outline) fallback(c, l, points, state.field)
  if (tags) {
    grid(c, l)
    routes(c, l, points, state, id)
  }
  c.restore()
  if (zoom < Math.SQRT2) {
    c.beginPath()
    c.ellipse(w / 2, h / 2, (w * zoom) / 2 - 0.6, (h * zoom) / 2 - 0.6, 0, 0, 2 * Math.PI)
    c.lineWidth = 1.2
    c.strokeStyle = tags ? '#81b1d68f' : '#3b6b884b'
    c.stroke()
  }
  if (!tags) return { marks: [], labels: [] }
  let index
  if (l.vertical) {
    // CSS turns the sky a quarter turn on portrait devices. Draw type
    // in screen space, then return label bounds in lens coordinates.
    c.save()
    c.translate(0, h)
    c.rotate(-Math.PI / 2)
    const upright = []
    for (const n of new Set([id, ...localKeys(points), state.field.id, ...state.peers])) {
      const p = points[n]
      upright[n] = { ...p, x: h - p.y, y: p.x }
    }
    const items = legends(
      c,
      { width: h, height: w, reserved: l.reserved },
      upright,
      state,
      id,
      hover,
      state.field.id,
    )
    c.restore()
    index = {
      marks: items.marks.map((q) => points[q.id]),
      labels: items.labels.map((q) => ({ x: q.y, y: h - q.x - q.w, w: q.h, h: q.w, id: q.id })),
    }
  } else index = legends(c, l, points, state, id, hover, state.field.id)
  if (hover != null) {
    c.save()
    c.strokeStyle = ice
    c.setLineDash([3, 3])
    ring(c, points[hover], hover === id ? 19 : 9)
    c.restore()
  }
  return index
}
export function skyHit(index, points, p, touch) {
  const tag = index.labels.find(
    (b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h,
  )
  if (tag) return tag.id
  function nearest(list, limit, known) {
    let best
    for (const item of list) {
      if (!known && item.cover) continue
      const d = distance(p, item)
      if (d < limit) {
        limit = d
        best = item.id
      }
    }
    return best
  }
  return nearest(index.marks, touch ? 15 : 8, true) ?? nearest(points, touch ? 8 : 4.5, false)
}
