import { vehicleSpec } from './capspec.js'
import { compareProfiles } from './drivebench.js'
import { thresholdTime, glide, tau, speedAt } from './propulsion.js'
import { pick } from './controls.js'
import { num, icon } from './icons.js'

function graph(d, b, mode) {
  const { traces, end, max, spec } = compareProfiles(b, d, mode)
  const ceiling = Math.ceil(max / 500) * 500
  const x = (t) => (4 + (t / end) * 273).toFixed(2)
  const y = (v) => (92 - (v / ceiling) * 74).toFixed(2)
  const grid = Array.from(
    { length: 5 },
    (_, i) => `M4 ${y((ceiling * i) / 4)}H277M${x((end * i) / 4)} 18V92`,
  ).join('')
  const line = ({ points }) => points.map((p) => x(p.t) + ' ' + y(p.speed)).join('L')
  const mark = ({ at }, i) =>
    `<g class="bf-g${i}"><path d="M${x(at.t)} 92V${y(at.speed)}" stroke-dasharray="1 3"/><circle cx="${x(at.t)}" cy="${y(at.speed)}" r="3"/></g>`
  return `<div class="bf-graph">
  <svg viewBox="0 0 282 111" role="img" aria-label="${spec.description}">
   <defs><linearGradient id="bfShade" x2="0" y2="1"><stop stop-color="#e0b067" stop-opacity=".23"/><stop offset="1" stop-color="#e0b067" stop-opacity=".015"/></linearGradient></defs>
   <path d="${grid}" fill="none" stroke="#b2d5f02b" stroke-width=".75"/>
   <path d="M${line(traces[1])}V92H4Z" fill="url(#bfShade)"/>
   ${traces.map((series, i) => `<path d="M${line(series)}" class="bf-g${i}" fill="none" ${i ? '' : 'stroke-dasharray="3 3"'} stroke-width="${i ? 1.85 : 1.5}"/>`).join('')}
   ${traces.map(mark).join('')}
   <text x="3" y="11">${num(ceiling)} m/s</text><text x="3" y="106">0</text><text x="140" y="106" text-anchor="middle">${(end / 2).toFixed(1)}</text><text x="278" y="106" text-anchor="end">${end.toFixed(1)} s</text>
  </svg>
  <div class="bf-measure"><span>${spec.heading}</span><b>${traces[0].metric}</b><b>${traces[1].metric}</b></div>
 </div>`
}

const display = (v, digits) => (v == null ? '—' : digits === 0 ? num(Math.round(v)) : v.toFixed(digits))
function row(key, label, unit, old, fresh, digits = 0, sign = 1) {
  const prev = display(old, digits),
    next = display(fresh, digits)
  const delta = (fresh - old) * sign,
    trend = next === prev || old == null || fresh == null || !delta ? '' : delta > 0 ? 'gain' : 'loss'
  return `<div class="bf-number" data-stat="${key}"><span>${label} <small>${unit}</small></span><span>${prev}</span><strong class="${trend}">${next}</strong></div>`
}

export function report(s, v, q) {
  const old = q.baseline,
    n = q.spec
  const b = old.drive,
    d = n.drive
  const mode = d && b ? v.curve || 'start' : 'all'
  const list = mode === 'all'
  const rows = list
    ? [
        ['speed', '常规极速', 'm/s'],
        ['hold', '货舱', 'm³'],
        ['armor', '舰体强度', ''],
        ['shield', '护盾容量', ''],
        ['regen', '电容回充', '/s'],
        ['damage', '脉冲强度', ''],
        ['range', '作用距离', 'km', 1],
        ['mine', '每轮开采', 'm³'],
        ['scan', '分析倍率', '×'],
        ['repair', '舰体修复', ''],
        ['link', '护盾支援', ''],
        ['power', '最大供电', 'MW'],
        ['draw', '功率占用', 'MW', 0, -1],
      ]
        .map(([key, label, unit, f, sign]) =>
          row(
            key,
            label,
            unit,
            key === 'link' && !(old.abilities & 8) ? null : old[key],
            key === 'link' && !(n.abilities & 8) ? null : n[key],
            f,
            sign,
          ),
        )
        .join('')
    : [
        row('speed', '常规极速', 'm/s', b.cruise, d.cruise),
        row('time', '起步至 75%', 's', thresholdTime(b), thresholdTime(d), 1, -1),
        row('brake', '满速滑行', 'km', glide(b).metres / 1000, glide(d).metres / 1000, 2, -1),
        row('coast', '停稳用时', 's', glide(b).time, glide(d).time, 1, -1),
        row('pulse', '增压第 6 秒', 'm/s', speedAt(b, 6, 6), speedAt(d, 6, 6)),
        row('cost', '增压耗能', '', b.cost, d.cost, 0, -1),
        row('tau', '响应时间', 's', tau(b), tau(d), 2, -1),
        row('inertia', '惯性系数', '', b.inertia, d.inertia, 4, -1),
        row('mass', '常规质量', 't', b.mass / 1000, d.mass / 1000, 0, -1),
        row('hot', '增压质量', 't', b.hotMass / 1000, d.hotMass / 1000, 0, -1),
      ].join('')
  return `<div class="bf-rows">
 <div class="bf-segs">${[
   ['start', '起步'],
   ['coast', '制动'],
   ['surge', '增压'],
   ['all', '全舰'],
 ]
   .map(([k, name]) =>
     pick(name, { curve: k }, k === mode ? 'bf-now' : '', k !== 'all' && !d ? '缺少推进数据' : ''),
   )
   .join('')}</div>
 <div class="bf-pair"><span>${icon('tune', 14)} 性能对比</span><span>本舰</span><span>试装</span></div>
 ${list ? '' : graph(d, b, mode)}
 ${rows}
 <div class="bf-note">${list ? '两套装配采用本人的核心等级和研习进度。' : '从各自极速断推，速度低于 0.5 m/s 停稳。'} <span>${vehicleSpec(s.catalog, s.brief.career.active).name} → ${q.spec.name}</span></div>
 </div>`
}
