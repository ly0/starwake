import { angle, angles, heading, radians, offset, lens } from './parallax.js'
import { gateDest, stars, bodyCode } from './galaxy.js'
const pi = Math.PI
const fine = '#9eb7ce',
  warm = '#f9ca85',
  mist = '#d9f4ff',
  active = '#80ebed'
function ideal(step) {
  const e = 10 ** Math.floor(Math.log10(step))
  const n = step / e
  return e * (n >= 5 ? 5 : n >= 2 ? 2 : 1)
}
function useful(r) {
  const d = r / radians,
    m =
      d >= 1 ? 1 : d >= 1 / 60 ? 60 : d >= 1 / 3600 ? 3600 : d >= 1 / 3600000 ? 3600000 : 3600000000
  return (ideal(d * m) * radians) / m
}
function pitch(e) {
  return (e > 0 ? '+' : '') + (e / radians).toFixed(2) + '°'
}
const font = ' -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft Yahei",sans-serif'
export function annotations(
  canvas,
  view,
  field,
  target,
  anchor,
  labels,
  cursor,
  dpr,
  fallback,
  projectArchive,
  windowMark = null,
) {
  const { width: w, height: h, focal, project, yaw, pitch: tilt } = view
  const W = Math.round(w * dpr),
    H = Math.round(h * dpr)
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const compact = w < 605 || h < 415
  const cx = w / 2,
    cy = h / 2
  const hits = []
  function line(a, b, c, d, ink, width = 1) {
    ctx.beginPath()
    ctx.moveTo(a, b)
    ctx.lineTo(c, d)
    ctx.strokeStyle = ink
    ctx.lineWidth = width
    ctx.stroke()
  }
  function label(x, y, text, color = mist, size = 11, align = 'center', weight = '500') {
    ctx.font = weight + ' ' + size + 'px' + font
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.shadowColor = '#000'
    ctx.shadowBlur = 4
    ctx.fillText(text, x, y)
    ctx.shadowBlur = 0
  }
  const pointAt = (x, y) => view.unproject(x, y)
  const star = stars[field.id]
  function pick(x, y) {
    const hit = hits.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h)
    if (hit) return hit.object
    const ray = pointAt(x, y)
    let nearest = null
    for (const q of field.discs)
      if (offset(q.n, ray) <= q.half && (!nearest || q.distance < nearest.distance)) nearest = q
    return nearest
  }
  if (fallback) drawOutline(ctx, field, view)
  const site = projectArchive?.(ctx)
  if (!labels) return { pick }
  // Scale on the central tangent plane, tick values measured by ray pairs.
  const span = Math.max(46, Math.min(w * 0.24, 162))
  const size = useful(2 * Math.atan(span / (2 * focal)))
  const a = Math.max(2, Math.tan(size / 2) * focal)
  const base = h - (compact ? 21 : 36)
  const shade = ctx.createLinearGradient(0, 0, 0, h)
  shade.addColorStop(0, '#01060dcc')
  shade.addColorStop(0.11, '#01060d00')
  shade.addColorStop(0.86, '#01060d00')
  shade.addColorStop(1, '#01060ed9')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, w, h)
  const radius = Math.min(0.32 * w, 243)
  for (let k = -16; k <= 16; k++) {
    const x = cx + (k * radius) / 16
    const y = k % 4 === 0 ? 18 : 12
    line(x, 6, x, y, k % 4 === 0 ? '#d2f2fcab' : '#b5e4ff55')
    if (!compact && k % 8 === 0 && k) {
      const v = angles(pointAt(x, cy))
      label(
        x,
        32,
        view.cone > 0.04
          ? heading(v.yaw)
          : (k > 0 ? '+' : '−') + angle(offset(view.f, pointAt(x, cy))),
        fine,
        10,
      )
    }
  }
  line(cx, 4, cx, 20, warm, 1.6)
  if (h >= 124) label(cx, 32, '方位  ' + heading(yaw), mist, 12)
  if (!compact) {
    const center = cy
    for (let k = -12; k <= 12; k++) {
      const y = center + k * Math.min(0.021 * h, 18)
      line(11, y, k % 4 ? 16 : 24, y, k === 0 ? warm : k % 4 ? '#badcf757' : '#d2f2fcaa')
    }
    label(30, center, pitch(tilt), mist, 11, 'left')
    label(30, center - 17, '仰角', fine, 10, 'left')
    for (const x of [16, w - 16])
      for (const y of [16, h - 16]) {
        const d = x > cx ? -1 : 1,
          e = y > cy ? -1 : 1
        line(x, y, x + d * 16, y, '#99c7e680')
        line(x, y, x, y + e * 16, '#99c7e680')
      }
  } else if (h >= 285 || (!site && h >= 160)) label(cx, 48, '仰角  ' + pitch(tilt), fine, 10)
  if (w > 440 && (h >= 285 || (!site && h >= 160))) {
    line(cx - a, base, cx + a, base, '#b2ccd9a1')
    for (let i = -5; i <= 5; i++) {
      const x = cx + (i * a) / 5
      line(x, base, x, base - (i % 5 === 0 ? 9 : 4), '#cbeeffbc')
    }
    label(cx, base - 17, angle(size), mist, 10)
  }
  for (const dir of [-1, 1]) {
    line(cx + dir * 6, cy, cx + dir * 15, cy, '#ddf5ff95')
    line(cx, cy + dir * 6, cx, cy + dir * 15, '#ddf5ff95')
  }
  function addHit(x, y, w, h, q) {
    hits.push({ x, y, w, h, object: q })
  }
  function crowded(x, y, width, height) {
    return hits.some(
      (p) => p.x < x + width + 6 && p.x + p.w + 6 > x && p.y < y + height + 3 && p.y + p.h + 3 > y,
    )
  }

  const x = project(target.n),
    b = anchor && project(anchor.n)
  if (x && b && anchor !== target) {
    ctx.setLineDash([4, 5])
    line(x.x, x.y, b.x, b.y, '#f6c378ae')
    ctx.setLineDash([])
    const mx = (x.x + b.x) / 2,
      my = (x.y + b.y) / 2
    label(mx, my - 14, angle(offset(target.n, anchor.n)), warm, 12)
  }
  // The field never enlarges a sphere for readability. Its centre mark and
  // a nearby label can remain legible even if the sphere is sub-pixel.
  function mark(q) {
    const selected = q === target,
      reference = q === anchor,
      occluded = q.shadow?.full
    if ((occluded || q.remote != null) && !selected && !reference) return
    const hit = project(q.n)
    const hidden = !hit || hit.x < 5 || hit.x > w - 5 || hit.y < 2 || hit.y > h - 2
    if (hidden) {
      if (!selected && !(reference && target.gate === q)) return
      const [a, b] = view.local(q.n)
      const dir = Math.atan2(-b, a)
      const x = cx + (cx - 29) * Math.cos(dir),
        y = cy + Math.max(6, cy - 51) * Math.sin(dir)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(dir)
      line(-7, -6, 0, 0, warm, 1.6)
      line(-7, 6, 0, 0, warm, 1.6)
      ctx.restore()
      label(
        x < cx ? x + 11 : x - 11,
        y,
        (selected ? '' : '门址　') + angle(offset(view.f, q.n)),
        warm,
        11,
        x < cx ? 'left' : 'right',
      )
      addHit(x - 14, y - 14, 28, 28, q)
      return
    }
    const { x, y } = hit
    const marker = !q.radius
    const dpr = Math.tan(q.half) * focal
    if (!selected && !reference && crowded(x - 6, y - 6, 12, 12)) return
    const tone = occluded ? '#f6ae79' : reference ? warm : selected ? active : q.tint
    const prominent = selected || reference
    const gap = marker ? 8 : prominent ? 13 : 5
    const d = prominent ? 15 : 9
    if (occluded) ctx.setLineDash([3, 4])
    ctx.strokeStyle = tone
    ctx.fillStyle = tone
    ctx.lineWidth = 1.4
    if (marker) {
      ctx.beginPath()
      ctx.moveTo(x, y - gap)
      ctx.lineTo(x + gap, y)
      ctx.lineTo(x, y + gap)
      ctx.lineTo(x - gap, y)
      ctx.closePath()
      ctx.stroke()
      if (!occluded) ctx.fillRect(x - 1, y - 1, 2, 2)
    } else if (dpr < 22) {
      ctx.beginPath()
      ctx.arc(x, y, gap, 0, 2 * pi)
      ctx.stroke()
    }
    if (prominent) {
      for (const dx of [-1, 1])
        for (const dy of [-1, 1]) {
          const a = x + d * dx,
            b = y + d * dy
          line(a, b, a - 5 * dx, b, tone)
          line(a, b, a, b - 5 * dy, tone)
        }
    }
    ctx.setLineDash([])
    addHit(x - d, y - d, d * 2, d * 2, q)
    if (selected && dpr > 25 && !occluded && !reference) return
    if (!prominent && !marker && dpr > 23) return
    const value =
      q.type === 'gate'
        ? stars[gateDest(star, q.way)].name + '星门'
        : q.type === 'moon' || q.type === 'planet'
          ? bodyCode(star.ways[q.way])
          : q.name
    const id = marker && selected && site ? '导航信标' : value
    const text = (occluded ? '遮挡 · ' : '') + (reference ? '基准  ' : '') + id
    ctx.font = '500 12px' + font
    const length = ctx.measureText(text).width + 12
    const copy = (i, j) => {
      const lx = x + 32 * i,
        ly = y + 25 * j
      const left = i < 0 ? lx - length : lx
      if (
        left < 5 ||
        left + length > w - 5 ||
        ly < 45 ||
        ly > h - 53 ||
        crowded(left, ly - 9, length, 18)
      )
        return false
      line(x + i * gap * 0.78, y + j * gap * 0.78, lx, ly, tone + 'a0')
      ctx.fillStyle = '#03101ba3'
      ctx.fillRect(left, ly - 10, length, 20)
      label(lx + i * 6, ly, text, prominent ? tone : mist, 12, i < 0 ? 'right' : 'left')
      addHit(left, ly - 10, length, 20, q)
      return true
    }
    const side = x >= cx ? 1 : -1
    copy(side, -1) ||
      copy(side, 1) ||
      copy(-side, -1) ||
      copy(-side, 1) ||
      (prominent && h < 180 && (copy(side, 0) || copy(-side, 0)))
  }
  mark(target)
  // Project the station sightline in this lens. The celestial centre
  // remains the normal reference point. Reserve the label before
  // drawing secondary bodies so their tags avoid the ray measurement.
  if (windowMark) {
    const point = project(windowMark.ray)
    if (point && point.x >= 4 && point.x <= w - 4 && point.y >= 4 && point.y <= h - 4) {
      const { x, y } = point
      const ink = '#ffc479'
      ctx.save()
      ctx.strokeStyle = ink
      ctx.lineWidth = 1.6
      ctx.shadowBlur = 4
      ctx.shadowColor = '#04101c'
      ctx.beginPath()
      for (let i = 0; i < 4; i++) {
        const a = i * 0.5 * pi
        ctx.moveTo(x + 9 * Math.cos(a + 0.24), y + 9 * Math.sin(a + 0.24))
        ctx.arc(x, y, 9, a + 0.24, a + pi / 2 - 0.24)
      }
      ctx.stroke()
      ctx.fillStyle = ink
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3)
      const text = '舷窗 · ' + windowMark.range
      ctx.font = '500 11px' + font
      const width = ctx.measureText(text).width + 16
      const sign = y < cy ? 1 : -1
      for (const [a, b] of [
        [1, sign],
        [-1, sign],
        [1, -sign],
        [-1, -sign],
      ]) {
        const j = y + b * 29,
          k = x + a * 28
        const i = a > 0 ? k : k - width
        if (i < 5 || i + width > w - 5 || j < 47 || j > h - 42 || crowded(i, j - 11, width, 22))
          continue
        line(x + a * 7, y + b * 7, k, j, ink + 'c8')
        ctx.fillStyle = '#061423df'
        ctx.fillRect(i, j - 11, width, 22)
        label(i + width / 2, j, text, ink, 11)
        addHit(i, j - 11, width, 22, target)
        break
      }
      ctx.restore()
    }
  }
  if (anchor && anchor !== target) mark(anchor)
  for (const q of field.all) if (q !== target && q !== anchor) mark(q)
  if (cursor && w >= 610 && cursor.y > 5 && cursor.y < h - 12) {
    const pos = angles(pointAt(cursor.x, cursor.y))
    label(w - 22, 23, '指针　' + heading(pos.yaw) + '　' + pitch(pos.pitch), fine, 10, 'right')
  }
  return { pick }
}

