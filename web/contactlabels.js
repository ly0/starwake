// Layout only text and its hairline. The contact button and lock point
// stay at the projection returned by the 3D camera or edge indicator.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))
const intersects = (a, b, g = 4) =>
  a.left < b.right + g && a.right > b.left - g && a.top < b.bottom + g && a.bottom > b.top - g
const at = (x, y, w, h) => ({ left: x, top: y, right: x + w, bottom: y + h })
export function placeContact(p, width, height, bounds, blocks, previous = -1) {
  const x = Math.round(p.x),
    y = Math.round(p.y)
  const locked = !!p.selected
  const sign = p.flip ? -1 : 1
  const r = p.clearance ?? (p.traced ? (locked ? 34 : 26) : locked ? 28 : 16)
  const side = (d) => (d > 0 ? r : -r - width)
  const above = locked || p.traced ? -r - height : -height - 17
  const middle = -width / 2
  const near = [
    [middle, r],
    [middle, -r - height],
    [side(sign), -height * 0.5],
    [side(-sign), -height * 0.5],
  ]
  const diagonal = [
    [side(sign), above],
    [side(-sign), above],
    [side(sign), 12],
    [side(-sign), 12],
  ]
  const positions = locked ? [...near, ...diagonal] : [...diagonal, ...near]
  const right = bounds.right - width,
    bottom = bounds.bottom - height
  if (right < bounds.left || bottom < bounds.top) return null
  let answer,
    best = Infinity
  function attempt(left, top, id) {
    left = clamp(Math.round(left), Math.ceil(bounds.left), Math.floor(right))
    top = clamp(Math.round(top), Math.ceil(bounds.top), Math.floor(bottom))
    const rect = at(left, top, width, height)
    if (blocks.some((b) => intersects(rect, b, 6))) return
    const dx = clamp(x, left, left + width) - x,
      dy = clamp(y, top, top + height) - y
    const d = Math.hypot(dx, dy)
    if (d < r - 2 || d > (locked ? 197 : 138)) return
    if (p.displays?.length) {
      // A leader can cross an instrument even when both ends are clear.
      const span = at(x + Math.min(0, dx), y + Math.min(0, dy), Math.abs(dx), Math.abs(dy))
      if (p.displays.some((b) => intersects(span, b, 2))) return
    }
    const penalty = (id < 8 ? id * 4 : 25) + d * 0.64 - (id === previous ? 11 : 0)
    if (penalty >= best) return
    answer = {
      rect,
      ox: left - x,
      oy: top - y,
      id,
      d,
      angle: Math.atan2(dy, dx),
      align: dx < 0 ? 'right' : dx > 0 ? 'left' : 'center',
    }
    best = penalty
  }
  positions.forEach(([dx, dy], i) => attempt(x + dx, y + dy, i))
  if (answer) return answer
  // For a bracket sitting under the edge of a window, slide the label
  // just outside that edge instead of moving the bracket off the object.
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]
    if (x < b.left - 154 || y < b.top - 154 || x > b.right + 154 || y > b.bottom + 154) continue
    const n = 8 + i * 4
    attempt(b.right + 8, y - height / 2, n)
    attempt(b.left - width - 8, y - height / 2, n + 1)
    attempt(x + middle, b.bottom + 8, n + 2)
    attempt(x + middle, b.top - height - 8, n + 3)
    if (p.clearance) {
      // A narrow strip between the objective card and the wreck may
      // fit the notice only alongside the blast, clear of its centre.
      const k = 8 + blocks.length * 4 + i * 4
      attempt(x + side(sign), b.top - height - 8, k)
      attempt(x + side(-sign), b.top - height - 8, k + 1)
      attempt(x + side(sign), b.bottom + 8, k + 2)
      attempt(x + side(-sign), b.bottom + 8, k + 3)
    }
  }
  return answer || null
}

const frames =
  'body>header,.location,#mission,#itinerary,#radio,#overview,.aux-overview,#locks,#underfire,.vitals,.vitals .stats,#safety-button,#equipment,.viewtools,.radar,#local-scope[data-open],#bearing,#drive-console,#incident,#rack-meter,#course-settings,#rendezvous,#gateWatch,#inclination,#toasts,#banner,#firing-zone,#range-console,#soundings,.watch-head,.wg-shelf,.wg-link,.wg-compare'

