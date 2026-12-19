// Local route diagram. The same constellation always has the same seats.
// Assignment uses physical bearing and link clearance, never the current
// destination or a random seed. Only real stargate pairs become edges.
import { stars, groups, gateType, gradeTint } from './galaxy.js'
import { line, light, disc, label, sky, reticle, frost, gold, ink } from './skycontrol.js'
const cache = new Map()
const cost = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const segment = (a, b, p) => {
  const vx = b.x - a.x,
    vy = b.y - a.y
  const t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / (vx * vx + vy * vy)
  if (!(t > 0 && t < 1)) return Infinity
  return Math.hypot((a.x + vx * t - p.x) * 0.54, a.y + vy * t - p.y)
}
const crossing = (a, b, c, d) => {
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
}
export function diagram(group) {
  if (cache.has(group.id)) return cache.get(group.id)
  const places = new Map(),
    links = [],
    rims = new Map()
  const inner = [],
    outer = []
  for (let ix = -2; ix <= 2; ix++)
    for (let iy = -2; iy <= 2; iy++) inner.push({ x: ix * 133, y: iy * 72 })
  for (const sign of [-1, 1])
    for (let j = -2; j <= 2; j++) {
      outer.push({ x: sign * 398, y: j * 81 })
      outer.push({ x: j * 137 + 23, y: sign * 229 })
    }
  const find = (slots, score) => {
    let best = Infinity,
      choice = 0
    for (let i = 0; i < slots.length; i++) {
      const value = score(slots[i])
      if (value < best) {
        best = value
        choice = i
      }
    }
    return slots.splice(choice, 1)[0]
  }
  for (const id of group.members) {
    const a = stars[id]
    const point = { x: 27.1 * (a.x - group.x), y: 15.6 * (a.y - group.y) }
    const to = a.links.filter((n) => places.has(n))
    const more = a.links.filter((n) => stars[n].group !== group.id)
    const pick = find(inner, (p) => {
      let sum = cost(p, point)
      for (const [u, v] of links) {
        if (segment(u, v, p) < 27) sum += 170
      }
      for (const i of to) {
        const q = places.get(i)
        sum += 0.077 * cost(p, q)
        for (const n of places.values()) if (segment(p, q, n) < 25) sum += 165
        for (const [u, v] of links) if (crossing(p, q, u, v)) sum += 55
      }
      return sum
    })
    const pointIn = { ...pick, id }
    places.set(id, pointIn)
    for (const i of to) links.push([pointIn, places.get(i), 0])
    for (const n of more) {
      if (!rims.has(n)) rims.set(n, [])
      rims.get(n).push(pointIn)
    }
  }
  const exits = [...rims.entries()].sort(
    (a, b) => cost(b[1][0], { x: 0, y: 0 }) - cost(a[1][0], { x: 0, y: 0 }),
  )
  for (const [id, sources] of exits) {
    const a = stars[id],
      theta = Math.atan2(a.y - group.y, a.x - group.x)
    const target = { x: 398 * Math.cos(theta), y: 232 * Math.sin(theta) }
    const pick = find(outer, (p) => {
      let sum = cost(p, target) * 0.32
      for (const q of sources) {
        sum += cost(q, p)
        for (const n of places.values()) if (segment(p, q, n) < 25) sum += 232
        for (const [a, b] of links) if (crossing(a, b, p, q)) sum += 81
      }
      return sum
    })
    const node = { ...pick, id, external: true }
    places.set(id, node)
    for (const src of sources) links.push([src, node, gateType(stars[src.id], a)])
  }
  const result = { nodes: [...places.values()], links }
  cache.set(group.id, result)
  return result
}

