// This layer consumes the same projected hull centres as the automatic
// fleet view. It never reconstructs a missing craft from a preview.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const angles = [1, -1, 2, -2]
const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

// Labels prefer the previous side of their own ship. If there is no room,
// keep an unobtrusive bracket instead of painting over another hull.
export function placeNumbers(ships, width, height) {
  const used = ships.map(({ x, y, r }) => ({ x: x - r, y: y - r, w: 2 * r, h: 2 * r }))
  const compact = width < 1050 || height < 660
  const priority = ships.slice().sort((a, b) => Number(b.me) - Number(a.me) || a.number - b.number)
  for (const p of priority) {
    const previous = p.side
    p.side = 0
    for (const text of compact && !p.me ? [false] : [true, false]) {
      const w = text ? p.space : 24
      const h = 18
      for (const side of previous ? [previous, ...angles] : angles) {
        const x = side === 1 ? p.x + p.r + 5 : side === -1 ? p.x - p.r - 5 - w : p.x - w / 2
        const y = side === 2 ? p.y + p.r + 5 : side === -2 ? p.y - p.r - 5 - h : p.y - h / 2
        const box = { x, y, w, h }
        if (x < 4 || y < 7 || x + w > width - 4 || y + h > height - 7 || used.some((b) => intersects(b, box)))
          continue
        p.side = side
        p.text = text
        p.box = box
        used.push({ x: x - 2, y: y - 2, w: w + 4, h: h + 4 })
        break
      }
      if (p.side) break
    }
  }
}
export function wingBrackets(canvas) {
  let root
  const marks = new Map()
  function clear() {
    root?.remove()
    root = undefined
    marks.clear()
  }
  function paint(s, group, points, cam, w, h) {
    if (!s.self.wing?.formation?.shape || s.hideWingNumbers) return clear()
    if (!root) {
      root = document.createElement('div')
      root.className = 'wing-brackets'
      root.setAttribute('aria-hidden', 'true')
      canvas.parentElement.appendChild(root)
    }
    const seats = s.self.wing.seats
    const visible = []
    const focal = (h * cam.projectionMatrix.elements[5]) / 2
    for (const [k, q] of group.entries()) {
      const x = points[k * 3],
        y = points[k * 3 + 1],
        z = points[k * 3 + 2]
      if (z <= -1 || z >= 1 || x < 0 || y < 0 || x > w || y > h) continue
      let mark = marks.get(q.id)
      if (!mark) {
        const number = seats.find((m) => m.pilot === q.id)?.number
        if (!number) continue
        const node = document.createElement('div')
        node.className = 'wb-slot' + (q.me ? ' own' : '') + (number === 1 ? ' leader' : '')
        const code = String(number).padStart(2, '0')
        const name = q.me
          ? '本舰'
          : Array.from(q.e.name || '')
              .slice(0, 6)
              .join('')
        const caption = document.createElement('span')
        caption.appendChild(document.createElement('b')).textContent = code
        caption.appendChild(document.createElement('i')).textContent = name
        node.append(document.createElement('em'), caption)
        root.appendChild(node)
        mark = { node, caption, number, me: q.me, space: 29 + 12 * Array.from(name).length }
        marks.set(q.id, mark)
      }
      const depth = cam.projectionMatrix.elements[14] / (z + cam.projectionMatrix.elements[10])
      mark.r = clamp(Math.round((q.length * 0.57 * focal) / depth + 4), 7, 35)
      mark.x = Math.round(x)
      mark.y = Math.round(y)
      visible.push(mark)
    }
    placeNumbers(visible, w, h)
    for (const item of marks.values()) {
      const { node, caption, x, y, r, side, text, box } = item
      node.hidden = !visible.includes(item)
      if (node.hidden) continue
      node.style.transform = `translate3d(${x}px,${y}px,0)`
      node.style.setProperty('--bracket', r + 'px')
      caption.hidden = !side
      if (!side) continue
      caption.lastChild.hidden = !text
      caption.style.transform = `translate(${Math.round(box.x - x)}px,${Math.round(box.y - y)}px)`
    }
  }
  return { clear, paint }
}
