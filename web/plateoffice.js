// Single flight desk for selecting a benchmark, acquiring two independent
// exposures and comparing the resulting distance with the star chart.
import {
  wayAt,
  stars,
  groups,
  starTints,
  starKinds,
  starNumber,
  orbitalCode,
  surveyChart,
} from './galaxy.js'
import { icon, num } from './icons.js'
import { portrait, arrivalTime } from './ui.js'
import { button, go, pick } from './controls.js'
import { leg, foldCost, bearingName, travelTo, separation, KM_AU, KM_LY } from './astrometry.js'
import { chooseSurvey, surveyPlan, surveyRange } from './sightplan.js'
import { grades, limits, award, restorePair } from './triangulation.js'
import { drawPlate } from './plateart.js'
import { heading, radians } from './parallax.js'

const grade = (g) => grades[g] + ' 级'
const progress = (r) => (r?.b ? 2 : r ? 1 : 0)
const arc = (m) => (m / 1000).toFixed(3) + '″'
const ly = (n) => (n / KM_LY).toFixed(6) + ' ly'
const au = (km) => separation(km / KM_AU)
const money = (n) => num(n) + ' CR'
const local = (id, way) => wayAt(stars[id], way)[5] !== 0
const body = (q) =>
  q.field.historical
    ? '原址 · ' + orbitalCode(surveyChart(q.field.id, q.field.historical), q.way)
    : orbitalCode(stars[q.field.id], q.way)
const starName = (n) => stars[n].name + '主星'
const sourceLabel = { saved: '已读数', plan: '预计落点', actual: '本舰', undock: '离港后' }
const altitude = (q) => (q.pitch >= 0 ? '+' : '') + (q.pitch / radians).toFixed(2) + '°'
const archiveSize = 9
const tool = (op, txt, options = {}, cls = '', reason = '') =>
  button('ps' + op, txt, options, cls, reason)
