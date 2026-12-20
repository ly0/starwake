import {
  field,
  item,
  num,
  dots,
  esc,
  grade,
  cubic,
  pads,
  note,
  tab,
  pair,
  meter,
  title,
  form,
  qty,
  jump,
  option,
  empty,
} from './chartkit.js'
import { receiver, bayGauge } from './presssignal.js'
import { plate } from './batchcard.js'
import { good } from './ui.js'
import { labelOf } from './fitdata.js'
import { at, stock, readings } from './shipdevices.js'
import { plan, controlAction } from './systemcontrol.js'
import {
  bins,
  materials,
  material,
  stack,
  manifest,
  providerId,
  submitPress,
  millDistance,
  stocks,
} from './pressorders.js'

const glyph = (s, id) => (id < 4 ? good(id) : plate(item(s, id)))
const processButton = (text, action, meta = {}, cls = 'small', why = '') =>
  tab('press', text, { action, ...meta }, cls, why)
const guide = () =>
  pads(
    jump('holds', '矿物舱', { holdSlot: 3 }, 'small'),
    jump('cargo', '物资库存', { fromPile: 'aboard' }, 'small'),
    jump('stead', '提炼设施', { yardTab: 'mill' }, 'small'),
  )

function selector(v, k, entries, choice, placeholder, label) {
  if (!entries.length) return ''
  return option(v, k, choice ? entries : [['', placeholder], ...entries], choice || '', label)
}
function serviceInput(v, g, label) {
  const { key, options, choice, picked } = g
  if (!options.length && !picked) return ''
  const choices = [
    ['', '自动选择' + (choice && !picked ? ' · ' + choice.name : '')],
    ...options.map((o) => [providerId(o), o.name]),
  ]
  if (picked && !choice) choices.unshift([picked, '已失联 · 请重新选择'])
  return option(v, key, choices, picked, label)
}

function yieldLine(q) {
  const diff = q.saved,
    rate = q.before ? (Math.abs(diff) * 100) / q.before : 0
  const note = diff >= 0 ? '节省' : '增加'
  return `<div class="pr-yield ${diff < 0 ? 'pr-loss' : ''}">
    <div><span>原料体积</span><b>${cubic(q.before)}</b></div>
    <div><span>成品体积</span><b>${cubic(q.after)}</b></div>
    <div class="pr-bar" role="img" aria-label="${note} ${dots(rate, 1)}%"><i style="width:${q.before ? (100 * Math.min(q.before, q.after)) / Math.max(q.before, q.after) : 0}%"></i></div>
    <div><strong>${note} ${cubic(Math.abs(diff))}</strong><span>${dots(rate, 1)}%</span></div></div>`
}

function single(s, v, d) {
  const q = stack(s, v),
    { list, row } = q
  const entries = list.map((x) => [x.k, bins[x.mode] + ' · ' + material(s, x.item).name + ' × ' + num(x.n)])
  const source = selector(v, 'rawStack', entries, row?.k, '请选择另一堆原料', '选取原料和舱位')
  if (!row)
    return (
      (list.length ? source : '') +
      empty(esc(q.why), 'cargo', list.length ? '' : '把矿石、冰、月矿或气云放进随舰货舱或矿物舱。') +
      guide()
    )
  const { n, k } = row
  const { from, to, data, act, link, units, gas, why } = q
  const provider = s.self.docked || row.role === 'unpack' ? '' : serviceInput(v, link, '压缩服务')
  const location = gas
    ? d.gas
      ? '回收 ' + d.gas + '% · 损耗 ' + num(data.pulse - units) + ' 份气云'
      : ''
    : row.role === 'unpack'
      ? ''
      : s.self.docked && d.refinery
        ? '本地提炼设施 · 免手续费'
        : link.choice
          ? esc(link.choice.self ? '本舰服务' : link.choice.name) + ' · ' + link.choice.seconds + ' s'
          : ''
  return `${source}${provider}
    <div class="pr-flow">
      <div>${glyph(s, row.item)}<span>${esc(from.name)}<strong>× ${num(data.pulse)}</strong></span></div>
      <svg width="18" height="16" aria-hidden="true"><path d="M2 2l6 6-6 6m7-12 6 6-6 6" fill="none" stroke="currentColor"/></svg>
      <div>${glyph(s, row.result)}<span>${esc(to.name)}<strong>× ${num(units)}</strong></span></div>
    </div>
    ${yieldLine(q)}
    ${pads(qty(v, 'lots' + k, n, n, 1, act + '份数'), tab('fullStack', '全部', { k, n }, 'small'), tab('mill', act, { data }, 'primary', why))}
    ${note(esc(why) || location, why || gas ? 'ct-gold' : '')}
    ${pair('成品留在原处',bins[row.mode])}
    ${(row.item===7710||row.result===7710)?pads(jump('stead','蓝冰提炼',{yardTab:'mill',product:7710},'small')):''}
    ${guide()}`
}

