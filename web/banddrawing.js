// In a true meridian view every segment from a site to its projected
// foot lies parallel to the sensor. Width is physical, tick height shows
// optical depth. In other orientations a dashed reticle distinguishes a
// translucent crossing from a solid occultation.
import { ringDepth, ringSeed, ringPole, ringInner, ringOuter } from './annuli.js'
import { dot, cross, distance, unit } from './orbitalframe.js'
import { bandDistance } from './bandorbit.js'
import { dustBands } from './ringlight.js'

const tau = 2 * Math.PI
function guide(c, x, y, w, h, blocked, text, dx, dy) {
  c.font = '500 11px system-ui, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const rx = c.measureText(text).width * 0.5 + 9,
    ry = 11
  const inside = (l, t, r, b) =>
    l > 8 &&
    r < w - 8 &&
    t > 12 &&
    b < h - 32 &&
    !blocked.some(([a, n, e, f]) => l < e && r > a && t < f && b > n)
  for (const [mx, my] of [
    [dx, dy],
    [-dx, -dy],
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ]) {
    const a = x + mx * (rx + 16),
      b = y + my * 34
    if (!inside(a - rx, b - ry, a + rx, b + ry)) continue
    c.fillStyle = '#071320ea'
    c.strokeStyle = '#a48aabaf'
    c.fillRect(a - rx, b - ry, rx * 2, ry * 2)
    c.strokeRect(a - rx, b - ry, rx * 2, ry * 2)
    c.fillStyle = '#f2e3ff'
    c.fillText(text, a, b)
    blocked.push([a - rx - 3, b - ry - 3, a + rx + 3, b + ry + 3])
    return
  }
}
export function drawEquator(c, { w, h, frame, px, parent, marker, band, state, blocked, close }) {
  const { cx, cy } = parent,
    { x, y } = marker
  if (!(px > 0)) return
  if (state.mode !== 'cut') {
    if (state.alignment === 'behind' && !state.hidden) {
      c.save()
      c.beginPath()
      c.arc(x, y, 16.5, 0, tau)
      c.strokeStyle = '#efc3ff'
      c.setLineDash([3, 2])
      c.lineWidth = 1.5
      c.stroke()
      c.restore()
    }
    return
  }
  c.save()
  c.lineWidth = 1
  const [u, v] = frame.project(band.radial)
  const [ax, ay] = frame.project(band.pole)
  const near = band.near * px,
    far = band.far * px,
    span = band.span * px
  const stroke = (x0, y0, x1, y1) => {
    // Avoid tessellating millions of off-screen dash segments at km scale.
    const a = x1 - x0,
      b = y1 - y0
    let first = 0,
      last = 1
    for (const [v, d, e] of [
      [x0, a, w],
      [y0, b, h],
    ]) {
      if (Math.abs(d) < 1e-12) {
        if (v < -16 || v > e + 16) return
        continue
      }
      const lo = (-16 - v) / d,
        hi = (e + 16 - v) / d
      first = Math.max(first, Math.min(lo, hi))
      last = Math.min(last, Math.max(lo, hi))
      if (last <= first) return
    }
    c.beginPath()
    c.moveTo(x0 + first * a, y0 + first * b)
    c.lineTo(x0 + last * a, y0 + last * b)
    c.stroke()
  }
  c.strokeStyle = '#91afc459'
  c.setLineDash([4, 4])
  const full = Math.max(far + 16, span + 20)
  stroke(cx - u * (far + 16), cy - v * (far + 16), cx + u * full, cy + v * full)
  stroke(cx + ax * (far * 0.6), cy + ay * (far * 0.6), cx - ax * (far * 0.6), cy - ay * (far * 0.6))
  c.setLineDash([])
  // On a thin sheet viewed edge on, the apparent area vanishes.
  // Draw both edges as a measured section at the correct radii.
  c.save()
  c.translate(cx, cy)
  c.transform(u, v, ax, ay, 0, 0)
  const mid = (w * 0.5 - cx) * u + (h * 0.5 - cy) * v
  const half = 0.5 * (w * Math.abs(u) + h * Math.abs(v)) + 4
  for (const sign of [-1, 1]) {
    const lo = Math.max(near, sign * mid - half),
      hi = Math.min(far, sign * mid + half)
    if (hi <= lo) continue
    const n = Math.ceil(hi - lo)
    c.fillStyle = '#d8c2a883'
    c.fillRect(sign * lo, -0.6, sign * (hi - lo), 1.2)
    for (let i = 0; i < n; i++) {
      const r = lo + ((hi - lo) * (i + 0.5)) / n
      const tau = ringDepth(band.seed, band.dust, r / (px * band.radius))
      const alpha = 1 - Math.exp(-tau * 2)
      c.fillStyle = `rgba(245,218,179,${0.12 + 0.88 * alpha})`
      c.fillRect(sign * r - 0.5, -0.6 - 2.2 * alpha, 1, 1.2 + alpha * 4.4)
    }
    c.strokeStyle = '#ffe2b1b0'
    if (lo === near) stroke(sign * near, -4, sign * near, 4)
    if (hi === far) stroke(sign * far, -4, sign * far, 4)
  }
  c.restore()
  const ex = cx + band.edge * px * u,
    ey = cy + band.edge * px * v
  const sx = cx + span * u,
    sy = cy + span * v
  const safe = span - band.radius * px > 10
  if (safe && Math.abs(band.height * px) > 10 && Math.abs(span - band.edge * px) > 10) {
    c.strokeStyle = '#73c5d6a8'
    c.setLineDash([2, 4])
    stroke(sx, sy, x, y)
    c.setLineDash([])
    const a = band.height > 0 ? 1 : -1,
      b = span > band.edge ? -1 : 1
    const ix = sx + u * b * 7,
      iy = sy + v * b * 7,
      jx = sx + ax * a * 7,
      jy = sy + ay * a * 7
    stroke(ix, iy, ix + ax * a * 7, iy + ay * a * 7)
    stroke(jx, jy, jx + u * b * 7, jy + v * b * 7)
  }
  c.strokeStyle = '#191228bd'
  c.lineWidth = 3.5
  stroke(ex, ey, x, y)
  c.lineWidth = 1.4
  c.strokeStyle = '#e7c0ff'
  stroke(ex, ey, x, y)
  c.beginPath()
  c.arc(ex, ey, 3, 0, tau)
  c.fillStyle = '#fcf4ff'
  c.fill()
  c.stroke()
  const d = Math.hypot(x - ex, y - ey)
  if (close && d > 30) {
    const nx = (ey - y) / d,
      ny = (x - ex) / d
    c.strokeStyle = '#edcdfe'
    c.lineWidth = 1
    const count = d > 156 ? 10 : 4
    for (let i = 0; i <= count; i++) {
      const px = ex + ((x - ex) * i) / count,
        py = ey + ((y - ey) * i) / count
      const half = i === 0 ? 10 : i * 2 === count ? 6 : 3
      if ((1 - i / count) * d > 17)
        stroke(px + half * nx, py + half * ny, px - half * nx, py - half * ny)
    }
    if (w > 425 && d > 115)
      guide(
        c,
        ex,
        ey,
        w,
        h,
        blocked,
        band.edge === band.near ? '内环缘' : band.edge === band.far ? '外环缘' : '环面垂足',
        -(x - ex) / d,
        -(y - ey) / d,
      )
  }
  if (d > 50 && w > 415) {
    blocked.push([x - 17, y - 17, x + 17, y + 17])
    const text = '环距 ' + bandDistance(band.gap)
    guide(c, (x + ex) / 2, (y + ey) / 2, w, h, blocked, text, (ey - y) / d, (x - ex) / d)
  }
  c.restore()
  return d
}

