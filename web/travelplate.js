import { stars, starTints, groups, edgeLength, lyPerUnit, plateColor, gateType } from './galaxy.js'
import { courseFrame } from './course.js'
import { chartLayer } from './transect.js'
import { disc, line, label, light, plate, sky, gold, frost } from './skycontrol.js'
import { sun } from './orrery.js'
import { scenery } from './regions.js'
import { dot, delta, scale, distance } from './orbitalframe.js'
import { decodeTravel, travelEpoch } from './traveldata.js'
import { surveyChart } from './galaxy.js'

// Right is the normalized vector between primaries. A second orthogonal
// axis is perpendicular to both right and galactic north. Only depth
// is dropped. The horizontal distance and the scale match exactly.
export function stellarProjection(a, b, w, h) {
  const point = (s) => [s.x, s.y, s.z]
  const v = delta(point(b), point(a))
  const span = edgeLength(a, b)
  const right = scale(v, 1 / distance(v))
  const [x, y] = right,
    d = Math.hypot(x, y)
  const down = d > 1e-12 ? [-y / d, x / d, 0] : [0, 1, 0]
  const pad = Math.min(w * 0.145, 84),
    mid = h * 0.488,
    px = (w - 2 * pad) / span
  const project = (s) => {
    const rel = scale(delta(point(s), point(a)), lyPerUnit)
    return [pad + dot(rel, right) * px, mid + dot(rel, down) * px]
  }
  return { pad, mid, px, span, project }
}

function ruler(c, w, h, { pad, mid, px, span }) {
  const y = h - 29
  const rough = span / Math.max(2, Math.floor((w - 2 * pad) / 78))
  const tenth = 10 ** Math.floor(Math.log10(rough))
  const unit = [1, 2, 2.5, 5, 10].find((f) => f * tenth >= rough) * tenth
  const decimals = Math.min(
    6,
    Math.max(0, -Math.floor(Math.log10(unit))) + (Math.abs(unit / tenth - 2.5) < 1e-6 ? 1 : 0),
  )
  line(c, pad, y, w - pad, y, '#aac7d65d')
  line(c, pad, mid + 27, pad, y, '#aac7d64d')
  line(c, w - pad, mid + 27, w - pad, y, '#aac7d64d')
  for (let i = 0; i * unit <= span * 5; i++) {
    const x = pad + (i * unit * px) / 5
    line(c, x, y, x, y - (i % 5 ? 4 : 9), i % 5 ? '#839faf65' : '#cadde9')
    if (i % 5 === 0 && w - pad - x > 58)
      label(c, i ? ((i * unit) / 5).toFixed(decimals) : '0', x, y + 13, '#b0c9d8', 12, 420, 'center')
  }
  label(c, span.toFixed(4) + ' ly', w - pad + 7, y + 13, gold, 12, 590, 'right')
}

function drawStarSection(c, a, b, w, h, ready) {
  const picture = plate(scenery[a.region].sky, ready)
  sky(c, w, h, picture, 0.58)
  const { pad, mid, px, span, project } = stellarProjection(a, b, w, h)
  const list = new Set([a, b].flatMap((s) => groups[s.group].members))
  // Context is limited to member stars of the two constellations. Faint
  // lines are actual links in the same network, never decorative edges.
  c.save()
  c.beginPath()
  c.rect(0, 0, w, h - 28)
  c.clip()
  for (const id of list) {
    const star = stars[id],
      p = project(star)
    for (const other of star.links)
      if (other > id && list.has(other)) {
        const q = project(stars[other])
        line(c, ...p, ...q, '#a4c3d438', 1)
      }
  }
  for (const id of list) {
    const s = stars[id]
    if (s === a || s === b) continue
    const [x, y] = project(s)
    if (x < 0 || x > w || y < 0 || y > h) continue
    light(c, x, y, 16, starTints[s.star], 0.45)
    disc(c, x, y, 2, starTints[s.star])
  }
  c.restore()
  const shade = c.createLinearGradient(0, 0, 0, h)
  for (const [pos, fill] of [
    [0, '#030810e8'],
    [0.34, '#06102150'],
    [0.52, '#0210203f'],
    [0.83, '#02091384'],
    [1, '#020711ff'],
  ])
    shade.addColorStop(pos, fill)
  c.fillStyle = shade
  c.fillRect(0, 0, w, h)
  const tint = plateColor[gateType(a, b)]
  line(c, pad, mid, w - pad, mid, tint + '26', 7)
  line(c, pad, mid, w - pad, mid, tint + 'cf', 1.5)
  for (const f of [0.35, 0.5, 0.65]) {
    const x = pad + (w - pad * 2) * f
    line(c, x - 3, mid - 3, x, mid, tint, 1.6)
    line(c, x, mid, x - 3, mid + 3, tint, 1.6)
  }
  for (const [s, x, t, angle, align] of [
    [a, pad, frost, 0, 'left'],
    [b, w - pad, gold, Math.PI, 'right'],
  ]) {
    c.beginPath()
    c.arc(x, mid, 25, angle + 0.36, angle + Math.PI * 2 - 0.36)
    c.strokeStyle = t + '8c'
    c.lineWidth = 1
    c.stroke()
    for (let i = 1; i < 24; i++) {
      const q = (i * Math.PI) / 12 + angle
      line(
        c,
        x + Math.cos(q) * 27,
        mid + Math.sin(q) * 27,
        x + Math.cos(q) * (i % 3 ? 29 : 32),
        mid + Math.sin(q) * (i % 3 ? 29 : 32),
        t + '85',
      )
    }
    sun(c, x, mid, 8, s.star)
    const edge = x + (s === a ? -26 : 26)
    label(c, s.name, edge, mid - 48, t, 16, 550, align)
    if (h > 208) label(c, groups[s.group].name, edge, mid - 68, '#b3cada', 12, 460, align)
  }
  label(c, '主星连线', 15, 18, '#afc6db', 12)
  label(c, span.toFixed(6) + ' ly', 76, 18, '#f4f8ff', 13, 570)
  if (w >= 410) label(c, '星体符号不按比例', w - 15, 18, '#afc6db', 12, 460, 'right')
  ruler(c, w, h, { pad, mid, px, span })
}

export function mountTravelPlate(root, row) {
  if (!root || root.dataset.mounted) return
  root.dataset.mounted = 'true'
  const { a, i, b, j } = decodeTravel(row)
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  const c = canvas.getContext('2d')
  const paint = () => {
    if (!root.isConnected) {
      resize.disconnect()
      return
    }
    const w = Math.max(275, root.clientWidth),
      h = Math.max(185, root.clientHeight)
    const ratio = Math.max(1.5, Math.min(2.5, window.devicePixelRatio))
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
    c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
    if (a === b) {
      const dated = surveyChart(a.id, travelEpoch(row))
      const layer = chartLayer(courseFrame(dated, i, j), w, h, ratio, w >= 484, paint, true)
      c.drawImage(layer.chart, 0, 0, w, h)
    } else drawStarSection(c, a, b, w, h, paint)
  }
  const resize = new ResizeObserver(paint)
  root.replaceChildren(canvas)
  resize.observe(root)
  paint()
}
