import { crossRadius, levelText, skyBearing } from './spatial.js'
// Draw actual, currently visible contacts in the final kilometres of the
// orbital view. All map hit areas and text are in CSS pixels, while
// circles, retraced courses and the ruler are in server kilometres.
import { icon, pathData, kinds, color, escapeHTML as esc } from './icons.js'
import { fly, go } from './controls.js'
import { disc, line, label, fonts, frost, gold, light, reticle, tooltip } from './skycontrol.js'
import { localFrame, metricStep, measure, relative } from './nearspace.js'
import { outline } from './outlines.js'
import { shipCode } from './timetable.js'

const shapeCache = new Map()
function emblem(c, p, x, y, size, ink) {
  const key = p.me ? 'ship' : p.e.kind
  if (!shapeCache.has(key)) shapeCache.set(key, new Path2D(pathData(key)))
  const path = shapeCache.get(key)
  c.save()
  c.translate(x - size / 2, y - size / 2)
  c.scale(size / 24, size / 24)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.strokeStyle = '#000d17'
  c.lineWidth = 5
  c.stroke(path)
  c.lineWidth = 1.9
  c.strokeStyle = ink
  c.stroke(path)
  c.restore()
}
export function graticule(c, w, h, x, y, k) {
  const step = metricStep(k, 48),
    d = step * k
  const zero = (a) => ((a % d) + d) % d
  for (let i = zero(x); i < w; i += d) {
    const main = Math.round((i - x) / d) % 5 === 0
    line(c, i, 0, i, h, main ? '#7fa7c126' : '#7fa7c110', 1)
    for (let j = zero(y); j < h; j += d) {
      line(c, i - 1.85, j, i + 1.85, j, '#a4cae040', 0.8)
      line(c, i, j - 1.85, i, j + 1.85, '#a4cae040', 0.8)
    }
  }
  for (let j = zero(y); j < h; j += d)
    line(c, 0, j, w, j, Math.round((j - y) / d) % 5 === 0 ? '#7fa7c126' : '#7fa7c110', 1)
}
// Rings are centred on the local installation, independent of panning.
export function approach(c, w, h, x, y, k, kind, height = 0, rim=0) {
  const gates = kind === 'gate',
    radius = gates ? 2.5 : kind === 'station' ? 1 : 0
  const arcs = gates
    ? [
        [2.5, '过门'],
        [10, '自动导航'],
        [12, '离门'],
      ]
    : radius
      ? [
          [1, '停靠'],
          [5, '距站'],
          [10, '距站'],
        ]
      : [
          [5, '距离'],
          [10, '距离'],
        ]
  const tint = gates ? '#c4acf9' : frost
  const visibleRadius = crossRadius(radius+rim, height)
  if (visibleRadius && visibleRadius * k < 3500) disc(c, x, y, visibleRadius * k, tint + '0c')
  for (const [km, title] of arcs) {
    const cut = km === radius ? visibleRadius : gates ? crossRadius(km+rim,height) : km
    if (cut === null) continue
    const r = cut * k
    if (r < 9 || r > Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + 2 || r > 60000) continue
    c.save()
    if (km !== radius) c.setLineDash([4, 6])
    disc(c, x, y, r, tint + (km === radius ? '9e' : '49'), km === radius ? 1.4 : 1)
    c.restore()
    if (r < (km === radius ? 31 : 62)) continue
    const a = gates ? -0.77 : -0.94
    const u = x + r * Math.cos(a),
      v = y + r * Math.sin(a)
    if (u + 80 > w - 55 || v < 86 || u < 12 || v > h - 85) continue
    const tag = cut !== km ? title + ' · 本层 ' + measure(cut) : title + ' ' + measure(km)
    line(c, u, v, u + 7, v - 6, tint + '8c', 0.9)
    label(c, tag, u + 10, v - 6, tint, 10.5, 450)
  }
}
function compass(c, w, h, pilot) {
  if (w < 510 || h < 385) return
  const x = w - 39,
    y = h - 45
  disc(c, x, y, 20, '#aac9e141', 0.7)
  line(c, x - 19, y, x + 19, y, '#a6c8e54d')
  line(c, x, y - 18, x, y + 19, '#a6c8e54d')
  label(c, 'N', x, y - 26, '#bad1e5', 10, 500, 'center')
  const n = Math.hypot(pilot.u - w / 2, pilot.v - h / 2)
  if (n > 3) {
    const dx = (pilot.u - w / 2) / n,
      dy = (pilot.v - h / 2) / n
    line(c, x, y, x + dx * 14, y + dy * 14, frost, 1.5)
    disc(c, x + dx * 14, y + dy * 14, 2, frost)
  }
}
const place = (e, p) =>
  p.me ? '本舰' : e.kind === 'trader' && e.id.startsWith('pc') ? e.id.slice(2) : e.name
