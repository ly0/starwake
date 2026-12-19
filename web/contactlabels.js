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
  const r = locked ? 28 : 16
  const side = (d) => (d > 0 ? r : -r - width)
  const above = locked ? -r - height : -height - 17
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
  }
  return answer || null
}

const frames =
  'body>header,.location,#mission,#itinerary,#radio,#overview,.aux-overview,#locks,#underfire,.vitals,.vitals .stats,#safety-button,#equipment,.viewtools,.radar,#bearing,#drive-console,#incident,#rendezvous,#gateWatch,#inclination,#toasts,#banner,#firing-zone,#range-console,#soundings,.watch-head,.wg-shelf,.wg-link,.wg-compare'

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
    until = -1
  const display = (el, k, v) => {
    if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v)
  }
  return function resolve(labels, now, w, h, tactical = null, spanLabel = null, marks = null) {
    if (!labels.length || document.body.classList.contains('cinema')) return
    const helm = document.getElementById('drive-console')?.hidden
    if (now >= until || lastW !== w || lastH !== h || helm !== lastHelm) {
      lastHelm = helm
      lastW = w
      lastH = h
      until = now + 0.13
      fixed = panelBounds()
    }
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
      .sort((a, b) => Number(b.selected) - Number(a.selected))
      .map((p) => {
        const { offsetWidth: width, offsetHeight: height } = p.node.querySelector('.tag')
        return { p, width, height }
      })
    for (const { p } of visible) {
      const d = p.selected ? 20 : 10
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
      const gap = p.selected ? 22 : 10
      const line = result.d - gap - 4
      el.toggleAttribute('data-leader', line > 4)
      if (line > 4) {
        display(el, '--tag-from', gap + 'px')
        display(el, '--tag-span', Math.round(line) + 'px')
        display(el, '--tag-dir', result.angle.toFixed(3) + 'rad')
      }
    }
  }
}
