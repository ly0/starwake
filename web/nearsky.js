// Compact, orthographic sky chart. A line always means a real gate pair.
// Never draw an apparent link to a nearby star simply because it is close.
import { orbitOf, separation } from './astrometry.js'
import { neighborhood, nearestTrip } from './neighborhood.js'
import { plateColor, stars, starTints } from './galaxy.js'
import { helmCard } from './cornercard.js'
import { icon, escapeHTML as esc } from './icons.js'

const cyan = '#8bf8ff',
  amber = '#ffcf81'
function disc(c, { x, y }, r, color, ring = false) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  if (ring) {
    c.strokeStyle = color
    c.stroke()
  } else {
    c.fillStyle = color
    c.fill()
  }
}
function line(c, a, b, color) {
  c.beginPath()
  c.moveTo(a.x, a.y)
  c.lineTo(b.x, b.y)
  c.strokeStyle = color
  c.stroke()
}
function glow(c, p, r, color, alpha) {
  const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
  g.addColorStop(0, color + alpha)
  g.addColorStop(1, color + '00')
  disc(c, p, r, g)
}

function render(canvas, sky, here, near) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  canvas.width = w * 2
  canvas.height = h * 2
  const c = canvas.getContext('2d')
  c.scale(2, 2)
  const wide = sky.scope === 'region'
  const { a, b, ly } = sky.extent
  const points = Array.from(sky.points.values())
  const ymin = Math.min(...points.map((p) => p.y)),
    ymax = Math.max(...points.map((p) => p.y))
  const k = Math.min((w - 44) / ly, (h - 66) / (ymax - ymin))
  const x0 = (w - ly * k) / 2,
    y0 = (h + 24 - (ymin + ymax) * k) / 2
  const at = points.map((p) => ({ id: p.id, x: x0 + p.x * k, y: y0 + p.y * k, z: p.z }))
  const lookup = new Map(at.map((p) => [p.id, p]))
  const f = lookup.get(here)
  const end = lookup.get(b)
  const start = lookup.get(a)
  const local = (id) => stars[id].group === stars[here].group

  // Each interval is constant in light years, including at the boundary.
  const step = Math.pow(10, Math.floor(Math.log10(ly / 4)))
  const delta = step * (step * k > 31 ? 1 : step * k > 13 ? 2 : 5) * k
  for (let x = x0 % delta; x < w; x += delta) line(c, { x, y: 20 }, { x, y: h }, '#a1d3ff13')
  for (let y = y0 % delta; y < h; y += delta)
    if (y > 20) line(c, { x: 0, y }, { x: w, y }, '#a1d3ff13')
  glow(c, f, wide ? 52 : 72, '#197ca9', '58')
  c.font = '500 11px system-ui'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const txt = '跨度 ' + ly.toFixed(2) + ' 光年'
  const half = c.measureText(txt).width / 2 + 7
  c.fillStyle = '#d6ebfd'
  c.fillText(txt, w / 2, 13)
  for (const p of [start, end]) {
    const u = p === start ? 1 : -1
    line(c, { x: p.x, y: 13 }, { x: w / 2 - half * u, y: 13 }, '#95bed498')
    line(c, { x: p.x, y: 9 }, { x: p.x, y: 17 }, '#c1d9ea')
    c.setLineDash([2, 3])
    line(c, { x: p.x, y: 19 }, { x: p.x, y: p.y - 6 }, '#dcedfd60')
    c.setLineDash([])
    line(c, { x: p.x - u * 5, y: p.y }, { x: p.x - u * 14, y: p.y }, '#dcedfd70')
  }
  c.lineWidth = wide ? 0.84 : 1.25
  for (const [i, j, t] of sky.internal) {
    const close = i === here || j === here
    const inGroup = local(i) && local(j)
    line(c, lookup.get(i), lookup.get(j), close ? cyan : plateColor[t] + (inGroup ? 'b9' : '6c'))
  }
  for (const p of at) {
    const color = starTints[stars[p.id].star]
    const active = local(p.id)
    if (!wide || active) glow(c, p, wide ? 7 : 12, color, '7a')
    disc(c, p, wide ? (active ? 2.15 : 1.37) : 3.1, active ? color : color + 'c0')
    if (active) disc(c, p, wide ? 1.2 : 1.65, '#fff')
  }
  c.lineWidth = 1.25
  const n = lookup.get(near.id)
  const overlap = Math.hypot(n.x - f.x, n.y - f.y) < 10
  disc(c, n, overlap ? 11 : 6.25, amber, true)
  disc(c, f, 7.6, cyan, true)
  disc(c, f, 3.25, '#e2fffe')
  for (const u of [-1, 1]) {
    line(c, { x: f.x + u * 10, y: f.y }, { x: f.x + u * 13, y: f.y }, cyan)
    line(c, { x: f.x, y: f.y + u * 10 }, { x: f.x, y: f.y + u * 13 }, cyan)
  }

  // Avoid painting over labels on compact, edge-on views. Give priority
  // to the pilot, the nearest neighbor and the two baseline endpoints.
  const boxes = []
  const list = [here, near.id, a, b, ...(wide ? [] : sky.members)]
  for (const id of new Set(list)) {
    const p = lookup.get(id)
    const text = stars[id].name
    const important = id === here || id === near.id
    const key = id === a || id === b
    const color = id === here ? cyan : id === near.id ? amber : key ? '#d9eaff' : '#aec0d5'
    c.font = (important ? '600 12px' : '500 11px') + ' system-ui'
    const r = c.measureText(text).width / 2 + 4
    const dir = p.x < w / 2 ? 1 : -1
    const up = p.y > h / 2 ? -1 : 1
    const move = important ? 17 : 13
    const options = [
      [0, move * up],
      [0, -move * up],
      [dir * (r + 10), 0],
      [-dir * (r + 10), 0],
    ]
    for (const off of [17, 31, 47])
      for (const du of [up, -up]) {
        for (const dv of [dir, -dir]) options.push([dv * (r + 6), du * off])
      }
    let best,
      cost = Infinity
    for (const [dx, dy] of options) {
      const x = Math.min(w - r - 2, Math.max(r + 2, p.x + dx)),
        y = p.y + dy
      if (
        y < 32 ||
        y > h - 10 ||
        boxes.some((o) => Math.abs(o.x - x) < r + o.r && Math.abs(o.y - y) < 17)
      )
        continue
      if (Math.abs(x - p.x) < r + 6 && Math.abs(y - p.y) < 13) continue
      let penalty = 0
      for (const q of at)
        if (Math.abs(q.x - x) < r + 3 && Math.abs(q.y - y) < 11)
          penalty += q.id === here || q.id === near.id ? 1000 : 50
      penalty += Math.hypot(p.x - x, p.y - y)
      if (penalty < cost) {
        best = { x, y, r }
        cost = penalty
      }
    }
    if (!best || (!important && cost > (key ? 64 : 43))) continue
    const { x, y } = best
    boxes.push(best)
    if (
      Math.abs(y - p.y) > 22 ||
      Math.abs(x - p.x) > r + 15 ||
      (Math.abs(x - p.x) > 11 && Math.abs(y - p.y) > 12)
    ) {
      const t = 10 / Math.hypot(x - p.x, y - p.y)
      line(c, { x: p.x + (x - p.x) * t, y: p.y + (y - p.y) * t }, { x, y }, color + '72')
    }
    c.fillStyle = '#061121df'
    c.fillRect(x - r, y - 8, r * 2, 16)
    c.fillStyle = color
    c.fillText(text, x, y)
  }
}
export function nearSky(s) {
  const buttons = document.querySelectorAll('.where [data-chart-at]:not([data-chart-at=site])')
  let id = null,
    site = null
  function show(box, b) {
    const scope = b.dataset.chartAt
    const sky = neighborhood(id, scope)
    if (!sky || id !== s.scene?.sector.id) return false
    const wide = scope === 'region'
    const near = nearestTrip(sky, id, site)
    const name = esc(sky.subject.name)
    const { a, b: last, ly } = sky.extent
    const summary =
      (wide ? sky.subject.groups.length + ' 星座　' : '') + sky.members.length + ' 星系'
    const caption = stars[a].name + ' ↔ ' + stars[last].name
    const state = near.direct ? '星门直达' : '需中转 · 最少 ' + near.path.length + ' 跳'
    Object.assign(box.dataset, { system: id, scope, nearest: near.id, extent: ly })
    box.innerHTML = `<header>${icon(wide ? 'map' : 'orbit', 17)} <b>${name}</b><span>${summary}</span><i>对外星门 ${sky.outbound.length}</i></header>
   <canvas aria-label="正交投影，${caption}，跨度 ${ly.toFixed(2)} 光年，${sky.internal.length} 对内部星门"></canvas>
   <div><span>${wide ? '域内' : '座内'}最近</span><strong>${esc(stars[near.id].name)}</strong><b>直距 ${near.ly.toFixed(2)} 光年</b><em>${state}</em></div>
   <div class="territory-route"><span>最少跳数航线</span> <span>星际 ${near.distance.toFixed(2)} 光年</span><span>系内 ${separation(near.au)}</span></div>
   <footer><span>最远两星　${esc(caption)}</span><span>打开星图 ${icon('right', 12)}</span></footer>`
    render(box.querySelector('canvas'), sky, id, near)
  }
  const card = helmCard(s, 'territory-preview', buttons, show, 384)
  return {
    update(star) {
      if (id !== star || site !== orbitOf(s)) {
        site = orbitOf(s)
        card.hide()
        id = star
      } else card.active()
    },
  }
}