function batch(s, v) {
  const q = manifest(s, v)
  const { rows, links, lines, picks, mode } = q
  const binsHere = Object.entries(bins).filter(([k]) => k !== 'vault' || k === mode || readings(s)?.refinery)
  const source = form('作业舱位', option(v, 'pressBay', binsHere, mode, '批量压缩来源'))
  const choices = Array.from(links, ([role, g]) => {
    const pick = serviceInput(v, g, materials[role] + '压缩服务')
    return pick ? form(materials[role], pick) : ''
  }).join('')
  const tools = pads(
    processButton('选择可用原料', 'all', {}, 'small', !rows.length ? '当前舱位没有原料' : ''),
    processButton('清空', 'none'),
    `<span class="pr-count">${lines.length} / ${rows.length} 种</span>`,
  )
  const body = rows
    .map((row) => {
      const id = row.item
      const on = picks[id] != null
      const link = links.get(row.role)
      const issue =
        picks[id] > row.n
          ? '库存已减少'
          : link.why && !s.self.docked && !link.picked && !link.choice
            ? '缺少' + materials[row.role] + '压缩机'
            : link.why
      const sub =
        issue || materials[row.role] + ' · ' + (on ? '选中 ' + num(picks[id]) + ' / ' : '') + num(row.n)
      return processButton(
        `<i>${on ? '✓' : ''}</i>${glyph(s, id)}<span><b>${esc(material(s, id).name)}</b><small>${esc(sub)}</small></span>`,
        'toggle',
        { id },
        'pr-line' + (on ? ' selected' : '') + (issue ? ' pr-issue' : ''),
      )
    })
    .join('')
  const list = body
    ? `<div class="pr-list" data-key="press-batch-${mode}">${body}</div>`
    : empty('该舱位没有可压缩的原料', 'cargo')
  const stats = lines.length ? yieldLine(q) : ''
  return `<div class="pr-multi">${source}${tools}${list}${stats}
    ${pads(tab('millBatch', '批量压缩', { data: q.data }, 'primary', q.why), `<span class="pr-count">共 ${num(q.units)} 份</span>`)}
    ${note(esc(q.why) || '整批一起处理，保持原舱位。', q.why ? 'ct-gold' : '')}
    ${choices}</div>`
}

export function processing(s, v, d) {
  const multi = field(v, 'pressPage', 'one') === 'batch'
  return (
    `<div class="pr-tabs">${processButton('单堆', 'one', {}, multi ? '' : 'selected') + processButton('批量压缩', 'batch', {}, multi ? 'selected' : '')}</div>` +
    (multi ? batch(s, v) : single(s, v, d))
  )
}

function device(s, b, i) {
  const m = b?.pages?.instruments
  const id = m?.slots?.[i]
  if (!id) return
  const a = item(s, Math.abs(id))
  if (a?.role !== 'core' && a?.branch !== 'millHead') return
  return { m, a, slot: i, installed: id > 0 }
}

function equipment(s, v, b, k, d) {
  const { a, m, slot, installed } = k,
    core = a.role === 'core'
  const u = d.slots?.find((x) => x.slot === slot && x.unit === a.id)
  const r = at(s, slot)
  const icon = tab(
    'socket',
    plate(a) +
      `<span><b>${esc(a.name)}</b><small>${labelOf(slot)} · ${!installed ? '离线' : r?.cold ? '停机' : r?.left ? (r.repeat ? '循环中' : '运行中') : '待命'}</small></span>`,
    { cmd: 'socket', i: slot, product: a.id },
    'ss-entry',
  )
  if (!installed || !u || u.offline) return `<div class="pr-slot">${icon}</div>`
  const cycle = dots(u.steps / 5, 1) + ' s'
  const fuel = core ? stock(d, u.fuel) : 0
  const info = core
    ? pair(esc(item(s, u.fuel)?.name || '燃料'), num(fuel) + ' 份') +
      pair('每轮 ' + cycle, num(u.count) + ' 份 · 余 ' + num(Math.floor(fuel / u.count)) + ' 轮')
    : pair('服务半径 · ' + materials[a.role], millDistance(u.reach))
  const next = (pulse) =>
    tab(
      'pressCycle',
      pulse === 1 ? '启动一轮' : pulse === 2 ? '连续运行' : '本轮后停止',
      { id: a.id, slot, pulse, key: r?.key, revision: m.revision },
      'small' + (pulse === 1 ? ' primary' : ''),
      reason,
    )
  let actions = '',
    reason = ''
  if (r?.left) {
    const left = Math.ceil(r.left / 5)
    actions =
      pair((core ? '推进锁定' : '本轮剩余') + ' · ' + left + ' s', cycle) +
      meter((100 * r.left) / (r.length || u.steps))
    if (r.repeat) actions += pads(next(3))
    if (!core && u.mill)
      actions += pair(
        num(u.mill.batches) + ' 批 · ' + num(u.mill.units) + ' 份',
        '节省 ' + cubic(u.mill.saved),
      )
  } else if (!s.self.docked) {
    reason =
      (!core && !s.self.systems?.runs?.some((x) => x.left && !x.cold && item(s, x.id)?.role === 'core')
        ? '请先启动工业核心'
        : '') || plan(s, v, k, 1).why
    actions = pads(next(1), u.canRepeat ? next(2) : '') + note(esc(reason), 'ct-gold')
  }
  return `<div class="pr-slot" data-slot="${slot}">${icon}${info}${actions}</div>`
}

