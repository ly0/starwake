// Ellipses span up to billions of pixels during a zoom from the whole
// system to a few kilometres. Intersect the parametric curve with each
// screen edge before tessellating. This is stable even when edge-on.
import { projectOrbit } from './orbitalframe.js'
const tau = 2 * Math.PI
function roots(out, A, B, D, start) {
  const amp = Math.hypot(A, B)
  if (amp < 1e-9 || Math.abs(D) > amp) return
  const mid = Math.atan2(B, A),
    a = Math.acos(D / amp)
  for (const t of [mid + a, mid - a]) out.push(start + ((t - start + 2 * tau) % tau))
}
export function cutArcs(e, w, h, margin = 4) {
  const { x, y, ax, ay, bx, by, start } = e
  const rx = Math.hypot(ax, bx),
    ry = Math.hypot(ay, by)
  const right = w + margin,
    bottom = h + margin
  if (x + rx < -margin || y + ry < -margin || x - rx > right || y - ry > bottom) return []
  const cuts = [start, start + Math.PI, start + tau]
  if (x - rx < -margin) roots(cuts, ax, bx, -margin - x, start)
  if (x + rx > right) roots(cuts, ax, bx, right - x, start)
  if (y - ry < -margin) roots(cuts, ay, by, -margin - y, start)
  if (y + ry > bottom) roots(cuts, ay, by, bottom - y, start)
  cuts.sort((a, b) => a - b)
  const list = []
  for (let j = 1; j < cuts.length; j++) {
    const a = cuts[j - 1],
      b = cuts[j]
    if (b - a < 1e-14) continue
    const t = (a + b) / 2,
      c = Math.cos(t),
      s = Math.sin(t),
      u = x + ax * c + bx * s,
      v = y + ay * c + by * s
    if (u < -margin || v < -margin || u > right || v > bottom) continue
    list.push({ a, b, front: t < start + Math.PI })
  }
  return list
}
export function screenOrbit(frame, path, ox, oy, px) {
  const p = projectOrbit(frame, path)
  return {
    x: ox + p.x * px,
    y: oy + p.y * px,
    ax: p.ax * px,
    ay: p.ay * px,
    bx: p.bx * px,
    by: p.by * px,
    radius: path.radius * px,
    start: p.start,
    depth: Math.hypot(p.az, p.bz) / path.radius,
  }
}
export function strokePath(c, e, w, h, tint, chosen = false, guided = false, nearOnly = false) {
  const arcs = cutArcs(e, w, h)
  if (!arcs.length || e.radius < 3) return
  const important = chosen || guided
  const flat = e.depth < 0.016
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  // The chord sagitta is at most 0.19 CSS pixels on each visible arc.
  const step = Math.min(0.247, Math.sqrt(1.5 / e.radius))
  for (let f = nearOnly ? 1 : 0; f < 2; f++) {
    const front = f === 1
    c.beginPath()
    let seen = false
    for (const arc of arcs) {
      if (arc.front !== front) continue
      seen = true
      const segments = Math.ceil((arc.b - arc.a) / step)
      for (let i = 0; i <= segments; i++) {
        const a = arc.a + ((arc.b - arc.a) * i) / segments
        const co = Math.cos(a),
          si = Math.sin(a)
        const x = e.x + e.ax * co + e.bx * si,
          y = e.y + e.ay * co + e.by * si
        if (i) c.lineTo(x, y)
        else c.moveTo(x, y)
      }
    }
    if (!seen) continue
    if (!front && !flat && important) c.setLineDash([4, 4])
    else c.setLineDash([])
    if (important && front) {
      c.strokeStyle = tint + '18'
      c.lineWidth = 4.6
      c.stroke()
    }
    c.strokeStyle = tint + (front || flat ? (important ? 'da' : '83') : important ? '9c' : '49')
    c.lineWidth = important ? 1.25 : 0.84
    c.stroke()
  }
  c.restore()
}
// Draw the paths through the actual body centres. Ports and orbital
// beacons have their own guide only when their separation is resolved.
export function drawPaths(
  c,
  { frame, orbits, ox, oy, px, w, h, amount, focus, anchor, host, showMoons, here, locked = -1 },
) {
  const chart = (q) => screenOrbit(frame, q, ox, oy, px)
  for (const path of orbits.paths) {
    if (locked >= 0 && path.way === orbits.sites[locked].host + 5) continue
    const moon = path.host >= 0
    const family = moon ? host - 1 === path.host : path.way === host + 4
    const selected = path.way === focus || path.way === here || path.way === anchor
    if (moon && !family && !selected && (!showMoons || amount < 2.4)) continue
    if (moon && path.radius * px < 5.4) continue
    const e = chart(path)
    if (e.radius < 2.5) continue
    strokePath(
      c,
      e,
      w,
      h,
      moon ? '#90b1df' : family ? '#6bdfed' : '#82aacd',
      moon ? selected : family,
    )
  }
  const marked = new Set([focus, anchor, here])
  for (const way of marked) {
    if (locked >= 0 && way !== locked) continue
    const site = orbits.sites[way]
    if (!site || site.radius * px < 17) continue
    strokePath(c, chart(site), w, h, way === focus ? '#f5bd73' : '#93c1cc', false, way === focus)
  }
}

// Draw only the foreground arc over the planet. The rear half has
// already been composited underneath the sphere. A dashed radial
// reference continues through the globe to its physical centre.
export function localShell(c, { w, h, frame, path, ox, oy, px, parent, marker, hidden }) {
  const { x, y } = marker
  const { cx, cy, radius } = parent
  const dx = x - cx,
    dy = y - cy
  const d = Math.hypot(dx, dy)
  if (x < -w || x > w * 2 || y < -h || y > h * 2 || Math.max(Math.abs(cx), Math.abs(cy)) > 1e5)
    return
  c.save()
  if (radius > 1) {
    c.save()
    c.beginPath()
    c.arc(cx, cy, radius, 0, tau)
    c.clip()
    strokePath(c, screenOrbit(frame, path, ox, oy, px), w, h, '#f5bd73', false, true, true)
    c.restore()
  }
  if (d > 1) {
    const ux = dx / d,
      uy = dy / d
    const stroke = (a, b) => {
      c.beginPath()
      c.moveTo(...a)
      c.lineTo(...b)
      c.stroke()
    }
    const radial = (n) => [cx + n * ux, cy + n * uy]
    c.lineWidth = 1
    c.strokeStyle = '#e0f4ffc5'
    c.setLineDash([2, 4])
    stroke([cx, cy], radial(Math.min(d, radius)))
    c.setLineDash([])
    const cap = (n) => {
      const [u, v] = radial(n)
      stroke([u - 4 * uy, v + 4 * ux], [u + 4 * uy, v - 4 * ux])
    }
    if (d > radius + 6) {
      c.strokeStyle = '#fed893d1'
      stroke(radial(radius), radial(d - 6))
      cap(radius)
      if (d > radius + 30) cap(d - 13)
    } else if (hidden) {
      c.setLineDash([2, 3])
      c.strokeStyle = '#ffac7fc9'
      c.beginPath()
      c.arc(x, y, 18, 0, tau)
      c.stroke()
    }
    c.setLineDash([])
    c.strokeStyle = '#c0e5ffaf'
    stroke([cx - 4, cy], [cx + 4, cy])
    stroke([cx, cy - 4], [cx, cy + 4])
  }
  c.restore()
}