// WebGL-free presentation. Trace the silhouette cone, clipping it to
// the forward hemisphere before projection. Off-centre disks are conics.
export function drawOutline(ctx, field, view) {
  const { width, height, focal } = view
  for (const q of [...field.discs].sort((a, b) => b.distance - a.distance)) {
    if (q.shadow?.full || q.half * focal < 0.32) continue
    const { r, u } = lens(q.yaw, q.pitch, 1, 1, 1)
    const R = Math.sin(q.half),
      Z = Math.cos(q.half)
    const project = (v) => {
      const scale = focal / Math.max(1e-8, v[2])
      const bounded = (n) => Math.min(100000, Math.max(-100000, n))
      ctx.lineTo(width * 0.5 + bounded(scale * v[0]), height * 0.5 - bounded(scale * v[1]))
    }
    ctx.beginPath()
    let prev = null
    for (let i = 0; i <= 256; i++) {
      const t = (pi * i) / 128,
        c = R * Math.cos(t),
        s = R * Math.sin(t)
      const v = view.local(q.n.map((x, k) => Z * x + r[k] * c + u[k] * s))
      if (prev && prev[2] >= 0 !== v[2] >= 0) {
        const k = prev[2] / (prev[2] - v[2])
        project(prev.map((x, i) => x + k * (v[i] - x)))
      }
      if (v[2] >= 0) project(v)
      prev = v
    }
    ctx.closePath()
    ctx.fillStyle = '#07121d'
    ctx.fill()
    ctx.fillStyle = q.tint + '23'
    ctx.fill()
    ctx.strokeStyle = q.tint
    ctx.stroke()
  }
}