function archived(s, v) {
  const files = s.brief.career.plates || []
  if (v.readback == null) return null
  return files.find((f) => f.system === v.readback) || null
}
function view(s, v) {
  const entry = archived(s, v)
  if (entry) {
    const id = entry.system
    const pair = restorePair(entry)
    return {
      entry,
      pair,
      id,
      subject: { star: entry.star },
      complete: true,
      files: s.brief.career.plates,
    }
  }
  return surveyPlan(s)
}
function keeper(s, v, m) {
  const { pair, entry, started, other, complete, stored, pay } = m
  const roster = s.brief.career.plates || []
  const officer = s.catalog.agents[2]
  const line = v.folder
    ? '每个星系保留最高等级的一份记录。选择条目，查看两次读数时的本舰位置与星空。'
    : other
      ? '你在' + stars[other.system].name + '还有未提交的读数。完成或放弃后才能开始下一次测距。'
      : entry
        ? '这是已提交的最佳观测。两次读数使用当时的本舰位置。'
        : complete
          ? pay.pay
            ? '两次读数已齐。停靠本星系任一空间站即可提交。'
            : '已有同级或更好的记录，重复观测不会增加报酬。'
          : !pair.clean
            ? pair.mask
              ? '两处都要看清整颗主星。请调整测点或选择其他目标。'
              : '视差需要达到 1 角秒。试试换一个离视线更远的测点。'
            : started
              ? '第二次观测仍要对准' + pair.a.q.name + '。选择另一类设施，抵达后停船读数。'
              : stored
                ? '本星系已经归档。提高测距等级可以领取差额。'
                : '在一座空间站和一道星门旁分别观测同一颗主星。两次都在本星系完成。'
  const info = entry
    ? pick(icon('arrow', 14) + ' 当前星系', { readback: null, folder: false }, 'small')
    : v.folder
      ? pick(icon('orbit', 14) + ' 本次观测', { folder: false }, 'small')
      : pick(
          icon('log', 15) + ' 档案　' + num(roster.length),
          { folder: true, sequence: 0 },
          'small',
        )
  return `<header class="ps-advisor">
 ${portrait(officer.portrait, officer.name)}
 <div><b>${officer.name}</b><small>${officer.role}</small></div>
 <div class="ps-advice">${line}</div>
 <div class="ps-ops">${info}${pick(icon('info', 15) + ' 规则', { guide: !v.guide }, 'small' + (v.guide ? ' primary' : ''))}</div></header>`
}
function rules(id) {
  return `<section class="ps-guide"><div><strong>双点测距</strong>　两次停船观测各需 3.2 秒。距星门或停靠信标 40 km 内可开始。测量会结束离门保护，改变航向会中断读数。记录随飞行员保存。</div>
 <div>目标可选本星系的直连邻星或同星座主星。基线越长、方向越接近垂直于视线，通常越容易量准。图上距离取自三维坐标。实测距离由两条视线交会求出。</div>
 <div class="ps-grade-list">${limits
   .slice(1)
   .map(
     (n, i) =>
       `<span><b>${grades[i + 1]}　≥ ${n / 1000}″</b> ${money(award(id, i + 1))} · 声望 +${i + 1}</span>`,
   )
   .join('')}</div>
 <small>按 0.001″ 取整评级，每星系只收录最高等级。升级补差额。低安星系信用点报酬增加 50%。</small></section>`
}
function targets(m) {
  const { targets, subject, started, id } = m
  const order = targets
  return `<aside class="ps-stars">
 <div class="ps-cap"><span>观测目标</span><span>${order.length} 颗</span></div>
 <div data-key="target-list-${id}" class="ps-targets">${order
   .map((r) => {
     const sun = stars[r.star]
     const q = r.best
     const disabled = started && r.star !== subject.star
     const label = q.clean ? arc(q.milliarcs) : q.mask ? '遮挡' : '不足 1″'
     return `<button type="button" data-do="psStar" data-id="${r.star}" style="--spectral:${starTints[sun.star]}" aria-pressed="${r.star === subject.star}" ${disabled ? 'disabled' : ''} title="${disabled ? '完成或放弃当前记录后可更换主星' : sun.name + ' · ' + starKinds[sun.star] + ' · ' + ly(r.distance)}">
    <i></i><span><b>${sun.name}</b><small>${r.gate != null ? '直连' : '同星座'} · ${(r.distance / KM_LY).toFixed(3)} ly</small></span><em class="${!q.clean ? 'ps-warn' : ''}">${label}</em></button>`
   })
   .join('')}</div>
 <div class="ps-bottom">按推荐测点预估视差</div></aside>`
}
function detailBar(m, v) {
  const {
    pair,
    subject: { star },
    complete,
    entry,
  } = m
  const body = stars[star]
  const caption = entry ? '归档' : complete ? '实测' : '预计'
  const mode = v.exhibit || 'map'
  const tab = (code, label) =>
    pick(label, { exhibit: code }, mode === code ? 'small primary' : 'small text')
  const result = pair.clean ? ly(pair.distance) : '—'
  const statistic = (name, value, flag = '') =>
    `<div><small>${name}</small><strong${flag ? ' data-meter="' + flag + '"' : ''}>${value}</strong></div>`
  return `<section class="ps-telescope">
 <div class="ps-name"><div><small>${groups[body.group].name}　/　${starNumber(star)}　·　${starKinds[body.star]}</small>
 <strong><i style="--spectral:${starTints[body.star]}"></i>${starName(star)}</strong></div>
 <div><small>星表距离</small><b>${ly(pair.a.q.stellar)}</b></div></div>
 <div class="ps-mode">${tab('map', '航路')}${tab('parallax', '视差')}${tab('discs', '星面')}<button type="button" class="small ps-horizon" data-do="psHorizon" title="打开黑洞观测 [Alt+B]">${icon('lensHole',15)}黑洞观测</button></div>
 <div class="ps-film" data-persist data-key="scope"><canvas aria-label="两次观测的轨道与视线"></canvas></div>
 <div class="ps-results">
 ${statistic('实距 · A 至 B', au(pair.span), 'span')}
 ${statistic('有效基线', au(pair.transverse), 'cross')}
 ${statistic(caption + '视差', pair.clean ? arc(pair.milliarcs) : pair.mask ? '星面遮挡' : arc(pair.milliarcs), 'angle')}
 ${statistic(caption + '距离', result, 'distance')}
 </div>
 </section>`
}

