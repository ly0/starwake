import { globeDirectory, globeMarks, openSurface } from './landglobe.js'
import { surveyFrame } from './surveyframe.js'
import { siteLabel } from './fieldnames.js'
import { placard, tagHit } from './factorymark.js'
import { orbitPlot } from './landring.js'
import { surveyTracts } from './monumentsurvey.js'
import { workSlot, haulRoute } from './landworks.js'
import { surveyDots, nearestSite, locateStation } from './landports.js'
import { stars, num, dots, limited } from './chartkit.js'
import { worldPlate } from './worldplate.js'
import { plate } from './skycontrol.js'
import { worlds } from './regions.js'
import { seaChart, outerDigits, reachMix } from './reach.js'

const terrainKind = [0, 7, 4, 0, 3, 1, 2, 6, 5, 4]
const pi2 = Math.PI * 2
const clamp = (v) => limited(v, 0, 10000)
const kindOf = (q) => (q.sector < 4096 ? stars[q.sector].ways[q.planet + 4][4] : terrainKind[q.climate])
function starFor(q) {
  if(q.sector<4096)return stars[q.sector]
  const chart=seaChart(q.sector,q.worlds)
  return {...chart,star:stars[chart.observer].star}
}
export function strongest(q) {
  let point = 0
  for (let i = 1; i < q.field.length; i++) if (q.field[i] > q.field[point]) point = i
  return q.field.length
    ? [Math.round((10000 * ((point % 32) + 0.5)) / 32), 500 * (Math.floor(point / 32) + 0.5)]
    : [5000, 5000]
}
export function density(q, x, y) {
  if (!q.field.length) return 0
  const a = x * 0.0032 - 0.5,
    b = y * 0.002 - 0.5
  const i = Math.floor(a),
    j = Math.floor(b),
    v = a - i,
    u = b - j
  const at = (k, l) => q.field[limited(k, 0, 31) + 32 * limited(l, 0, 19)]
  return (
    (at(i, j) * (1 - v) + at(i + 1, j) * v) * (1 - u) + (at(i, j + 1) * (1 - v) + at(i + 1, j + 1) * v) * u
  )
}
export function drawHeads(f, cnt) {
  return Array.from({ length: cnt }, (_, i) => {
    const a = (pi2 * i) / cnt,
      r = cnt > 1 ? 250 + cnt * 40 : 0
    return [clamp(f.point[0] + Math.trunc(r * Math.cos(a))), clamp(f.point[1] + Math.trunc(r * Math.sin(a)))]
  })
}
const cache = new WeakMap()
const ramp = [
  [4, 18, 33],
  [9, 36, 67],
  [22, 75, 107],
  [52, 161, 178],
  [135, 226, 194],
  [255, 198, 98],
  [255, 120, 64],
  [255, 249, 226],
]
function heatMap(el, q) {
  if (!q.field.length) return
  const key = q.sector + '-' + q.planet + '-' + q.raw + '-' + q.field.join('.')
  let heat = cache.get(el)
  if (heat?.key === key) return heat.buf
  const buf = document.createElement('canvas')
  const dim = 384
  buf.width = buf.height = dim
  const ctx = buf.getContext('2d'),
    out = ctx.createImageData(dim, dim),
    data = out.data
  for (let row = 0, k = 0; row < dim; row++) {
    for (let col = 0; col < dim; col++) {
      const n = density(q, (10000 * col) / dim, (10000 * row) / dim)
      const p = limited((n - 9) * 0.074, 0, 6.999),
        lo = Math.floor(p),
        t = p - lo
      const contour = n % 10 < 0.6 ? 18 : 0
      for (let i = 0; i < 3; i++) data[k++] = ramp[lo][i] * (1 - t) + ramp[lo + 1][i] * t + contour
      data[k++] = 255
    }
  }
  ctx.putImageData(out, 0, 0)
  cache.set(el, { key, buf })
  return buf
}
function scene(el, source) {
  const w = el.clientWidth,
    h = el.clientHeight
  const d = Math.min(2, devicePixelRatio || 1)
  if (!w || !h) return
  const stamp = JSON.stringify([source, w, h, d])
  if (el._print === stamp && el.width === Math.round(w * d) && el.height === Math.round(h * d)) return
  el._print = stamp
  el.width = Math.round(w * d)
  el.height = Math.round(h * d)
  const g = el.getContext('2d')
  g.scale(d, d)
  g.fillStyle = '#04101c'
  g.fillRect(0, 0, w, h)
  function line(...coords) {
    const [color, width, ...pairs] = coords
    g.beginPath()
    for (let i = 0; i + 1 < pairs.length; i += 2) g.lineTo(pairs[i], pairs[i + 1])
    g.lineWidth = width
    g.strokeStyle = color
    g.stroke()
  }
  function ring(x, y, r, bg = '', stroke = '', n = 1) {
    g.beginPath()
    g.arc(x, y, r, 0, pi2)
    if (bg) {
      g.fillStyle = bg
      g.fill()
    }
    if (stroke) {
      g.lineWidth = n
      g.strokeStyle = stroke
      g.stroke()
    }
  }
  function text(t, x, y, color = '#e7f6ff', font = '12px system-ui', align = 'left') {
    g.font = font
    g.textAlign = align
    g.lineJoin = 'round'
    g.lineWidth = 3
    g.strokeStyle = '#04121dea'
    g.strokeText(t, x, y)
    g.fillStyle = color
    g.fillText(t, x, y)
  }
  return { g, w, h, line, ring, text }
}
function sunlight(q, angle) {
  const a = starFor(q),
    [sx, sy, sz] = a.bodies[q.planet - 1]
  const turn = Math.atan2(-sy, -sx) + 0.62 + angle
  const tilt = 0.26 + Math.atan2(-sz, Math.hypot(sx, sy))
  const ax = Math.cos(turn),
    ay = Math.sin(turn),
    cp = Math.cos(tilt),
    sp = Math.sin(tilt)
  return { right: [-ay, ax, 0], down: [sp * ax, sp * ay, -cp], toward: [cp * ax, cp * ay, sp] }
}
function globe(el, c, q, mini = false, model) {
  const { v } = c
  const range = !mini && v.landTab === 'ring' && q.district?.title.owner
  const chart = !mini && !range && globeDirectory(q, v, model)
  // The board can update while the picture remains unchanged. Repaint
  // against the newest copy when an image arrives or a gesture continues.
  el._spherePaint = () => globe(el, c, q, mini, model)
  const canvas = scene(el, ['p', q.sector, q.planet, v.spin, mini, range && [v.ringSlot, q.district.ring],
    chart && [v.globePitch, chart.selected.key, chart.rows]])
  if (!canvas) return
  const { g, w, h, line, ring, text } = canvas
  const redraw = () => {
    if (el.isConnected) {
      el._print = null
      el._spherePaint()
    }
  }
  if (!mini) {
    const sky = g.createRadialGradient(w * 0.3, h * 0.6, 0, w * 0.14, h * 0.15, w)
    sky.addColorStop(0, '#244456')
    sky.addColorStop(0.6, '#0b1927')
    sky.addColorStop(1, '#020915')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < w; i++) {
      g.fillStyle = 'rgba(165,205,243,' + (0.13 + (i % 11) * 0.036) + ')'
      g.fillRect(reachMix(q.sector, i) % w, reachMix(i, q.planet) % h, i % 17 ? 0.85 : 1.6, 1)
    }
  }
  const x = w * 0.5,
    y = h * 0.49,
    r = Math.min(w, h) * (mini ? 0.461 : range ? 0.236 : 0.369)
  const handle = starFor(q),
    i = q.planet + 4,
    ang = v.spin || 0
  const survey = chart && surveyFrame(handle.id, i, chart.selected.point, ang, v.globePitch || 0)
  if (!worldPlate(g, handle, i, survey ? survey.frame : sunlight(q, ang), x, y, r, w, h, redraw, !mini)) {
    const bg = g.createRadialGradient(x - r * 0.38, y - r * 0.26, r * 0.04, x, y, r)
    bg.addColorStop(0, '#96c8e8')
    bg.addColorStop(0.7, '#234665')
    bg.addColorStop(1, '#030912')
    ring(x, y, r, bg, '#458caa')
    const photo = plate(worlds[kindOf(q)].map, redraw)
    if (photo.naturalWidth) {
      g.save()
      g.clip()
      g.globalCompositeOperation = 'overlay'
      g.drawImage(photo, x - 1.6 * r, y - r, 3.8 * r, 2 * r)
      g.restore()
    }
  }
  if (mini) return
  g.setLineDash([4, 7])
  ring(x, y, r + 11, '', '#abdef34c')
  g.setLineDash([])
  for (let i = 0; i < 64; i++) {
    const a = (pi2 * i) / 64,
      u = Math.cos(a),
      d = Math.sin(a)
    line(
      '#9ccee363',
      0.85,
      x + u * (r + 15),
      y + d * (r + 15),
      x + u * (r + (i % 8 ? 18 : 23)),
      y + d * (r + (i % 8 ? 18 : 23)),
    )
  }
  const name = q.name + ' ' + outerDigits[q.planet]
  text(name, 14, 24, '#d7effe', '15px system-ui')
  text(num(q.radius) + ' km   ·   ' + q.worlds[q.planet - 1][2] + ' 颗卫星', 14, h - 15, '#b2c9dc')
  if (range) return orbitPlot(el, c, q.district, canvas, x, y, r)
  const px = x - r * Math.sin(ang) * 0.76,
    py = y - r * 0.16
  const hit = chart && globeMarks(canvas, chart, survey, x, y, r)
  if (!chart && Math.cos(ang) >= 0) {
    ring(px, py, 5, '#55f0d93a', '#a4ffed', 1)
    ring(px, py, 1.7, '#d4fff9')
    const dx = px < w * 0.63 ? 1 : -1
    line('#c2f3ff99', 1, px + dx * 4, py - 3, px + dx * 26, py - 27, px + dx * 54, py - 27)
    text(
      q.colony ? '已设殖民地' : '地表测区',
      px + dx * 29,
      py - 32,
      '#d3fbf4',
      '12px system-ui',
      dx === 1 ? 'left' : 'right',
    )
  }
  // Redrawing the planet installs fresh handlers, including on a texture
  // load. Keep the pointer origin on the canvas until the gesture ends.
  el.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return
    el._sphereDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, spin: ang, pitch: v.globePitch || 0 }
    el.setPointerCapture(e.pointerId)
  }
  el.onpointermove = e => {
    const grab = el._sphereDrag
    if (grab?.id !== e.pointerId) return
    const dx = e.clientX - grab.x, dy = e.clientY - grab.y
    if (!grab.moved && Math.hypot(dx, dy) <= 6) return
    grab.moved = true
    v.spin = grab.spin + dx * 0.011
    if (chart) {
      const middle = (chart.selected.point[1] - 5000) * Math.PI / 10000
      v.globePitch = limited(grab.pitch + dy * 0.011, middle - Math.PI / 2, middle + Math.PI / 2)
    }
    if (el._sphereTick) return
    el._sphereTick = requestAnimationFrame(() => {
      el._sphereTick = 0
      if (el.isConnected) el._spherePaint()
    })
  }
  el.onpointerup = e => {
    const grab = el._sphereDrag
    if (grab?.id !== e.pointerId) return
    el._sphereDrag = null
    if (grab.moved) return c.refresh()
    if (!hit || Math.hypot(e.clientX - grab.x, e.clientY - grab.y) > 6) return
    const box = el.getBoundingClientRect()
    const row = hit(e.clientX - box.left - el.clientLeft, e.clientY - box.top - el.clientTop)
    if (row) openSurface(c, q, row)
  }
  el.onpointercancel = el.onlostpointercapture = () => { el._sphereDrag = null }
  el.onclick = null
  el.onwheel = null
}
function terrain(el, c, q, model) {
  const { v } = c
  const { pos, selected, heads } = model
  const registry = model.tab === 'title'
  const plot = registry ? null : q.colony
  const origin = v.mapAnchor || plot?.pins[0].point || [5000,5000]
  const level = v.mapZoom || (plot ? 4 : 1)
  const canvas = scene(el, [
    'r',
    model.tab,
    q.sector,
    q.planet,
    q.raw,
    q.field,
    origin,
    level,
    selected?.id,
    pos,
    heads,
    q.colony?.pins,
    q.colony?.links,
    q.colony?.routes,
    model.tab === 'works' ? [q.district, v.districtSlot] : null,
    q.district?.works?.map(w => w?.built && w.status),
    ['ports','title'].includes(model.tab) ? [q.district, v.districtSlot, v.board.time >= q.district?.opened] : null,
    v.heat,
  ])
  if (!canvas) return
  const { g, w, h, line, ring, text } = canvas
  const unit = (Math.min(w, h) * level) / 10000
  const dx = w / 2 - unit * origin[0],
    dy = h / 2 - unit * origin[1],
    size = 10000 * unit
  const project = (p) => [dx + p[0] * unit, dy + p[1] * unit]
  const back = (x, y) => [clamp(Math.round((x - dx) / unit)), clamp(Math.round((y - dy) / unit))]
  const photo = plate(worlds[kindOf(q)].map, () => {
    if (el.isConnected) {
      el._print = null
      terrain(el, c, q, model)
    }
  })
  g.fillStyle = '#061524'
  g.fillRect(0, 0, w, h)
  g.save()
  g.beginPath()
  g.rect(dx, dy, size, size)
  g.clip()
  if (photo.naturalWidth) {
    const n = Math.min(photo.naturalWidth, photo.naturalHeight)
    const offset = Math.round((photo.naturalWidth - n) * (reachMix(q.sector, q.planet) / 4294967296))
    g.globalAlpha = 0.86
    g.drawImage(photo, offset, 0, n, n, dx, dy, size, size)
  }
  const heat = heatMap(el, q)
  if (heat) {
    g.globalAlpha = v.heat === 'off' ? 0.09 : registry ? 0.36 : 0.69
    g.drawImage(heat, dx, dy, size, size)
    if (photo.naturalWidth) {
      g.globalAlpha = 0.51
      g.globalCompositeOperation = 'overlay'
      g.drawImage(photo, dx, dy, size, size)
    }
  }
  g.restore()
  const step = level >= 6 ? 250 : level >= 3 ? 500 : 1000
  for (let j = 0; j <= 10000; j += step) {
    const x = dx + unit * j,
      y = dy + unit * j,
      l = j % (step * 2) ? '#dcfbff1c' : '#dcfbff38'
    line(l, 0.7, x, dy, x, dy + size)
    line(l, 0.7, dx, y, dx + size, y)
  }
  g.strokeStyle = '#abecf169'
  g.strokeRect(dx + 0.5, dy + 0.5, size - 1, size - 1)
  const pins = plot?.pins || []
  const pinAt = (id) => pins.find((f) => f.id === id)
  function segment(a, b, col, n) {
    line('#061320a6', n + 2, ...project(a), ...project(b))
    line(col, n, ...project(a), ...project(b))
  }
  for (const [i, e] of (plot?.links || []).entries()) {
    const l = q.usage.links[i]
    segment(pinAt(e.a).point, pinAt(e.b).point, l.used > l.max * 0.85 ? '#ffaf78' : '#b2f8ff', 1.7)
  }
  for (const r of plot?.routes || [])
    for (let i = 1; i < r.path.length; i++) {
      const a = project(pinAt(r.path[i - 1]).point),
        b = project(pinAt(r.path[i]).point)
      const x = 0.47 * a[0] + 0.53 * b[0],
        y = 0.47 * a[1] + 0.53 * b[1],
        t = Math.atan2(b[1] - a[1], b[0] - a[0])
      g.save()
      g.translate(x, y)
      g.rotate(t)
      g.fillStyle = '#e5ffff'
      g.beginPath()
      g.moveTo(6, 0)
      g.lineTo(-4, -4)
      g.lineTo(-4, 4)
      g.fill()
      g.restore()
    }
  for (const f of pins) {
    const points = selected?.id === f.id && heads ? heads : f.heads || []
    for (const [n, p] of points.entries()) {
      segment(f.point, p, '#ffe29e', 1)
      const [x, y] = project(p)
      ring(x, y, 8, '#523e18c2', '#ffeba2')
      text(n + 1, x, y + 3.5, '#fff6c1', '10px monospace', 'center')
    }
  }
  const symbol = {
    center: '指',
    storage: '仓',
    ecu: '采',
    basic: '初',
    advanced: '高',
    tech: '精',
    pad: '港',
  }
  for (const f of pins) {
    const [x, y] = project(f.point),
      active = selected?.id === f.id
    const color = active ? '#ffde8a' : f.next ? '#76efce' : '#d0e6f8'
    ring(x, y, active ? 17 : 14, '#04131ded', color, active ? 2 : 1)
    if (active) ring(x, y, 21, '', '#fdd18294')
    text(symbol[f.kind], x, y + 5, color, 'bold 13px system-ui', 'center')
    text('#' + f.id, x, y - 18, '#e2f4ff', '11px monospace', 'center')
  }
  if (model.tab === 'works') haulRoute(canvas,q,v,project)
  if (['ports','title'].includes(model.tab) && q.district) surveyDots(canvas, q.district, v, project)
  const [x, y] = project(pos)
  if (registry) {
    const entries = [...(q.district?.title.estates || [])]
    if (q.colony && !q.estate) entries.push({center:q.colony.pins[0].point})
    const written=[]
    for (const e of entries) {
      const [u,z] = project(e.center)
      if (u<0 || z<0 || u>w || z>h) continue
      if (written.some(p=>Math.hypot(p[0]-u,p[1]-z)<22)) continue
      written.push([u,z])
      g.save()
      g.translate(u,z)
      g.rotate(Math.PI/4)
      g.fillStyle='#0a202df0'
      g.strokeStyle='#ffce7c'
      g.fillRect(-6,-6,12,12)
      g.strokeRect(-6,-6,12,12)
      g.restore()
      text(e.id ? '园区 #'+e.id : '个人指挥中心',u,z+23,'#ffdfa8','bold 12px system-ui','center')
    }
  } else ring(x, y, 6, '#fff0b344', '#fff6bd', 1.2)
  if (!registry) for (const dx of [-1, 1]) {
    line('#fff9dd', 1.4, x + dx * 10, y, x + dx * 16, y)
    line('#fff9dd', 1.4, x, y + dx * 10, x, y + dx * 16)
  }
  const scale = 10 ** Math.floor(Math.log10((q.radius * 0.2) / (level * 4)))
  const span = ((scale * 50000) / q.radius) * unit
  line('#e4f3fa', 1.4, 14, h - 19, 14, h - 14, 14 + span, h - 14, 14 + span, h - 19)
  text(num(scale) + ' km', 14, h - 24, '#d8eff8', '11px monospace')
  text('×' + dots(level, 1), w - 12, h - 14, '#e5f3ff', '12px monospace', 'right')
  text('X ' + pos[0] + '  Y ' + pos[1], 12, 20, '#e5f5ff', '12px monospace')
  if (q.survey)
    text('丰度 ' + dots(density(q, ...pos), 0) + '%', w - 12, 20, '#ffefc4', '12px system-ui', 'right')
  // The plant is at the port end of the haul, not at the material sample.
  const plants = []
  let installation
  const outlines=[]
  if (selected && model.tab==='control' && v.attach!=='head') {
    for(const f of pins) {
      const [x,y]=project(f.point)
      outlines.push([x-21,y-28,42,52])
    }
    for (const p of heads||[]) {
      const [x,y]=project(p)
      outlines.push([x-11,y-11,22,22])
    }
    installation=placard(g,w,h,project(selected.point),0,'',outlines,23,27,
      {kind:selected.kind,name:siteLabel({kind:selected.kind,pin:selected.id,estate:q.estate})})
  }
  if (q.district && !['build','lines','customs'].includes(model.tab)) {
    const busy = outlines, seen = new Set()
    const slots = q.district.works || []
    const selected = workSlot(q,v)
    const order = model.tab === 'works' ? [selected] : [selected,...slots.keys()]
    for (const i of order) {
      const a = slots[i]
      if (!a?.built) continue
      const pad = q.district.pads[i]
      if (seen.has(pad)) continue
      seen.add(pad)
      const point = project(a.point)
      const [x,y] = point
      busy.push([x-40,y-39,80,78])
      if (a.line?.site && model.tab === 'works') {
        const [u,z] = project(a.line.site)
        if (Math.hypot(u-x,z-y) > 19) busy.push([u-24,z-14,48,45])
      }
      const label = placard(g,w,h,point,pad,a.status,busy,23,27)
      if (label) plants.push({label,i})
    }
  }
  const hit = (e) => {
    const r = el.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  let drag
  el.onpointerdown = (e) => {
    if (e.button !== 0) return
    drag = hit(e)
    el.setPointerCapture(e.pointerId)
  }
  el.onpointermove = null
  el.onpointercancel = () => {
    drag = null
  }
  el.onpointerup = (e) => {
    if (!drag) return
    const [x, y] = hit(e),
      [a, b] = drag
    drag = null
    if (Math.hypot(x - a, y - b) > 7) {
      v.mapAnchor = back(w / 2 + a - x, h / 2 + b - y)
      return c.refresh()
    }
    if (tagHit(installation,x,y)) {
      v.mapAnchor=selected.point
      v.mapZoom=Math.max(4,level)
      return c.refresh()
    }
    const factory = plants.find(v => tagHit(v.label,x,y))
    if (factory) {
      locateStation(v,q,factory.i)
      Object.assign(v,{landTab:'works',minePoint:null,attach:'',heat:'on',mapZoom:10})
      if (q.district.works[factory.i].line) v.stratum=q.district.works[factory.i].line.raw
      c.need()
      return c.refresh()
    }
    if (model.tab === 'works') {
      if (q.district.works[workSlot(q,v)].built) return
      v.minePoint = back(x,y)
      return c.need()
    }
    if ((registry || model.tab === 'ports') && q.district) {
      const i = nearestSite(q.district, project, x, y)
      if (i >= 0) {
        locateStation(v, q, i)
        v.landTab='ports'
        return c.refresh()
      }
    }
    if (registry) return
    const hot = pins
      .map((f) => ({ f, d: Math.hypot(...project(f.point).map((k, i) => k - [x, y][i])) }))
      .sort((a, b) => a.d - b.d)[0]
    if (hot?.d < 16 && v.attach !== 'head') {
      v.pin = hot.f.id
      v.drawn = null
      if (!['build', 'lines', 'customs'].includes(v.landTab)) v.landTab = 'control'
    } else {
      v.place = back(x, y)
      if (v.fields) {
        delete v.fields.placeX
        delete v.fields.placeY
      }
      if (v.attach === 'head' && heads?.length) {
        v.drawn = heads.map((a, i) => (i === v.headEdit ? v.place : a))
        v.headEdit = ((v.headEdit || 0) + 1) % heads.length
      }
    }
    c.refresh()
  }
  el.onwheel = (e) => {
    e.preventDefault()
    const [x, y] = hit(e),
      z = limited(level * (e.deltaY < 0 ? 1.5 : 2 / 3), 1, 24),
      anchor = back(x, y)
    v.mapZoom = z
    v.mapAnchor = anchor.map((a, i) => clamp(Math.round(a - ((a - origin[i]) * level) / z)))
    c.refresh()
  }
  el.onkeydown = (e) => {
    const delta = { ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1] }[e.key]
    if (!delta) return
    e.preventDefault()
    const at = pos.map((x, i) => clamp(x + delta[i] * (e.shiftKey ? 1 : 25)))
    if (model.tab === 'works') {
      if (q.district.works[workSlot(q,v)].built) return
      v.minePoint = at
      return c.need()
    }
    v.place = at
    c.refresh()
  }
}
export function landMap(el, c, q, model) {
  const { v } = c
  const mini = document.querySelector('.ct-bodydisc')
  if (mini) globe(mini, c, q, true)
  if (model.tab === 'ring' || v.globe === 'on' || q.climate === 9) return globe(el, c, q, false, model)
  if (model.tab === 'monuments') return surveyTracts(el, c, q, scene)
  v.globeLot = ''
  v.globePitch = 0
  v.spin = 0
  terrain(el, c, q, model)
}
