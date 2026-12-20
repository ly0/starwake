import { num, item, esc, icon, pct, dots } from './chartkit.js'
import { metres } from './dropdata.js'
import { control, mark, tracking, whyLocked } from './battery.js'

import {
  tubeSelection,
  teamKey,
  stamp,
  orderGroup,
  waiting as settled,
  airborne,
} from './tubeselection.js'
import { tubeChoices, pierGuard, wingScores, groupBlock, groupClock } from './winggroup.js'
const names = {
  screen: '航道警戒',
  circle: '环港巡航',
  hold: '停驻',
  vector: '前往航点',
  engage: '接战',
  recall: '正在回收',
  slip: '跃迁返航',
}
const roles = { light: '轻型', support: '支援', heavy: '重型' }
const support = { jam: '信号压制', snare: '减速', displace: '跃迁扰动', drain: '电容干扰' }
const homing = (u) => u.mode === 'slip' || u.mode === 'recall'
const phase = (u) => names[u.mode] || (u.rest ? '整备 ' + u.rest + ' s' : u.count ? '待命' : '未装管')
const two = (n) => String(n + 1).padStart(2, '0')
const km = (n) => dots(n, 2) + ' km'
const image = (a) => `<img src="/art/mill/${a.art}.webp" alt="" draggable="false">`
const artName = (a) => a.name.split(' ')[0] + ' ' + a.name.split(' ').at(-1)
const pair = (name, line, cls = '') =>
  `<div class="fw-line ${cls}"><span>${name}</span><b>${line}</b></div>`
const joint = (...x) => `<div class="fw-joint">${x.join('')}</div>`
const life = (
  u,
  a,
) => `<i class="fw-bars" title="护盾 ${num(u.shield || 0)} / ${num(u.maxShield || 0)}　结构 ${num(u.frame || 0)} / ${num(u.maxFrame || 0)}">
 <i style="width:${pct(u.shield, u.maxShield)}%"></i><i style="width:${pct(u.frame, u.maxFrame)}%"></i></i>
 <i class="fw-pips" style="--fw-n:${a.stats.count}"><i style="width:${pct(u.count, a.stats.count)}%"></i></i>`

const typeLimit = (h, a) => {
  const i = Object.keys(roles).indexOf(a.role) + 1
  return h.occupied[i] >= h.limit[i] ? roles[a.role] + '管位已满' : ''
}
function profile(a, u) {
  const f = u.envelope
  const tag = support[f?.kind] || support[Object.keys(support).find((k) => a.stats[k])]
  const best =
    f?.optimal ?? (a.stats.effectRange || (!a.stats.ms && a.stats.burstReach) || a.stats.reach) / 1000
  const loss = f?.falloff || a.stats.falloff / 1000
  const limit = f?.limit || a.stats.targetRange / 1000
  return (
    pair((tag || '最佳射程') + (loss ? ' / 衰减' : ''), km(best) + (loss ? ' + ' + km(loss) : '')) +
    pair('接战上限', km(limit)) +
    (f
      ? (tag ? '' : pair('单轮基准', num(u.damage || 0) + ' HP')) +
        pair(
          '主指令周期',
          tracking(tag ? f.interval : f.total) + (u.next ? '　剩 ' + tracking(u.next) : ''),
        )
      : '')
  )
}
function issuer(u) {
  return (name, label, why = '', cls = '', extra = '', key = '') => {
    const group = orderGroup(name) && u.team.length > 1 ? teamKey(u.team) : ''
    return control(
      'tube' + name,
      label,
      why,
      cls,
      `data-key="fw${name}${key}-${u.slot}-${u.flight || 0}-${group}" data-group="${group}" data-tube="${u.slot}" data-model="${u.model || 0}" data-run="${u.flight || 0}" ${extra}`,
    )
  }
}
function rackSlots(s, h, slot, team) {
  return h.tubes
    .map((u) => {
      const a = item(s, u.model)
      return control(
        'fwTube',
        (a ? image(a) : icon('drone', 29)) +
          `<span><strong>${two(u.slot)}　${a ? esc(artName(a)) : '空管'}</strong><small>${phase(u)}${a ? ' · ' + u.count + ' 架' : ''}</small>${a ? life(u, a) : '<i class="fw-empty"></i>'}</span>`,
        '',
        'fw-tube ' + (u.mark ? 'armed ' : '') + (slot === u.slot && team.length > 1 ? 'fw-lead' : ''),
        `data-key="fw${u.slot}" data-tube="${u.slot}" title="${a ? esc(a.name) : '空发射管'}　[F${u.slot + 1}]　Ctrl 点选加减，Shift 连选" aria-pressed="${team.includes(u)}"`,
      )
    })
    .join('')
}