const contains = (box, x, y) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]
const intersect = (a, b) => !(a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1])
function tags(c, w, h, visible, bans, labels) {
  const reserve = [...bans, ...visible.map(({ u, v, r }) => [u - r, v - r, u + r, v + r])]
  const touch = w < 460
  for (const p of visible) {
    const { u, v, r, active, ink, e } = p
    if (!active && !p.me && !p.hub && touch && labels.length >= 4) continue
    let text = place(e, p)
    if (text.length > 16) text = text.slice(0, 15) + '…'
    if (p.z) text += ' · ' + levelText(p.z)
    const size = p.hub || active || p.me ? 12 : 11
    c.font = '500 ' + size + 'px ' + fonts
    const dx = c.measureText(text).width + 11
    const order = p.me
      ? [
          [-1, 0],
          [-1, 1],
          [-1, -1],
          [1, 1],
          [1, -1],
          [1, 0],
        ]
      : [
          [1, 0],
          [1, -1],
          [1, 1],
          [-1, 0],
          [-1, 1],
          [-1, -1],
        ]
    for (const [a, b] of order) {
      const tx = u + a * (r + 4 + Math.abs(b) * 6) - (a < 0 ? dx : 0),
        ty = v + b * (r + 11)
      const box = [tx, ty - 9, tx + dx, ty + 9]
      if (
        tx < 3 ||
        tx + dx > w - 6 ||
        ty < 13 ||
        ty > h - 16 ||
        reserve.some((x) => intersect(x, box))
      )
        continue
      reserve.push(box)
      if (b) line(c, u + a * r * 0.68, v + b * r * 0.68, u + a * (r + 10), ty, ink + '7a', 0.9)
      c.fillStyle = active ? '#342b1cde' : '#05101bba'
      c.fillRect(tx, ty - 9, dx, 18)
      label(c, text, tx + 5, ty, ink, size, 500)
      labels.push({ box, p })
      break
    }
  }
}

function traceStore() {
  const lines = new Map()
  let way = -1,
    last = -1
  function ingest(frame) {
    if (frame.way !== way || frame.sampled - last > 1850 || frame.sampled < last) lines.clear()
    if (frame.sampled === last && frame.way === way) return
    last = frame.sampled
    way = frame.way
    const seen = new Set()
    for (const { e, x, y } of frame.points) {
      seen.add(e.id)
      if (!lines.has(e.id)) lines.set(e.id, [])
      const series = lines.get(e.id),
        tail = series.at(-1)
      if (tail && Math.hypot(tail.x - x, tail.y - y) > 3.8) series.length = 0
      series.push({ x, y, at: last })
      while (series.length > 1 && series[0].at < last - 5000) series.shift()
    }
    for (const key of lines.keys()) if (!seen.has(key)) lines.delete(key)
  }
  function course(id) {
    const series = lines.get(id)
    if (!series?.length) return
    const at = series.at(-1)
    for (let j = series.length - 2; j >= 0; j--) {
      const old = series[j]
      if (at.at - old.at > 1000) break
      if (Math.hypot(at.x - old.x, at.y - old.y) > 0.018)
        return Math.atan2(at.y - old.y, at.x - old.x)
    }
  }
  function draw(c, id, project, tint) {
    const series = lines.get(id)
    if (!series || series.length < 2) return
    let [x, y] = project(series[0])
    for (const q of series.slice(1)) {
      const [u, v] = project(q)
      const t = Math.max(0, 1 - (last - q.at) / 5000)
      c.save()
      c.globalAlpha *= 0.12 + 0.75 * t
      line(c, x, y, u, v, tint, 1.4 * t + 0.4)
      if (t < 0.98 && q.at % 1000 < 200) disc(c, u, v, 1.35, tint)
      c.restore()
      x = u
      y = v
    }
  }
  return { ingest, draw, course }
}

