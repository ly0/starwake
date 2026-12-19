// Companion optics share the foreground and projection engine with the
// main instrument. Windows may be magnified independently; their anchors
// are always on the original sightline.
import { angle, lens } from './parallax.js'
import { remotePose, focusPoints } from './remotelens.js'
import { drawOutline } from './graticule.js'
import { distance, delta } from './orbitalframe.js'

function viewport(chart, q, n) {
  const subject = q.radius ? q : chart.byKey.get(q.parent)
  if (!subject) return null
  const fit = remotePose(chart, subject.key, 'disc')
  const camera = lens(fit.yaw, fit.pitch, fit.cone, n, n)
  return { camera, subject, origin: q, n }
}
function frames(state, view) {
  const { width: w, height: h } = view
  if (h < 340 || w < 290 || state.mode === 'disc' || state.mode === 'host') return []
  const compact = w < 590 || h < 460
  const r = Math.min(108, w * (compact ? 0.102 : 0.098), h * (compact ? 0.085 : 0.122))
  if (r < 31) return []
  const { chart: c, key, mode } = state
  const points = focusPoints(c, key, mode)
  const links = points.map((q) => view.project(q.n))
  const reserved = links.filter(Boolean).map((p) => ({ x: p.x, y: p.y, r: compact ? 24 : 52 }))
  const out = []
  for (const [i, point] of points.entries()) {
    let at = links[i]
    if (!at || at.x < 0 || at.x > w || at.y < 0 || at.y > h) continue
    let q = point
    if (!q.radius && !q.parent) {
      // A deep gate has no host. The inset can use the closest planet
      // if its actual location also lies inside the main eyepiece.
      const best = c.planets.reduce((a, b) =>
        distance(delta(a.local, q.local)) < distance(delta(b.local, q.local)) ? a : b,
      )
      const p = view.project(best.n)
      if (!p || p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue
      q = best
      at = p
    }
    const size = Math.min(360, Math.floor(Math.min(w, h) * 0.9))
    const principal = viewport(c, q, size)
    if (!principal || out.find((other) => other.subject === principal.subject)) continue
    const { subject } = principal
    if (Math.tan(subject.half) * view.focal >= r * 0.4) continue
    const margin = Math.max(24, r * 0.56)
    const xlo = r + margin,
      xhi = w - r - margin,
      ylo = r + (compact ? 65 : 87),
      yhi = h - r - (compact ? 117 : 134)
    const seats = [
      [xlo, ylo],
      [xhi, ylo],
      [xlo, yhi],
      [xhi, yhi],
      [xlo, h * 0.49],
      [xhi, h * 0.49],
      [w * 0.5, yhi],
      [w * 0.5, ylo],
    ]
    let best = null
    for (const [x, y] of seats) {
      if (y - r < 48 || y + r > h - 65) continue
      if (reserved.some((p) => Math.hypot(x - p.x, y - p.y) < r + p.r + 18)) continue
      const d = Math.hypot(at.x - x, at.y - y)
      const cost =
        d +
        (out.length && Math.abs(out[0].y - y) < h * 0.28 ? h * 0.4 : 0) +
        (Math.abs(y - h * 0.5) < h * 0.17 ? h * 0.18 : 0)
      if (!best || cost < best.cost) best = { x, y, cost }
    }
    if (!best) continue
    reserved.push({ ...best, r: r + 24 })
    out.push({ ...principal, ...best, at, r, compact, index: i })
  }
  return out
}
export function companion(state, view, labels, fallback) {
  const insets = labels ? frames(state, view) : []
  state.insets = insets
  if (!insets.length) return null
  state.photos ??= new Map()
  function render(revision, paint) {
    for (const t of insets) {
      const { subject, n, camera } = t
      let rec = state.photos.get(subject.key)
      if (!rec || rec.revision !== revision || rec.source !== state.chart || rec.n !== n) {
        const photo = rec?.photo || document.createElement('canvas')
        photo.width = photo.height = n
        const ctx = photo.getContext('2d')
        if (paint) paint(state.chart.field, camera, ctx)
        else {
          ctx.fillStyle = '#04111e'
          ctx.fillRect(0, 0, n, n)
          drawOutline(ctx, state.chart.field, camera)
        }
        rec = { photo, source: state.chart, revision, n }
        state.photos.set(subject.key, rec)
      }
      t.photo = rec.photo
    }
  }
  if (fallback) {
    render(-1)
    return null
  }
  return render
}

const circle = Math.PI * 2
function text(ctx, y, font, label, tone) {
  ctx.font = font + 'px -apple-system,"PingFang SC",system-ui,sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = tone
  ctx.shadowColor = '#010814'
  ctx.shadowBlur = 4
  ctx.fillText(label, 0, y)
  ctx.shadowBlur = 0
}
function stroke(ctx, r, from, to, color, width = 1) {
  ctx.beginPath()
  ctx.arc(0, 0, r, from, to)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}
export function showCompanions(ctx, insets) {
  for (const lens of insets) {
    const { x, y, r, at, subject, compact, photo, index, camera } = lens
    const color = index ? '#8aeee9' : '#fed499'
    const dir = Math.atan2(at.y - y, at.x - x)
    const s = Math.sin(dir),
      c = Math.cos(dir)
    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()
    ctx.moveTo(c * r, s * r)
    ctx.lineTo(at.x - x - 15 * c, at.y - y - 15 * s)
    ctx.setLineDash([3, 5])
    ctx.strokeStyle = color + '80'
    ctx.stroke()
    ctx.setLineDash([])
    if (photo) {
      ctx.save()
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, circle)
      ctx.clip()
      ctx.drawImage(photo, -r, -r, 2 * r, 2 * r)
      const glass = ctx.createRadialGradient(0, 0, r * 0.62, 0, 0, r)
      glass.addColorStop(0, '#03101a00')
      glass.addColorStop(0.85, '#12344b35')
      glass.addColorStop(1, color + '35')
      ctx.fillStyle = glass
      ctx.fillRect(-r, -r, 2 * r, 2 * r)
      ctx.restore()
    }
    stroke(ctx, r, 0, circle, color + '73')
    stroke(ctx, r + 4, dir - 0.44, dir + 0.44, color, 1.4)
    stroke(ctx, r + 4, dir + Math.PI - 0.21, dir + Math.PI + 0.21, color, 1.4)
    if (!compact) {
      ctx.save()
      ctx.beginPath()
      for (let i = 0; i < 80; i++) {
        if ((i + 2) % 20 < 5 || i === 39 || i === 41) {
          ctx.rotate(circle / 80)
          continue
        }
        ctx.moveTo(r + 5, 0)
        ctx.lineTo(r + (i % 5 === 0 ? 10 : 7), 0)
        ctx.rotate(circle / 80)
      }
      ctx.strokeStyle = '#9bc9dc75'
      ctx.stroke()
      ctx.restore()
    }
    const hidden = subject.shadow?.full
    const label = compact || !subject.code ? subject.alias : subject.code + ' · ' + subject.kind
    text(ctx, -r - (compact ? 10 : 19), compact ? 10 : 12, label + (hidden ? ' · 遮挡' : ''), color)
    text(
      ctx,
      r + (compact ? 13 : 20),
      compact ? 10 : 11,
      (compact ? '' : '视场 ') + angle(camera.cone),
      '#9cb2c8',
    )
    ctx.restore()
  }
}