// CPU rendering for an unavailable WebGL context or an undecoded tile.
// Split each ringlet at the line of nodes for near/far drawing order.
export function sketchBand(c, x, y, r, sky) {
  const { star, i, frame } = sky
  const slot = star.ways[i]
  const density = dustBands({ type: slot[3] ? 'moon' : 'planet', terrain: slot[4] }, true)
  if (!density || r < 3.5) return () => {}
  const seed = ringSeed(star.id, i, slot[4])
  const [a, b] = ringPole(star.id, i)
  const n = [a, 0, b]
  const d = dot(n, frame.toward)
  if (Math.abs(d) < 1e-6) return () => {}
  const line = cross(frame.toward, n)
  const major = distance(line) < 1e-8 ? frame.right : unit(line)
  const minor = cross(n, major)
  const u = frame.project(major),
    v = frame.project(minor)
  const count = Math.max(7, Math.min(110, Math.ceil(r)))
  const step = (ringOuter - ringInner) / count
  const mu = Math.max(0.009, Math.abs(d))
  return (rear) => {
    c.save()
    c.translate(x, y)
    c.transform(u[0], u[1], v[0], v[1], 0, 0)
    c.lineWidth = r * step * 1.12
    for (let j = 0; j < count; j++) {
      const s = ringInner + step * (j + 0.5)
      const alpha = 1 - Math.exp(-ringDepth(seed, density, s) / mu)
      if (alpha < 0.001) continue
      c.beginPath()
      c.arc(0, 0, r * s, rear ? Math.PI : 0, rear ? tau : Math.PI)
      c.strokeStyle = `rgba(218,206,186,${0.88 * alpha})`
      c.stroke()
    }
    c.restore()
  }
}
