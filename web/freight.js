import { icon, num, escapeHTML as esc } from './icons.js'
import { loc, price, items, shipImg, good, available, deadline } from './ui.js'
import {
  button,
  go,
  pick,
  fly,
  KV,
  section,
  title,
  inset,
  notice,
  empty,
  amount,
  field,
  actions,
  cols,
  row,
} from './controls.js'

import {
  herePort,
  systemOf,
  portList,
  isPort,
  portAt,
  portName,
  offices,
  stars,
  orbitalCode,
} from './galaxy.js'
import { route, sector, searchSectors } from './routes.js'
const modes = { board: '承运市场', issue: '委托运输', active: '我的承运', owned: '我的运单' }
const state = {
  open: '招募中',
  aboard: '运输中',
  arrived: '已抵达',
  expired: '已到期',
  recalled: '已撤回',
  failed: '运输中止',
}
const list = (s) => s.freight?.owned || []
const queryPort = (s, v) => v.port ?? herePort(s)
const terminals = (id) =>
  portList(id).map((i) => ({
    id: portAt(id, i),
    name:
      i === 0
        ? stars[id].name
        : orbitalCode(stars[id], i) + ' ' + offices[stars[id].ways[i][5]].name,
  }))
const mapTo = (id, label = '规划航线') =>
  go('map', label, { tab: 'planner', item: id, berth: true }, 'small')
