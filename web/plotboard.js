import { esc, field, form, item, note, num, option, pair, tab, useSignal, stars } from './chartkit.js'
import { outerDigits } from './reach.js'
import { mountPlot, cameraOrder, neighbours } from './plotcanvas.js'
import { quayLines, azimuth, bayNumber } from './quayline.js'

const axes = ['east', 'north', 'up', 'bearing']
const names = ['东', '北', '上', '方位角']
const fixed = (value) => (value / 1000).toFixed(3)
const axisString = (value) => String(value / 1000)
const point = (plan) => [plan.east, plan.north, plan.up]
const key = (k) => 'plot-' + k
const bounded = (x, fence) => Math.min(fence, Math.max(-fence, x))
const turn = (d) => ((d % 360) + 360) % 360
const orbitalPort = (n) => n >= 5332 && n <= 5343
export const plotItem = (n) => orbitalPort(n) || n === 5346 || n === 5347 || n === 5349
const planet = (v) => Number(field(v, 'placeBody', v.planetRef || 1))
function live(v) {
  const y = v.board?.pages?.stead
  const d = v.plot
  if (!d || d.system !== y?.system || d.item !== v.product || planet(v) !== d.planet) return null
  return d
}
export function siteQuery(v, n) {
  const d = live(v)
  return d && n === d.item && v.yardTab === 'deploy' ? { site: { ...d.plan } } : {}
}
function survey(v) {
  const q = v.board?.pages?.stead?.survey
  return q?.planet === planet(v) && q?.chart?.item === v.product ? q.chart : null
}
const received = (d, q) => !!q?.course && ['ref', 'way', ...axes].every((k) => d.plan[k] === q.course[k])
const describe = (d) =>
  point(d.plan)
    .map((x, i) => names[i] + ' ' + fixed(x))
    .join('　') + ' km'
const control = (op, title, extra = {}, style = 'small', why = '') =>
  tab('plot' + op, title, extra, style, why)
