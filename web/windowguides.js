// All calculations use the rectangles at pointerdown. The result does not
// depend on how many pointermove events the browser chose to dispatch.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))
const gap = 4
const near = (a, b) => Math.abs(a - b) < 1.1
const overlap = (a, b, c, d) => Math.min(b, d) - Math.max(a, c)
const shares = (a, b) => {
  const x = overlap(a.left, a.right, b.left, b.right)
  const y = overlap(a.top, a.bottom, b.top, b.bottom)
  return (x > 3 && near(y, -gap)) || (y > 3 && near(x, -gap))
}
function chain(root, others) {
  const linked = [root]
  for (const a of linked)
    for (const b of others) if (!b.locked && !linked.includes(b) && shares(a.rect, b.rect)) linked.push(b)
  return linked
}
const low = (list, key) => Math.min(...list.map((item) => item.rect[key]))
const high = (list, key) => Math.max(...list.map((item) => item.rect[key]))
const shape = ({ rect: r, h }) => ({ x: r.left, y: r.top, w: r.width, h })
function magnet(lo, hi, side, ends, candidates) {
  let best = 9
  const pull = (delta) => {
    if (Math.abs(delta) < Math.abs(best)) best = delta
  }
  if (side <= 0) pull(ends[0] - lo)
  if (side >= 0) pull(ends[1] - hi)
  for (const [a, b] of candidates) {
    if (side <= 0) {
      pull(a - lo)
      pull(b + gap - lo)
    }
    if (side >= 0) {
      pull(b - hi)
      pull(a - gap - hi)
    }
  }
  return best === 9 ? 0 : best
}

export function guideBoxes(root, others, limits, edge, shift, dx, dy, free = false) {
  const linked = shift ? chain(root, others) : [root]
  const r = root.rect
  const result = new Map()
  if (!edge) {
    if (!free) {
      const x = r.left + dx,
        y = r.top + dy
      const out = others.filter((b) => !linked.includes(b)).map((b) => b.rect)
      const xs = out
        .filter((b) => overlap(y, y + r.height, b.top, b.bottom) > -14)
        .map((b) => [b.left, b.right])
      const ys = out
        .filter((b) => overlap(x, x + r.width, b.left, b.right) > -14)
        .map((b) => [b.top, b.bottom])
      dx += magnet(x, x + r.width, 0, [limits.left, limits.right], xs)
      dy += magnet(y, y + r.height, 0, [limits.top, limits.bottom], ys)
    }
    dx = clamp(dx, limits.left - low(linked, 'left'), limits.right - high(linked, 'right'))
    dy = clamp(dy, limits.top - low(linked, 'top'), limits.bottom - high(linked, 'bottom'))
    for (const b of linked) result.set(b, { ...shape(b), x: b.rect.left + dx, y: b.rect.top + dy })
    return result
  }
  // Shift-dragging a divider resizes the panels along both sides of the seam.
  // A corner may control two different seams on a tiled layout.
  for (const side of edge) {
    const horizontal = side === 'w' || side === 'e'
    const lower = side === 'w' || side === 'n'
    const start = horizontal ? 'left' : 'top',
      end = horizontal ? 'right' : 'bottom'
    const length = horizontal ? 'w' : 'h',
      offset = horizontal ? 'x' : 'y'
    const line = r[lower ? start : end]
    const moving = []
    let delta = horizontal ? dx : dy,
      min = -Infinity,
      max = Infinity
    for (const item of linked) {
      if (!horizontal && item.collapsed) continue
      const b = item.rect
      const prev = near(b[start], lower ? line : line + gap)
      const next = near(b[end], lower ? line - gap : line)
      if (!prev && !next) continue
      moving.push([item, prev])
      const atLeast = horizontal ? item.minW : item.minH
      min = Math.max(min, prev ? limits[start] - b[start] : atLeast - (b[end] - b[start]))
      max = Math.min(max, prev ? b[end] - b[start] - atLeast : limits[end] - b[end])
    }
    if (!free && !shift) {
      const candidates = others.filter(({ rect: b }) =>
        horizontal
          ? overlap(r.top, r.bottom, b.top, b.bottom) > -10
          : overlap(r.left, r.right, b.left, b.right) > -10,
      )
      delta += magnet(
        line + delta,
        line + delta,
        lower ? -1 : 1,
        [limits[start], limits[end]],
        candidates.map(({ rect: b }) => [b[start], b[end]]),
      )
    }
    delta = clamp(delta, min, max)
    for (const [b, prev] of moving) {
      const box = result.get(b) || shape(b)
      box[length] += prev ? -delta : delta
      if (prev) box[offset] += delta
      result.set(b, box)
    }
  }
  return result
}
