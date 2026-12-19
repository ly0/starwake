import {
  stars,
  starTints,
  groups,
  gateDest,
  stationName,
  wayAt,
  orbitalCode,
  KM_LY,
  KM_UNIT,
} from './galaxy.js'
import { plate, sky, line, disc, label, light, fonts, gold, frost } from './skycontrol.js'
import { scenery } from './regions.js'
import { scale, delta } from './orbitalframe.js'
import { KM_AU, separation } from './astrometry.js'
import { center } from './wayledger.js'
import { runPlane } from './runmap.js'
import { mountTravelPlate } from './travelplate.js'
const blue = '#65bbff'
export function beaconText(e) {
  const { star, way } = e
  const gate = stars[gateDest(star, way)]
  const label = gate
    ? gate.name.replace(/星系$/, '') + '门'
    : wayAt(star, way)[5]
      ? stationName(star.id, way).split(' · ').at(-1)
      : orbitalCode(star, way)
  return e.old ? label + '·原址' : label
}
export const lengthText = (km, stellar = false) =>
  stellar ? (km / KM_LY).toFixed(4) + ' 光年' : km ? separation(km / KM_AU) : '0 km'
function ruler(c, w, h, { stellar, k }, side) {
  const unit = stellar ? KM_LY : k * KM_AU > 15000 ? 1 : KM_AU
  const name = stellar ? ' 光年' : unit === 1 ? ' km' : ' AU'
  const value = Math.min(120, w * 0.26) / (k * unit)
  const factor = 10 ** Math.floor(Math.log10(value))
  const size = [5, 2.5, 2, 1].find((t) => t * factor <= value) * factor
  const length = size * unit * k
  const x = 15,
    y = h - 18
  line(c, x, y, x + length, y, '#89b5cf')
  for (let i = 0; i <= 4; i++)
    line(c, x + (length * i) / 4, y - (i % 4 ? 3 : 6), x + (length * i) / 4, y + 1, '#bcd6e2')
  label(c, +size.toPrecision(5) + name, x + length + 7, y - 2, '#b4cede', 11)
  label(
    c,
    (stellar ? '主星间' : '航标间') + (side ? ' · 侧向' : ' · 正交投影'),
    w - 13,
    y - 2,
    '#9ebcd0',
    11,
    450,
    'right',
  )
  return length
}
function decorate(c, w, h, chart, trip) {
  const first = trip.start.star
  const { stellar, k, project } = chart
  const visible = (p) => p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h - 30
  if (stellar) {
    const skip = new Set(trip.systems)
    const field = new Set(trip.systems.map((id) => stars[id].group))
    const drawn = new Set()
    for (const group of field)
      for (const id of groups[group].members) {
        if (skip.has(id)) continue
        const p = project(scale(delta(center(stars[id]), center(first)), KM_UNIT))
        if (!visible(p)) continue
        const color = starTints[stars[id].star]
        if (!drawn.has(id)) {
          disc(c, p.x, p.y, 1.22, color + 'b6')
          light(c, p.x, p.y, 7, color, 0.36)
          drawn.add(id)
        }
      }
  } else {
    for (const [i, body] of first.bodies.entries()) {
      const p = project(delta(body, trip.start.position)),
        radius = Math.max(i < first.planets ? 2.1 : 1.3, body[3] * k)
      if (!visible(p) || radius > Math.max(w, h) * 0.43) continue
      const color = i < first.planets ? '#8dc9ff' : '#cfb7a0'
      light(c, p.x, p.y, Math.min(60, radius * 4), color, 0.43)
      disc(c, p.x, p.y, radius, color + '91')
    }
    const sun = project(scale(trip.start.position, -1))
    if (visible(sun)) {
      light(c, sun.x, sun.y, 34, starTints[first.star], 0.85)
      disc(c, sun.x, sun.y, 4, '#fff5e7')
    }
  }
}
function arrow(c, p, q, lit) {
  const dx = q.x - p.x,
    dy = q.y - p.y,
    r = Math.hypot(dx, dy)
  if (r < 4) return
  const color = lit ? frost : gold
  line(c, p.x, p.y, q.x, q.y, color + '35', lit ? 9 : 5)
  line(c, p.x, p.y, q.x, q.y, color, lit ? 2.2 : 1.35)
  if (r < 35) return
  const x = p.x + 0.57 * dx,
    y = p.y + 0.57 * dy
  const a = dx / r,
    b = dy / r
  for (const f of [-1, 1]) line(c, x - 6 * a + f * 3.5 * b, y - 6 * b - f * 3.5 * a, x, y, color, 1.6)
}
function annotate(c, w, h, points, stellar, loop, hit) {
  const boxes = []
  const end = points.length - 1
  const order = [0, end, ...hit, ...points.map((_, i) => i)]
  const used = new Set()
  for (const i of new Set(order)) {
    const p = points[i],
      e = p.end,
      key = stellar ? e.star.id : e.key
    if (used.has(key)) continue
    used.add(key)
    const name = stellar ? e.star.name : beaconText(e)
    const caption = (i === 0 ? (loop ? '起终点 ' : '起 ') : i === end ? '终 ' : '') + name
    c.font = '550 12px ' + fonts
    const r = c.measureText(caption).width / 2 + 6
    const dx = p.x < w / 2 ? 1 : -1,
      dy = p.y < h / 2 ? 1 : -1
    let best,
      cost = Infinity
    for (const [xoff, yoff] of [
      [0, -22],
      [0, 22],
      [dx * (r + 14), 0],
      [-dx * (r + 14), 0],
      [dx * r, dy * 24],
      [-dx * r, -dy * 24],
      [0, -42],
      [0, 42],
      [dx * r, dy * 42],
      [-dx * r, -dy * 42],
      [0, -60],
      [0, 60],
    ]) {
      const x = Math.max(r + 3, Math.min(w - r - 3, p.x + xoff)),
        y = p.y + yoff
      if (
        y < 13 ||
        y > h - 41 ||
        boxes.some((b) => Math.abs(b.x - x) < b.r + r && Math.abs(b.y - y) < 21)
      )
        continue
      let score = Math.hypot(x - p.x, y - p.y)
      for (const pt of points) if (Math.abs(x - pt.x) < r + 5 && Math.abs(y - pt.y) < 15) score += 180
      if (score < cost) {
        best = { x, y, r }
        cost = score
      }
    }
    if (!best || (cost > 160 && i !== 0 && i !== end)) continue
    const { x, y } = best
    const color = i === 0 ? frost : i === end ? gold : hit.includes(i) ? '#effcff' : '#c5daef'
    if (cost > 29) line(c, p.x, p.y, x, y, color + '73')
    c.fillStyle = '#081626e3'
    c.fillRect(x - r, y - 9, r * 2, 18)
    label(c, caption, x, y, color, 12, 550, 'center')
    boxes.push({ ...best, i })
  }
  return boxes
}

