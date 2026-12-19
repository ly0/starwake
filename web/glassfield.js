import { stars, portList, gateDest, gateSite, gateType, bodyCode, stationName } from './galaxy.js'
import { leg, separation, KM_AU } from './astrometry.js'
import { gateSymbol } from './icons.js'
import { angle, offset } from './parallax.js'

// This list identifies fixed facilities in other grids of this system.
// A nearby mesh in the active grid is always left to the ordinary picker.
export function glassIndex(id, from, hull = 0) {
  const a = stars[id]
  const options = [...a.gates, ...portList(id)]
    .filter((i) => i !== from)
    .map((i) => {
      const dest = gateDest(a, i),
        b = stars[dest],
        port = dest == null
      const { au, time } = leg(id, from, i, hull)
      const name = port ? stationName(id, i).split(' · ').at(-1) : b.name + '门'
      const site = port ? bodyCode(a.ways[i]) : gateSite(a, i)
      return {
        i,
        dest,
        port,
        name,
        site,
        au,
        time,
        glyph: port ? 'station' : gateSymbol(gateType(a, b)),
        color: port ? '#ffdc9e' : '#75f2df',
        distance: separation(au),
      }
    })
    .sort((x, y) => x.au - y.au || x.i - y.i)
  const gates = options.filter((v) => !v.port),
    ports = options.filter((v) => v.port)
  return {
    id,
    from,
    hull,
    all: options,
    gates,
    ports,
    preferred: gateDest(a, from) != null ? 'ports' : 'gates',
    byWay: new Map(options.map((r) => [r.i, r])),
  }
}

export function glassPoint(q, project) {
  const sight = project(q.n)
  const offset = Math.atan2(Math.hypot(sight.dx, sight.dy), sight.cosine)
  return {
    ...sight,
    i: q.way,
    angle: (offset * 180) / Math.PI,
    km: q.distance,
    label: separation(q.distance / KM_AU),
    covered: q.shadow?.full ? q.shadow.disc.name : '',
  }
}
// Preserve the origin and sign on both hemispheres. Intersect a sight
// direction with the usable viewport, not the bounds of the full canvas.
export function rimPoint(p, box, w, h) {
  const { left, right, top, bottom } = box
  if (!p.back && p.x >= left && p.x <= right && p.y >= top && p.y <= bottom) return null
  const x = Math.min(right - 1, Math.max(left + 1, w / 2)),
    y = Math.min(bottom - 1, Math.max(top + 1, h / 2))
  let dx = p.back ? p.dx : p.x - x,
    dy = p.back ? p.dy : p.y - y
  if (Math.hypot(dx, dy) < 1e-9) {
    dx = 0
    dy = 1
  }
  const horiz = dx > 0 ? (right - x) / dx : dx < 0 ? (left - x) / dx : Infinity
  const vert = dy > 0 ? (bottom - y) / dy : dy < 0 ? (top - y) / dy : Infinity
  const k = Math.min(horiz, vert)
  return { x: x + k * dx, y: y + k * dy, angle: Math.atan2(dy, dx) }
}

// Keep all overlapping addresses. Only the representative gets
// an on-screen glyph. Comparisons still use the full set of points.
export function glassClusters(points, selected, box, radius = 31) {
  const groups = []
  for (const p of [...points].sort(
    (a, b) => Number(b.i === selected) - Number(a.i === selected) || a.km - b.km || a.i - b.i,
  )) {
    if (p.back || p.x < box.left || p.x > box.right || p.y < box.top || p.y > box.bottom) continue
    let best,
      least = radius
    for (const g of groups) {
      const d = Math.hypot(g.head.x - p.x, g.head.y - p.y)
      if (d < least) {
        best = g
        least = d
      }
    }
    if (best) best.members.push(p)
    else groups.push({ head: p, members: [p] })
  }
  return groups
}
export function flyLabel(group, labels, box, width, height = 39, optical = false) {
  const { x, y } = group.head
  const outside = (a, b) =>
    a < box.left - 10 ||
    b < box.top - 10 ||
    a + width > box.right + 10 ||
    b + height > box.bottom + 10
  const collide = (a, b) =>
    labels.some(
      (r) => a + width + 5 > r.x && a < r.x + r.w + 5 && b + height + 4 > r.y && b < r.y + r.h + 4,
    )
  const dy = height / 2
  for (const [ox, oy] of [
    [20, -dy],
    [-width - 20, -dy],
    [18, -height - 21],
    [-width - 18, -height - 21],
    [18, 20],
    [-width - 18, 20],
    [-width / 2, 23],
    [-width / 2, -height - 22],
    [42, -dy],
    [-width - 42, -dy],
    ...(optical
      ? [
          [-width * 0.75, 34],
          [-width * 0.75, -height - 34],
          [-width * 0.5, 48],
          [-width * 0.5, -height - 48],
          [-width * 0.9, 63],
          [-width * 0.9, -height - 63],
        ]
      : []),
  ]) {
    const a = x + ox,
      b = y + oy
    if (outside(a, b) || collide(a, b)) continue
    const leadX = Math.max(a, Math.min(x, a + width)),
      leadY = Math.max(b + 5, Math.min(y, b + height - 5))
    const label = { x: a, y: b, w: width, h: height, leadX, leadY }
    labels.push(label)
    return label
  }
  return null
}

// Two facilities with almost the same bearing may be many AU apart.
// Bearings use the chosen eye. The span between the two sites uses
// their endpoints, independent of the observer and display precision.
export function compareGlass(field, index, anchor, addresses) {
  const origin = field.byKey.get('w' + anchor)
  if (!origin || !index.byWay.has(anchor) || field.id !== index.id || field.way !== index.from)
    return null
  const rows = [...new Set(addresses)]
    .filter((i) => i !== anchor && index.byWay.has(i))
    .map((i) => {
      const q = field.byKey.get('w' + i)
      const au = leg(index.id, anchor, i).au
      const gap = offset(origin.n, q.n)
      return {
        i,
        name: index.byWay.get(i).name,
        site: index.byWay.get(i).site,
        glyph: index.byWay.get(i).glyph,
        km: q.distance,
        range: separation(q.distance / KM_AU),
        angle: angle(gap),
        offset: gap,
        au,
        span: separation(au),
      }
    })
    .sort((x, y) => x.km - y.km || x.i - y.i)
  if (!rows.length) return null
  return {
    origin: index.byWay.get(anchor),
    rows,
    range: separation(origin.distance / KM_AU),
    largest: separation(Math.max(...rows.map((r) => r.au))),
  }
}
