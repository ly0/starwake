// Two simultaneous layers at one linear scale. A sector is a measured
// point, a line with an arrow is a route via gates. Mid-line crossings
// never create new nodes. Neighbourhoods come from the actual sky index.
import { stars, groups, gateType, starTints, plateColor } from './galaxy.js'
import { starOffset } from './starcourse.js'
import { starGlint, vacantSky, vacantLabel, placeTag } from './chartfield.js'
import { backdrop, renderSolar } from './atlasart.js'
import { fonts, disc, label, line, reticle } from './skycontrol.js'
const gold = '#ffcd76',
  teal = '#65f4cb',
  ice = '#90d6ff'
const inside = (b, p, gap = 0) => p.x >= -gap && p.y >= -gap && p.x < b.w + gap && p.y < b.h + gap
export function constellationField(plot) {
  if (plot.mode === 'fold') return null
  const main = new Set(plot.ids)
  const members = new Set(
    [...new Set(plot.ids.map((i) => stars[i].group))].flatMap((g) => groups[g].members),
  )
  const ids = new Set([...members, ...[...members].flatMap((i) => stars[i].links)])
  const dots = [],
    lanes = []
  for (const id of ids) {
    const star = stars[id]
    dots.push({
      id,
      star,
      vector: starOffset(id, plot.base),
      home: members.has(id),
      mark: main.has(id),
    })
    for (const peer of star.links)
      if (id < peer && ids.has(peer) && (members.has(id) || members.has(peer))) {
        lanes.push({
          id,
          peer,
          tier: gateType(star, stars[peer]),
          both: members.has(id) && members.has(peer),
        })
      }
  }
  return { dots, lanes }
}

function courseArrow(c, a, b, hot) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d = Math.hypot(dx, dy)
  if (d < 1) return
  const col = hot ? '#fff3c7' : gold
  c.save()
  line(c, a.x, a.y, b.x, b.y, '#090e18bf', hot ? 5 : 3.9)
  line(c, a.x, a.y, b.x, b.y, col + '55', hot ? 4 : 2.8)
  line(c, a.x, a.y, b.x, b.y, col, hot ? 2 : 1.15)
  if (d > 33) {
    c.translate(a.x + dx * 0.53, a.y + dy * 0.53)
    c.rotate(Math.atan2(dy, dx))
    c.beginPath()
    c.moveTo(4, 0)
    c.lineTo(-5, -4)
    c.lineTo(-3, 0)
    c.lineTo(-5, 4)
    c.closePath()
    c.strokeStyle = '#182337'
    c.lineWidth = 2
    c.stroke()
    c.fillStyle = col
    c.fill()
  }
  c.restore()
}
function direct(c, p, q) {
  const d = Math.hypot(p.x - q.x, p.y - q.y)
  if (d < 8) return
  c.save()
  line(c, p.x, p.y, q.x, q.y, '#062731ba', 4)
  c.setLineDash([7, 5])
  line(c, p.x, p.y, q.x, q.y, teal, 1.65)
  c.setLineDash([])
  const nx = (q.y - p.y) / d,
    ny = (p.x - q.x) / d
  if (d >= 120)
    for (let i = 1; i < 10; i++) {
      const x = p.x + (i * (q.x - p.x)) / 10,
        y = p.y + (i * (q.y - p.y)) / 10,
        k = i === 5 ? 4 : 2
      line(c, x + nx * k, y + ny * k, x - nx * k, y - ny * k, teal + 'be', 1)
    }
  c.restore()
}

function drawClearance(c, screen, plot) {
  const { twins: t, p, q } = plot
  const a = screen.local(p),
    b = screen.local(q)
  const u = t.closest / t.km
  const foot = p.map((x, i) => x + (q[i] - x) * u)
  const target = screen.local(foot)
  const surface = screen.local(t.center.map((v, i) => v + ((foot[i] - v) * t.radius) / t.miss))
  const center = screen.local(t.center)
  // Mark the perpendicular in the physical triangle. At an oblique
  // angle even the "closest point" may project onto the disc.
  const shadow = Math.hypot(target.x - center.x, target.y - center.y) < t.radius * screen.k
  const col = shadow ? '#a4c9ec' : '#7af6de'
  c.save()
  c.setLineDash([3, 4])
  for (const pt of [a, b]) {
    const d = Math.hypot(pt.x - center.x, pt.y - center.y),
      f = (t.radius * screen.k + 1) / d
    if (d > 1 && f < 1)
      line(
        c,
        center.x + (pt.x - center.x) * f,
        center.y + (pt.y - center.y) * f,
        pt.x,
        pt.y,
        '#90b4d888',
        1,
      )
  }
  c.setLineDash(shadow ? [2, 3] : [])
  line(c, surface.x, surface.y, target.x, target.y, '#04111eba', 3)
  line(c, surface.x, surface.y, target.x, target.y, col, 1.4)
  c.setLineDash([])
  if (Math.hypot(surface.x - target.x, surface.y - target.y) > 5)
    disc(c, surface.x, surface.y, 2.2, col)
  disc(c, target.x, target.y, 4.7, '#04121a')
  disc(c, target.x, target.y, 3.7, col, 1.3)
  disc(c, target.x, target.y, 1.1, col)
  c.restore()
}

