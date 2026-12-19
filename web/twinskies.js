// Two independent orbital charts use exactly the same kilometres/pixel.
// Each camera looks perpendicular to its own station-to-gate chord. This
// preserves its 3-D length on screen even for a polar deep-space gate.
import {
  stars,
  starTints,
  numerals,
  pigments,
  gateSite,
  bodyCode,
  stationName,
  starKinds,
} from './galaxy.js'
import { separation, KM_AU } from './astrometry.js'
import {
  unit,
  cross,
  dot,
  delta,
  distance,
  scale,
  ephemeris,
  projectOrbit,
  waypoint,
} from './orbitalframe.js'
import { starGlint } from './chartfield.js'
import { plate, sky, reticle, line, label, disc, crosshair, light, fonts } from './skycontrol.js'
import { scenery } from './regions.js'
import { icon, escapeHTML as esc } from './icons.js'

const origin = [0, 0, 0]
export function chordView(path, hard, far) {
  const flight = unit(delta(far, hard))
  const onPlane = (a, n) => delta(a, scale(n, dot(a, n)))
  let pole = onPlane(path.plane, flight)
  if (distance(pole) < 1e-9)
    pole = onPlane(Math.abs(flight[0]) > 0.8 ? [0, 1, 0] : [1, 0, 0], flight)
  pole = unit(pole)
  const x = unit(onPlane(Math.abs(pole[0]) > 0.999 ? [0, 1, 0] : [1, 0, 0], pole))
  const y = cross(pole, x)
  return { project: (v) => [dot(x, v), dot(y, v), dot(pole, v)] }
}

export function twinSide(end) {
  const { id, gate, port } = end,
    star = stars[id]
  const paths = ephemeris(star),
    P = waypoint(star.ways[port]),
    Q = waypoint(star.ways[gate])
  const frame = chordView(paths, P, Q)
  const local = [P, Q].map((v) => frame.project(v))
  const orbits = paths.paths.slice(0, star.planets).map((path) => projectOrbit(frame, path))
  const planets = paths.bodies.slice(0, star.planets).map(frame.project)
  const others = star.gates
    .filter((i) => i !== gate)
    .map((i) => ({ way: i, pos: frame.project(waypoint(star.ways[i])) }))
  const [host, clearance] = planets.reduce(
    ([i, d], _, j) => {
      const km = distance(delta(paths.bodies[j], Q))
      return km < d ? [j, km] : [i, d]
    },
    [-1, Infinity],
  )
  return {
    id,
    star,
    gate,
    port,
    local,
    orbits,
    planets,
    others,
    host,
    clearance,
    center: frame.project(origin),
  }
}

function bounds(side, w, h, all) {
  const { local, center, orbits, others } = side
  const points = [...local]
  if (all) {
    points.push(center, ...others.map((p) => p.pos))
    for (const { ax, ay, bx, by } of orbits) {
      const x = Math.hypot(ax, bx),
        y = Math.hypot(ay, by)
      points.push([-x, -y], [x, y])
    }
  } else {
    points.push(center)
  }
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1])
  const l = Math.min(...xs),
    t = Math.min(...ys),
    r = Math.max(...xs),
    d = Math.max(...ys)
  const paddingX = Math.min(w * 0.17, 52),
    paddingY = Math.min(h * 0.24, 52)
  const k = Math.min(
    (w - 2 * paddingX) / Math.max(1, r - l),
    (h - 2 * paddingY) / Math.max(1, d - t),
  )
  return { x: (l + r) / 2, y: (t + d) / 2, k }
}
export function pairScale(sides, w, h, all) {
  const frames = sides.map((side) => bounds(side, w, h, all))
  const k = Math.min(...frames.map((b) => b.k))
  return frames.map(({ x, y }) => ({
    k,
    center: [x, y],
    point: (p) => [w * 0.5 + (p[0] - x) * k, h * 0.5 + (p[1] - y) * k],
  }))
}

const ice = '#80ecff',
  amber = '#ffd28b'
