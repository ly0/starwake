import {
  esc,
  icon,
  num,
  tab,
  pair,
  note,
  pads,
  limited,
  dots,
  chooser,
  inSpace,
  empty,
  option,
  form,
} from './chartkit.js'
import { KM_AU, orbitOf, orbitPoint, bearingName } from './astrometry.js'
import { stars } from './galaxy.js'
import { localFrame, starPosition } from './nearspace.js'
import { night, seaAtlas, realmName, reachKind } from './reach.js'
const radius = Math.round(KM_AU * 14.3),
  units = ['AU', 'km'],
  steps = [5, 15, 30, 60, 90, 180, 360]
const names = {
  drone: '无人机',
  probe: '核心探针',
  tracker: '远场探针',
  ship: '舰船',
  structure: '设施',
  gate: '星门',
}
const art = {
  drone: 'drone',
  probe: 'scan',
  tracker: 'scan',
  ship: 'ship',
  structure: 'habitat',
  gate: 'gate',
}
const degrees = Math.PI / 180
const toKm = (u) => (u === 'km' ? 1 : KM_AU)
const time = () => performance.now()
const dir = (a, e) => [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)]
const angles = (p) => [Math.atan2(p[1], p[0]), Math.atan2(p[2], Math.hypot(p[0], p[1]))]
const formatAngle = (x) => dots(x / degrees, 1) + '°'
const config = (v) =>
  (v.beam ??= {
    angle: 360,
    km: radius,
    h: 0,
    e: 0,
    prior: [],
    unit: 'AU',
    show: 'all',
    aim: 'camera',
    pending: true,
  })
const toText = (m) => Number((m.km / toKm(m.unit)).toFixed(m.unit === 'km' ? 0 : 9))
function targets(s) {
  const id = s.scene.sector.id,
    site = orbitOf(s),
    f = localFrame(s, id)
  if (!f) return []
  const eye = starPosition(f, f.pilot),
    way = night(site)
      ? (seaAtlas(id, site)?.atlas || []).filter((a) => !a.j).map((x) => x.way)
      : stars[id].ways.map((_, i) => i)
  const list = way
    .filter((i) => i !== site)
    .map((i) => {
      const delta = orbitPoint(id, i).map((k, j) => k * KM_AU - eye[j])
      const [h, e] = angles(delta)
      return { id: String(i), title: bearingName(s, i, id), h, e, distance: Math.hypot(...delta) / KM_AU }
    })
    .sort((a, b) => a.distance - b.distance)
  const target = f.points.find((o) => o.e.id === s.selected && !o.me)
  if (target) {
    const point = starPosition(f, target)
    const [h, e] = angles(point.map((v, i) => v - eye[i]))
    list.unshift({ id: 'target', title: '所选目标 · ' + target.e.name, h, e, distance: 0 })
  }
  return list
}
function setAxis(c, m) {
  const opt = m.aim !== 'camera' && targets(c.s).find((t) => t.id === m.aim)
  if (opt) {
    m.h = opt.h
    m.e = opt.e
    return
  }
  if (m.aim === 'camera') {
    const vec = c.view.lookAxis()
    if (vec) [m.h, m.e] = angles([vec.x, -vec.y, vec.z])
  }
}
function guard(s) {
  if (s.self.docked) return '离港后可扫描'
  if (reachKind(orbitOf(s)) === 11) return '深渊内无法扫描'
  if (s.self.action === 'slip') return '星门通行中'
  return ''
}
const filter = (k, list) =>
  list.filter(
    (x) =>
      k === 'all' ||
      (k === 'ships' && x.kind === 'ship') ||
      (k === 'probes' && ['probe', 'tracker'].includes(x.kind)) ||
      (k === 'drones' && x.kind === 'drone') ||
      (k === 'posts' && ['structure', 'gate'].includes(x.kind)),
  )