function locationPair(a, b) {
  const path = route(systemOf(a), systemOf(b)) || [],
    danger = path.filter((id) => sector(id).security < 0.5).length
  return `<div class="courierPath">
   <div><small>始发港</small><b>${portName(a)}</b></div>
   <span class="leg"><small>${path.length ? path.length + ' 跳' : '站间折航'}</small><span>${path.map((id) => `<i class="${sector(id).security < 0.5 ? 'risk' : ''}"></i>`).join('')}</span>
    ${danger ? '<em class="loss">途经 ' + danger + ' 个低安星系</em>' : '<em>全程高安</em>'}</span>
   <div><small>目的港</small><b>${portName(b)}</b></div></div>`
}
function nav(s, v) {
  const active = s.freight?.active
  const info = {
    board: '公开及军团运单',
    issue: '选择货品与目的港',
    active: active ? '前往 ' + loc(active.dest) : '暂无保税货箱',
    owned: list(s).length + ' / 8 份未结运单',
  }
  const glyphs = ['market', 'cargo', 'ship', 'tasks']
  return `<div class="freightBrand">
 <div><small>星港事务局</small><h3>保税运输</h3></div>
 ${shipImg(5)}</div>
 <div class="freightMenu">${Object.entries(modes)
   .map(([key, n], i) =>
     pick(
       row(icon(glyphs[i], 20), n, info[key]),
       { desk: key, bill: null, port: null },
       'shelf-item ' + (key === v.desk ? 'chosen' : ''),
     ),
   )
   .join('')}</div>
 <div class="freightNote">${icon('info', 17)}<span>运费与货箱由星港托管。接单后需在一小时内抵达目的港交付。</span></div>`
}
function blank(_s, owned = false) {
  return `<div class="freightEmpty">
  ${shipImg(5)}
  <strong>${owned ? '没有待结算的运单' : '当前港口没有可承运的货箱'}</strong>
  <p>${owned ? '发布后可以在这里跟踪承运人及办理货物入库。' : '可以查看相邻星港，或选择随舰货品发出运输委托。'}</p>
  ${pick('委托运输', { desk: 'issue', port: null }, 'primary')}
 </div>`
}
function overview(s, v, rows, owned) {
  const a = queryPort(s, v)
  const publicList = !owned
    ? section('始发港', button('refreshCargo', '刷新', {}, 'text small')) +
      `<div class="portPills">${[...terminals(s.scene.sector.id), ...s.scene.neighbors].map((z) => pick(z.name, { port: z.id, bill: null }, a === z.id ? 'selected' : '')).join('')}</div>`
    : ''
  const heading = owned ? section('未结运单', num(rows.length) + ' / 8') : ''
  if (!owned && s.freight.sector !== a) return publicList + empty('正在更新运单')
  if (!rows.length) return publicList + heading + blank(s, owned)
  const chosen = rows.find((r) => r.id === v.bill) || rows[0]
  const rail = `<div class="freightTable">
 <div><span>托运货物</span><span>目的港</span><span>运费</span><span>状态</span></div>
 ${rows.map((r) => pick(`<span>${s.catalog.goods[r.item].name}　×${r.units}</span><span>${loc(r.dest)}</span><span>${num(r.pay)}</span><span>${owned ? state[r.state] : r.guild ? '军团' : '公开'}</span>`, { bill: r.id }, chosen === r ? 'chosen' : '')).join('')}</div>`
  return publicList + heading + rail + receipt(s, v, chosen, owned)
}
function receipt(s, _v, r, owned) {
  const g = s.catalog.goods[r.item]
  const accepted = r.state === 'aboard',
    closed = !!r.closed
  const active = accepted && !owned
  const where = r.state === 'arrived' ? r.dest : r.origin
  const bond = r.state === 'failed' ? r.bond : 0
  const deadlineLine = closed
    ? KV('结清后入库地', loc(where) + ' · 星港仓库')
    : KV(accepted ? '剩余交付时间' : '剩余招募时间', deadline(r))
  let options = '',
    details = ''
  const step = (op, label, cls = 'primary', why = '') =>
    button('waybill', label, { mode: op, bill: r.id }, cls, why)
  if (owned) {
    options = closed
      ? actions(
          mapTo(where, '查看仓库位置'),
          step('claim', '入库并结清', 'primary', s.self.docked ? '' : '请在任意星港办理结清'),
        )
      : actions(mapTo(r.dest), accepted ? '' : step('recall', '撤回招募', 'small'))
    if (closed)
      details = notice(
        (r.state === 'arrived'
          ? '货物已抵达，运费已结算。'
          : r.state === 'failed'
            ? '货箱将退回始发港，返还运费并赔付保证金。'
            : '货箱将退回始发港，运费全额返还。') +
          (s.self.docked ? '' : '请停靠任意星港办理结清。'),
      )
    if (bond) details += KV('预计返还及赔付', price(bond + r.pay), 'gain')
  } else if (active) {
    const delivered = herePort(s) === r.dest
    options = actions(
      step('forfeit', '放弃承运', 'text loss'),
      !delivered
        ? mapTo(r.dest, '导航至目的港')
        : !s.self.docked
          ? fly('dock', '返回星港', null, 'primary')
          : step('deliver', '交付保税货箱'),
    )
    details = notice(
      '货箱占用 ' + r.units + ' m³。超时、弃运或座舰被击毁将失去保证金。货运保险不覆盖保税货箱。',
      'warning',
      'cargo',
    )
  } else {
    const local = r.origin === herePort(s)
    const why = !local
      ? '请前往始发港'
      : !s.self.docked
        ? '请停靠空间站'
        : s.self.manifest
          ? '请先结清当前承运任务'
          : s.self.credits < r.bond
            ? '保证金不足'
            : s.self.capacity - items(s.self) < r.units
              ? '空余舱位不足'
              : ''
    options = actions(
      !local
        ? mapTo(r.origin, '飞往始发港')
        : !s.self.docked
          ? fly('dock', '返回星港')
          : mapTo(r.dest, '查看航线'),
      step('accept', '承接运单', 'primary', why),
    )
    details = why ? notice(why) : ''
  }
  return `<div class="freightReceipt" data-key="shipment-${r.id}">
 ${title(g.name + '　× ' + r.units, good(r.item), `<small>#${r.id}　·　${state[r.state]}</small>`, owned ? '承运人　' + esc(r.captain || '等待接单') : '委托人　' + esc(r.customer))}
 ${locationPair(r.origin, r.dest)}
 <div class="freightFees">${KV('运费', price(r.pay), 'gold')}${KV('保证金', price(r.bond))}</div>
 ${deadlineLine}${details}${options}</div>`
}
function manifestState(s, v) {
  const id = herePort(s)
  const availableItems = s.catalog.goods
    .map((g, item) => ({ g, item, max: available(s, item) }))
    .filter((p) => p.g.tradable && p.max)
  const first = availableItems.find((x) => x.item === v.item) || availableItems[0]
  const defaultDestination =
    s.scene.neighbors.find((x) => x.security >= 0.5) || s.scene.neighbors[0]
  const dest = v.dest ?? defaultDestination?.id ?? id
  const n = v.units ?? Math.min(10, first?.max || 1)
  const pay = v.pay ?? 2500
  const why = !s.self.docked
    ? '请先在始发港停靠'
    : list(s).length >= 8
      ? '请先结清运单'
      : !first
        ? '请将可交易物资放入货舱'
        : !Number.isInteger(n) || n < 1 || n > Math.min(first.max, 250)
          ? '请检查货品数量'
          : !Number.isInteger(pay) || pay < 1 || pay > 1000000
            ? '请输入 1 至 1,000,000 CR 的运费'
            : pay > s.self.credits
              ? '运费余额不足'
              : !isPort(dest) || dest === id
                ? '请选择另一座空间站作为目的港'
                : v.guild && !s.freight.guild
                  ? '请先加入军团'
                  : ''
  return { id, availableItems, first, dest, n, pay, why }
}
function issue(s, v) {
  const { id, availableItems, first, dest, n, pay, why } = manifestState(s, v)
  const matches = v.needle ? searchSectors(v.needle).slice(0, 6) : s.scene.neighbors
  const list = (
    v.needle
      ? matches.length === 1
        ? terminals(matches[0].id)
        : matches
      : [...terminals(s.scene.sector.id), ...matches]
  ).filter((x) => x.id !== id)
  if (!first)
    return empty(
      '没有可托运货品',
      '请先将可交易商品放入随舰货舱。',
      actions(go('cargo', '管理库存'), go('market', '前往市场', {}, 'primary')),
      'cargo',
    )
  const goods = availableItems
    .map(
      (x) =>
        `<option value="${x.item}" ${x === first ? 'selected' : ''}>${x.g.name}　× ${x.max}</option>`,
    )
    .join('')
  const bond = Math.max(100, Math.floor((first.g.base * Math.max(0, n)) / 5))
  return `<div class="issueForm" data-key="issue-${id}">
 ${section('发起运输委托', '始发港　' + loc(id))}
 <div class="invoice" data-key="invoice-${first.item}">
 ${field('随舰货品', '<select id="haulItem">' + goods + '</select>')}
 ${field('货量　m³', amount('haulUnits', n, Math.min(first.max, 250), '货量'))}
 ${field('运费　CR', amount('haulPay', pay, 1000000, '运费'))}
 </div>
 ${section('目的港', '<input type="search" autocomplete="off" value="' + esc(v.needle || '') + '" placeholder="星系名或编号" maxlength="26" aria-label="搜索目的港" id="haulDest">')}
 <div class="portPills">${list.map((z) => pick(z.name, { dest: z.id }, dest === z.id ? 'selected' : '')).join('') || '<small>未找到匹配星港</small>'}</div>
 ${id !== dest ? locationPair(id, dest) : ''}
 <div class="bondBox">${KV('承运人保证金', price(bond))}
 ${actions(pick('公开招募', { guild: false }, !v.guild ? 'small primary' : 'small'), pick('军团专属', { guild: true }, v.guild ? 'small primary' : 'small', s.freight.guild ? '' : '请先加入军团'))}</div>
 ${why ? notice(why, 'warning') : notice('招募保留 24 小时。无人接单时可撤回，完成后在任意港口结清。货物将进入目的港仓库。')}
 ${actions(!s.self.docked ? fly('dock', '返回星港') : go('cargo', '检查货舱', {}, 'text small'), button('offerShipment', '托管并发布　' + price(pay), {}, 'primary', why))}
 </div>`
}
export function render(s, v) {
  const b = s.freight
  if (!b) return empty('正在同步运输网络')
  if (!v.desk) v.desk = b.active ? 'active' : 'board'
  if (v.recent && list(s).some((o) => o.id > v.recent - 1)) {
    v.desk = 'owned'
    v.bill = list(s).at(-1).id
    delete v.recent
  }
  if (v.picking && b.active) {
    v.desk = 'active'
    delete v.picking
  }
  let center
  switch (v.desk) {
    case 'board':
      center = overview(s, v, b.local || [], false)
      break
    case 'issue':
      center = issue(s, v)
      break
    case 'active':
      center = b.active
        ? receipt(s, v, b.active, false)
        : empty(
            '当前没有保税货箱',
            '可以在承运市场寻找下一趟航线。',
            pick('浏览运单', { desk: 'board', port: null }, 'primary'),
            'cargo',
          )
      break
    case 'owned':
      center = overview(s, v, list(s).slice().reverse(), true)
      break
  }
  return cols(nav(s, v), inset(center), 'dispatchDesk')
}
export function input(el, { update }, type) {
  switch (el.id) {
    case 'haulItem':
      if (type === 'change') update({ item: +el.value, units: 1 })
      break
    case 'haulPay':
      update({ pay: Number(el.value) })
      break
    case 'haulUnits':
      update({ units: Number(el.value) })
      break
    case 'haulDest':
      update({ needle: el.value })
      break
  }
}
export function action(op, d, { s, v, commit, need, confirm }) {
  if (op === 'refreshCargo') return need()
  if (op === 'offerShipment') {
    const { id, first, dest, n, pay, why } = manifestState(s, v)
    if (why) return
    const packet = {
      op: 'haul',
      mode: 'issue',
      origin: id,
      item: first.item,
      value: n,
      slot: dest,
      price: pay,
      ref: s.brief.career.serial + 1,
      note: v.guild ? 'guild' : '',
    }
    const after = (list(s).at(-1)?.id || 0) + 1
    return confirm(
      '托管货物与运费',
      `将 ${n} 份${first.g.name}运往${portName(dest)}。现在锁定 ${num(pay)} CR 和全部托运货物，承运后不能撤回。`,
      () => {
        v.recent = after
        commit(packet)
      },
      '发布',
    )
  }
  if (op !== 'waybill') return
  const r = [...list(s), ...(s.freight.local || []), s.freight.active].find(
    (r) => r?.id === +d.bill,
  )
  if (!r) return need()
  const values = { op: 'haul', mode: d.mode, ref: r.id }
  const send = () => {
    if (d.mode === 'accept') v.picking = true
    commit(values)
  }
  if (d.mode === 'accept')
    return confirm(
      '承接保税货箱',
      `支付 ${num(r.bond)} CR 保证金，占用 ${r.units} m³。需在一小时内送到${portName(r.dest)}。超时、放弃或舰船被击毁会失去保证金。`,
      send,
      '承接',
    )
  if (d.mode === 'forfeit')
    return confirm('放弃承运', '已付的保证金将全额赔给委托人，货箱将被回收。', send, '放弃')
  if (d.mode === 'recall')
    return confirm(
      '撤回招募',
      '关闭招募后可在任意港口办理结清，取回运费与始发港货物。',
      send,
      '撤回',
    )
  send()
}