function disk(c, x, y, r, tint, sun) {
  c.save()
  c.translate(x, y)
  c.rotate(Math.atan2(sun[1] - y, sun[0] - x))
  const g = c.createRadialGradient(r * 0.73, -r * 0.31, 0.04, r * 0.51, -r * 0.2, r * 1.58)
  g.addColorStop(0, '#f3f8ff')
  g.addColorStop(0.2, tint)
  g.addColorStop(0.7, '#111f38')
  g.addColorStop(1, '#060a13')
  disc(c, 0, 0, r, g)
  disc(c, 0, 0, r, tint + 'ae', 0.65)
  c.restore()
}
function trace(c, x, y, k, p, lit) {
  const { ax, ay, bx, by } = p
  c.save()
  c.beginPath()
  c.transform(ax * k, ay * k, bx * k, by * k, x, y)
  c.arc(0, 0, 1, 0, 2 * Math.PI)
  c.restore()
  c.lineWidth = lit ? 1.2 : 0.76
  c.strokeStyle = lit ? '#76c3f18c' : '#88bef05c'
  c.stroke()
}
function wayLabel(c, boxes, p, q, text, col, w, h) {
  const small = w < 250 || h < 175
  const font = small ? 10 : 12
  c.font = '500 ' + font + 'px ' + fonts
  const n = c.measureText(text).width
  const [x, y] = p,
    dx = x > q[0] ? 1 : -1,
    dy = y > q[1] ? 1 : -1
  const reach = small ? 14 : 22
  for (const v of [dy, -dy, 0])
    for (const u of [dx, -dx, 0]) {
      const a = x + u * (reach + n * 0.5 + 2),
        b = y + v * (reach + 6)
      const r = n * 0.5 + 3
      if (
        a - r < 2 ||
        a + r > w - 2 ||
        b < 10 ||
        b > h - 10 ||
        boxes.some(([l, t, d, z]) => a + r > l && b + 9 > t && a - r < d && b - 9 < z)
      )
        continue
      boxes.push([a - r, b - 9, a + r, b + 9])
      line(c, x, y, a - u * r, b, col + '90', 0.9)
      label(c, text, a, b, col, font, 550, 'center')
      return
    }
}
function segment(c, start, end, back) {
  const [x, y] = start,
    [a, b] = end
  const d = Math.hypot(a - x, b - y)
  const g = c.createLinearGradient(x, y, a, b)
  g.addColorStop(0, back ? ice : amber)
  g.addColorStop(1, back ? amber : ice)
  line(c, x, y, a, b, '#040811a8', 5)
  line(c, x, y, a, b, g, 1.8)
  if (d < 30) return
  c.save()
  c.translate(x, y)
  c.rotate(Math.atan2(b - y, a - x))
  for (const s of d > 186 ? [0.25, 0.5, 0.75] : [0.5]) {
    const u = d * s
    line(c, u - 3, -3.5, u + 1, 0, '#edffff', 1.5)
    line(c, u - 3, 3.5, u + 1, 0, '#edffff', 1.5)
  }
  c.restore()
}
export function gateCaption(star, gate, compact) {
  const site = gateSite(star, gate)
  return compact ? '门 ' + site.split(' ')[0] : '星门 · ' + site
}
function field(canvas, side, back, map, bg, shared) {
  const c = canvas.getContext('2d')
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  const pixel = Math.min(2.5, window.devicePixelRatio || 1)
  const compact = w < 260 || h < 165
  canvas.width = Math.round(w * pixel)
  canvas.height = Math.round(h * pixel)
  c.scale(canvas.width / w, canvas.height / h)
  c.save()
  if (shared && back) c.translate(-w, 0)
  sky(c, shared ? 2 * w : w, h, bg, 0.19)
  c.restore()
  const { point, k } = map
  const { star, gate, port, local, orbits, planets, others } = side
  const [s, g] = local.map(point),
    sun = point(side.center)
  const col = starTints[star.star],
    radius = compact ? 3 : 5
  const own = star.ways[port][2] - 1,
    anchor = star.ways[gate][2] - 1
  const reserve = ([x, y], r = 12) => [x - r, y - r, x + r, y + r]
  const boxes = [reserve(s), reserve(g), reserve(sun), [0, h - 26, w * 0.44, h]]
  light(c, ...sun, Math.min(w, h) * 0.53, col, 0.12)
  for (const [j, orbit] of orbits.entries()) trace(c, ...sun, k, orbit, j === anchor || j === own)
  const ranks = planets.map((_, i) => i).sort((a, b) => planets[a][2] - planets[b][2])
  for (const i of ranks) {
    const p = point(planets[i])
    if (p[0] < -8 || p[0] > w + 8 || p[1] < -8 || p[1] > h + 8) continue
    const lit = i === anchor || i === own
    const body = star.ways[i + 5]
    const r = radius * (lit ? 1.28 : body[4] === 1 ? 1 : 0.65)
    disk(c, ...p, r, pigments[body[4]], sun)
    if (!lit) boxes.push(reserve(p, r + 2))
  }
  for (const { pos } of others) {
    const [x, y] = point(pos)
    if (Math.min(Math.hypot(x - s[0], y - s[1]), Math.hypot(x - g[0], y - g[1])) < 16) continue
    disc(c, x, y, 3.1, '#aad1e481', 1.2)
    line(c, x - 5, y, x + 5, y, '#abd9f081')
  }
  starGlint(c, ...sun, compact ? 53 : 108, col, true)
  disc(c, ...sun, radius * (star.star === 5 ? 1.5 : 1), star.star === 5 ? '#00040a' : '#fff8e7')
  if (star.star === 5) disc(c, ...sun, radius * 1.65, col, 1.8)
  segment(c, back ? g : s, back ? s : g, back)
  const berth = bodyCode(star.ways[port])
  const portName = compact ? '站 ' + berth : '空间站 · ' + berth
  const gateName = gateCaption(star, gate, compact)
  wayLabel(c, boxes, g, s, gateName, ice, w, h)
  wayLabel(c, boxes, s, g, portName, amber, w, h)
  if (!compact) {
    for (const [i, pos] of planets.entries()) {
      const [x, y] = point(pos)
      if (i === anchor || i === own || x < 8 || x > w - 8 || y < 8 || y > h - 15) continue
      if (boxes.some(([l, t, r, d]) => x + 20 > l && x + 6 < r && y + 7 > t && y - 7 < d)) continue
      label(c, numerals[i + 1], x + 7, y, '#adbdcf', 10)
      boxes.push([x + 6, y - 7, x + 25, y + 7])
    }
  }
  const r = compact ? 5 : 8
  light(c, ...g, 23, ice, 0.3)
  reticle(c, ...g, r, ice)
  disc(c, ...g, r - 3, '#06111f', 1)
  disc(c, ...g, r - 3.2, ice, 1)
  c.save()
  c.translate(...s)
  c.rotate(Math.PI * 0.25)
  c.fillStyle = '#0a101bde'
  c.fillRect(-r * 0.81, -r * 0.81, r * 1.62, r * 1.62)
  c.restore()
  crosshair(c, ...s, r + 1.25, '#1e2532')
  crosshair(c, ...s, r, amber)
  disc(c, ...s, 1.7, amber)
  const extent = (w * 0.22) / (k * KM_AU)
  const step = 10 ** Math.floor(Math.log10(extent))
  const au = (extent / step >= 5 ? 5 : extent / step >= 2 ? 2 : 1) * step
  const px = au * k * KM_AU
  const y = h - 12
  line(c, 12, y, 12 + px, y, '#afcbdc')
  for (const x of [12, 12 + px]) line(c, x, y, x, y - 5, '#afcbdc')
  label(c, Number(au.toPrecision(4)) + ' AU', 18 + px, y - 2, '#cfdeeb', compact ? 10 : 11)
}