function recount(m) {
  const list = filter(m.show, m.data || []),
    prev = m.prior
  const count = list.reduce((x, n) => x + n.count, 0)
  const diff = (n) => n.count - (prev.find((y) => y.kind === n.kind && y.name === n.name)?.count || 0)
  const line = (n) => `<div class="ct-wavegroup" data-kind="${n.kind}">
  <span>${icon(art[n.kind], 18)} ${names[n.kind]}</span>
  <b>${esc(n.name)}</b><strong>${num(n.count)}</strong>
  <i class="${diff(n) > 0 ? 'ct-gold' : 'ct-soft'}">${!m.compared || !diff(n) ? '' : diff(n) > 0 ? '+' + num(diff(n)) : num(diff(n))}</i></div>`
  return `<div class="ct-wavehead">${pair('扫描结果', m.data ? num(count) + ' 个回波' : '等待扫描')}</div>
  <div class="ct-wavetypes">${chooser(m.show, { all: '全部', ships: '舰船', probes: '探针', drones: '无人机', posts: '设施' }, 'beamKind')}</div>
  <div class="ct-wavegroup header"><span>类型</span><b>名称</b><strong>数量</strong><i>变化</i></div>
  <div class="ct-echos">${list.map(line).join('') || (m.data ? empty('扫描范围内无匹配回波', 'scan', '调整角度或量程后再次扫描。') : empty('等待阵列信号', 'scan'))}</div>
  ${note('仅显示数量和类别。定向扫描不能定位跃迁坐标。常规巡逻舰、信号站点和隐匿中的舰船不会出现在结果中。')}`
}
export function render(s, v) {
  const m = config(v),
    sys = s.scene.sector,
    selection = targets(s)
  if (v.beamKind) m.show = v.beamKind
  const remaining = Math.max(0, (m.ready || 0) - time()),
    problem = guard(s)
  const label =
    problem || m.request
      ? '等待回波'
      : remaining
        ? '复位中　' + (remaining / 1000).toFixed(1) + ' 秒'
        : '定向扫描　V'
  const tick = m.at ? num(Math.floor((time() - m.at) / 1000)) + ' 秒前' : '尚未取样'
  const values = [['camera', '相机正前方'], ['free', '手动方向'], ...selection.map((t) => [t.id, t.title])]
  const msg = m.last
    ? `上次扫描　${m.last.angle / 10}°　/　${dots(m.last.rangeKm / KM_AU, 5)} AU`
    : '扫描视锥'
  const unit = m.unit
  return `<div class="ct-top"><div><strong>${esc(realmName(stars[sys.id], orbitOf(s)))}</strong><small>定向扫描　/　${tick}</small></div>
    ${m.data ? `<small>${msg}</small>` : ''}
    ${tab('beam', problem || label, {}, 'primary', problem || m.request || remaining ? '扫描后需要 2 秒复位' : '')}
 </div>
 <div class="ct-radar">
   <div class="ct-dish">
   <div class="ct-polar"><canvas id="ct-dial" aria-label="定向扫描角度，拖动改变方位角和仰角"></canvas>
    <div class="ct-coord"><b>${m.angle === 360 ? '全向' : m.angle + '°'}</b><small>${dots(m.km / toKm(unit), 6)} ${unit}</small></div>
    <div class="ct-bearing">方位 ${formatAngle((m.h + Math.PI * 2.5) % (Math.PI * 2))}　仰角 ${formatAngle(m.e)}</div>
   </div>
   <div class="ct-polarfields">
   ${form('扫描方向', option({ ...v, fields: {} }, 'bearing', values, m.aim, '扫描方向'))}
   ${pads(...steps.map((n) => tab('aperture', n + '°', { angle: n }, m.angle === n ? 'small selected' : 'small')))}
   <div class="ct-waveinput"><input aria-label="扫描量程" data-ct="beamRange" type="number" step="any" data-key="beamRange" value="${toText(m)}" min="${1 / toKm(unit)}" max="${radius / toKm(unit)}">
   ${tab('beamUnit', unit, {}, 'small')}${[1, 5, 10, 14.3].map((n) => tab('beamLength', n + ' AU', { n }, m.km === Math.round(n * KM_AU) ? 'small selected' : 'small')).join('')}</div>
    <input type="range" data-ct="beamPitch" data-key="beamPitch" aria-label="仰角" min="-90" max="90" step="0.1" value="${(m.e / degrees).toFixed(1)}">
    ${note(esc(m.problem), 'alert')}
    <small>拖动星盘旋转方向，滑条调整仰角。点击星图上的标记可直接指向航点。</small>
   </div></div>
   <div class="ct-wavebox">${recount(m)}</div>
 </div>`
}
let seq = 1000
function sample(c, m) {
  const { s, send } = c
  if (!m.pending || m.request || time() < m.ready || guard(s)) return
  setAxis(c, m)
  const [x, y, z] = dir(m.h, m.e)
  const ref = ++seq
  if (send('sweep', { ...inSpace(s), ref, mode: 'cone', x, y, z, slot: m.angle * 10, rangeKm: m.km })) {
    m.pending = false
    m.request = ref
    m.since = time()
    m.problem = ''
  }
}
export function receive(c, msg) {
  if (msg.type !== 'echoes' || !msg.cone) return
  const m = config(c.v)
  if (msg.ref !== m.request || msg.way !== orbitOf(c.s) || msg.system !== c.s.scene.sector.id) return
  m.request = 0
  m.ready = time() + msg.wait
  m.problem = msg.problem || ''
  if (!msg.problem) {
    m.compared = !!m.data
    m.prior = m.data || []
    m.data = msg.groups || []
    m.at = time()
    m.last = msg
  }
  c.refresh()
}
export function change(key, el, c, kind) {
  const m = config(c.v)
  if (key === 'bearing') {
    m.aim = el.value
    setAxis(c, m)
  }
  if (key === 'beamPitch') {
    m.e = +el.value * degrees
    m.aim = 'free'
  }
  if (key === 'beamRange') {
    if (kind === 'input') return true
    m.km = limited(Math.round(Number(el.value) * toKm(m.unit)), 1, radius)
  }
  m.pending = true
}
export function action(cmd, x, c) {
  const m = config(c.v)
  if (cmd === 'beamUnit') m.unit = units[1 - units.indexOf(m.unit)]
  if (cmd === 'aperture') m.angle = x.angle
  if (cmd === 'beamLength') m.km = Math.round(x.n * KM_AU)
  if (cmd !== 'beamUnit') m.pending = true
  c.refresh()
}