function chooseSite(s, m, point, index) {
  const { id, entry, pair, here, subject } = m
  const i = point.way
  const port = local(id, i)
  const title = bearingName(s, i, id)
  const letter = index ? 'B' : 'A'
  const mark = point.kind === 'saved'
  const locked = mark || entry || s.self.action === 'parallax'
  const tone = point.q.shadow ? 'ps-warn' : ''
  const pos = point.q.shadow?.disc
  const key = port ? 'port' : 'gate'
  const type = (port ? '空间站' : '星门') + (point.field.historical ? '原址' : '')
  const state = sourceLabel[point.kind]
  let picker = `<b class="ps-fixed" title="${title}">${title}</b>`
  if (!locked) {
    const sites = port ? m.ports : m.gates
    const opt = (k) => {
      const row = subject.sites.get(k)
      const q = subject.choices.find(
        (r) =>
          (r.a.way === k && pair.b.way === r.b.way) ||
          (r.b.way === k && pair.a.way === r.a.way) ||
          (r.a.way === k && pair.a.way === r.b.way) ||
          (r.b.way === k && pair.b.way === r.a.way),
      )
      const value = !q ? '' : q.mask ? '遮挡' : arc(q.milliarcs)
      const suffix = row.q.shadow ? ' · 有遮挡' : value ? ' · ' + value : ''
      return `<option value="${k}"${i === k ? ' selected' : ''}>${bearingName(s, k, id)}${suffix}</option>`
    }
    picker = `<select data-facility="${key}" aria-label="${type}测点" title="${title}">${sites.map(opt).join('')}</select>`
  }
  const scope = tool('Lens', icon('optical', 15) + ' 观测镜', { eye: index }, 'text small')
  const bearings = `<span title="方位 / 仰角">${heading(point.q.yaw)}　${altitude(point.q)}</span>`
  const offset =
    point.kind === 'plan' ? '7.8' : surveyRange(point.field, point.dx, point.dy, point.dz).toFixed(2)
  const step = entry || mark ? '' : here === i ? ' · 本地' : ''
  const note = pos ? pos.name + ' 遮挡' : state + ' · ' + offset + ' km'
  return `<section class="ps-site${mark ? ' ps-done' : ''}" data-point="${letter}" data-way="${i}" data-fix="${point.kind}">
 <header><strong>${letter}</strong><span>${type}${step}</span>
 <small class="${tone}" title="${note}">${mark ? icon('check', 12) : ''}${note}</small></header>
 ${picker}
 <div>${bearings}${scope}</div></section>`
}
function direction(s, m) {
  const { complete, pair, id, here, next, stationHere, started, other, inRange, travel, pay } = m
  const a = s.self.action
  const act = (key, label, note, allow = true, opts = {}) => ({ key, label, note, allow, opts })
  if (other)
    return act('Resume', '返回' + stars[other.system].name + '星系', '跨星系时保留已完成的读数')
  if (a === 'parallax') {
    if (s.self.speed > 0) return act('Stop', '取消等候', '减速中 · ' + s.self.speed + ' m/s · 停稳后自动读数')
    const remain = Math.max(0, 16 - (s.self.taskTime || 0)) * 0.2
    return act(
      'Stop',
      '中断读数　' + remain.toFixed(1) + ' 秒',
      starName(m.subject.star) + ' · 正在曝光',
    )
  }
  if (['cross', 'spool', 'slip', 'align'].includes(a))
    return act(
      'Fly',
      '航行中　' + Math.round((s.self.phase || 0) * 100) + '%',
      '抵达后继续观测',
      false,
    )
  if (a === 'dock') return act('Dock', '正在停靠', '停靠后可提交记录', false)
  if (complete) {
    if (!pay.pay) return act('Discard', '结束本次观测', '原有等级和报酬保持不变')
    if (s.self.docked) return act('File', '提交测距记录', '本星系空间站 · ' + stars[id].name)
    if (stationHere) return act('Dock', '停靠并准备提交', '当前站 · ' + bearingName(s, here))
    const i = m.station.way
    const t = leg(id, here, i, s.self.class)
    return act(
      'Dock',
      '返站停靠 · ' + separation(t.au),
      bearingName(s, i) + '　/　' + t.time.toFixed(1) + ' 秒',
      s.self.energy >= foldCost(s, i),
    )
  }
  if (!pair.clean) {
    if (m.subject.best.clean)
      return act('Best', '改用推荐测点', pair.mask ? '当前组合有遮挡' : '视差不足 1 角秒')
    return act(
      'Blocked',
      started ? '另选观测目标' : '更换观测目标',
      pair.mask ? '星面被遮挡' : '视差不足 1 角秒',
      false,
    )
  }
  if (next.way !== here) {
    const ready = s.self.energy >= foldCost(s, next.way)
    return act(
      'Fly',
      (next.port ? '折航至空间站' : '折航至门前') + ' · ' + separation(travel.au),
      ready
        ? travel.time.toFixed(1) + ' 秒 · 抵达后停船，不会过门'
        : '等待电容恢复至 ' + foldCost(s, next.way),
      ready,
    )
  }
  if (s.self.docked) return act('Undock', '离港 · 准备读数', '离港后先确认星面清晰')
  if (a !== 'idle' || s.self.fire || s.self.sensors?.fire) return act('Stop', '停船', '保持静止 · 每次观测 3.2 秒')
  if (!inRange) return act('Near', '接近' + (next.port ? '停靠信标' : '星门'), '进入 40 km 内再停船')
  const warning = arrivalTime(s, s.self)
    ? '观测将结束离门保护'
    : s.self.speed > 0 ? '停稳后自动观测 · ' + s.self.speed + ' m/s' : '保持静止 · 3.2 秒'
  return act('Read', started ? '读取 B 点' : '读取 A 点', warning)
}
function consolePanel(s, m) {
  const { id, started, pair, complete, subject, other, pay, stored, entry } = m
  const score = pair.clean ? grade(pair.grade) : '—'
  const second = entry ? money(award(id, pair.grade)) : pay.pay ? '+' + money(pay.pay) : '—'
  const note = entry
    ? '已归档'
    : stored
      ? '已录 ' + grades[stored.grade] + ' 级 · 升级补差'
      : '首次归档'
  const hint = `<div class="ps-pay"><div><small>${note}</small><strong>${score}</strong></div>
 <div><small>${entry ? '累计报酬' : complete ? '可领取' : '预计报酬'}${!entry && pay.standing ? ' · 声望 +' + pay.standing : ''}</small><strong>${second}</strong></div></div>`
  const pairLine = chooseSite(s, m, pair.a, 0) + chooseSite(s, m, pair.b, 1)
  let bottom
  if (entry) {
    bottom = `<div class="ps-read-actions">${go('map', icon('map', 16) + ' 在星图查看', { item: id }, 'primary')}${pick('返回档案', { folder: true, readback: null }, 'small')}</div>`
  } else {
    const { key, label, note, allow } = direction(s, m)
    const action = tool(key, label, {}, 'primary ps-primary', allow ? '' : note)
    const options = []
    const flying = ['parallax', 'cross', 'spool', 'slip', 'align', 'dock'].includes(s.self.action)
    if (flying && s.self.action !== 'parallax')
      options.push(tool('Helm', '看外景', {}, 'small text'))
    if (!other && !complete && !flying && m.next.way !== m.here)
      options.push(tool('Range', icon('tune', 13) + ' 落点', {}, 'small text'))
    if ((other || started) && !flying && key !== 'Discard')
      options.push(tool('Discard', '放弃', {}, 'small text'))
    else if (!flying && !complete && !other && !started && pair !== subject.best)
      options.push(tool('Best', '推荐', {}, 'small text'))
    bottom = `<div class="ps-control"><span title="${note}">${note}</span>
    <div>${action}${options.join('')}</div></div>`
  }
  const saved = entry ? 2 : progress(started)
  return `<aside class="ps-console">
 <div class="ps-cap"><span>${entry ? '双点记录' : '观测顺序'}</span><span>${saved} / 2</span></div>
 ${pairLine}${hint}${bottom}</aside>`
}