function transfer(s, h, u, current, n) {
  const a = item(s, current)
  if (!a)
    return `<p class="fw-note">机库里没有备机。请管理员从「远港设施 → 城防机库」调入城防型舰载机。</p>`
  const stock = h.reserve?.[current] || 0,
    count = u.count || 0,
    cap = Math.min(a.stats.count - count, stock)
  const why = u.rest
    ? '中队正在整备'
    : count === a.stats.count
      ? '已满编'
      : !stock
        ? '本型无备机'
        : count
          ? ''
          : typeLimit(h, a)
  const k = Math.min(n, cap)
  return `<div class="fw-transfer">
 ${pair('备机 ' + num(stock) + ' 架', count + ' / ' + a.stats.count + ' 架在管')}
 ${
   why
     ? '<p class="fw-note">' + why + '</p>'
     : joint(
         control(
           'fwLess',
           '−',
           k < 2 ? '至少装入一架' : '',
           '',
           `aria-label="减少装载" data-count="${k}"`,
         ),
         '<b>' + k + ' 架</b>',
         control(
           'fwMore',
           '＋',
           k === cap ? '已达上限' : '',
           '',
           `aria-label="增加装载" data-count="${k}"`,
         ),
         issuer(u)(
           'Load',
           count ? '补充' : '装管',
           '',
           'bp-blue',
           `data-id="${current}" data-count="${k}"`,
         ),
       )
 }
 </div>`
}
function stockList(s, h, current) {
  const models = Object.keys(h.reserve || {}).map((id) => item(s, +id))
  if (!models.length) return ''
  return `<h3>可用备机<small>${models.length} 种</small></h3><div class="fw-queue" data-key="fwQueue">
 ${models.map((a) => control('fwCraft', image(a) + `<span>${esc(a.name)}<small>#${a.id}　${typeLimit(h, a) || '满编 ' + a.stats.count + ' 架'}</small></span><b>× ${num(h.reserve[a.id])}</b>`, '', '', `data-key="c${a.id}" data-id="${a.id}" aria-pressed="${a.id === current}"`)).join('')}
 </div>`
}

const rad = Math.PI / 180
function offset(p) {
  const d = p.length * Math.cos(p.elevation * rad)
  return {
    x: d * Math.sin(p.angle * rad),
    y: d * Math.cos(p.angle * rad),
    z: p.length * Math.sin(p.elevation * rad),
  }
}
function wayfinder(p, src, host, t, u) {
  const vec = offset(p)
  const e = src.get(u.live)
  function track(id, c) {
    const o = src.get(id)
    if (!e || !o) return ''
    const x = o.x - e.x,
      y = o.y - e.y
    const mul = 68 / Math.max(0.001, p.length, Math.hypot(x, y))
    return `<circle cx="${x * mul}" cy="${-y * mul}" fill="${c}" r="3.5" />`
  }
  const x = 68 * Math.sin(p.angle * rad),
    y = -68 * Math.cos(p.angle * rad)
  const preset = (key, k, text, active) =>
    control('fw' + key, text, '', '', `data-n="${k}" aria-pressed="${active}"`)
  return `<div class="fw-plot"><h3>相对位移<small>方位 ${p.angle}°　仰角 ${p.elevation}°</small></h3>
 <div class="fw-way">${control(
   'fwAngle',
   `<svg viewBox="-80 -80 160 160" aria-hidden="true">
  <g stroke="#6eacca77" fill="none" stroke-width=".85">
   <circle r="68"/><circle r="45"/><circle r="22.5"/>
   <path d="M-75 0h150M0-75v150M-48-48L48 48M-48 48L48-48" stroke-dasharray="3 4"/>
   <circle r="72.5" stroke-width="4" pathLength="72" stroke-dasharray=".24 .76"/>
  </g>
  <path d="M0 0L${x} ${y}" stroke="#acf8e8" stroke-width="2"/><circle r="3.5" fill="#fff"/>
  <path fill="#a7fbe3" transform="rotate(${p.angle})" d="M0 -74L6 -62H-6Z"/>
  ${track(host, '#a1d6ff')}${track(t?.id, '#f9bb66')}</svg>`,
   '',
   '',
   'aria-label="点选位移方向，上方为正 Y，右侧为正 X"',
 )}
 <div><small>距离 · km</small><div class="fw-pad">${[1, 5, 15, 30, 60, 150, 250, 400].map((n) => preset('Leg', n, n, n === p.length)).join('')}</div>
 ${joint(control('fwTurn', '−5°', '', '', 'data-n="-5"'), control('fwTurn', '+5°', '', '', 'data-n="5"'))}</div>
 </div>
 <small>蓝 · 母港　金 · 所选目标　边缘含远处方位</small>
 ${joint(...[-90, -45, 0, 45, 90].map((n) => preset('Rise', n, (n > 0 ? '+' : '') + n + '°', p.elevation === n)))}
 ${pair('X / Y / Z', [vec.x, vec.y, vec.z].map((v) => dots(Math.round(v * 1000) / 1000, 2)).join(' / ') + ' km')}
 ${joint(issuer(u)('Move', '前往航点', '', 'bp-blue'), control('fwPlot', '取消'))}</div>`
}

function controls(s, p, src, v, u, a, t, camera) {
  const cmd = issuer(u),
    k = a.stats,
    recall = homing(u)
  let out = pair('距母港', metres(u.home || 0) + '　·　' + num(u.speed || 0) + ' m/s')
  if (u.mark) out += pair('接战中', esc(mark(src, u.mark)) + '　' + metres(u.range || 0), 'fw-mark')
  const lens = control(
    'fwLook',
    icon('focus', 15) + (camera === u.live ? '返回港区' : '随队观察'),
    '',
    '',
    `data-run="${u.flight}" aria-pressed="${camera === u.live}"`,
  )
  out += joint(lens, cmd('Recall', '召回 [R]', recall ? '中队已在回收途中' : ''))
  if (recall) return out
  out += joint(
    cmd('Hold', '停止', u.team.every((x) => x.mode === 'hold') ? '已停止' : ''),
    cmd('Orbit', '环港', u.team.every((x) => x.mode === 'circle') ? '正在环港' : ''),
    control('fwPlot', '设航点', '', '', `aria-expanded="${!!p}"`),
  )
  if (p) out += wayfinder(p, src, v.host, t, u)
  const boost = k.evade ? '规避' : k.strideMs ? '短跳' : '推进'
  const action = k.holdMs ? '短时牵制' : k.ringMs ? '单点共振' : '聚能脉冲'
  const grouped = u.team.length > 1
  const why =
    groupBlock(s, u, 'Burst') ||
    (u.drive ? '推进装置冷却中' : k.strideMs && !u.mark ? '短跳前先接战' : '')
  const auxBlock = groupBlock(s, u, 'Special') || u.note || ''
  const aux = k.holdMs || k.ringMs || k.burstMs
  out += `<h3>中队指令<small>${u.stock ? '副武器 ' + (u.rounds || 0) + ' / ' + u.stock : '独立冷却'}</small></h3>`
  const delay = Math.max(...u.team.map((x) => x.drive || 0))
  out += groupClock(u)
  out += joint(
    cmd(
      'Burst',
      grouped
        ? '编队推进' + (delay ? ' ' + delay + ' s' : '')
        : boost + (u.drive ? ' ' + u.drive + ' s' : ''),
      why,
    ),
    aux
      ? cmd(
          'Special',
          grouped ? '编队副指令' : action + (u.reload ? ' ' + u.reload + ' s' : ''),
          auxBlock,
          'bp-hot',
          `data-aim="${esc(u.mark || '')}"`,
        )
      : '',
  )
  if (u.boost) out += pair((grouped ? two(u.slot) + ' 管 · ' : '') + boost + '生效', tracking(u.boost))
  if (aux) out += pair(action, km(u.envelope.special))
  if (aux && auxBlock) out += `<small>${esc(auxBlock)}</small>`
  out += pierGuard(s, v, u, cmd)
  return out
}

function actionBar(v, t, u, src) {
  const cmd = issuer(u)
  const suffix = u.team.length > 1 ? ' ×' + u.team.length : ''
  if (!u.live) {
    const ready = v.hangar.tubes.filter(settled)
    return (
      `<span class="fw-count">${icon('drone', 17)}待命 ${ready.length}</span>` +
      cmd(
        'Launch',
        suffix ? '放飞' + suffix : '放飞 ' + two(u.slot),
        settled(u) ? '' : !u.model ? '发射管空置' : '请等待整备完成',
        'bp-blue',
      ) +
      cmd('All', '全部放飞', ready.length ? '' : '没有已整备中队')
    )
  }
  const reason = homing(u)
    ? '正在回收'
    : !t
      ? '请选择目标'
      : t.reason ||
        (t.left > 0
          ? '等待 ' + tracking(t.left)
          : t.left < 0
            ? '未锁定'
            : u.team.every((x) => x.mark === t.id)
              ? '正在接战'
              : '')
  const attrs = `data-aim="${esc(t?.id || '')}"`
  const lock =
    t?.left < 0 ? control('lock', icon('target', 15) + '锁定', whyLocked(v, t), '', attrs) : ''
  return (
    `<span class="fw-target"><b>${t ? esc(mark(src, t.id)) : '选择港外目标'}</b><small>${esc(reason || '许可接战')}</small></span>` +
    lock +
    cmd('Engage', icon('attack', 15) + '接战' + suffix, reason, 'bp-shot', attrs) +
    cmd('Recall', '召回' + suffix, homing(u) ? '正在回收' : '')
  )
}

// Local filters, quantity and course are drafts. Commands retain the clicked
// tube, model, sortie and target until accepted by the server.
export function flightWatch() {
  let slot = 0,
    craft = 0,
    qty = Infinity,
    plot = null
  const selection = tubeSelection()
  function pick(n) {
    selection.clear()
    slot = n
    qty = Infinity
    plot = null
  }
  function render(s, v, src, t, camera) {
    const h = v.hangar
    if (!h.tubes[slot]) pick(0)
    const team = selection.read(v, slot)
    const u = { ...h.tubes[slot], team },
      reserve = Object.keys(h.reserve || {}).map(Number)
    if (!reserve.includes(craft)) {
      craft = reserve.find((k) => !typeLimit(h, item(s, k))) || reserve[0] || 0
      qty = Infinity
    }
    if (plot?.flight !== u.flight || homing(u)) plot = null
    const id = u.model || craft,
      a = item(s, id),
      cmd = issuer(u)
    const parts = h.tubes.filter(airborne)
    const prep = h.tubes.filter(settled)
    const panel = `<div class="fw-console" data-key="fw-main">
   <h3>${icon('drone', 19)}　城防中队<small>${num(h.used)} / ${num(h.capacity)} m³</small></h3>
   <div class="fw-limit">${['装管', ...Object.values(roles)].map((word, i) => `<span>${word} <b>${h.occupied[i]} / ${h.limit[i]}</b></span>`).join('')}</div>
   ${joint(cmd('All', '放飞待命 ' + prep.length, prep.length ? '' : '没有待命中队'), cmd('RecallAll', '全体召回 ' + parts.length, parts.length ? '' : '没有待召回中队'))}
   ${tubeChoices(s, h, u)}
   <section data-key="tube${u.slot}">
   <h3><b>${two(slot)} 号发射管</b><small>${phase(u)}</small></h3>
   ${a ? `<div class="fw-unit">${image(a)}<span>${esc(a.name)}<small>${u.count ? '在编 ' + u.count + ' / ' + a.stats.count + ' 架　·　' : '备选　·　'}#${id}</small>${u.count ? life(u, a) : ''}</span></div>` : ''}
   ${u.live ? controls(s, plot, src, v, u, a, t, camera) : team.length === 1 ? transfer(s, h, u, id, qty) : ''}
   ${u.count && !u.live ? joint(cmd('Launch', team.length > 1 ? '放飞所选 ' + team.length + ' 队' : '放飞本队', u.rest ? '请等待整备完成' : '', 'bp-blue'), team.length === 1 ? cmd('Unload', '卸管', u.rest ? '整备中' : u.drive || u.reload ? '冷却中，稍后卸管' : '', '', `data-count="${u.count}"`) : '') : ''}
   ${wingScores(h)}
   ${a ? `<div class="fw-spec">${profile(a, u)}</div>` : ''}
   ${u.model ? '' : stockList(s, h, craft)}
   </section>
   <p class="fw-note">${u.live ? '锁定后下达接战指令。X 停火，仍在飞行的弹药会继续前进。交还火控将召回全部中队。' : '选择下方发射管或按 F1 至 F' + h.tubes.length + ' 切换。按 G 返回建筑武器。'}</p>
  </div>`
    return { panel, tubes: rackSlots(s, h, slot, team), bar: actionBar(v, t, u, src) }
  }
  function handle(e, btn, v, t, lens, signal, toast) {
    const d = btn.dataset,
      op = d.bp,
      h = v.hangar,
      u = h?.tubes[slot]
    const stale = () => toast('架次或指令已更新，请核对当前中队', false)
    if (!u) return stale()
    switch (op) {
      case 'fwSingle':
        pick(slot)
        return
      case 'fwEvery':
        selection.selectAll(v, slot)
        plot = null
        return
      case 'fwTube':
      case 'fwPick': {
        const x = h.tubes[+d.tube]
        if (!x) return stale()
        if (op === 'fwPick' && ((x.model || 0) !== +d.model || (x.flight || 0) !== +d.run))
          return stale()
        if (op === 'fwPick' || e.ctrlKey || e.metaKey || e.shiftKey) {
          if (!selection.toggle(v, slot, +d.tube, e.shiftKey))
            return toast('请同时选择在外中队，或同时选择待命中队', false)
          plot = null
        } else pick(+d.tube)
        return
      }
      case 'fwCraft':
        craft = +d.id
        qty = Infinity
        return
      case 'fwLess':
      case 'fwMore': {
        const max = +d.count
        qty = Math.max(1, max + (op === 'fwMore' ? 1 : -1))
        return
      }
      case 'fwLook':
        if (u.live && u.flight === +d.run) lens.accompany(u.live)
        return
      case 'fwPlot':
        plot = plot ? null : { flight: u.flight, length: 15, angle: 0, elevation: 0 }
        return
      case 'fwLeg':
        if (plot) plot.length = +d.n
        return
      case 'fwTurn':
        if (plot) plot.angle = (plot.angle + 360 + +d.n) % 360
        return
      case 'fwRise':
        if (plot) plot.elevation = +d.n
        return
      case 'fwAngle': {
        if (plot && e.detail) {
          const b = btn.getBoundingClientRect()
          plot.angle =
            (Math.round(
              Math.atan2(e.clientX - b.left - b.width / 2, b.top + b.height / 2 - e.clientY) / rad,
            ) +
              360) %
            360
        }
        return
      }
    }
    if (+d.tube !== slot || +d.model !== (u.model || 0) || +d.run !== (u.flight || 0)) return stale()
    const c = {
      mode: op,
      slot,
      ref: v.post,
      runId: v.session,
      trade: v.sequence,
      item: u.model || 0,
      value: u.flight || 0,
    }
    if (orderGroup(op.slice(4))) {
      const team = selection.read(v, slot)
      if (d.group !== (team.length > 1 ? teamKey(team) : '')) return stale()
      if (team.length > 1) c.wings = team.map(stamp)
    }
    if (op === 'tubeScreen') {
      c.origin = +d.level
      c.target = d.ship
    } else if (op === 'tubeLoad') {
      if ((u.model || craft) !== +d.id) return stale()
      c.item = +d.id
      c.origin = +d.count
    } else if (op === 'tubeUnload') {
      if (u.count !== +d.count) return stale()
      c.origin = u.count
    } else if (op === 'tubeSpecial' || op === 'tubeEngage') {
      if (!d.aim || d.aim !== (op === 'tubeSpecial' ? u.mark : t?.id)) return stale()
      c.target = d.aim
    } else if (op === 'tubeMove') {
      if (!plot || plot.flight !== u.flight) return stale()
      Object.assign(c, offset(plot))
    }
    if (signal(c)) {
      selection.issued(c)
      qty = Infinity
      plot = null
    }
  }
  return {
    reset: () => {
      pick(0)
      craft = 0
    },
    render,
    handle,
    toggle: (v, n) => {
      plot = null
      return selection.toggle(v, slot, n)
    },
    pick,
  }
}
