import { inDeep, wayAt, bodyCode, gateDest, pairedLabel, stars, pigments } from './galaxy.js'
import { separation, KM_AU } from './astrometry.js'
import { ephemeris } from './orbitalframe.js'
import { courseFrame, coursePlot, graduations } from './course.js'
import { globe, sun } from './orrery.js'
import { drawPaths } from './trackplate.js'
import { line, disc, light, label, fonts, plate, frost, gold } from './skycontrol.js'
import { shadowBands } from './umbra.js'
import { pathData } from './icons.js'

const muted = '#90adbf'
const polar = '#d4e9f5'
const ink = '#05101e'
export function waypointGlyph(a, i) {
  return inDeep(i)
    ? 'flag'
    : gateDest(a, i) != null
      ? 'gate'
      : wayAt(a, i)[5]
        ? 'station'
        : i < 5
          ? 'echo'
          : 'planet'
}
function caption(a, i, other) {
  return stars[gateDest(a, i)]?.name || pairedLabel(a, i, other)
}
function site(c, x, y, r, kind, tint) {
  light(c, x, y, 2.7 * r, tint, 0.36)
  disc(c, x, y, r + 1, ink)
  disc(c, x, y, r, tint, 1)
  c.save()
  c.translate(x, y)
  c.scale(r / 15, r / 15)
  c.translate(-12, -12)
  c.lineWidth = 1.6
  c.strokeStyle = tint
  c.lineJoin = 'round'
  c.stroke(new Path2D(pathData(kind)))
  c.restore()
}
// The dotted line is the 3D course. Longitude is defined by its
// direction so a tick anywhere along it has the same km-per-pixel.
function ruler(c, leg, p, h) {
  const { left, right, span, y } = p
  const calibration = graduations(leg.km, span)
  const reverse = leg.part === 'approach'
  const tickX = (t) => p.x(reverse ? 1 - t : t)
  c.save()
  const base = h - 24
  line(c, left, base, right, base, '#7d9faa88')
  const t = calibration.step / leg.km
  for (let k = 1; (k * t) / 5 < 1; k++) {
    const x = tickX((k * t) / 5)
    const major = k % 5 === 0
    if (major) {
      line(c, x, 32, x, base - 2, '#709dbc24', 0.72)
      line(c, x, y - 4, x, y + 4, '#bfe1ef7a')
    }
    line(c, x, base, x, base - (major ? 6 : 2), major ? '#c2ebffad' : '#b0c9dc6d', 0.8)
  }
  let last = left + 7
  for (const tick of reverse ? calibration.ticks.reverse() : calibration.ticks) {
    const x = tickX(tick.fraction)
    const half = tick.text.length * 3.2
    if (x + half > right - 12 || x - half < last + 3) continue
    last = x + half
    label(c, tick.text, x, base + 11, '#afc2cd', 10, 480, 'center')
  }
  label(c, '0', reverse ? right : left, base + 11, muted, 10, 450, 'center')
  label(c, calibration.unit, reverse ? left : right, base + 11, muted, 10, 480, 'center')
  for (const x of [left, right]) {
    line(c, x, base - 8, x, base + 1, '#b7dbe6ae')
    line(c, x, y + 13, x, base - 11, '#b9d6e344')
  }
  c.restore()
}
function terrain(c, course, orbits, plot, texture, expanded) {
  const { frame, star: a, from, to } = course
  const { px, h, w, point, ox, oy, y } = plot
  const { ways } = a
  const front = (i) => wayAt(a, i)[2]
  const siteA = orbits.sites[from]?.host,
    siteB = orbits.sites[to]?.host
  c.save()
  drawPaths(c, {
    frame,
    orbits,
    ox,
    oy,
    px,
    w,
    h,
    amount: 6,
    focus: to,
    here: from,
    host: front(to) || front(from),
    anchor: from,
    showMoons: true,
  })
  const covered = []
  const collide = (x, y, w, h) =>
    covered.some((b) => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y)
  function block(x, y, w, h) {
    covered.push({ x, y, w, h })
  }
  block(0, 0, w, 30)
  block(0, h - 31, w, 31)
  block(0, y - 14, w, 28)
  block(0, y - 38, 102, 76)
  block(w - 102, y - 38, 102, 76)
  if (ox >= -42 && oy >= -42 && ox <= w + 42 && oy <= h + 42) {
    sun(c, ox, oy, expanded ? 9 : 5.8, a.star)
    block(ox - 12, oy - 12, 24, 24)
  }
  const bodies = a.bodies
    .map((body, i) => {
      const p = point(body)
      const major = i === siteA || i === siteB
      const radius = body[3] * px
      // The centres are always exact. Below the resolution limit, use
      // navigation symbols instead of changing a planet's position.
      const r = Math.max(
        major ? (expanded ? 5.8 : 4) : i < a.planets ? (expanded ? 4 : 2.65) : 1.2,
        radius,
      )
      return { ...p, i, r, major, large: r === radius, body }
    })
    .filter((b) => b.x + b.r > -15 && b.x - b.r < w + 15 && b.y + b.r > -15 && b.y - b.r < h + 15)
  bodies.sort((a, b) => a.z - b.z)
  for (const b of bodies) {
    const { x, y, r, i } = b,
      kind = ways[i + 5][4]
    if (r >= 3) {
      globe(c, x, y, r, kind, texture, Math.atan2(oy - y, ox - x))
    } else {
      light(c, x, y, r * 2.7, pigments[kind], 0.27)
      disc(c, x, y, r, pigments[kind])
    }
    block(x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4)
  }
  const step = expanded ? 12 : 10.5
  c.font = '500 ' + step + 'px ' + fonts
  for (const { x, y, r, i, major } of bodies.sort(
    (a, b) => Number(b.major) - Number(a.major) || a.i - b.i,
  )) {
    if (!major && i >= a.planets && !expanded) continue
    const t = bodyCode(ways[i + 5]),
      n = c.measureText(t).width
    for (const [u, v] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const l = x + u * (r + 5 + n * 0.5) - n * 0.5
      const ty = y + v * (r + 10)
      if (l - 2 < 4 || l + n + 4 > w || ty < 9 || ty > h - 9 || collide(l - 2, ty - 8, n + 4, 16))
        continue
      block(l - 2, ty - 8, n + 4, 16)
      label(c, t, l, ty, major ? polar : muted, step, 520)
      break
    }
  }
  c.restore()
}
function axis(c, course, p, expanded) {
  const { star: a, from, to } = course
  const { left, right, y } = p
  c.save()
  c.setLineDash([3.8, 3.8])
  line(c, left, y, right, y, '#cbeeffac', 1.24)
  c.restore()
  for (const [x, i, tint, align] of [
    [left, from, frost, 'left'],
    [right, to, gold, 'right'],
  ]) {
    const cut =
      course.part === 'pass' ||
      (course.part === 'depart' && i === to) ||
      (course.part === 'approach' && i === from)
    if (cut) {
      for (const n of [-3, 3]) line(c, x + n - 2, y + 6, x + n + 2, y - 6, '#aecddb', 1.2)
    } else site(c, x, y, expanded ? 12 : 10, waypointGlyph(a, i), tint)
    const q =
      course.part === 'pass'
        ? i === from
          ? '区间起'
          : '区间止'
        : cut
          ? i === from
            ? '进场起点'
            : '离场末端'
          : i === to && course.destinationName
            ? clipName(course.destinationName)
            : caption(a, i, i === from ? to : from)
    const lx = align === 'left' ? x - 16 : x + 16
    label(c, q, lx, y - (expanded ? 29 : 24), tint, expanded ? 14 : 12, 570, align)
  }
}
function plotLegend(c, course, plot, expanded, mini) {
  const { h, w } = plot
  const shadow = c.createLinearGradient(0, 0, 0, h)
  for (const [t, col] of [
    [0, '#040b17ee'],
    [0.23, '#01060b00'],
    [0.74, '#02081200'],
    [1, '#040b17df'],
  ])
    shadow.addColorStop(t, col)
  c.fillStyle = shadow
  c.fillRect(0, 0, w, h)
  const size = expanded ? 14 : 12
  label(c, course.part ? '区间' : '航程', 13, 18, muted, size - 1)
  label(c, separation(course.km / KM_AU), expanded ? 54 : 45, 18, '#d1eafa', size, 540)
  if (mini || w >= 690)
    label(
      c,
      course.part === 'pass'
        ? '距区间起点'
        : course.part === 'approach'
          ? '距终点'
          : course.part === 'depart'
            ? '距起点'
            : '正侧投影',
      w - 40,
      18,
      '#9fb5c4',
      size - 1,
      480,
      'right',
    )
}
export function chartLayer(course, w, h, dpr = 2, expanded = false, redraw, mini = false) {
  const chart = document.createElement('canvas')
  chart.width = Math.round(w * dpr)
  chart.height = Math.round(h * dpr)
  const c = chart.getContext('2d')
  const orbits = ephemeris(course.star)
  const p = coursePlot(course, w, h, expanded ? 80 : 0)
  const texture = plate('planetchart', redraw)
  c.setTransform(chart.width / w, 0, 0, chart.height / h, 0, 0)
  terrain(c, course, orbits, p, texture, expanded)
  plotLegend(c, course, p, expanded, mini)
  ruler(c, course, p, h)
  axis(c, course, p, expanded)
  shadowBands(c, course, p)
  return { chart, plot: p, course, expanded }
}
export function needle(c, layer, fraction) {
  const { plot: p, expanded, chart } = layer
  const { left, w, h, y } = p
  const x = p.x(fraction)
  c.setTransform(c.canvas.width / w, 0, 0, c.canvas.height / h, 0, 0)
  c.clearRect(0, 0, w, h)
  c.drawImage(chart, 0, 0, w, h)
  c.save()
  if (x - left > 10) line(c, left + 10, y, Math.min(x, p.right), y, frost, 1.78)
  const glow = c.createLinearGradient(x, y - 1, x, h - 19)
  glow.addColorStop(0, '#92f0ff12')
  glow.addColorStop(1, '#92f0ffbf')
  line(c, x, y + 9, x, h - 24, glow, 1)
  light(c, x, y, expanded ? 25 : 19, frost, 0.46)
  c.translate(x, y)
  c.fillStyle = '#fff'
  c.strokeStyle = '#142838'
  c.lineWidth = 0.86
  c.beginPath()
  c.moveTo(8, 0)
  c.lineTo(-6, -5)
  c.lineTo(-3, 0)
  c.lineTo(-6, 5)
  c.closePath()
  c.stroke()
  c.fill()
  c.restore()
}
let last
function clipName(text) {
  const chars = Array.from(text)
  return chars.length <= 8 ? text : chars.slice(0, 7).join('') + '…'
}
export function transverse(c, star, from, to, fraction, destinationName) {
  const { canvas } = c
  if (
    !last ||
    last.canvas !== canvas ||
    last.course.star !== star ||
    last.course.from !== from ||
    last.course.to !== to ||
    last.course.destinationName !== destinationName
  ) {
    const course = courseFrame(star, from, to)
    if (!course) return
    course.destinationName = destinationName
    last = {
      canvas,
      ...chartLayer(
        course,
        320,
        190,
        2,
        false,
        () => {
          last = null
        },
        true,
      ),
    }
  }
  needle(c, last, fraction)
}
