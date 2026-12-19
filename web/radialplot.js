import { light, line, label, disc, reticle, gold } from './skycontrol.js'
import { graticule } from './nearplot.js'
import { metricStep } from './nearspace.js'
import { atFacility } from './surveycraft.js'
import { radialFrame, outlineHull } from './radialframe.js'

const grey = '#a2b7ca'
function fallback(c, { x, y, k, points }, blue) {
  const edges = outlineHull(points)
  c.beginPath()
  for (const [i, j] of edges) c.lineTo(x + i * k, y + j * k)
  c.closePath()
  c.fillStyle = blue + '18'
  c.strokeStyle = blue + 'a6'
  c.fill()
  c.stroke()
  c.fillStyle = blue + '5f'
  for (const [i, j] of points) c.fillRect(x + i * k - 0.6, y + j * k - 0.6, 1.2, 1.2)
}
export function plotRadial(c, canvas, plan, km, s, w, h, ready) {
  const screen = radialFrame(plan, km, w, h, s.catalog)
  const { x, y, u, v, k, site, height, run } = screen
  const blue = plan.gate ? '#8dc9ff' : '#81e0d5'
  const tall = h >= 170
  const d = (km+plan.rim) * k
  const reach = (plan.limit+plan.rim) * k
  graticule(c, w, h, x, y, k)
  const grad = c.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, '#569be717')
  grad.addColorStop(1, '#070f1820')
  c.fillStyle = grad
  c.fillRect(0, 0, w, y)
  line(c, 0, y, w, y, blue + '60', 1)
  line(c, x, 25, x, h - 25, blue + '2b', 1)
  light(c, x, y, Math.min(w * 0.56, h), blue, 0.15)
  disc(c, x, y, reach, blue + '14')
  disc(c, x, y, reach, blue + '92', 1)
  if(plan.datum)disc(c,x,y,plan.datum*k,blue+'66',.8)
  c.save()
  c.setLineDash([3, 4])
  if (km !== plan.limit) disc(c, x, y, d, '#ffc57352', 0.9)
  if (run * k > 8 && Math.abs(height) * k > 6) {
    line(c, x, y, u, y, blue + 'ab')
    line(c, u, y, u, v, '#f3c780ac')
    c.fillStyle = blue + 'a2'
    c.fillRect(u - 2, y - 2, 4, 4)
  }
  c.restore()
  const figure = atFacility(c, site.spot, screen, s.catalog, 4.1, ready)
  if (!figure?.real) fallback(c, screen, blue)
  const marker = figure?.real ? 'model' : 'bounds'
  c.save()
  c.translate(x, y)
  c.rotate(-plan.pitch)
  line(c, 0, 0, d, 0, '#031322e0', 3.4)
  line(c, 0, 0, d, 0, gold, 1.1)
  if (d > reach + 10) line(c, reach, -6, reach, 6, blue, 1.7)
  for (let a = d - 20; a > reach + 11; a -= 24) {
    line(c, a + 4, -4, a, 0, gold, 1.2)
    line(c, a + 4, 4, a, 0, gold, 1.2)
  }
  c.restore()
  light(c, u, v, 43, '#eea436', 0.38)
  disc(c, x, y, 5.5, '#000b16')
  disc(c, x, y, 3, blue)
  disc(c, x, y, 7, blue + '8e', 1)
  disc(c, u, v, 4, '#000b16')
  disc(c, u, v, 2.8, gold)
  reticle(c, u, v, 10.5, gold, Math.PI / 4)
  const size = w < 400 ? 10.5 : 11.5,
    margin = w < 340 ? 9 : 14
  const guide = (x, y, t, colour, left) => {
    const width = t.length * size + 14
    const dir = (left && x >= width + 18) || x > w - width - 18 ? -1 : 1
    const a = x + dir * 13
    c.fillStyle = '#06121ec4'
    c.fillRect(dir < 0 ? a - width : a, y - 9, width, 18)
    label(c, t, a + dir * 6, y, colour, size, 500, dir < 0 ? 'right' : 'left')
  }
  if (d > 58 || Math.abs(v - y) > 21 || w > 400) {
    guide(x, y, plan.gate ? '门心' : '信标', blue, true)
    guide(u, v, '落点', gold, false)
  }
  c.fillStyle = '#07131eda'
  c.fillRect(0, 0, w, 23)
  c.fillRect(0, h - 23, w, 23)
  const tilt = (plan.pitch > 0 ? '+' : '') + ((plan.pitch * 180) / Math.PI).toFixed(1) + '°'
  const heading = plan.bearing != null ? '方位 ' + plan.bearing.toFixed(1) + '°　' : ''
  label(c, '侧视 · ' + plan.side + (figure?.real ? '' : ' · 轮廓'), margin, 12, blue, size, 550)
  label(c, heading + '仰角 ' + tilt, w - margin, 12, '#cbdfee', size, 500, 'right')
  const step = metricStep(k, tall ? 30 : 23) * 0.5
  line(c, margin, h - 11, margin + step * k, h - 11, grey, 1)
  for (const p of [margin, margin + step * k]) line(c, p, h - 14, p, h - 8, grey)
  label(c, step + ' km', margin + step * k + 6, h - 11, grey, 10.5)
  label(c, (plan.datum?'距门缘 ':'斜距 ') + km + ' km', w - margin, h - 11, gold, size, 550, 'right')
  Object.assign(canvas.dataset, {
    plate: site.key,
    range: km,
    lane: plan.lane,
    renderer: marker,
    pixelsPerKm: k.toFixed(6),
    limit: plan.limit,
    center:(km+plan.rim).toFixed(3),
    bearing: plan.bearing?.toFixed(2) ?? '',
    height: height.toFixed(5),
    run: run.toFixed(5),
  })
  canvas.setAttribute(
    'aria-label',
    '侧视进场图，' +
      heading +
      '仰角 ' +
      tilt +
      '，距' +
      plan.target +
      km +
      ' km，高度差 ' +
      height.toFixed(2) +
      ' km',
  )
}