// Controls such as the inclinometer and the deep-space sights can be
// mounted after the scene. Sample them together at the HUD refresh rate.
export function panelBounds(withCard = true) {
  return [...document.querySelectorAll(withCard ? frames + ',.arrival-card' : frames)]
    .map((node) => node.getBoundingClientRect())
    .filter((b) => b.width > 3 && b.height > 3)
}
export function contactLabels() {
  let fixed = [],
    lastW,
    lastH,
    lastHelm,
    lastPlot,
    until = -1
  const display = (el, k, v) => {
    if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v)
  }
  function panels(now, w, h) {
    const helm = document.getElementById('drive-console')?.hidden
    const plot = document.getElementById('local-scope')?.hasAttribute('data-open')
    if (now >= until || now < until - 0.2 || lastW !== w || lastH !== h || helm !== lastHelm || plot !== lastPlot) {
      lastPlot = plot
      lastHelm = helm
      lastW = w
      lastH = h
      until = now + 0.13
      fixed = panelBounds()
    }
    return fixed
  }
  resolve.panels = panels
  return resolve
  function resolve(labels, now, w, h, tactical = null, spanLabel = null, marks = null) {
    if (!labels.length || document.body.classList.contains('cinema')) return
    panels(now, w, h)
    const bounds = { left: w >= 900 ? 65 : 8, top: w >= 900 ? 8 : 61, right: w - 9, bottom: h - 10 }
    const reserved = fixed.slice()
    if (spanLabel) reserved.push(spanLabel)
    if (marks) reserved.push(...marks)
    if (tactical) {
      // In the expanded top view most marks cluster around the port or
      // gate. Move the selected caption away from the compact symbols.
      for (const p of tactical) if (p.show) reserved.push(at(p.x - 10, p.y - 10, 20, 20))
    }
    const visible = labels
      .sort((a, b) => Number(b.selected) - Number(a.selected) || Number(!!b.traced) - Number(!!a.traced))
      .map((p) => {
        const { offsetWidth: width, offsetHeight: height } = p.node.querySelector('.tag')
        return { p, width, height }
      })
    for (const { p } of visible) {
      const d = p.traced ? (p.selected ? 27 : 20) : p.selected ? 20 : 10
      reserved.push(at(p.x - d, p.y - d, d * 2, d * 2))
    }
    for (const { p, width, height } of visible) {
      if (!width || !height) continue
      const el = p.node
      const result = placeContact(p, width, height, bounds, reserved, el.placement)
      const obscure = fixed.some((b) => intersects(at(p.x - 8, p.y - 8, 16, 16), b, 0))
      el.toggleAttribute('data-mask', obscure || !!p.covered)
      el.toggleAttribute('data-stow', !result)
      if (!result) continue
      el.placement = result.id
      reserved.push(result.rect)
      display(el, '--tag-x', result.ox + 'px')
      display(el, '--tag-y', result.oy + 'px')
      display(el, '--tag-side', result.align)
      const gap = p.traced ? (p.selected ? 28 : 20) : p.selected ? 22 : 10
      const line = result.d - gap - 4
      el.toggleAttribute('data-leader', line > 4)
      if (line > 4) {
        display(el, '--tag-from', gap + 'px')
        display(el, '--tag-span', Math.round(line) + 'px')
        display(el, '--tag-dir', result.angle.toFixed(3) + 'rad')
      }
    }
    return reserved
  }
}

// A sight can be hidden by the mission rail even when its projection is
// inside the canvas. Treat the actual opaque HUD as part of the edge.
export function maskedPoint(x, y, windows, gap = 8) {
  return windows.some(
    (b) => x > b.left - gap && x < b.right + gap && y > b.top - gap && y < b.bottom + gap,
  )
}

// Slide an arrow along its ray to the nearest free point. If several ships
// share a bearing, slide subsequent arrows into the adjacent lane, keeping
// their direction, original object and world-space coordinates untouched.
export function fieldBearing(point, axis, w, h, right, windows, occupied, gap = 26) {
  const sign = point.back ? -1 : 1
  const dx = (point.x - axis.x) * sign
  const dy = (point.y - axis.y) * sign
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null
  const direction = Math.atan2(dy, dx)
  const ux = Math.cos(direction),
    uy = Math.sin(direction)
  const left = w >= 900 ? 98 : 34
  const maxX = Math.max(left + 60, right - 31)
  const top = Math.max(35, h * 0.2)
  const bottom = h * 0.79
  const cx = clamp(axis.x, left + 24, maxX - 24)
  const cy = clamp(axis.y, top + 24, bottom - 24)
  const rx = (ux < 0 ? left - cx : maxX - cx) / (ux || 1e-12)
  const ry = (uy < 0 ? top - cy : bottom - cy) / (uy || 1e-12)
  const vertical = rx < ry
  const radius = Math.min(rx, ry)
  const edgeX = cx + ux * radius,
    edgeY = cy + uy * radius
  for (const shift of [0, 48, -48, 96, -96, 144, -144, 192, -192, 240, -240]) {
    const ax = edgeX + (vertical ? 0 : shift)
    const ay = edgeY + (vertical ? shift : 0)
    if (ax < left - 1 || ax > maxX + 1 || ay < top - 1 || ay > bottom + 1) continue
    // Each clipping step leaves one entire rectangle behind, even where
    // two windows overlap. Round only after solving the intersection.
    let x = ax,
      y = ay
    for (let i = 0; i <= windows.length; i++) {
      const b = windows.find(
        (b) => x > b.left - gap && x < b.right + gap && y > b.top - gap && y < b.bottom + gap,
      )
      if (!b) break
      const tx = ax === cx ? -1 : ((ax > cx ? b.left - (gap + 1) : b.right + (gap + 1)) - cx) / (ax - cx)
      const ty = ay === cy ? -1 : ((ay > cy ? b.top - (gap + 1) : b.bottom + (gap + 1)) - cy) / (ay - cy)
      const t = Math.max(tx, ty)
      x = cx + (ax - cx) * Math.max(0, t)
      y = cy + (ay - cy) * Math.max(0, t)
    }
    if (Math.hypot(x - cx, y - cy) < 44 || maskedPoint(x, y, windows, gap - 1)) continue
    if (occupied.some((p) => p !== point && Math.hypot(p.x - x, p.y - y) < 44)) continue
    return { x, y, direction }
  }
  return null
}
