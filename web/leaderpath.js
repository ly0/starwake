// Shortest visible path around HUD rectangles. Only the two controls’
// button edges and outer corners are candidates, never points on a label.
export const padBox = (r, d = 0) => ({
  left: r.left - d,
  top: r.top - d,
  right: r.right + d,
  bottom: r.bottom + d,
})
const inside = (p, r) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

export function crosses(a, b, r) {
  if (
    Math.max(a.x, b.x) < r.left ||
    Math.min(a.x, b.x) > r.right ||
    Math.max(a.y, b.y) < r.top ||
    Math.min(a.y, b.y) > r.bottom
  )
    return false
  const dx = b.x - a.x,
    dy = b.y - a.y
  if (!dx || !dy) return true
  const west = (r.left - a.x) / dx,
    east = (r.right - a.x) / dx
  const north = (r.top - a.y) / dy,
    south = (r.bottom - a.y) / dy
  return (
    Math.max(0, Math.min(west, east), Math.min(north, south)) <=
    Math.min(1, Math.max(west, east), Math.max(north, south))
  )
}

function points(r, from) {
  const x = (r.left + r.right) / 2,
    y = (r.top + r.bottom) / 2
  return [
    { x, y: r.top - 4, cost: from ? 0 : 45 },
    { x: r.left - 4, y, cost: 3 },
    { x: r.right + 4, y, cost: 3 },
    { x, y: r.bottom + 4, cost: from ? 45 : 0 },
  ]
}

export function leaderPath(socket, badge, panels, width, height) {
  const limits = { left: 4, top: 4, right: width - 4, bottom: height - 4 }
  const boxes = [padBox(socket, 1), padBox(badge, 1), ...panels]
  const free = (p) => inside(p, limits) && !boxes.some((r) => inside(p, r))
  const ends = points(badge, false).filter(free)
  const start = points(socket, true).filter(free)
  if (!ends.length || !start.length) return []
  const nodes = [...start, ...ends]
  for (const r of boxes)
    for (const x of [r.left - 3, r.right + 3])
      for (const y of [r.top - 3, r.bottom + 3]) {
        if (free({ x, y })) nodes.push({ x, y })
      }
  // Stop at the destination with minimum detour and bend cost. A slight
  // penalty per bend prevents an oscillation between almost equal routes.
  const n = nodes.length,
    prev = new Int32Array(n).fill(-1)
  const seen = new Uint8Array(n),
    costs = new Float64Array(n).fill(Infinity)
  for (let i = 0; i < start.length; i++) costs[i] = start[i].cost
  for (;;) {
    let best = Infinity,
      i = -1
    for (let j = 0; j < n; j++)
      if (!seen[j] && costs[j] < best) {
        best = costs[j]
        i = j
      }
    if (i === -1) return []
    if (i >= start.length && i < start.length + ends.length) {
      const routes = []
      for (let k = i; k !== -1; k = prev[k]) routes.push({ x: nodes[k].x, y: nodes[k].y })
      return routes.reverse()
    }
    seen[i] = 1
    const a = nodes[i]
    for (let j = start.length; j < n; j++) {
      if (seen[j]) continue
      const b = nodes[j],
        cost = best + distance(a, b) + (b.cost ?? 9)
      if (cost >= costs[j] || boxes.some((r) => crosses(a, b, r))) continue
      costs[j] = cost
      prev[j] = i
    }
  }
}

const xy = (p) => p.x + ' ' + p.y
const step = (a, b) => {
  const t = Math.min(0.44, 2 / Math.max(1, distance(a, b)))
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}
export function strokePath(points) {
  if (points.length < 2) return ''
  let d = 'M' + xy(points[0])
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]
    d += 'L' + xy(step(p, points[i - 1])) + 'Q' + xy(p) + ' ' + xy(step(p, points[i + 1]))
  }
  return d + 'L' + xy(points.at(-1))
}
