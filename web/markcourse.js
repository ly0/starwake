// Plot the recorded position between its two static survey fixes. The
// projection is aligned with the 3-D chord, including out-of-plane motion.
import { environment } from './regions.js'
import { stars, midRoute, gateDest, orbitalCode, stationName, surveyChart } from './galaxy.js'
import { separation, KM_AU } from './astrometry.js'
import { courseFrame } from './course.js'
import { chartLayer } from './transect.js'
import { sum, delta, distance } from './orbitalframe.js'
import { label, light, line, disc, reticle, plate, sky, frost, gold } from './skycontrol.js'

const short = (a, i) => {
  const to = gateDest(a, i)
  if (to != null) return stars[to].name.replace(/星系$/, '') + '门'
  if (a.ways[i][5]) return stationName(a.id, i).split(' · ').at(-1)
  return orbitalCode(a, i)
}
export function midSpan(site) {
  const star = stars[site.id],
    m = midRoute(star, site.way)
  if (!m) return
  const epoch = m.feeder ? (m.historic ? 'beforeHub' : 'feeder') : m.historic ? 'port' : false
  const course = courseFrame(surveyChart(star.id, epoch), m.a, m.b)
  const actual = sum(site.here.base, site.here.offset)
  const pos = course.range(actual)
  const km = [distance(delta(actual, course.a)), distance(delta(actual, course.b))]
  return {
    course,
    pos,
    km,
    names: [short(star, m.a) + (m.oldA ? '原址' : ''), short(star, m.b) + (m.oldB ? '原址' : '')],
    solar: distance(actual),
  }
}

export function drawMidcourse(c, canvas, model, w, h, k, redraw) {
  const { site } = model
  const { course, pos, km, names } = midSpan(site)
  const compact = h < 245,
    lip = w < 540 ? 36 : 22
  const { chart, plot } = chartLayer(course, w, h - lip, k, w >= 600, redraw)
  sky(c, w, h, plate(environment(site.id).sky, redraw), 0.25)
  c.drawImage(chart, 0, lip, w, h - lip)
  const x = plot.x(pos.fraction),
    y = lip + plot.y
  const shade = '#edb66c'
  const long = w > 500 && h > 285
  const band = compact ? 22 : long ? 51 : 34
  const point = y + band
  const tx = Math.max(55, Math.min(x, w - 55))
  for (const [left, right, tone] of [
    [plot.left + 12, x - 5, frost],
    [x + 5, plot.right - 12, gold],
  ]) {
    if (right - left > 0.5) line(c, left, y, right, y, tone + 'b2', 1.35)
  }
  // Keep the end glyph intact if the whole detour is one pixel wide.
  const close = Math.min(x - plot.left, plot.right - x) < 23
  const py = close ? y + 15 : y
  line(c, x, py + 8, x, h - 22, shade + '95')
  light(c, x, py, 26, shade, 0.63)
  disc(c, x, py, 6, '#060d16')
  reticle(c, x, py, 10, shade, Math.PI / 4)
  disc(c, x, py, 2.5, '#fff7c7')
  if (close) line(c, x, y + 8, x, py - 3, '#fff0ca', 1.5)
  if (!compact) {
    line(c, x, py + 6, tx, point - 10, shade)
    const text = model.present ? '本舰 · 航标' : model.saved ? '私人航标' : '本舰'
    c.fillStyle = '#101a24f1'
    c.fillRect(tx - 44, point - 10, 88, 21)
    c.fillStyle = gold
    c.fillRect(tx - 44, point - 10, 2, 21)
    label(c, text, tx, point, gold, 12, 570, 'center')
  }
  if (long) {
    for (let i = 0; i < 2; i++) {
      const t = i ? plot.right : plot.left,
        align = i ? 'right' : 'left'
      const x0 = t + (i ? 20 : -20),
        yy = y - 85
      line(c, t, y - 42, t, yy + 14, '#e3faff48')
      c.fillStyle = '#05111cce'
      c.fillRect(x0 - (i ? 159 : 0), yy - 15, 159, 33)
      label(c, '距' + names[i], x0, yy - 6, '#abc1d1', 11, 490, align)
      label(c, separation(km[i] / KM_AU), x0, yy + 9, i ? gold : frost, 14, 600, align)
    }
  }
  Object.assign(canvas.dataset, {
    mode: 'leg',
    renderer: 'chord',
    fraction: pos.fraction.toFixed(10),
    range: site.km.toFixed(6),
    along: pos.x.toFixed(5),
    offset: pos.offset.toFixed(5),
    scale: plot.px.toExponential(6),
  })
  return []
}
