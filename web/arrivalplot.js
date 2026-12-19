import { plotRadial } from './radialplot.js'
import { line, label, disc, reticle, light, gold } from './skycontrol.js'
import { landingFrame } from './approachplan.js'
import { outline } from './outlines.js'
import { metricStep } from './nearspace.js'
import { graticule } from './nearplot.js'

const grey = '#a2b7ca'
function tick(c, x, y, h, colour) {
  line(c, x, y - h, x, y + h, colour)
}

export function drawArrival(canvas, plan, km, s, ready) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (w < 140 || h < 100) return
  const pixel = Math.min(devicePixelRatio, 2)
  canvas.width = Math.round(w * pixel)
  canvas.height = Math.round(h * pixel)
  const c = canvas.getContext('2d')
  c.scale(pixel, pixel)
  const { id, to, hub, gate, angle, limit, bearing, rim = 0, datum = rim } = plan
  const { k, x, edge, y, end, reach } = landingFrame(plan, km, w, h)
  const blue = gate ? '#8dc9ff' : '#81e0d5'
  const text = w < 420 ? 11 : 12
  const narrow = w < 390
  c.fillStyle = '#06121e'
  c.fillRect(0, 0, w, h)
  const field = c.createLinearGradient(0, 0, w, h)
  field.addColorStop(0, '#24476975')
  field.addColorStop(0.56, '#30425b14')
  field.addColorStop(1, '#192c3932')
  c.fillStyle = field
  c.fillRect(0, 0, w, h)
  if (plan.lane) return plotRadial(c, canvas, plan, km, s, w, h, ready)
  Object.assign(canvas.dataset, { lane: 0, renderer: 'plan', height: '0', run: km + rim, rim })
  graticule(c, w, h, x, y, k)
  line(c, 0, y, w, y, '#a9ddee24')
  line(c, x, 0, x, h, '#a9ddee24')
  const interval = metricStep(k, 56)
  for (let r = interval; r * k <= w + 12; r += interval) {
    if (r === km || r === limit) continue
    disc(c, x, y, (r + rim) * k, '#9bcdf622', 0.8)
  }
  // Docking or jump envelope. This ring does not imply invulnerability.
  disc(c, x, y, reach - x, blue + '18')
  disc(c, x, y, reach - x, blue + 'a6', 1.1)
  light(c, x, y, Math.min(w * 0.75, h * 1.15), '#2c6595', 0.36)
  c.save()
  c.setLineDash([4, 4])
  if (datum) disc(c, x, y, datum * k, blue + '99', 1)
  disc(c, x, y, end - x, '#ffc57377', 1)
  c.restore()
  const top = h < 170 ? 25 : 34,
    bottom = h - top
  // Orthographic assets are measured in the same plane as the live grid.
  // Rotate the entire plane until our actual approach lane points right.
  c.save()
  c.translate(x, y)
  c.rotate(-angle)
  const extent = Math.max(w, h)
  const image = outline(
    c,
    { e: hub, u: 0, v: 0 },
    id,
    to,
    s.catalog,
    k,
    extent,
    extent,
    null,
    ready,
  )
  c.restore()
  canvas.dataset.plate = image?.key || ''
  canvas.dataset.range = km
  canvas.dataset.pixelsPerKm = k.toFixed(6)
  canvas.dataset.limit = plan.limit
  canvas.dataset.bearing = bearing.toFixed(2)
  line(c, x, y, end, y, '#001324d9', 3)
  line(c, x, y, end, y, '#fcce81da', 1.1)
  c.save()
  c.setLineDash([2, 4])
  line(c, end, y + 16, end, bottom, gold + 'ad')
  line(c, edge, y + 8, edge, bottom, blue + 'c0')
  c.restore()
  disc(c, x, y, 5.5, '#000b16')
  disc(c, x, y, 3, blue)
  disc(c, x, y, 6.5, blue + '96', 1)
  if (km > limit) {
    line(c, reach, y - 6, reach, y + 6, blue, 2)
    for (let a = end - 22; a > reach + 12; a -= 23) {
      line(c, a + 4, y - 4, a, y, gold, 1.3)
      line(c, a + 4, y + 4, a, y, gold, 1.3)
    }
  }
  light(c, end, y, 49, '#eea436', 0.28)
  const localShip = outline(
    c,
    { e: s.me, u: end, v: y, me: true },
    id,
    to,
    s.catalog,
    k,
    w,
    h,
    Math.PI,
    ready,
  )
  if (!localShip) {
    c.beginPath()
    c.moveTo(end - 6, y)
    c.lineTo(end + 5, y - 4)
    c.lineTo(end + 3, y)
    c.lineTo(end + 5, y + 4)
    c.closePath()
    c.fillStyle = gold
    c.fill()
  }
  reticle(c, end, y, Math.max(10.5, (localShip?.length || 0) * 0.64), gold, Math.PI / 4)
  // Dimension line and ticks underneath, independent of camera zoom.
  const ym = bottom - 4
  line(c, edge, ym, end, ym, '#c5d8ec98')
  for (let r = interval / 5; r < km - 1e-6; r += interval / 5)
    tick(
      c,
      edge + r * k,
      ym,
      Math.abs(Math.round(r / interval) - r / interval) < 1e-6 ? 4 : 1.75,
      '#d3e8fc80',
    )
  tick(c, edge, ym, 5, blue)
  tick(c, end, ym, 5, gold)
  label(c, (datum ? '距门缘 ' : '') + km + ' km', (end + edge) / 2, ym + 16, gold, 13, 550, 'center')
  const legendAt = Math.max(42, x - 21)
  const shipAt = Math.max(legendAt + (narrow ? 68 : 78), end)
  line(c, x, y - 9, x, top, blue + 'b0')
  if (Math.abs(x - legendAt) > 1) line(c, x, top, legendAt, top, blue + 'b0')
  line(c, end, y - 15, end, top, gold + 'a8')
  if (shipAt !== end) line(c, end, top, shipAt, top, gold + 'b0')
  label(c, plan.target, legendAt, top - 11, blue, text, 500, 'center')
  label(c, '落点', shipAt, top - 11, gold, text, 550, 'center')
  // Independent scale bar plus a bearing measured from positive grid Y.
  const bar = metricStep(k, narrow ? 22 : 36) * 0.5
  const base = h - 16
  if (x > bar * k + 41 && w > 336) {
    line(c, 14, base, 14 + bar * k, base, '#c4e3f4ca')
    tick(c, 14, base, 3, grey)
    tick(c, 14 + bar * k, base, 3, grey)
    label(c, bar + ' km', 14, base - 11, grey, 10.5)
  }
  if (w > 430) label(c, '方位 ' + bearing.toFixed(1) + '°', w - 16, h - 17, grey, 11, 450, 'right')
  canvas.setAttribute(
    'aria-label',
    '俯视进场图，距' +
      plan.target +
      (datum ? '外缘 ' : ' ') +
      km +
      ' km，方位 ' +
      bearing.toFixed(1) +
      '°，' +
      plan.command +
      '半径 ' +
      limit +
      ' km',
  )
}
