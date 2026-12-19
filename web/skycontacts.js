// Nearby pixels need not represent nearby sites. Keep a real waypoint
// as the visible pin, with a count for the other projected contacts.
// Greedy around the best pin, not transitive: a row of overlapping
// small marks must not collapse a whole system into one contact.
import {
  inDeep,
  wayAt,
  bodyCode,
  stationName,
  surfaces,
  gateSite,
  offices,
  orbitalCode,
  gateName,
} from './galaxy.js'
import { leg, separation, KM_AU } from './astrometry.js'
import { waypoint, delta, distance } from './orbitalframe.js'

export function separateContacts(points, rank) {
  const pins = []
  for (const p of [...points].sort((a, b) => rank(b) - rank(a) || a.i - b.i)) {
    let best = null,
      gap = Infinity
    for (const pin of pins) {
      const head = pin.head
      const d = Math.hypot(head.x - p.x, head.y - p.y)
      if (d >= gap || d > Math.max(17, Math.min(33, head.rad + p.rad + 9))) continue
      best = pin
      gap = d
    }
    if (best) best.members.push(p)
    else pins.push({ head: p, members: [p] })
  }
  return pins
}
export function spread(members) {
  let km = 0,
    view = 0,
    from = -1,
    to = -1
  for (const [i, p] of members.entries())
    for (let j = i + 1; j < members.length; j++) {
      const q = members[j],
        d = distance(delta(waypoint(p.w), waypoint(q.w)))
      if (d <= km) continue
      km = d
      from = p.i
      to = q.i
      view = Math.hypot(p.x - q.x, p.y - q.y)
    }
  return { km, view, from, to }
}
function identity(star, p) {
  if (inDeep(p.i)) return '私人航标 · ' + p.label
  if (p.gate) return '星门 · ' + p.gate.name + '　' + gateSite(star, p.i)
  if (p.i === 0) return stationName(star.id)
  if (p.i < 5) return p.label
  return (
    bodyCode(p.w) +
    ' · ' +
    (p.w[5] ? offices[p.w[5]].name : surfaces[p.w[4]] + (p.moon ? '卫星' : '行星'))
  )
}

