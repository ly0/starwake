// Only the owner sees these readings. One bounded session, one row for
// each distinct packet. Missing steps stay missing rather than implying
// an observation. The distance after a hypothetical cut is a prediction.
import { glide } from './propulsion.js'
import { lightButton, km } from './lightpanel.js'
import { beacons, hasPassed } from './lightplan.js'
import { num } from './icons.js'
const clock = (t) => (t * 0.2).toFixed(1) + ' s'
const miss = (m) =>
  (Math.abs(m) < 0.005 ? '' : m > 0 ? '+' : '−') +
  (Math.abs(m) > 9999 ? km(Math.abs(m)) : Math.abs(m).toFixed(2) + ' m')
const nearest = (list, n) => {
  let a = 0,
    b = list.length - 1
  while (a + 1 < b) {
    const j = (a + b) >> 1
    if (list[j].step <= n) a = j
    else b = j
  }
  return Math.abs(n - list[a].step) <= Math.abs(list[b].step - n) ? a : b
}

export function recorder() {
  let start = -1,
    rows = []
  function clear() {
    start = -1
    rows = []
  }
  function sample(r, m, d) {
    if (!r || r.stage === 'void') return
    const step = r.steps
    if (start !== r.start) {
      start = r.start
      rows = [{ step: 0, v: 0, at: 0, stop: 0, pct: 100, pulse: r.index === 2 ? 30 : 0 }]
    }
    if (!step || step <= rows.at(-1).step) return
    const v = m.helm?.motion ? Math.hypot(...m.helm.motion) * 0.001 : m.speed
    const pct = r.stage === 'power' ? m.helm?.percent || 100 : 0
    const pulse = m.boostTicks || 0
    const at = r.at * 0.001
    const stop = at + glide(d, v, pulse / 5).metres
    rows.push({ step, v, at, stop, pct, pulse })
  }
  const reads = () => rows
  return { clear, reads, sample }
}