function approval(v) {
  const d = live(v),
    chart = survey(v)
  if (!d) return ''
  if (d.invalid) return d.invalid
  if (!received(d, chart)) return '正在核对锚点'
  return chart.site || ''
}
export function plotReason(v) {
  return approval(v)
}
function drop(v) {
  const d = v.plot
  if (d?.timer) clearTimeout(d.timer)
  delete v.plot
  for (const k of axes) delete v.fields?.[key(k)]
  delete v.fields?.plotRef
}
export function leavePlot(v) {
  drop(v)
}
function setField(v, k, n) {
  v.plot.plan[k] = n
  v.fields[key(k)] = k === 'bearing' ? String(n) : axisString(n)
}
function matchFields(v, q) {
  const d = v.plot
  d.invalid = ''
  for (const k of axes) {
    const raw = field(v, key(k), '').trim()
    const x = Number(raw)
    const angle = k === 'bearing'
    const m = angle ? x : x * 1000
    if (
      !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) ||
      !Number.isFinite(m) ||
      Math.abs(m - Math.round(m)) > 1e-6 ||
      (angle ? x < 0 || x >= 360 : Math.abs(m) > q.fence * 1000)
    ) {
      d.invalid = angle ? '方位角限 0 至 359 的整数' : '每轴限 ±' + num(q.fence) + ' km，最多三位小数'
      break
    }
    d.plan[k] = Math.round(m)
  }
}
function place(v, q, coords) {
  coords.forEach((x, i) => setField(v, axes[i], bounded(Math.round(x), q.fence * 1000)))
  matchFields(v, q)
}
function recommend(q, ref) {
  if (!ref) return [350000, 155000, 90000]
  const r = ref.limit * 1000 + ref.rim + q.rim + 65000
  const dirs = [
    [0.945, 0.276, 0.174],
    [-0.802, 0.53, 0.276],
    [0.356, -0.84, 0.46],
    [-0.587, -0.76, -0.272],
    [0, 0, 0.999],
    [0, 0, -1],
  ]
  // Prefer a clear oblique point with visible height. Near the edge also
  // try the inward radial and uniformly distributed fallbacks.
  const center = ref.center
  if (Math.hypot(...center)) dirs.push(center.map((x) => -x))
  for (let k = 0; k < 72; k++) {
    const z = 1 - (2 * (k + 0.5)) / 72,
      a = 2.399963 * k
    dirs.push([Math.sqrt(1 - z * z) * Math.cos(a), Math.sqrt(1 - z * z) * Math.sin(a), z])
  }
  let answer,
    best = -Infinity
  for (const dir of dirs) {
    const n = Math.hypot(...dir)
    const [east, north, up] = center.map((x, i) =>
      bounded(Math.round((x + (r * dir[i]) / n) / 1000) * 1000, q.fence * 1000),
    )
    const sites = neighbours({ way: ref.way, east, north, up }, q)
    const clearance = sites[0]?.margin ?? 0
    if (clearance > best) {
      answer = [east, north, up]
      best = clearance
    }
    if (clearance >= 50000) break
  }
  return answer
}
function choose(v, q, ref) {
  const p = v.plot
  p.plan.ref = ref?.ref || 0
  p.plan.way = ref?.way || q.seed
  v.fields.plotRef = String(p.plan.ref)
  setField(v, 'bearing', p.plan.bearing ?? (p.item === 5349 ? 0 : 32))
  place(v, q, recommend(q, ref))
}
function changed(c, delay = 0) {
  const d = c.v.plot
  if (d.timer) clearTimeout(d.timer)
  d.timer = 0
  c.refresh()
  if (d.invalid) return
  const sync = () => {
    d.timer = 0
    if (live(c.v) === d && !c.v.check && !c.v.previewing && !c.v.sending) c.need()
  }
  if (delay) d.timer = setTimeout(sync, delay)
  else sync()
}
const report = (d, q) => {
  if (!d || !q) return ''
  const at = neighbours(d.plan, q)[0]
  return at ? '距' + esc(at.title) + ' ' + fixed(Math.max(at.gap, 0)) + ' km' : '独立轨位'
}
function status(v, d, q) {
  const error = approval(v)
  if (error) return '<span class="pl-alert">' + esc(error) + '</span>'
  if (q?.nearest) {
    const m = q.nearest
    return '距' + esc(m.name) + ' ' + num(m.gap / 1000) + ' km'
  }
  return report(d, q)
}
export function planChoice(v, a) {
  if (!plotItem(a.id)) return ''
  const q = survey(v),
    d = live(v)
  if (!q || (!q.seed && !q.marks?.length)) return ''
  return `<div class="pl-choices">
  <div><strong>${d ? '精确锚点' : '自动轨位'}</strong><small>${d ? describe(d) + '<br>' + status(v, d, q) : '独立轨道　·　也可在已有设施附近选址'}</small></div>
  <div>${control('Edit', d ? '调整锚点' : '精确选址', {}, 'primary small')}${d ? control('Clear', '恢复自动') : ''}</div>
 </div>`
}