export function contactMenu(element, s, { choose, onSpan }) {
  const tray = element.querySelector('.contact-tags')
  const card = element.querySelector('.contact-choice')
  const codes = new Map()
  let active = null,
    ref = -1,
    groups = []
  const close = () => {
    active = null
    card.hidden = true
  }
  const show = (i) => {
    const group = groups.find((g) => g.head.i === i)
    if (!group || group.members.length < 2) return false
    if (i === active) {
      close()
      return true
    }
    active = i
    element.querySelector('.sky-tip').hidden = true
    const { km, from, to } = spread(group.members)
    const { x, y } = group.head
    const origin = ref < 0 ? 0 : ref
    const label = wayAt(s, origin)[5]
      ? stationName(s.id, origin)
      : s.gates.includes(origin)
        ? gateName(s, origin)
        : orbitalCode(s, origin)
    const order = group.members
      .map((p) => ({ p, au: leg(s.id, origin, p.i).au }))
      .sort((a, b) => a.au - b.au)
    const rows = order
      .map(
        ({
          p,
          au,
        }) => `<button type="button" class="contact-row" data-contact="${p.i}" title="${identity(s, p)}">
      <i>${p.gate ? '◇' : p.w[5] ? '▣' : p.i < 5 ? '✧' : p.moon ? '◌' : '●'}</i><span>${identity(s, p)}</span><b>${au ? separation(au) : '起点'}</b></button>`,
      )
      .join('')
    card.innerHTML = `<div class="contact-title"><b>投影重叠 · ${order.length} 处</b><button type="button" aria-label="关闭重叠航点" data-hide>×</button></div>
      <button type="button" class="contact-span" data-span="${from}-${to}" title="以三维直距最远的两点为起终点，转为侧视">
      <span>最远相隔 <b>${separation(km / KM_AU)}</b></span><em>侧视测距 ›</em></button>
      <small>距${label || '测距起点'}</small><div class="contact-list">${rows}</div>`
    card.hidden = false
    const w = element.clientWidth,
      h = element.clientHeight
    const a = card.offsetWidth,
      b = card.offsetHeight
    card.style.left = Math.max(8, Math.min(w - a - 8, x + a + 31 < w ? x + 28 : x - a - 28)) + 'px'
    card.style.top = Math.max(8, Math.min(h - b - 8, y - b * 0.5)) + 'px'
    card.querySelector('.contact-span').focus({ preventScroll: true })
    return true
  }
  tray.addEventListener('click', (e) => {
    const button = e.target.closest('button')
    if (button) show(Number(button.dataset.more))
  })
  card.addEventListener('click', (e) => {
    const button = e.target.closest('button')
    if (!button) return
    close()
    if (button.hasAttribute('data-span')) {
      const [i, j] = button.dataset.span.split('-').map(Number)
      onSpan(i, j)
    } else if (button.hasAttribute('data-contact')) choose(Number(button.dataset.contact))
    else element.querySelector('canvas').focus({ preventScroll: true })
  })
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
      element.querySelector('canvas').focus({ preventScroll: true })
    }
  })
  element.addEventListener('pointerdown', (e) => {
    if (active !== null && !e.target.closest('.contact-choice,.contact-tags')) close()
  })
  function update(pins, origin, obstacles, w, h) {
    groups = pins
    ref = origin
    const seen = new Set()
    for (const { head, members } of groups) {
      if (members.length < 2) continue
      const { x, y, i } = head
      const extra = members.length - 1
      if (x < 0 || x > w || y < 0 || y > h) continue
      let spot = null
      const dx = extra < 10 ? 12 : 15,
        dy = 8
      const clear = Math.max(10, head.rad)
      for (const [u, v] of [
        [1, -1],
        [1, 1],
        [-1, 1],
        [-1, -1],
        [0, -1.7],
        [0, 1.7],
        [1.5, 0],
        [-1.5, 0],
      ]) {
        const a = x + (clear + dx - 2) * u,
          b = y + (clear + dy - 3) * v
        const l = a - dx,
          r = a + dx,
          t = b - dy,
          d = b + dy
        if (l < 3 || r > w - 3 || t < 3 || d > h - 3) continue
        if (obstacles.some((q) => l < q[2] && r > q[0] && t < q[3] && d > q[1])) continue
        spot = { l, t, r, d }
        break
      }
      if (!spot) continue
      const { l, t, r, d } = spot
      obstacles.push([l - 3, t - 3, r + 3, d + 3])
      let badge = codes.get(i)
      if (!badge) {
        badge = document.createElement('button')
        badge.type = 'button'
        badge.dataset.more = i
        tray.appendChild(badge)
        codes.set(i, badge)
      }
      const text = '+' + extra
      if (badge.textContent !== text) badge.textContent = text
      badge.style.width = dx * 2 + 'px'
      badge.style.transform = 'translate(' + Math.round(l) + 'px,' + Math.round(t) + 'px)'
      const keys = members.map((p) => p.i).join(' ')
      if (badge.dataset.ways !== keys) {
        badge.dataset.ways = keys
        badge.title = '展开重叠航点 · ' + members.length + ' 处'
        badge.setAttribute('aria-label', identity(s, head) + '等 ' + members.length + ' 处投影重叠')
      }
      seen.add(i)
    }
    for (const [i, button] of codes)
      if (!seen.has(i)) {
        codes.delete(i)
        button.remove()
      }
    if (active !== null && !groups.some((g) => g.head.i === active && g.members.length >= 2))
      close()
  }
  const count = (i) => groups.find((g) => g.head.i === i)?.members.length || 1
  return { show, count, update, close }
}
