// Scales, labels and markers all share the same plot transform. A 90°
// manoeuvre uses equal physical scales, independent of the panel width.
import { scenarios } from './drivebench.js'
const label = (value) => Math.round(value).toLocaleString('en-US')
const nice = (v) => {
  const factor = Math.pow(10, Math.floor(Math.log10(Math.max(1e-6, v))))
  return factor * ([1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n * factor >= v) || 10)
}
const coord = (x, y) => x.toFixed(2) + ' ' + y.toFixed(2)
const line = (x0, y0, x1, y1, css = 'db-grid') =>
  `<path class="${css}" d="M${coord(x0, y0)}L${coord(x1, y1)}"/>`
const text = (x, y, t, align = 'middle') => `<text text-anchor="${align}" x="${x}" y="${y}">${t}</text>`

export function plot(plan, w, h) {
  const { traces, end, mode, max } = plan
  const xy = mode === 'corner',
    signed = mode === 'reverse'
  const left = xy ? 39 : 52,
    right = w - 19,
    top = 22,
    bottom = h - 24
  const width = right - left,
    height = bottom - top
  const maxSpeed = nice(max / (signed ? 2 : 4)) * (signed ? 2 : 4)
  const dx = signed ? 2 : 1
  let contents = '',
    x,
    y
  if (xy) {
    const maxY = Math.max(...traces.map((t) => t.points.at(-1).y))
    const maxX = Math.max(...traces.map((t) => t.points.at(-1).x))
    const k = nice(Math.max(maxY / 4, (maxX * height) / width / 4))
    const scale = height / (4 * k)
    const origin = left + Math.max(0, (width - maxX * scale) * 0.46)
    x = (p) => origin + p.x * scale
    y = (p) => bottom - p.y * scale
    for (let i = 0; i <= 4; i++) {
      const v = i * k
      const py = bottom - v * scale
      contents += line(left, py, right, py) + text(left - 9, py + 4, Number((v / 1000).toFixed(2)), 'end')
    }
    for (let i = Math.ceil((left - origin) / (k * scale)); i <= (right - origin) / (k * scale); i++) {
      const px = origin + i * k * scale
      contents += line(px, top, px, bottom, i ? 'db-grid' : 'db-axis')
      if (px > left + 4 && px < right - 25)
        contents += text(px, bottom + 16, Number(((i * k) / 1000).toFixed(2)))
    }
    contents += text(9, 12, '北 · km', 'start') + text(right + 5, bottom + 16, '东', 'end')
    contents += line(origin, bottom, origin, top, 'db-ref')
    contents += text(Math.min(origin + 7, right - 60), top - 8, '目标航向 ↑', 'start')
  } else {
    x = (p) => left + (width * p.t) / end
    y = (p) => bottom - (height * (p.vx + (signed ? maxSpeed : 0))) / (dx * maxSpeed)
    if (mode === 'surge') {
      const t = x({ t: 6 })
      contents += `<rect x="${left}" y="${top}" width="${t - left}" height="${height}" fill="#a87de1" opacity=".085"/>`
      contents += line(t, top, t, bottom, 'db-ref')
      contents += text(t, top - 8, '6 s')
    }
    for (let i = 0; i <= 4; i++) {
      const v = ((dx * i) / 4 - (signed ? 1 : 0)) * maxSpeed
      const py = y({ vx: v })
      contents +=
        line(left, py, right, py, v ? 'db-grid' : 'db-axis') + text(left - 8, py + 4, label(v), 'end')
    }
    const step = nice(end / (w < 500 ? 5 : 9))
    for (let i = 0; i < end - step * 0.55; i += step) {
      const px = x({ t: i })
      contents += line(px, top, px, bottom) + text(px, bottom + 17, +i.toFixed(2))
    }
    contents +=
      text(left - 8, 12, 'm/s', 'end') + text(right + 7, bottom + 17, end.toFixed(1) + ' s', 'end')
  }
  const tracesAt = (i) => traces[i].points.map((p) => [x(p), y(p)])
  const pts = [tracesAt(0), tracesAt(1)]
  const path = pts.map((a) => 'M' + a.map(([u, v]) => coord(u, v)).join('L'))
  if (!xy && !signed)
    contents += `<defs><linearGradient id="db-haze" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#70def9" stop-opacity=".17"/><stop offset="1" stop-color="#70def9" stop-opacity=".008"/></linearGradient></defs>
 <path fill="url(#db-haze)" d="${path[1]}L${right} ${bottom}H${left}Z"/>`
  for (const i of [1, 0]) {
    const p = traces[i].at
    contents += `<g class="db-fit-${i}"><path class="db-track" d="${path[i]}"/>
   <circle class="db-goal" cx="${x(p)}" cy="${y(p)}" r="${i ? 4.2 : 3.4}"/></g>`
  }
  if (!xy) contents += line(0, top, 0, bottom, 'db-cursor')
  for (const i of [1, 0])
    contents += `<g class="db-fit-${i} db-bead" data-trace="${i}"><circle r="${i ? 9.5 : 6.5}" opacity=".16"/><circle class="db-eye" r="${i ? 5.2 : 3}"/></g>`
  const html = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${scenarios[mode].title}${xy ? '航迹' : '航速'} · 实线为试装，虚线为本舰">${contents}</svg>`
  function tickAt(u, v) {
    if (!xy) return Math.round(Math.max(0, Math.min(1, (u - left) / width)) * plan.ticks)
    let best = Infinity,
      tick = 0
    for (const line of pts)
      for (let i = 0; i < line.length; i++) {
        const r = (line[i][0] - u) ** 2 + (line[i][1] - v) ** 2
        if (r < best) {
          best = r
          tick = i
        }
      }
    return tick
  }
  return { html, pts, tickAt }
}