export function platform(s, v, b, d) {
  const gear = b.pages.instruments.slots.flatMap((_, slot) => device(s, b, slot) || [])
  gear.sort((a, b) => Number(b.a.role === 'core') - Number(a.a.role === 'core') || a.slot - b.slot)
  const fitted = gear.map((k) => equipment(s, v, b, k, d)).join('')
  const available = s.products.articles.filter(
    (a) => (a.branch === 'millHead' || a.role === 'core') && a.flight?.ships?.includes(s.self.class),
  )
  const missing = available
    .filter((a) => !gear.some((k) => k.a.role === a.role))
    .filter((a, i, arr) => arr.findIndex((x) => x.role === a.role) === i)
  const fit = missing
    .map((a) => tab('equip', a.role === 'core' ? '工业核心' : materials[a.role], { id: a.id }, 'small'))
    .join('')
  const rank = b.ranks?.[275] || 0
  const label = title('舰队压缩后勤', rank ? grade[rank] : '未训练')
  const manual = available.length
    ? `<div class="pr-skill">${label}
   ${meter(20 * rank)}${pair('服务半径', '+' + rank * item(s, 8107).stats.pressRange + '%')}
   ${pads(jump('course', '查看训练', { course: 275 }, 'small'), jump('market', '购买技能书', { product: 8107 }, 'small'))}</div>`
    : ''
  const cards = receiver(s, d) + fitted + (fit ? title('可装配') + pads(fit) : '')
  return (
    (cards ||
      empty(
        '使用舰队中的工业平台',
        'convoy',
        '本舰没有可用的工业核心槽位。只需接近正在运行的同队压缩机，原料留在自己舱内。',
      )) +
    manual +
    bayGauge(s) +
    (fitted
      ? note('先开核心，再启动压缩机。核心运行时锁定推进、跃迁和停靠，原有速度会逐渐衰减。', 'ct-gold')
      : '')
  )
}

export function pressAction(op, x, c) {
  const { v, s, refresh } = c
  if (op === 'pressCycle') {
    const k = device(s, v.board, x.slot)
    if (!k || k.a.id !== x.id) return c.toast('设备或槽位已改变', false)
    return controlAction('fire', x, c, k)
  }
  const f = (v.fields ??= {})
  if (op === 'mill' || op === 'millBatch') return submitPress(c, op, x.data)
  if (op === 'fullStack') {
    const q = stack(s, v)
    if (!q.row || q.row.k !== x.k) return c.toast('原料已变化，请重选', false)
    f['lots' + x.k] = q.row.n
    return refresh()
  }
  const a = x.action
  if (a === 'one' || a === 'batch') {
    f.pressPage = a
    if (a === 'batch' && !f.pressBay) f.pressBay = stack(s, v).row?.mode || 'hold'
  } else {
    const q = manifest(s, v)
    const selected = (f.pressTake ??= {})
    if (a === 'all') {
      f.pressTake = Object.fromEntries(
        q.rows.filter((r) => !q.links.get(r.role).why).map((r) => [r.item, r.n]),
      )
    } else if (a === 'none') f.pressTake = {}
    else if (a === 'toggle') {
      if (selected[x.id] != null) delete selected[x.id]
      else {
        const row = q.rows.find((r) => r.item === x.id)
        if (row) selected[x.id] = row.n
      }
    }
  }
  refresh()
}

export function pressChange(key, c) {
  const { s, v } = c
  if (key === 'rawStack') {
    const r = stocks(s).find((x) => x.k === v.fields.rawStack)
    delete v.fields.millKey
    if (r) v.fields.pressBay = r.mode
    v.fields.pressTake = {}
    delete v.pressStart
  } else if (key === 'pressBay') {
    v.fields.pressTake = {}
    delete v.pressStart
  }
}