export function siteDetails(x) {
  if (!x?.pad || !plotItem(x.item) || (!x.azimuth && !x.pad.some(Boolean))) return ''
  return (
    pair('锚点坐标', x.pad.map((z, i) => names[i] + ' ' + z.toFixed(3)).join('　') + ' km') +
    (x.azimuth ? pair('安装方位', String(x.azimuth % 360).padStart(3, '0') + '°') : '')
  )
}
function axis(v, i) {
  const k = axes[i],
    f = key(k),
    val = field(v, f, '')
  const label = i === 3 ? '安装方位角' : names[i] + '向坐标'
  return `<label><span>${names[i]}</span><input type="text" autocomplete="off" aria-label="${label}" maxlength="12" data-ct="${f}" data-key="${f}" value="${esc(val)}"><small>${i === 3 ? '°' : 'km'}</small></label>`
}
function rail(v, q, d, check) {
  const marker = q.marks?.find((m) => m.ref === d.plan.ref)
  const changed = !received(d, q)
  const colliding = neighbours(d.plan, q)
  const local = colliding[0]
  const m = !changed ? q.nearest : null
  const where = m?.name || local?.title || '轨位周边'
  const gap = m?.gap ?? local?.gap
  const limit = m?.need || local?.limit
  const margin = gap - limit * 1000
  const why = approval(v)
  const flag = d.invalid || margin < -0.0001 || (!changed && (q.site || check?.site))
  const options = (q.marks || []).map((m) => [m.ref, m.title + (m.way === q.here ? ' · 本地' : '')])
  if (q.seed) options.push([0, '独立轨位'])
  if (d.plan.ref && !marker) options.unshift([d.plan.ref, '参照设施已离场'])
  const steer = q.item !== 5349
  const low =
    q.range != null &&
    q.range >= q.vessel[0] * 1000 &&
    q.range <= q.vessel[1] * 1000 &&
    (!check?.why || !check.why.includes('投放区'))
  const off = !!check?.site || why
  const statusName = flag ? '净空受限' : changed ? '正在核对' : '净空合格'
  const advisory = d.invalid || (!changed && (check?.site || q.site))
  const heavy = m?.gap > 1e9
  const value = Number.isFinite(gap)
    ? heavy
      ? num(Math.floor(gap / 1000))
      : fixed(Math.max(0, gap))
    : '—'
  const fleet = !q.contract && !changed && !q.site
  const flight = fleet && q.boat && !low
  return `<div class="pl-rail">
 ${form('参照设施', option(v, 'plotRef', options, d.plan.ref, '参照设施'))}
 <div class="pl-numbers">${axis(v, 0)}${axis(v, 1)}${axis(v, 2)}
 ${steer ? axis(v, 3) : '<div><span>自动定向</span><strong>' + (q.face?.[0] ? ((q.face[0] / 100) % 360).toFixed(1) + '°' : '跟随终点') + '</strong></div>'}</div>
 <div class="pl-tools">${control('Suggest', '建议位置')}${control('Level', '高度归零')}${steer ? control('Rotate', '↺ 15°', { angle: -15 }) + control('Rotate', '↻ 15°', { angle: 15 }) : ''}</div>
 <div class="pl-clear ${flag ? 'conflict' : changed ? 'pending' : ''}">
 <div><span>${esc(where)}</span><strong>${statusName}</strong></div>
 <div class="pl-distance"><b>${value}</b> km <span>${limit ? '须留 ' + num(limit) + ' km' : ''}</span></div>
 <div class="pl-track" style="--space:${Math.max(0, Math.min(1, (gap || 0) / (Math.max(1, limit || 0) * 1400))) * 100}%"><i></i></div>
 <small aria-live="polite">${advisory ? esc(advisory) : changed ? '按外缘间距核对中' : Number.isFinite(margin) ? '比下限多 ' + (heavy ? num(Math.floor(margin / 1000)) : fixed(Math.max(0, margin))) + ' km' : '周边无间距限制'}</small></div>
 <div class="pl-rules"><span>玩家设施 <b>${q.limit}</b></span><span>星门 <b>${num(q.gate)}</b></span><span>${orbitalPort(q.item) ? '站点与矿带' : '站点与控制塔'} <b>1,000</b> km</span></div>
 <div class="pl-transfer"><span>${q.contract ? '本地驳运' : low ? '已在投放区' : orbitalPort(q.item) ? '外缘投放' : '舰船投放'}</span>
 ${!q.contract ? (q.range != null && !changed ? (orbitalPort(q.item) ? (q.range < 0 ? '壳内 ' : '距外缘 ') : '本舰 ') + fixed(Math.abs(q.range)) + ' km · ' : '') + q.vessel.join('–') + ' km' : check?.haul ? num(check.haul) + ' CR' : '同星系'}
 ${flight ? control('Fly', d.flying ? '航行中' : '前往投放位', {}, 'small', d.flying ? '已提交航行指令' : off || '') : ''}</div>
 </div>`
}
function pilotLabel(d, q) {
  if (!d.ports || !q?.doors?.length) return ''
  const selected = (d.berth || 0) % q.doors.length
  const row = quayLines(q, d.plan.bearing)[selected]
  const height = (row.pos[2] * q.rim) / 1000
  return `<div class="pl-pier" data-bearing="${row.angle}" data-portal="${selected + 1}">
   ${control('Gate', '‹', { offset: -1 })}
   <span><b>${bayNumber(selected + 1)}</b> / ${bayNumber(q.doors.length)} 号港道</span>
   <span>朝向 <b>${azimuth(row.angle)}</b></span>
   <span>高差 <b>${height >= 0 ? '+' : ''}${height.toFixed(1)} km</b></span>
   ${control('Gate', '›', { offset: 1 })}
  </div>`
}
export function plotSheet(s, v, y, a) {
  const d = live(v)
  if (!d?.edit) return ''
  const q = survey(v)
  if (!q) return note('正在同步航区') + control('Clear', '返回部署')
  const check = y.survey.checks?.find((r) => r.item === a.id)
  const why = approval(v) || check?.site || ''
  return `<section class="pl-sheet" data-key="plot-${a.id}">
 <header><span class="pl-ident">${esc(stars[y.system]?.name)}　/　${outerDigits[d.planet]}</span><strong>精确选址</strong><span class="pl-type">${esc(a.name)}</span>
 ${control('Clear', '恢复自动')}</header>
 <div class="pl-main"><div class="pl-zone"><div class="pl-board">
 <canvas data-key="survey" aria-label="三维选址图"></canvas>
 <div class="pl-controls${q.doors?.length ? ' has-doors' : ''}">${control('View', '俯视', { cmd: 'top' })}${control('View', '侧视', { cmd: 'side' })}${control('View', '复位', { cmd: 'fit' })}${control('View', '−', { cmd: 'out' })}${control('View', '＋', { cmd: 'in' })}${d.ports ? '' : control('Scale', d.scale ? '放大建筑' : '实际比例')}${q.doors?.length ? control('Ports', d.ports ? '返回选址' : '出港航道', {}, d.ports ? 'primary' : 'small') : ''}</div>
 ${pilotLabel(d, q)}
 </div>
 <div class="pl-legend">${d.ports ? '<span>拖动旋转　·　滚轮缩放　·　方位角调整建筑</span><span>金色为当前航道</span>' : `<span>拖动建筑平移　·　拖动 ↕ 升降　·　拖空白处旋转　·　每轴 ±${num(q.fence)} km</span><span>${d.scale ? '建筑与净空按同一比例' : '建筑放大显示，禁建区等比'}</span>`}</div></div>
 ${rail(v, q, d, check)}</div>
 <footer><span>${esc((!received(d, q) ? '' : check?.why) || '仅记录锚点，核对部署清单后再投放')}</span><div>${control('Done', '返回部署')}${control('Save', '采用锚点', {}, 'primary', why)}</div></footer>
 </section>`
}
export function plotAction(cmd, x, c) {
  if (!cmd.startsWith('plot')) return false
  const { v } = c,
    q = survey(v)
  if (cmd === 'plotView') {
    cameraOrder(x.cmd)
    return true
  }
  if ((cmd === 'plotPorts' || cmd === 'plotGate') && live(v) && q?.doors?.length) {
    const d = v.plot
    const n = q.doors.length
    if (cmd === 'plotPorts') d.ports = !d.ports
    d.berth = ((d.berth || 0) + n + (x.offset || 0)) % n
    c.refresh()
    if (d.ports) cameraOrder('quay')
    return true
  }
  if (cmd === 'plotScale' && live(v)) {
    v.plot.scale = !v.plot.scale
    c.refresh()
    return true
  }
  if (cmd === 'plotClear') {
    drop(v)
    c.need()
    c.refresh()
    return true
  }
  if (!q) return true
  if (cmd === 'plotEdit') {
    if (!live(v)) {
      v.fields ??= {}
      v.plot = { item: q.item, planet: planet(v), system: v.board.pages.stead.system, plan: {} }
      const marks = q.marks || []
      choose(v, q, marks.find((m) => m.way === q.here) || marks.find((m) => m.item === 5349) || marks[0])
    }
    const d = v.plot
    d.original = { ...d.plan }
    d.first = !d.saved
    d.edit = true
    changed(c)
    document.querySelector('.ct-window')?.scrollTo(0, 0)
    return true
  }
  const d = live(v)
  if (!d) return true
  if (cmd === 'plotDone' || cmd === 'plotSave') {
    if (cmd === 'plotSave' && approval(v)) return true
    if (cmd === 'plotDone' && d.first) drop(v)
    else {
      if (cmd === 'plotDone') {
        Object.assign(d.plan, d.original)
        v.fields.plotRef = String(d.plan.ref)
        for (const k of axes) setField(v, k, d.plan[k])
        d.invalid = ''
      }
      d.edit = false
      d.saved = true
    }
    c.need()
    c.refresh()
    document.querySelector('.pl-choices')?.scrollIntoView({ block: 'nearest' })
    return true
  }
  if (cmd === 'plotFly') {
    if (!approval(v) && !q.contract && q.arrival) {
      useSignal(c, 'castPoint', { work: { site: { ...d.plan }, planet: d.planet }, value: d.item })
      d.flying = true
      d.departed = performance.now()
      c.refresh()
    }
    return true
  }
  if (cmd === 'plotRotate') setField(v, 'bearing', turn(d.plan.bearing + x.angle))
  if (cmd === 'plotLevel') setField(v, 'up', 0)
  if (cmd === 'plotSuggest')
    choose(
      v,
      q,
      q.marks?.find((m) => m.ref === d.plan.ref),
    )
  matchFields(v, q)
  changed(c)
  return true
}
export function plotInput(k, c) {
  if (!k.startsWith('plot')) return false
  const q = survey(c.v)
  if (q && live(c.v)) {
    if (k === 'plotRef')
      choose(
        c.v,
        q,
        q.marks?.find((m) => m.ref === Number(field(c.v, k))),
      )
    else matchFields(c.v, q)
    changed(c, k === 'plotRef' ? 0 : 190)
  }
  return true
}
export function plotAfter(c) {
  const v = c.v,
    d = live(v),
    q = survey(v)
  if (!d?.edit || !q) return
  const canvas = document.querySelector('.pl-board canvas')
  if (!canvas) return
  const model = {
    plan: d.plan,
    scale: d.scale,
    detail: d.ports && q.doors?.length ? d.berth || 0 : -1,
    checked: received(d, q),
    chart: q,
    name: field(v, 'naming', '').trim() || item(c.s, d.item).name,
    error: d.invalid || (received(d, q) && q.site),
    place(numbers, send) {
      if (live(v) !== d || v.check) return
      place(v, q, numbers)
      if (send) changed(c)
      else c.refresh()
    },
  }
  mountPlot(canvas, model)
}
export function plotUpdate(c, m) {
  const d = live(c.v)
  if (
    d?.flying &&
    ((m.type === 'survey' && m.status) ||
      (m.type === 'workshop' &&
        performance.now() - d.departed > 1100 &&
        !['move', 'slip', 'align', 'spool', 'cross'].includes(c.s.self?.action)))
  ) {
    d.flying = false
    c.refresh()
  }
}