function archive(s, v) {
  const files = s.brief.career.plates || []
  const page = Math.max(0, Math.min(v.sequence || 0, Math.ceil(files.length / archiveSize) - 1))
  const shown = files.slice(page * archiveSize, page * archiveSize + archiveSize)
  const title = '星系档案 · ' + num(files.length) + ' / ' + num(stars.length)
  return `<section class="ps-archive"><header><h3>${title}</h3>
 <div>${pick('上一页', { sequence: page - 1 }, 'small', page ? '' : '已在第一页')}<span>${page + 1} / ${Math.max(1, Math.ceil(files.length / archiveSize))}</span>
 ${pick('下一页', { sequence: page + 1 }, 'small', (page + 1) * archiveSize < files.length ? '' : '已在最后一页')}</div></header>
 ${
   shown
     .map((f) => {
       const p = restorePair(f)
       return `<button class="ps-file" data-do="psOpen" data-id="${f.system}"><span>${starNumber(f.system)}　<b>${stars[f.system].name}</b></span><span>${starName(f.star)}</span><small>${body(p.a)}　→　${body(p.b)}</small><span>${au(p.span)}</span><span>${arc(p.milliarcs)}</span><b>${grade(p.grade)}</b>${icon('right', 13)}</button>`
     })
     .join('') ||
   `<div class="ps-empty">${icon('optical', 44)}<h3>尚无已归档的测距记录</h3><p>在一个星系完成两次读数，停靠空间站后提交。</p>${pick('返回观测', { folder: false }, 'primary')}</div>`
 }</section>`
}
export function render(s, v) {
  const filed = v.watchSurvey
  if (filed && !s.brief.career.exposure) {
    if (s.brief.career.plates?.some((f) => f.system === filed.id && f.star === filed.star)) {
      v.readback = filed.id
      v.folder = false
    }
    v.watchSurvey = null
  }
  const m = view(s, v),
    { id, pair, subject, entry } = m
  const page = v.folder
    ? archive(s, v)
    : `<div class="ps-main">${entry ? fileInfo(s, m) : targets(m)}${detailBar(m, v)}${consolePanel(s, m)}</div>`
  return `<div class="ps-office" data-system="${id}" data-star="${subject.star}" data-record="${entry ? 'archive' : v.folder ? 'list' : m.complete ? 'ready' : m.started ? 'second' : 'first'}" data-quality="${pair.clean ? pair.grade : 0}">
 ${keeper(s, v, m)}${v.guide ? rules(id) : ''}${page}</div>`
}
function fileInfo(s, m) {
  const { id, entry, pair } = m
  const site = (
    q,
    k,
  ) => `<section><small>${k}　${(local(id, q.way) ? '空间站' : '星门') + (q.field.historical ? '原址' : '')}</small>
 <b>${bearingName(s, q.way, id)}</b>
 <span>东 ${(q.fix[1] / 100).toFixed(2)} km</span><span>南 ${(q.fix[2] / 100).toFixed(2)} km</span>${q.fix[3] ? '<span>高 ' + (q.fix[3] / 100).toFixed(2) + ' km</span>' : ''}</section>`
  return `<aside class="ps-record"><div class="ps-cap"><span>已归档</span>${icon('check', 15)}</div>
 <h3>${stars[id].name}</h3><small>${starNumber(id)} · ${groups[stars[id].group].name}</small>
 ${site({ ...pair.a, fix: entry.a }, 'A')}${site({ ...pair.b, fix: entry.b }, 'B')}
 <p>相对各自航标的偏移。点击观测镜还原当时的星空。</p></aside>`
}
function instrument(s, point, k) {
  if (!point) return
  const { field, q, kind } = point
  const anchor = wayAt(surveyChart(field.id, field.historical), field.way)
  const x = point.dx ?? field.origin[0] - anchor[0]
  const y = point.dy ?? field.origin[2] - anchor[1]
  const z = point.dz ?? field.origin[1] - anchor[6]
  const label = field.historical
    ? '原址实测'
    : kind === 'saved'
      ? '实测'
      : kind === 'actual'
        ? '本舰'
        : '预报'
  s.scope.receipt({
    mode: 'plate',
    historical: field.historical,
    label,
    caption: '测点 ' + (k ? 'B' : 'A') + ' · ' + sourceLabel[kind],
    id: field.id,
    to: field.way,
    x,
    y,
    z,
    km: surveyRange(field, x, y, z).toFixed(2),
    expect: { key: q.key, stage: q.shadow ? 'sky' : 'detail' },
  })
}
function chooseSiteByWay(s, m, way, update) {
  if (m.entry || m.complete || s.self.action === 'parallax') return
  const isStation = local(m.id, way)
  if (m.started && isStation === local(m.id, m.pair.a.way)) return
  const values = { star: m.subject.star, port: m.station.way, gate: m.relay.way }
  values[isStation ? 'port' : 'gate'] = way
  chooseSurvey(s, values)
  update({})
}
export function after({ s, v, update }) {
  const canvas = document.querySelector('.ps-film canvas')
  if (!canvas) return
  const m = view(s, v)
  drawPlate(canvas, m.pair, v.exhibit || 'map', s.saver, (q) => {
    if (q.eye != null) instrument(s, q.eye ? m.pair.b : m.pair.a, q.eye)
    else chooseSiteByWay(s, m, q.way, update)
  })
}
export function input(el, { s, v, update }, type) {
  if (type === 'change' && el.dataset.facility) chooseSiteByWay(s, view(s, v), +el.value, update)
}
export function action(op, d, { s, v, update, send, route, open, toast, confirm, close }) {
  const m = view(s, v)
  if (op === 'psHorizon') return s.lensDesk.open(m.subject.star)
  if (op === 'psHelm') return close()
  if (op === 'psOpen') return update({ folder: false, readback: +d.id, exhibit: 'map' })
  if (op === 'psLens') return instrument(s, +d.eye ? m.pair.b : m.pair.a, +d.eye)
  if (m.entry) return
  const { here, id, subject, started, next, other } = m
  const sheet = other || started
  const reset = (star) => {
    chooseSurvey(s, { star, port: null, gate: null })
    update({})
  }
  if (op === 'psStar' && !started && s.self.action !== 'parallax') return reset(+d.id)
  if (op === 'psBest') return reset(subject.star)
  if (op === 'psResume' && other) return open('map', { item: other.system })
  if (op === 'psDiscard' && sheet) {
    const packet = {
      mode: 'discard',
      origin: sheet.system + 1,
      value: sheet.star + 1,
      ref: sheet.ref,
    }
    return confirm(
      '结束这次测距',
      '放弃对' + starName(sheet.star) + '的本次观测？已归档的记录保留。',
      () => {
        v.watchSurvey = null
        send('parallax', packet)
      },
      '放弃本次读数',
    )
  }
  if (other) return
  if (op === 'psRange') return s.approachPlan.show(next.way, close, subject.star)
  const intent = direction(s, m)
  if (op !== 'ps' + intent.key || !intent.allow) return
  if (op === 'psStop') {
    route.interrupt()
    return send('stop')
  }
  if (op === 'psUndock') {
    route.interrupt()
    return send('undock')
  }
  if (op === 'psNear') {
    const hub = s.entities.find((e) => e.kind === (next.port ? 'station' : 'gate'))
    if (hub) {
      route.interrupt()
      send('approach', { target: hub.id })
    }
    return
  }
  if (op === 'psRead' || op === 'psFile') {
    const mode = op === 'psFile' ? 'file' : started ? 'second' : 'first'
    const ref = sheet?.ref ?? s.brief.career.serial + 1
    if (op === 'psRead') {
      chooseSurvey(s, { star: subject.star, port: m.station.way, gate: m.relay.way })
      route.interrupt()
    }
    if (
      send('parallax', { mode, origin: id + 1, item: here + 1, value: subject.star + 1, ref, ...(op === 'psRead' ? { note: 'settle' } : {}) }) &&
      mode === 'file'
    )
      v.watchSurvey = { id, star: subject.star }
    return
  }
  if (op === 'psFly' || op === 'psDock') {
    const to = op === 'psFly' ? next.way : m.stationHere ? here : m.station.way
    chooseSurvey(s, { star: subject.star, port: m.station.way, gate: m.relay.way })
    return travelTo(s, send, route, toast, to, op === 'psDock')
  }
}