function card(side, i) {
  const { star, host, clearance, id, port, gate } = side
  const caption = `${stationName(id, port)} · ${gateSite(star, gate)}星门`
  const near = `${numerals[host + 1]} · ${separation(clearance / KM_AU)}`
  const system = `${starKinds[star.star]}　${star.planets} 行星　${star.gates.length} 门`
  return `<button type="button" class="twin-card" data-detail="${i}" title="${esc(caption)} · 点击展开轨道图" aria-label="${esc(caption)} · 最近行星 ${near} · 打开轨道">
  <span class="twin-name"><b>${star.name}</b><span>${system}</span>${icon('right', 14)}</span>
  <span class="twin-trace"><canvas aria-hidden="true"></canvas></span>
  <span class="twin-nearest" title="按星表三维坐标量取星门与最近行星中心的直距"><span>门距最近行星</span><b>${near}</b></span>
 </button>`
}
export function mountTwins(sky, q, showAll, ops) {
  const root = document.createElement('section')
  root.className = 'twin-view'
  root.setAttribute('aria-label', '两端站门航程同尺对照')
  const sides = q.ends.map(twinSide)
  root.innerHTML = `<div class="twin-tools">
   <span title="各自正对站门航段，按三维实距共用同一比例尺。天体与设施图标放大显示。">${icon('ruler', 14)}航段同尺</span>
   <i>◇ 空间站</i><i>◎ 星门</i>
   <div></div>
   <button data-fit="local">站门</button><button data-fit="all">全轨道</button>
   <button data-fit="hide">${icon('left', 13)}航道</button>
 </div><div class="twin-charts">${sides.map(card).join('')}</div>`
  sky.append(root)
  const charts = Array.from(root.querySelectorAll('canvas'))

  let all = !!showAll
  const close = () => {
    observer.disconnect()
    root.remove()
  }
  const observer = new ResizeObserver(paint)
  const skybox = sides.map((s) => plate(scenery[s.star.region].sky, paint))
  function paint() {
    if (!root.isConnected) return close()
    const w = charts[0].clientWidth,
      h = charts[0].clientHeight
    if (w < 1 || h < 1) return
    const frame = pairScale(sides, w, h, all)
    charts.forEach((canvas, i) =>
      field(canvas, sides[i], !!i, frame[i], skybox[i], skybox[0] === skybox[1]),
    )
    for (const b of root.querySelectorAll('[data-fit]:not([data-fit=hide])'))
      b.setAttribute('aria-pressed', String((b.dataset.fit === 'all') === all))
  }
  root.addEventListener('click', (e) => {
    const button = e.target.closest('button')
    if (!button) return
    if (button.dataset.detail != null) return ops.chart(+button.dataset.detail)
    if (button.dataset.fit === 'hide') return ops.hide()
    all = button.dataset.fit === 'all'
    ops.scale(all)
    paint()
  })
  observer.observe(charts[0])
  paint()
  return close
}