export function mountTrace(root, state, v) {
  if (!root || root.dataset.mounted) return
  const { trip, active } = state
  if (v.reviewDetail || trip.rows.length < 2) return mountTravelPlate(root, active.row)
  root.dataset.mounted = 'true'
  const side = v.reviewSide === true
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  const c = canvas.getContext('2d')
  let points = [],
    boxes = [],
    links = []
  function paint() {
    if (!root.isConnected) {
      observer.disconnect()
      return
    }
    const w = root.clientWidth,
      h = root.clientHeight
    if (!w || !h) return
    canvas.width = w * 2
    canvas.height = h * 2
    c.scale(2, 2)
    const chart = runPlane(trip, w, h, side)
    points = chart.points
    const { stellar, k, loop } = chart
    const picture = plate(scenery[trip.start.star.region].sky, paint)
    sky(c, w, h, picture, 0.33)
    const a = points[0],
      b = points.at(-1)
    const g = Math.min(w, h)
    const base = 10 ** Math.floor(Math.log10(48 / k))
    let step = base * k
    if (step < 16) step *= 5
    if (step < 34) step *= 2
    if (g > 0 && step > 0) {
      for (let x = a.x % step; x < w; x += step) line(c, x, 0, x, h, '#8bc6df14')
      for (let y = a.y % step; y < h; y += step) line(c, 0, y, w, y, '#8bc6df14')
    }
    decorate(c, w, h, chart, trip)
    if (!loop && points.length > 2) {
      c.setLineDash([5, 5])
      line(c, a.x, a.y, b.x, b.y, blue, 1.7)
      c.setLineDash([])
    }
    links = trip.rows.filter((row) => row.jump === stellar)
    const hit = []
    links.forEach((e, i) => {
      arrow(c, points[i], points[i + 1], e.key === active.key)
      if (active === e) hit.push(i, i + 1)
    })
    if (!active.jump && stellar) hit.push(points.findIndex((p) => p.end.star === active.start.star))
    points.forEach((p, i) => {
      const color =
        i === 0
          ? frost
          : i === points.length - 1
            ? gold
            : stellar
              ? starTints[p.end.star.star]
              : '#c8e3ff'
      const x = p.x,
        y = p.y
      light(c, x, y, 22, color, 0.82)
      disc(c, x, y, 4, color)
      disc(c, x, y, 2, '#f8ffff')
      if (i === 0 || i === points.length - 1) disc(c, x, y, 9, color, 1.2)
      if (hit.includes(i)) disc(c, x, y, 12, frost, 0.85)
    })
    boxes = annotate(c, w, h, points, stellar, loop, hit)
    ruler(c, w, h, chart, side)
    Object.assign(canvas.dataset, {
      unit: stellar ? 'ly' : 'km',
      span: stellar ? trip.straight : trip.direct,
      pixels: k,
      loop,
    })
  }
  const observer = new ResizeObserver(paint)
  const pick = (event) => {
    const b = canvas.getBoundingClientRect(),
      x = event.clientX - b.left,
      y = event.clientY - b.top
    const box = boxes.find((s) => Math.abs(s.x - x) <= s.r && Math.abs(s.y - y) <= 10)
    const i = box ? box.i : points.findIndex((p) => Math.hypot(p.x - x, p.y - y) < 15)
    if (i >= 0) return links[Math.max(0, i - 1)]
  }
  canvas.addEventListener('pointermove', (e) => {
    canvas.style.cursor = pick(e) ? 'pointer' : ''
  })
  canvas.addEventListener('click', (event) => {
    const row = pick(event)
    if (!row) return
    root
      .closest('.trip-study')
      ?.querySelector(`[data-do=tReviewLeg][data-log-key="${row.key}"]`)
      ?.click()
  })
  root.replaceChildren(canvas)
  observer.observe(root)
  paint()
}