function dial(c, m, cv) {
  const w = cv.clientWidth,
    h = cv.clientHeight,
    f = Math.min(2, devicePixelRatio || 1)
  if (!(w * h)) return
  const points = targets(c.s)
  const mark = JSON.stringify([
    w,
    h,
    f,
    m.h,
    m.e,
    m.angle,
    m.km,
    m.aim,
    points.map((p) => [p.id, p.h.toFixed(4), p.e.toFixed(4)]),
  ])
  if (mark === cv._mark) return
  cv._mark = mark
  cv.width = w * f
  cv.height = h * f
  const g = cv.getContext('2d')
  g.scale(f, f)
  const tau = Math.PI * 2,
    mid = [w / 2, h / 2],
    r = Math.min(w - 48, h - 54) * 0.5
  const size = m.km / KM_AU
  g.translate(...mid)
  const radial = g.createRadialGradient(0, 0, r * 0.14, 0, 0, r * 1.5)
  radial.addColorStop(0, '#112e43')
  radial.addColorStop(1, '#030b15')
  g.fillStyle = radial
  g.fillRect(-w / 2, -h / 2, w, h)
  const sphere = (x, y, d, fill, stroke) => {
    g.beginPath()
    g.arc(x, y, d, 0, tau)
    if (fill) {
      g.fillStyle = fill
      g.fill()
    }
    if (stroke) {
      g.strokeStyle = stroke
      g.stroke()
    }
  }
  const pixel = (a, r) => [Math.cos(a) * r, Math.sin(a) * r]
  function line(a, b, color, width = 1) {
    g.beginPath()
    g.moveTo(...a)
    g.lineTo(...b)
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
    g.lineWidth = 1
  }
  function text(s, p, color) {
    g.fillStyle = color
    g.font = '11px monospace'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(s, ...p)
  }
  for (let i = 0; i < 180; i++) {
    const h = (i * tau) / 180
    if (i % 15 === 0) line([0, 0], pixel(h, r), '#96bfdb23')
    line(
      pixel(h, r + 2),
      pixel(h, r + (i % 15 === 0 ? 8 : i % 5 === 0 ? 6 : 3)),
      i % 5 === 0 ? '#5589a9' : '#335770',
    )
    if (i % 45 === 0) text(((i * 2 + 90) % 360) + '°', pixel(h, r + 18), '#8bbdd0')
  }
  for (let i = 1; i <= 4; i++) sphere(0, 0, i * 0.25 * r, null, '#729fbc50')
  const a = m.angle * degrees * 0.5
  const sector = g.createRadialGradient(0, 0, 0, 0, 0, r)
  sector.addColorStop(0, '#51d8ed76')
  sector.addColorStop(1, '#42bcf026')
  g.beginPath()
  if (m.angle !== 360) g.moveTo(0, 0)
  g.arc(0, 0, r, m.h - a, m.h + a)
  g.closePath()
  g.fillStyle = sector
  g.fill()
  g.strokeStyle = '#6addefb8'
  g.stroke()
  g.setLineDash([4, 3])
  line([0, 0], pixel(m.h, r), '#9aefff')
  g.setLineDash([])
  const hits = [],
    ray = dir(m.h, m.e)
  for (const q of [...points].reverse()) {
    const dist = q.distance
    if (dist > size * 1.15) continue
    const delta = dir(q.h, q.e)
    const z = delta.reduce((n, k, i) => n + k * ray[i], 0)
    const on = q.id === m.aim
    const p = pixel(q.h, r * Math.min(1.09, Math.max(0.08, dist / size)))
    sphere(
      ...p,
      on ? 4 : 2.2,
      on ? '#f6de98' : z >= Math.cos(a) && dist <= size ? '#abf5ff' : '#5a7283',
      null,
    )
    if (on) {
      sphere(...p, 8, null, '#f6de98')
      text(q.title.slice(0, 15), [limited(p[0], -w / 2 + 79, w / 2 - 79), p[1] - 18], '#f6de98')
    }
    hits.push({ p, q })
  }
  sphere(0, 0, 5, '#112536', '#d3f8fd')
  sphere(0, 0, 1.8, '#ffffff')
  const move = (ev) => {
    const p = cv.getBoundingClientRect()
    return [ev.clientX - p.left - mid[0], ev.clientY - p.top - mid[1]]
  }
  const face = (ev) => {
    const p = move(ev)
    m.aim = 'free'
    m.h = Math.atan2(p[1], p[0])
  }
  cv.onpointerdown = (ev) => {
    cv.setPointerCapture(ev.pointerId)
    const p = move(ev)
    const hit = hits.findLast((h) => Math.hypot(h.p[0] - p[0], h.p[1] - p[1]) < 9)
    if (hit) {
      m.aim = hit.q.id
      m.h = hit.q.h
      m.e = hit.q.e
    } else face(ev)
    c.refresh()
  }
  cv.onpointermove = (ev) => {
    if (cv.hasPointerCapture(ev.pointerId)) {
      face(ev)
      c.refresh()
    } else {
      const p = move(ev)
      const t = hits.findLast((h) => Math.hypot(h.p[0] - p[0], h.p[1] - p[1]) < 9)
      cv.title = t ? t.q.title + ' · ' + dots(t.q.distance, 3) + ' AU' : '拖动改变方位角'
    }
  }
  cv.onpointerup = (ev) => {
    if (!cv.hasPointerCapture(ev.pointerId)) return
    cv.releasePointerCapture(ev.pointerId)
    m.pending = true
    c.refresh()
  }
}
export function after(c) {
  const cv = document.getElementById('ct-dial')
  if (!cv) return
  const m = config(c.v),
    here = c.s.scene.sector.id + '/' + orbitOf(c.s)
  if (m.here !== here) {
    m.data = m.last = m.at = m.request = null
    m.here = here
    m.pending = true
    m.aim = 'camera'
  }
  if (m.request && time() - m.since > 4200) {
    m.request = null
    m.problem = '未收到回波，按 V 重试'
  }
  if (!m.request && m.pending && time() >= (m.ready || 0)) sample(c, m)
  dial(c, m, cv)
}