const timeLabel = (r, row) => {
  if (row.step === r.steps) return '已停稳'
  if (row.step === r.cut) return '实际断推'
  if (row.step > r.cut) return '惯性滑行'
  return (row.pulse ? '增压 · ' : '') + row.pct + '% 推力'
}
function diagram(canvas, r, rows, i, drive) {
  const rect = canvas.getBoundingClientRect()
  const { width: w, height: h } = rect
  if (!w || !h) return
  const dpr = Math.min(devicePixelRatio || 1, 2.5)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const g = canvas.getContext('2d')
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  const narrow = w < 535
  const pad = narrow ? 12 : 20
  const top = h < 140 ? 16 : 31,
    base = h - 24
  const goal = (row) => (row.step >= r.cut ? 0 : ((row.pulse ? drive.peak : drive.cruise) * row.pct) / 100)
  const peak = Math.ceil(Math.max(...rows.map((q) => Math.max(q.v, goal(q)))) / 500) * 500 || 500
  const x = (step) => pad + ((w - 2 * pad) * step) / r.steps
  const y = (v) => base - ((base - top) * v) / peak
  const line = (x1, y1, x2, y2, ink, l = 1) => {
    g.strokeStyle = ink
    g.lineWidth = l
    g.beginPath()
    g.moveTo(x1, y1)
    g.lineTo(x2, y2)
    g.stroke()
  }
  const text = (value, u, v, ink, align = 'center') => {
    g.textAlign = align
    g.fillStyle = ink
    g.font = (narrow ? '10px ' : '11px ') + 'system-ui, sans-serif'
    g.fillText(value, u, v)
  }
  const xCut = x(r.cut)
  g.fillStyle = '#76dbec0c'
  g.fillRect(pad, top, xCut - pad, base - top)
  for (let j = 0; j <= 4; j++) {
    const level = top + ((base - top) * j) / 4
    line(pad, level, w - pad, level, '#8fced432')
  }
  const marks = [1, 2, 4, 5, 10, 15, 20, 30, 60].find((t) => x(t * 5) - pad > (narrow ? 42 : 74)) || 60
  for (let sec = 0; sec < r.steps / 5; sec += marks) {
    const p = x(sec * 5)
    if (w - pad - p < (narrow ? 52 : 67)) break
    line(p, top, p, base, '#a0afc422')
    text(sec + 's', p, h - 7, '#8fb3c9')
  }
  text(clock(r.steps), w - pad, h - 7, '#a6c4d8', 'right')
  text(num(peak) + ' m/s', pad, top - 6, '#c0d1df', 'left')
  const points = []
  for (const [j, beacon] of r.gates.entries()) {
    if (!beacon.mark || !r.through?.[j]) continue
    const k = rows.findIndex((q) => q.at >= beacon.mark)
    if (k < 1) continue
    const a = rows[k - 1],
      b = rows[k],
      v = r.through[j]
    // Crossing speed comes directly from the server. The time on the
    // plot lies between the samples which bracket that crossing.
    const frac = Math.min(1, Math.max(0, (beacon.mark - a.at) / (b.at - a.at)))
    const pos = x(a.step + (b.step - a.step) * frac)
    const colour = hasPassed(beacon, v) ? '#8cf0bf' : '#ff9168'
    line(pos, top, pos, base, colour + '54')
    points.push([pos, y(v), colour, j + 1])
  }
  const fill = g.createLinearGradient(0, top, 0, base)
  fill.addColorStop(0, '#67dbe06b')
  fill.addColorStop(1, '#408cd40c')
  g.beginPath()
  g.moveTo(pad, base)
  for (const q of rows) g.lineTo(x(q.step), y(q.v))
  g.lineTo(x(r.steps), base)
  g.closePath()
  g.fillStyle = fill
  g.fill()
  g.setLineDash([4, 4])
  g.beginPath()
  g.moveTo(pad, y(goal(rows[0])))
  for (let k = 1; k < rows.length; k++) {
    const a = rows[k - 1],
      b = rows[k]
    const prev = goal(a)
    if (b.step - a.step > 1) g.moveTo(x(b.step), y(goal(b)))
    else {
      const at = x(b.step === r.cut || (b.pulse === 0 && a.pulse) ? b.step : a.step)
      g.lineTo(at, y(prev))
      g.lineTo(at, y(goal(b)))
      g.lineTo(x(b.step), y(goal(b)))
    }
  }
  g.strokeStyle = '#a6b2e9bf'
  g.lineWidth = 1.35
  g.stroke()
  g.setLineDash([])
  for (let k = 1; k < rows.length; k++) {
    const a = rows[k - 1],
      b = rows[k]
    if (b.step - a.step > 1) g.setLineDash([2, 3])
    line(x(a.step), y(a.v), x(b.step), y(b.v), '#72e4ff', 2)
    if (b.step - a.step > 1) g.setLineDash([])
  }
  const pin = (px, py, colour, size) => {
    g.beginPath()
    g.arc(px, py, size, 0, Math.PI * 2)
    g.fillStyle = '#071724'
    g.fill()
    g.strokeStyle = colour
    g.lineWidth = 2
    g.stroke()
  }
  for (const [u, v, ink, j] of points) {
    pin(u, v, ink, 3.6)
    if (!narrow && h > 152) text('0' + j, u, Math.min(base - 5, v + 21), ink)
  }
  line(xCut, top - 2, xCut, base, '#ffd086', 1.7)
  if (xCut > pad + 104) text('断推', xCut, top - 6, '#ffd086')
  const focus = rows[i],
    cursor = x(focus.step)
  if (Math.abs(cursor - xCut) > 1) line(cursor, top - 2, cursor, base, '#e3f7ffb0', 1.3)
  pin(cursor, y(focus.v), focus.step === r.cut ? '#ffcd80' : '#f6fdff', 5.5)
}
export function openTrace(parent, r, rows, drive, back) {
  const node = document.createElement('section')
  node.className = 'lc-log'
  const gap = r.steps + 1 - rows.length
  const samples = rows.length - 1
  const reach = rows.filter((row) => row.step <= r.cut)
  const precise = reach.reduce((a, b) => (Math.abs(a.stop - r.target) <= Math.abs(b.stop - r.target) ? a : b))
  const best = precise.step
  const landing = r.at * 0.001
  const proof = (label, id) => `<div><span>${label}</span><b data-dial="${id}"></b></div>`
  const tools = [
    ['before', '早 1 秒'],
    ['cut', '实际断推'],
    ['near', '最近停点'],
    ['rest', '停稳'],
  ]
  node.innerHTML = `<article>
 <header><div><span>${beacons[r.index]}　·　${samples} 次采样${gap ? '　·　缺 ' + gap + ' 帧' : ''}</span><h2>航速记录</h2></div>
 ${lightButton('return', '成绩单 <kbd>Esc</kbd>')}</header>
 <div class="lc-readings">
 ${proof('时刻', 'at')}${proof('推力状态', 'state')}${proof('实速', 'speed')}${proof('已飞', 'range')}
 </div>
 <div class="lc-layers"><span>实速</span><span>设定航速</span><span>实际断推</span></div>
 <canvas aria-label="速度随时间变化。蓝线为实速，虚线为设定航速，金色竖线为实际断推。"></canvas>
 <input type="range" min="0" max="${rows.length - 1}" step="1" aria-label="选择航行时刻">
 <div class="lc-seek">${tools.map(([id, name]) => lightButton('trace-' + id, name)).join('')}</div>
 <div class="lc-notes">
 <div><span data-dial="mode"></span><strong data-dial="forecast"></strong></div>
 <div><span>相对停船线</span><strong data-dial="offset"></strong></div>
 </div>
 <p data-dial="tip"></p>
 </article>`
  parent.append(node)
  const el = (k) => node.querySelector('[data-dial="' + k + '"]')
  const canvas = node.querySelector('canvas'),
    slider = node.querySelector('input')
  const jump = (id) => ({ before: Math.max(0, r.cut - 5), cut: r.cut, near: best, rest: r.steps })[id]
  function pick(i) {
    slider.value = String(i)
    const q = rows[i],
      before = q.step < r.cut
    const point = before ? q.stop : landing
    for (const [id] of tools)
      node
        .querySelector('[data-lamp="trace-' + id + '"]')
        .setAttribute('aria-pressed', String(i === nearest(rows, jump(id)) && !(id === 'near' && best === r.cut)))
    el('at').textContent = clock(q.step)
    el('state').textContent = timeLabel(r, q)
    el('speed').textContent = num(Math.round(q.v)) + ' m/s'
    el('range').textContent = km(q.at)
    el('mode').textContent = before ? '此时断推 · 预计停点' : '实际停点'
    el('forecast').textContent = km(point)
    el('offset').textContent = miss(point - r.target)
    const extra = before ? landing - point : landing - r.cutAt * 0.001
    el('tip').textContent = before
      ? '比实际早 ' +
        clock(r.cut - q.step) +
        ' 断推，预计' +
        (extra >= 0 ? '少' : '多') +
        '飞 ' +
        (Math.abs(extra) < 1000 ? Math.abs(extra).toFixed(1) + ' m' : km(Math.abs(extra))) +
        '。只比较停点，未重算过灯成绩。'
      : '断推后仍滑行 ' + clock(r.steps - r.cut) + '，共 ' + km(extra) + '。最近停点只比较实际断推前及当时的样本。'
    slider.setAttribute('aria-valuetext', clock(q.step) + '，' + timeLabel(r, q) + '，' + el('speed').textContent)
    diagram(canvas, r, rows, i, drive)
  }
  node.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-lamp]')
    if (!b) return
    ev.stopPropagation()
    if (b.dataset.lamp === 'return') return back()
    pick(nearest(rows, jump(b.dataset.lamp.slice(6))))
  })
  slider.oninput = () => pick(Number(slider.value))
  let pointer
  const move = (ev) => {
    if (ev.pointerId !== pointer) return
    const { left, width } = canvas.getBoundingClientRect()
    const pad = width < 535 ? 12 : 20
    pick(nearest(rows, ((ev.clientX - left - pad) / (width - pad * 2)) * r.steps))
  }
  canvas.onpointerdown = (ev) => {
    if (ev.button !== 0) return
    ev.preventDefault()
    pointer = ev.pointerId
    canvas.setPointerCapture(pointer)
    move(ev)
    slider.focus({ preventScroll: true })
  }
  canvas.onpointermove = move
  canvas.onclick = () => slider.focus({ preventScroll: true })
  canvas.onlostpointercapture = () => {
    pointer = undefined
  }
  const observer = new ResizeObserver(() => diagram(canvas, r, rows, Number(slider.value), drive))
  observer.observe(canvas)
  pick(nearest(rows, r.cut))
  slider.focus({ preventScroll: true })
  return () => {
    observer.disconnect()
    node.remove()
  }
}