export function drawCrossing(c, screen, plot, field, catalog, showLabels, redraw) {
  const { row, course, mode, ids, system } = plot
  if (mode === 'fold') {
    renderSolar(c, screen, system, {
      anchor: row.entry,
      way: row.exit,
      paired: row.entry !== row.exit,
      catalog,
      showLabels,
      redraw,
    })
    if (plot.twins && showLabels) drawClearance(c, screen, plot)
    return { hits: [], dots: [screen.local(plot.p), screen.local(plot.q)], labels: [] }
  }
  const box = screen.box,
    { w, h } = box
  const group = mode === 'group'
  backdrop(c, screen, stars[plot.base], redraw)
  const pos = new Map(),
    locations = [],
    visible = []
  c.save()
  c.fillStyle = '#03112269'
  c.fillRect(0, 0, w, h)
  for (const n of field.dots) {
    const p = screen.local(n.vector)
    pos.set(n.id, p)
    if (!inside(box, p, 24)) continue
    locations[n.id] = [p.x, p.y]
    visible.push(n.id)
  }
  for (const { id, peer, both, tier } of field.lanes) {
    const p = pos.get(id),
      q = pos.get(peer)
    if (!inside(box, p, 45) && !inside(box, q, 45)) continue
    const d = Math.hypot(p.x - q.x, p.y - q.y)
    if (d < 5) continue
    const alpha = both ? (group ? '98' : '4e') : '20'
    line(c, p.x, p.y, q.x, q.y, plateColor[tier] + alpha, both && group ? 1.2 : 0.85)
  }
  for (const n of field.dots) {
    const p = pos.get(n.id)
    if (!inside(box, p, 25) || n.mark) continue
    const size = n.home ? 1.7 : 1.15
    const color = starTints[n.star.star] ?? ice
    if (n.home) starGlint(c, p.x, p.y, 8.5, color)
    disc(c, p.x, p.y, size, color + (n.home ? 'ba' : '7e'))
  }
  const a = pos.get(plot.base),
    b = pos.get(plot.goal)
  const aside = group || course.count > 1
  if (!group)
    for (const r of course.rows)
      if (r.next != null) courseArrow(c, pos.get(r.id), pos.get(r.next), r.n === row.n)
  if (aside) direct(c, a, b)
  const hits = [],
    labels = []
  const compact = w < 500,
    short = h < 300
  const marked = [...new Set([plot.base, plot.goal, row.id, ...ids])]
  const boxes = [
    [0, 0, w, short ? 39 : compact ? 48 : 58],
    [0, 0, compact ? 152 : 221, short ? 69 : compact ? 92 : 104],
    [0, h - (short ? 59 : compact ? 84 : 81), w, h],
    [w - box.right - 6, 0, w, h],
  ]
  for (const id of marked) {
    const p = pos.get(id)
    if (!p || !inside(box, p, 24)) continue
    const hot = row.id === id,
      edge = id === plot.base || id === plot.goal
    const color = edge ? (aside ? teal : ice) : group ? starTints[stars[id].star] || ice : gold
    const r = edge || hot ? 5 : 3.1
    const index = course.ids.indexOf(id)
    starGlint(c, p.x, p.y, edge ? 32 : hot ? 27 : 17, color, hot || edge)
    disc(c, p.x, p.y, r, color)
    disc(c, p.x, p.y, r * 0.58, '#f7ffff')
    if (edge) disc(c, p.x, p.y, r + 4.5, color, 1)
    if (hot) reticle(c, p.x, p.y, 14, '#ffe4a8')
    const gap = r + 4
    boxes.push([p.x - gap, p.y - gap, p.x + gap, p.y + gap])
    hits.push({ id, p, index: hot ? row.n : index, color, edge, hot })
  }
  if (showLabels) {
    const area = vacantSky(w, h, visible, locations)
    for (const hit of hits) {
      const { id, p, color, hot, edge } = hit
      if (compact && !edge && !hot && ids.length > 8 && labels.length >= 6) continue
      const size = compact ? 11 : hot || edge ? 13 : 12,
        weight = edge || hot ? 600 : 500
      const name = stars[id].name
      c.font = weight + ' ' + size + 'px ' + fonts
      const length = Math.ceil(c.measureText(name).width)
      const q = vacantLabel(area, boxes, {
        x: p.x,
        y: p.y,
        gap: edge || hot ? 21 : 16,
        length,
        ry: size * 0.79,
        w,
        h,
        universe: true,
      })
      if (!q) continue
      placeTag(c, p, q, edge || hot)
      label(c, name, q.u, q.v, edge || hot ? color : '#e2eeff', size, weight, 'center')
      boxes.push([q.l - 2, q.t - 1, q.r + 2, q.b + 1])
      hit.rect = q
      labels.push(id)
    }
  }
  c.restore()
  return { hits, labels, dots: ids.map((id) => pos.get(id)) }
}
