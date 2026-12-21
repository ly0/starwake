import { maskedPoint } from './contactlabels.js'

// Use screen space, not the distance between ships. Only an original
// projection inside the pilot's filter can join a stack. An edge arrow
// or a label placed around a window is never a second contact.
export function stackMembers(points, id, cursor, panels) {
  const visible = (p) => p.inFrame && !maskedPoint(p.x, p.y, panels, 0)
  let anchor = id && points.find((p) => p.e.id === id && visible(p))
  if (!anchor && cursor && !id) {
    let best = 18
    for (const p of points) {
      const d = Math.hypot(p.x - cursor.x, p.y - cursor.y)
      if (d <= best && visible(p)) {
        best = d
        anchor = p
      }
    }
  }
  if (!anchor) return
  const source = anchor.behind || anchor
  const group = []
  for (const p of points) {
    // A named bracket can suppress a glyph well beyond its icon radius.
    // Keep that explicit association even when the cursor is on the name.
    if (
      p !== anchor &&
      p !== source &&
      p.behind !== source &&
      Math.hypot(p.x - anchor.x, p.y - anchor.y) > 32 &&
      (!cursor || Math.hypot(p.x - cursor.x, p.y - cursor.y) > 20)
    )
      continue
    if (visible(p)) group.push(p)
  }
  if (group.length < 2) return
  return { anchor, group }
}

export function stackOrder(group, selected) {
  // Capture a range ordering once. Later measurements belong to the
  // same buttons, including while the pointer is down or the list scrolls.
  return group
    .slice()
    .sort(
      (a, b) =>
        Number(b.e.id === selected) - Number(a.e.id === selected) ||
        Number(!!b.important) - Number(!!a.important) ||
        a.d - b.d ||
        a.e.id.localeCompare(b.e.id),
    )
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const hits = (x, y, width, height, b, gap) =>
  x < b.right + gap && y < b.bottom + gap && x + width > b.left - gap && y + height > b.top - gap

// Keep the entire interactive area clear of the opening pointer and of
// the original markers. Prefer fewer rows to covering a ship control.
export function stackPlace(anchor, group, w, h, panels, manual, touch, avoid = []) {
  const row = touch ? 44 : 32
  const pad = 8
  const x = Math.round(anchor.x),
    y = Math.round(anchor.y)
  const preferred = Math.min(w - pad * 2, w < 780 ? 270 : 302)
  const bar = touch ? 72 : 60
  const max = Math.min(8, group.length, Math.floor((h - 2 * pad - bar) / row))
  if (max < 1 || preferred < 160) return
  const sides = [1, -1]
  const limit = manual ? 1 : Math.min(3, max)
  let pick,
    cost = Infinity
  for (const width of [preferred, 276, 246].filter((v) => v <= preferred)) {
    for (let n = max; n >= limit; n--) {
      const height = bar + n * row
      function test(a, b, priority) {
        const left = clamp(Math.round(a), pad, w - width - pad)
        const top = clamp(Math.round(b), pad, h - height - pad)
        const dx = x - clamp(x, left, left + width)
        const dy = y - clamp(y, top, top + height)
        const distance = Math.hypot(dx, dy)
        if (distance < 25) return
        const blocked = panels.filter((v) => hits(left, top, width, height, v, 5)).length
        if (blocked && !manual) return
        const covered = group.filter(
          (p) => p.x >= left - 15 && p.x <= left + width + 15 && p.y >= top - 15 && p.y <= top + height + 15,
        ).length
        const mask = avoid.some((v) => hits(left, top, width, height, v, 4))
        const penalty =
          blocked * 3000 +
          covered * 90 +
          (mask ? 180 : 0) +
          (max - n) * 22 +
          Math.max(0, Math.min(3, max) - n) * 320 +
          (preferred - width) * 0.7 +
          priority +
          distance
        if (penalty >= cost) return
        cost = penalty
        pick = { left, top, width, height, row }
      }
      for (const side of sides) {
        for (const gap of [46, 82, 138]) {
          const left = x + side * gap - (side < 0 ? width : 0)
          for (const f of [0.5, 0.2, 0.8, 0, 1]) test(left, y - height * f, Math.abs(f - 0.5) * 43)
        }
        for (const gap of [34, 58]) {
          const top = y + side * gap - (side < 0 ? height : 0)
          for (const f of [0.5, 0.15, 0.85]) test(x - width * f, top, 42)
        }
      }
    }
  }
  return pick
}

export function countPlace(anchor, w, h, panels, points, touch, offset) {
  const width = touch ? 66 : 51,
    height = touch ? 38 : 24
  const x = Math.round(anchor.x),
    y = Math.round(anchor.y)
  const bids = [
    ...(offset ? [offset] : []),
    [22, -height - 18],
    [-22 - width, -height - 18],
    [31, -height / 2],
    [-31 - width, -height / 2],
    [25, 19],
    [-25 - width, 19],
    [48, -height - 41],
    [-48 - width, -height - 41],
    [-width / 2, -height - 36],
    [-width / 2, 36],
    [90, -height / 2],
    [-90 - width, -height / 2],
    [56, 38],
    [-56 - width, 38],
    [90, -height - 32],
    [-90 - width, -height - 32],
    [-width / 2, 76],
    [-width / 2, -height - 100],
  ]
  for (const [dx, dy] of bids) {
    const left = Math.round(x + dx),
      top = Math.round(y + dy)
    if (left < 5 || top < 5 || left + width > w - 5 || top + height > h - 5) continue
    if (panels.some((r) => hits(left, top, width, height, r, 3))) continue
    if (
      points.some(
        (q) =>
          q.show &&
          q !== anchor &&
          q.x > left - 14 &&
          q.x < left + width + 14 &&
          q.y > top - 14 &&
          q.y < top + height + 14,
      )
    )
      continue
    return { left, top, width, height, offset: [dx, dy] }
  }
}
