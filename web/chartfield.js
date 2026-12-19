// The fog belongs to the stellar neighbourhood it represents. Project
// the measured distribution of member stars into the current camera
// before drawing the surface. No additional chart locations are seeded.
import { stars, groups, regions } from './galaxy.js'
import { scenery } from './regions.js'

const members = regions.map((r) => r.groups.flatMap((i) => groups[i].members))
const clusterByRegion = regions.map((r) => r.groups.map((i) => groups[i].members[0]))
const scale = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)))
const cross = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

export function boundary(ids, positions) {
  const points = ids.map((i) => positions[i]).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (points.length < 3) return points
  const half = (points) => {
    const out = []
    for (const p of points) {
      while (out.length > 1 && cross(out.at(-2), out.at(-1), p) <= 0) out.pop()
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(points), ...half(points.reverse())]
}

// Principal axes of this projected constellation. At a side view the
// axes foreshorten in exactly the same camera frame as the gate lines.
export function projectedCloud(ids, positions) {
  let x = 0,
    y = 0,
    a = 0,
    b = 0,
    d = 0
  for (const id of ids) {
    x += positions[id][0]
    y += positions[id][1]
  }
  x /= ids.length
  y /= ids.length
  for (const id of ids) {
    const u = positions[id][0] - x,
      v = positions[id][1] - y
    a += u * u
    d += v * v
    b += u * v
  }
  const diff = Math.hypot(a - d, 2 * b),
    avg = (a + d) / (2 * ids.length)
  return {
    x,
    y,
    angle: Math.atan2(2 * b, a - d) * 0.5,
    wide: Math.sqrt(Math.max(0, avg + diff / (2 * ids.length))),
    thin: Math.sqrt(Math.max(0, avg - diff / (2 * ids.length))),
  }
}

function outline(ctx, ids, positions, pad, color, alpha) {
  const points = boundary(ids, positions)
  if (points.length < 3) return
  ctx.save()
  ctx.beginPath()
  for (let i = 0; i < points.length; i++) {
    const a = points[(i + points.length - 1) % points.length],
      b = points[i],
      d = points[(i + 1) % points.length]
    const enter = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI * 0.5
    const leave = Math.atan2(d[1] - b[1], d[0] - b[0]) - Math.PI * 0.5
    ctx.arc(b[0], b[1], pad, enter, leave)
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.globalAlpha = alpha * 0.073
  ctx.fill()
  ctx.lineWidth = 1
  ctx.setLineDash([2, 5])
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color
  ctx.stroke()
  ctx.restore()
}

export function chartField(
  c,
  positions,
  cloud,
  { k, w, h, universe, regional, group, region, hover, theme, active, volume },
) {
  const far = !(universe || regional)
  const targetRegion = hover?.kind === 'region' ? stars[hover.id].region : region.id
  const targetGroup = hover?.kind === 'group' ? stars[hover.id].group : group.id
  const focus = hover?.kind === 'region' || hover?.kind === 'group'
  c.save()
  c.globalCompositeOperation = 'lighter'
  const geography = theme === 'geography'
  function dust(ids, id, amount, big) {
    const src = cloud(id)
    if (!src) return
    const { x, y, angle, wide, thin } = projectedCloud(ids, positions)
    const out = big ? 33 : 3.5
    const u = Math.max(5, 4.12 * wide + k * out),
      v = Math.max(u * 0.31, 4.3 * thin + k * out)
    if (x < -u || x > w + u || y < -u || y > h + u) return
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    const flip = ids[0]
    c.scale(flip % 3 === 0 ? -1 : 1, flip % 7 === 0 ? -1 : 1)
    const exposure = geography ? 0.52 : universe ? 0.58 : regional ? 0.362 : 0.485
    c.globalAlpha = Math.min(0.78, amount * exposure) * (volume ? (universe ? 0.21 : 0.48) : 1)
    c.drawImage(src, -u, -v, 2 * u, 2 * v)
    c.restore()
  }
  if (!far) {
    for (const r of regions) {
      const primary = targetRegion === r.id
      const weight = (universe ? 0.24 : 0.13) * (primary ? 1.48 : 0.82) * (geography ? 1.47 : 1)
      dust(clusterByRegion[r.id], r.id, weight, true)
    }
  }
  for (const g of groups) {
    const primary = targetGroup === g.id,
      near = g.region === targetRegion
    const weight = universe
      ? focus && !near
        ? 0.082
        : 0.215
      : regional
        ? near
          ? 0.27
          : 0.054
        : primary
          ? 0.307
          : 0.109
    const dim = 1 - 0.65 * scale(k, 17, 55)
    dust(g.members, g.region, weight * (geography ? 1.57 : 1) * dim, false)
  }
  c.restore()
  if (universe && focus)
    outline(
      c,
      members[targetRegion],
      positions,
      Math.max(k * 4.4, 6),
      scenery[targetRegion].color,
      0.63,
    )
  if (regional && (!hover || hover.kind === 'group'))
    outline(c, groups[targetGroup].members, positions, Math.max(k * 1.7, 4), '#a9ebf9', 0.67)
  if (far && active != null && k <= 36)
    outline(c, groups[targetGroup].members, positions, Math.min(34, k * 1.55), '#83bedc', 0.28)
}

const sprites = new Map()
export function starGlint(c, x, y, size, color, major = false) {
  const id = color + major
  let sprite = sprites.get(id)
  if (!sprite) {
    sprite = document.createElement('canvas')
    const w = major ? 96 : 40
    sprite.width = w
    sprite.height = w
    const d = sprite.getContext('2d')
    d.translate(w * 0.5, w * 0.5)
    function glow(rx, ry, peak, wash) {
      d.save()
      d.scale(rx, ry)
      const light = d.createRadialGradient(0, 0, 0, 0, 0, 1)
      light.addColorStop(0, peak)
      light.addColorStop(0.12, color + wash)
      light.addColorStop(0.34, color + '31')
      light.addColorStop(1, color + '00')
      d.fillStyle = light
      d.fillRect(-1, -1, 2, 2)
      d.restore()
    }
    glow(w * 0.48, w * 0.48, color, 'b4')
    if (major) {
      glow(w * 0.5, 2.24, '#fff', 'e1')
      glow(2.24, w * 0.26, '#fff', '9a')
    }
    sprites.set(id, sprite)
  }
  c.drawImage(sprite, x - size, y - size, size * 2, size * 2)
}

// Give labels the least crowded patch near their anchor. An integral
// image keeps the scoring independent of the number of projected stars.
// Only text moves. Endpoints, distances, and hit tests for stars stay put.
export function vacantSky(w, h, visible, locations) {
  const step = 7
  const nx = Math.ceil(w / step) + 1,
    ny = Math.ceil(h / step) + 1
  const cells = new Uint16Array(nx * ny)
  for (const id of visible) {
    const [x, y] = locations[id]
    if (x >= 0 && x < w && y >= 0 && y < h)
      cells[(1 + Math.floor(y / step)) * nx + Math.floor(x / step) + 1]++
  }
  for (let j = 1; j < ny; j++) {
    let sum = 0
    for (let i = 1; i < nx; i++) {
      const index = j * nx + i
      sum += cells[index]
      cells[index] = cells[index - nx] + sum
    }
  }
  return (l, t, r, b) => {
    const x0 = Math.max(0, Math.floor(l / step)),
      y0 = Math.max(0, Math.floor(t / step))
    const x1 = Math.min(nx - 1, Math.ceil(r / step)),
      y1 = Math.min(ny - 1, Math.ceil(b / step))
    return cells[y1 * nx + x1] - cells[y1 * nx + x0] - cells[y0 * nx + x1] + cells[y0 * nx + x0]
  }
}

const octants = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
  [-1, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
]
export function vacantLabel(area, boxes, { x, y, gap, length, ry, w, h, universe }) {
  let best = Infinity,
    slot
  const reach = Math.max(8, Math.min(gap, universe ? 36 : 22))
  const choices = w < 435 ? [0.51, 0.96, 0.1, 1.42] : [0.63, 1.08, 1.58, 0.22]
  for (const factor of choices)
    for (const [dx, dy] of octants) {
      const u = x + dx * (length * 0.5 + reach * factor),
        v = y + dy * (ry + reach * factor)
      const l = u - length * 0.5 - 4,
        r = u + length * 0.5 + 4,
        t = v - ry,
        b = v + ry
      if (
        l < 4 ||
        r > w - 4 ||
        t < 4 ||
        b > h - 4 ||
        boxes.some((a) => l < a[2] && r > a[0] && t < a[3] && b > a[1])
      )
        continue
      const d = Math.hypot(x - u, y - v)
      const cost = area(l, t, r, b) * (universe ? 5 : 8) + d * 0.26 + Math.abs(factor - 0.73) * 6
      if (cost < best) {
        best = cost
        slot = { u, v, l, t, r, b }
      }
    }
  return slot
}

export function placeTag(c, p, q, lit) {
  const u = Math.min(q.r - 3, Math.max(q.l + 3, p.x))
  const v = Math.min(q.b - 2, Math.max(q.t + 2, p.y))
  const d = Math.hypot(p.x - u, p.y - v)
  c.save()
  if (d > 8) {
    c.beginPath()
    c.moveTo(u, v)
    c.lineTo(p.x, p.y)
    c.strokeStyle = lit ? '#aae9fd9e' : '#82a6bf6c'
    c.lineWidth = 0.8
    c.stroke()
  }
  const g = c.createLinearGradient(q.l, 0, q.r, 0)
  g.addColorStop(0, '#0209162a')
  g.addColorStop(0.19, lit ? '#0e2436cd' : '#0917268f')
  g.addColorStop(0.81, lit ? '#0e2436cd' : '#0917268f')
  g.addColorStop(1, '#0209162a')
  c.fillStyle = g
  c.fillRect(q.l - 3, q.t, q.r - q.l + 6, q.b - q.t)
  c.restore()
}