export const diagramZoom = (w, h) => Math.max(0.64, Math.min((w - 32) / 972, (h - 84) / 543))
export function printDiagram(state, props) {
  const { ctx: c, width: w, height: h, k, project } = state
  const { group, home, selected, hover, blocked, photo, path, pigment } = props
  const { nodes, links } = diagram(group)
  const hits = []
  sky(c, w, h, photo, 0.16)
  const [cx, cy] = project(0, 0)
  const find = (p) => project(p.x, p.y)
  const unit = Math.max(0.65, Math.min(1.29, k))
  for (let u = cx % (33.25 * k); u < w; u += 33.25 * k) line(c, u, 0, u, h, '#7395c513', 0.67)
  for (let v = cy % (36 * k); v < h; v += 36 * k) line(c, 0, v, w, v, '#7395c511', 0.67)
  c.save()
  c.setLineDash([4, 6])
  c.strokeStyle = '#abe1f536'
  c.lineWidth = 1
  c.strokeRect(cx - 331 * k, cy - 186 * k, 662 * k, 372 * k)
  c.restore()
  const course = new Map()
  for (let j = 0; j < path.length; j++) {
    const n = path[j],
      prev = j ? path[j - 1] : home
    course.set(prev + '-' + n, j + 1)
    course.set(n + '-' + prev, -(j + 1))
  }
  const comparison = new Set()
  for (const [j, n] of (props.alternate || []).entries()) {
    const prev = j ? props.alternate[j - 1] : home
    comparison.add(prev + '-' + n)
    comparison.add(n + '-' + prev)
  }
  const focus = hover?.id ?? selected
  for (const [a, b, type] of links) {
    const [x, y] = find(a),
      [u, v] = find(b)
    const hop = course.get(a.id + '-' + b.id),
      lit = a.id === focus || b.id === focus
    const backup = !hop && comparison.has(a.id + '-' + b.id)
    const tint = hop
      ? gold
      : backup
        ? '#93d7fd'
        : lit
          ? frost
          : ['#87abce', '#5adadf', '#c392fc'][type]
    line(c, x, y, u, v, '#02080edd', 6)
    if (hop || lit) line(c, x, y, u, v, tint + '33', 7)
    c.save()
    if (backup) c.setLineDash([5, 4])
    else if (type === 2 && !hop) c.setLineDash([4, 4])
    line(
      c,
      x,
      y,
      u,
      v,
      tint + (hop || lit || backup ? 'ff' : 'a8'),
      hop ? 2.5 : lit || backup ? 1.9 : 1.2,
    )
    c.restore()
    const ax = (x + u) * 0.5,
      ay = (y + v) * 0.5
    if (hop) {
      c.save()
      c.translate(ax, ay)
      c.rotate(Math.atan2(v - y, u - x) + (hop < 0 ? Math.PI : 0))
      line(c, -4, 4, 2, 0, gold, 2)
      line(c, -4, -4, 2, 0, gold, 2)
      c.restore()
    } else if (type) {
      c.save()
      c.translate(ax, ay)
      c.rotate(Math.PI * 0.25)
      c.lineWidth = 1
      c.fillStyle = '#040b15'
      c.fillRect(-3, -3, 6, 6)
      c.strokeStyle = tint
      c.strokeRect(-3, -3, 6, 6)
      c.restore()
    }
  }
  for (const p of nodes) {
    const [x, y] = find(p),
      a = stars[p.id]
    const active = p.id === focus,
      here = p.id === home,
      chosen = selected === p.id && p.id !== home
    const fill = blocked.has(a.id) ? '#ff8877' : pigment(a)
    const color = chosen ? gold : here || active ? frost : p.external ? '#b8b4d4' : ink
    const local = here ? '当前星系' : p.external ? groups[a.group].name : a.links.length + ' 座星门'
    const half = 58 * unit,
      dy = 23 * unit
    if (x + half < 0 || x - half > w || y + dy < 0 || y - dy > h) continue
    hits.push({
      id: a.id,
      x,
      y,
      l: x - half,
      t: y - dy,
      right: x + half,
      bottom: y + dy,
      kind: 'system',
    })
    c.save()
    c.translate(x, y)
    c.scale(unit, unit)
    c.fillStyle = active || chosen || here ? '#142d3f' : '#0a1725'
    c.lineWidth = active || chosen || here ? 1.4 : 1
    c.strokeStyle = color + (active || chosen || here ? 'cb' : p.external ? '45' : '68')
    c.beginPath()
    c.moveTo(-58, -22)
    c.lineTo(50, -22)
    c.lineTo(58, -14)
    c.lineTo(58, 22)
    c.lineTo(-58, 22)
    c.closePath()
    c.fill()
    c.stroke()
    if (!p.external) {
      line(c, -58, -22, -58, 22, fill, 2)
    }
    light(c, -41, -6, 17, fill, 0.47)
    disc(c, -41, -6, a.star === 5 ? 5.6 : 4.7, fill)
    disc(c, -41, -6, 2.7, a.star === 5 ? '#010817' : '#e4faff')
    if (here || chosen) reticle(c, -41, -6, 9, color)
    label(c, a.name, -23, -7, color, a.name.length > 4 ? 13.6 : 15, 500)
    label(c, a.security.toFixed(1), -41, 10, gradeTint(a.security), 12, 500, 'center')
    label(c, local, -23, 10, here ? frost : '#95aabc', 11.6)
    c.restore()
  }
  return hits
}