export function nearPlot(element, star, s) {
  const baseline = element.querySelector('.near-baseline')
  const ruler = element.querySelector('.sky-tools [data-lens=range]')
  let origin = ''
  function measureFrom() {
    if (!live) return
    if (origin) origin = ''
    else if (live.points.some((p) => p.e.id === selected)) origin = selected
  }
  const card = element.querySelector('.near-info'),
    hint = element.querySelector('.near-address')
  const tip = element.querySelector('.sky-tip')
  const path = traceStore()
  let live = null,
    selected = '',
    picked = [],
    labels = [],
    hot = '',
    enabled = false,
    latest,
    waiting = '',
    retired = ''
  const current = () => localFrame(s, star.id)
  const name = (p) => (p.me ? '本舰' : p.e.name)
  function clear() {
    delete card.dataset.tracked
    delete card.dataset.id
    delete card.dataset.asset
    delete card.dataset.contact
    delete card.dataset.km
    enabled = false
    live = null
    selected = ''
    hot = ''
    retired = ''
    waiting = ''
    card.hidden = true
    hint.hidden = true
    baseline.hidden = true
    origin = ''
    delete element.dataset.near
  }
  function choose(id) {
    if (!live?.points.some((p) => p.e.id === id)) return
    selected = id
    retired = ''
    waiting = ''
  }
  function read(p) {
    const target = p.e
    const source = live.points.find((u) => u.e.id === origin)
    const q = relative(source || live.pilot, p)
    const service = s.scene.lines?.find((l) => shipCode(l) === target.id)
    const txt = source
      ? '从 ' + name(source)
      : p.me
        ? target.docked
          ? '已停靠'
          : '本舰至' + live.center.e.name
        : kinds[target.kind] || '信号'

    const nav =
      p.me || target.docked
        ? ''
        : fly('focusTarget', icon('focus', 15) + ' 查看', target.id, 'small primary')
    const more = service ? go('cargo', '班次', { tab: 'packets', line: service.code }, 'small') : ''
    const id = target.id + (service?.code || '') + Number(!!target.docked)
    if (card.dataset.contact !== id) {
      card.dataset.contact = id
      card.innerHTML = `<button type="button" class="near-previous" data-near="-1" title="上一目标" aria-label="上一目标">${icon('left', 15)}</button><button type="button" class="near-identity" data-zoom-contact title="放大跟踪，再按回到近场"><b></b><small></small></button>
       <div class="near-quantity"><b></b><small></small></div>
       ${nav}${more}
       <button type="button" data-near="1" title="下一目标" aria-label="下一目标">${icon('right', 15)}</button>`
    }
    const set = (sel, text) => {
      const n = card.querySelector(sel)
      if (n.textContent !== text) n.textContent = text
    }
    const d = p.me && !source ? relative(live.pilot, live.center) : q
    set('.near-identity b', name(p))
    set('.near-identity small', txt + (d.center ? ' · 距门缘' : '') + (d.z ? ' · ' + levelText(d.z) : ''))
    set('.near-quantity b', measure(d.km))
    set('.near-quantity small', skyBearing(d))
    card.dataset.id = target.id
    card.dataset.km = d.km.toFixed(6)
    card.title = name(p) + '　' + txt + '　' + measure(d.km) + (d.center ? ' 至门缘　' + measure(d.center) + ' 至门心' : '') + (d.z ? '　' + levelText(d.z) : '')
    ruler.classList.toggle('enabled', !!source)
    baseline.hidden = !source
    if (source) {
      const text =
        name(source) +
        ' → ' +
        (source === p ? '选择第二个目标' : name(p) + '　' + (q.center ? '距门缘 ' : '') + measure(q.km)) +
        '　×'
      if (baseline.textContent !== text) baseline.textContent = text
    }
    card.hidden = false
  }
  function refresh(l) {
    if (!live || l.way !== live.way) {
      selected = l.center.e.id
      hot = ''
      retired = ''
      origin = ''
    }
    live = l
    if (origin && !l.points.some((p) => p.e.id === origin)) origin = ''
    if (waiting && l.points.some((p) => p.e.id === waiting)) choose(waiting)
    const target = l.points.find((p) => p.e.id === selected)
    if (target) {
      retired = ''
      latest = target
      read(target)
    } else if (latest) {
      if (retired !== selected) {
        retired = selected
        ruler.classList.remove('enabled')
        baseline.hidden = true
        const service = s.scene.lines?.find((m) => shipCode(m) === selected)
        delete card.dataset.contact
        delete card.dataset.id
        delete card.dataset.km
        card.innerHTML = `<div class="near-identity"><b>${esc(name(latest))}</b><small>已离开本地航区</small></div>
        ${service ? go('cargo', '班次', { tab: 'packets', line: service.code }, 'small') : ''}
        <button type="button" data-near="1" title="下一目标" aria-label="下一目标">${icon('right', 15)}</button>`
        card.title = '目标已经离场'
      }
    }
  }
  function cycle(dir) {
    if (!live) return
    const seq = live.points
      .slice()
      .sort(
        (a, b) =>
          Number(b.hub) - Number(a.hub) ||
          Number(b.me) - Number(a.me) ||
          a.e.id.localeCompare(b.e.id),
      )
    const n = seq.findIndex((p) => p.e.id === selected)
    choose(seq[(n + seq.length + dir) % seq.length].e.id)
  }
  function draw(c, { frame, x, y, k, w, h, anchor, service, hubOnly }) {
    enabled = true
    element.dataset.near = 'true'
    if (hubOnly) {
      selected = frame.center.e.id
      retired = ''
      waiting = ''
    } else if (!live && service) waiting = 'pc' + service.code
    refresh(frame)
    hint.hidden = false
    const title = frame.center.e.name
    const location = title + '　/　近场' + (frame.pilot.z ? ' · ' + levelText(frame.pilot.z) : '')
    if (hint.textContent !== location) hint.textContent = location
    hint.title = title + ' · 实时位置来自服务器，图标为标识'
    path.ingest(frame)
    c.save()
    c.fillStyle = '#030d19a3'
    c.fillRect(0, 0, w, h)
    graticule(c, w, h, x, y, k)
    const rim=(frame.center.e.rimM||0)/1000
    approach(c, w, h, x, y, k, frame.kind, frame.pilot.z, rim)
    const threshold = frame.kind === 'gate' ? 2.5+rim : frame.kind === 'station' ? 1 : 0
    if (threshold && Math.abs(frame.pilot.z) > threshold)
      label(
        c,
        (threshold > 1 ? '过门' : '停靠') +
          '范围在本层' +
          (frame.pilot.z > 0 ? '下方' : '上方') +
          ' ' +
          measure(Math.abs(frame.pilot.z) - threshold),
        w * 0.5,
        h > 530 ? 86 : 63,
        gold,
        11,
        500,
        'center',
      )
    const project = (p) => [x + p.x * k, y + p.y * k]
    const all = frame.points.map((p) => {
      const [u, v] = project(p)
      const active = p.e.id === selected,
        hover = p.e.id === hot
      const ink = active ? gold : p.me ? '#d5ffff' : hover ? '#fffdf4' : color[p.e.kind] || frost
      const r = active || p.hub ? 14 : p.me ? 12 : 8
      const score = active ? 9 : p.me ? 8 : p.hub ? 7 : hover ? 6 : p.e.kind === 'trader' ? 5 : 4
      return { ...p, u, v, ink, r, active, score }
    })
    const pilot = all.find((p) => p.me),
      dest = all.find((p) => p.active)
    compass(c, w, h, pilot)
    const source = all.find((q) => q.e.id === origin)
    if (source) disc(c, source.u, source.v, source.r + 6, '#9fffbf', 1.5)
    if (dest && (source || !dest.me)) {
      c.save()
      c.setLineDash([4, 4])
      line(
        c,
        (source || pilot).u,
        (source || pilot).v,
        dest.u,
        dest.v,
        source ? '#a5ffde' : gold + '9e',
        source ? 1.6 : 1.1,
      )
      c.restore()
    }
    const visible = all
      .filter((p) => p.u > -20 && p.u < w + 20 && p.v > -20 && p.v < h + 20)
      .sort((a, b) => b.score - a.score)
    for (const p of all) path.draw(c, p.e.id, project, p.ink)
    const areas = []
    for (const p of all.slice().sort((a, b) => Number(b.hub) - Number(a.hub))) {
      p.drawing = outline(c, p, star.id, frame.way, s.catalog, k, w, h, path.course(p.e.id))
      if (!p.drawing) continue
      if (p.drawing.ship && p.drawing.length > 18) p.r = Math.min(225, p.drawing.length * 0.57 + 4)
      if (!p.drawing.ship) areas.push(p)
    }
    const chosen = all.find((q) => q.active)
    if (chosen?.drawing) {
      card.dataset.asset = chosen.drawing.key
      if (chosen.drawing.ship && chosen.drawing.length >= 48) {
        const { u, v, r } = chosen
        const size = chosen.drawing.length
        const dy = v + r + 24 < h - 100 ? v + r + 13 : v - r - 22
        if (u - size / 2 > 6 && u + size / 2 < w - 6 && dy > 66) {
          line(c, u - size / 2, dy, u + size / 2, dy, '#8acbe770', 1.1)
          for (const d of [-1, 1]) {
            const x = u + size * 0.5 * d
            line(c, x, dy - 4, x, dy + 4, '#96e4f5', 0.9)
          }
          label(c, '船体全长 ' + measure(size / k), u, dy + 11, '#bae9f2', 11, 450, 'center')
        }
      }
    } else delete card.dataset.asset
    picked = [...visible, ...areas.filter((p) => !visible.includes(p))]
    labels = []
    const bans = [
      [0, 0, Math.min(w - 66, 234), h < 420 ? 70 : 100],
      [0, h - 32, w, h],
      [w - 66, 0, w, 309],
      [
        (w - card.offsetWidth) * 0.5 - 8,
        h - card.offsetHeight - 52,
        (w + card.offsetWidth) * 0.5 + 8,
        h,
      ],
    ]
    if (anchor >= 0 || source) bans.push([0, h - 128, w, h - 65])
    for (const p of [...visible].reverse()) {
      const { active, hub, me, u, v, ink, r } = p
      if (p.e.docked && me && p.e.id !== selected) continue
      if (p.drawing && p.drawing.length > (p.drawing.ship ? 18 : 40)) {
        if (active) reticle(c, u, v, p.drawing.ship ? r + 2 : 13, gold, 0.04)
        if (!p.drawing.ship) {
          disc(c, u, v, 3.5, '#001225')
          disc(c, u, v, 2.4, ink)
        }
        continue
      }
      if (hub || active || me) {
        light(c, u, v, hub ? 39 : 26, ink, 0.33)
        disc(c, u, v, r + 2, ink + '55', 0.9)
      }
      if (active) reticle(c, u, v, r + 4, gold, 0.04)
      else if (p.e.id === hot) disc(c, u, v, r + 4, ink, 1.3)
      if (p.e.id === 'pc' + service?.code) disc(c, u, v, r + 7, '#8affed', 1)
      emblem(c, p, u, v, r * 1.45, ink)
    }
    tags(
      c,
      w,
      h,
      visible.filter((p) => !(p.e.docked && p.me && !p.active)),
      bans,
      labels,
    )
    for (const which of [dest, pilot]) {
      if (!which || visible.includes(which) || (which === pilot && pilot === dest)) continue
      const u = which.u - w / 2,
        v = which.v - h / 2
      const f = Math.min((w / 2 - 24) / Math.abs(u), (h / 2 - 46) / Math.abs(v))
      const x0 = w / 2 + u * f,
        y0 = h / 2 + v * f
      const labelText = which.me ? '本舰' : place(which.e, which)
      label(c, labelText, x0, y0, which.ink, 11, 500, 'center')
      line(
        c,
        x0,
        y0 + 10,
        x0 + (u / Math.hypot(u, v)) * 8,
        y0 + 10 + (v / Math.hypot(u, v)) * 8,
        which.ink,
        1.3,
      )
    }
    c.restore()
  }
  function hit(x, y) {
    const text = labels.find((m) => contains(m.box, x, y))
    if (text) return text.p
    const choices = picked
      .map((p) => ({ p, d: Math.hypot(x - p.u, y - p.v) }))
      .filter(({ p, d }) => d <= p.r + 6)
      .sort((a, b) => a.d - b.d)
    return (
      choices[0]?.p ??
      picked.find(
        (p) =>
          p.drawing &&
          !p.drawing.ship &&
          Math.hypot(x - p.drawing.x, y - p.drawing.y) < p.drawing.length * 0.44,
      )
    )
  }
  function hover(x, y) {
    const p = hit(x, y)
    hot = p?.e.id || ''
    element.querySelector('canvas').classList.toggle('hotspot', !!p)
    if (!p) return tooltip(tip, x, y, '')
    const q = relative(live.pilot, p)
    const text = `<b>${esc(name(p))}</b><small>${measure(q.km)}　${typeof p.e.relativeSpeed === 'number' ? p.e.relativeSpeed.toLocaleString('en-US') + ' m/s' : ''}</small>`
    tooltip(tip, x, y, text)
  }
  return {
    current,
    measureFrom,
    draw,
    hover,
    hit,
    cycle,
    clear,
    choose,
    enabled: () => enabled,
    resetHover: () => {
      hot = ''
    },
    position: () => live?.points.find((p) => p.e.id === selected),
  }
}
