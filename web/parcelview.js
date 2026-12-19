import { shipModel, shipKey, shipCeiling, shipItem } from './shipkeys.js'
import { allGoods } from './marketindex.js'
import { icon, num, escapeHTML as esc } from './icons.js'
import { go, data } from './controls.js'
import { shipImg, day, clock, good, own } from './ui.js'
import { currentFrame, labelOf, unpack, idOf, off, free } from './fitdata.js'
import { tile } from './fitmedia.js'
import { portName, portRegion } from './galaxy.js'
import { injected } from './education.js'
import {
  groups,
  issueAt,
  symbol,
  makeUse,
  packageLabel,
  sources,
  labels,
  terms,
  standing,
  isBid,
  isOffer,
  cash,
  validity,
  hops,
  eligible,
  details,
  catalog,
} from './parceldata.js'

const b = (action, title, params = {}, style = '', why = '', tip = '') =>
  `<button data-do="parcel" data-act="${action}" ${data(params)} class="pq-btn ${style}" type="button" ${why ? 'disabled' : ''} ${why || tip ? 'title="' + esc(why || tip) + '"' : ''}>${title}</button>`
const act = (op, title = labels[op], params = {}, css = '', why = '') =>
  b('begin', title, { op, ...params }, css, why)
const head = (title, extra = '') => `<div class="pq-head"><strong>${title}</strong>${extra}</div>`
const line = (key, value, tone = '') =>
  `<div class="pq-line"><span>${key}</span><b class="${tone}">${value}</b></div>`
const small = (text, cls = '') => `<div class="pq-note ${cls}">${text}</div>`
const empty = (txt, desc = '', bt = '') =>
  `<div class="pq-void"><div><strong>${txt}</strong>${desc ? ' <span>' + desc + '</span>' : ''}</div>${bt}</div>`
const jump = (to, txt = '规划航线') => go('map', txt, { item: to, berth: true }, 'pq-btn pq-way')
const image = (g) =>
  g.kind === 'hull'
    ? shipImg(g.item)
    : g.kind === 'book'
      ? icon('infoBook', 24)
      : g.kind === 'desk'
        ? good(g.item, g.name)
        : tile(g.item + (g.kind === 'pack' ? 21 : 0))
const type = (g, key) =>
  g.kind === 'hull' ? '艘' : g.kind === 'book' ? '本' : g.kind === 'pack' ? '包' : '份'
const nameAt = (m, k) => esc(m.map.get(k)?.name || '已归档商品')
const port = (p) => esc(portName(p))
const tag = (word, tone = '') => `<span class="pq-tag ${tone}">${word}</span>`
const where = (m, p) => {
  const n = hops(m.port, p)
  return p === m.port && m.d.docked
    ? '本港'
    : n === 0
      ? '同星系'
      : Number.isFinite(n)
        ? n + ' 跳'
        : '航线未知'
}
function waypoint(m, p) {
  return p === m.port && m.d.docked ? `<span class="pq-here">本港</span>` : jump(p, where(m, p) + ' ↗')
}
function nav(s, v, m) {
  const group = Object.keys(groups)
    .map((kind) => b('group', icon(symbol[kind], 15) + groups[kind], { kind }, m.kind === kind ? 'on' : ''))
    .join('')
  const tabs = ['list', 'book', 'trade']
    .map((x, i) =>
      b('small', ['选品', '行情', '办理'][i], { panel: x }, (v.small || 'book') === x ? 'on' : ''),
    )
    .join('')
  const r = { name: portRegion(m.port) }
  return `<div class="pq-bar">
 <div class="pq-mode">${tabs}</div>
 <div class="pq-depts">${b('index', '全部商品', {}, 'prime')}${group}${go('market', '舰船装备 ↗', { tab: 'parts' }, 'pq-btn')}${go('market', '货物 ↗', { tab: 'desk' }, 'pq-btn')}</div>
 <div class="pq-place">${icon('station', 15)}<span>${esc(r.name)}　/　${m.d.docked ? port(m.port) : '航行中'}</span>${b('reload', icon('repeat', 14), {}, 'pq-flat', '', '刷新行情')}</div>
 </div>`
}
function shelf(s, v, m) {
  const { rows, extra, term } = catalog(s, v, m)
  const { d, k } = m
  const list = rows
    .map((g) => {
      const id = g.key,
        qty = d.stock[id],
        ask = d.asks[id],
        n = d.contracts[id],
        meta = details(s, g)
      const ownText = qty
        ? '本港 × ' + num(qty)
        : d.cargo[id]
          ? '随舰 × ' + num(d.cargo[id])
          : g.kind === 'hull' && own(s.brief.career, g.item)
            ? g.item === s.brief.career.active
              ? '驾驶中'
              : '已组装'
            : n
              ? n + ' 份整装'
              : d.sellable[id]
                ? '可打包 × ' + num(d.sellable[id])
                : ''
      return `<button type="button" data-key="pr-${id}" class="pq-choice ${k === id ? 'active' : ''}" data-do="parcel" data-act="select" data-id="${id}" aria-pressed="${id === k}"><span class="pq-art">${image(g)}</span><span class="pq-name"><b>${esc(g.name.replace(' · 蓝图原件', '').replace(' · 技能书', ''))}</b><small>${term ? groups[g.kind] + ' · ' : ''}${esc(meta)}</small></span><span class="pq-mini"><b class="${ask ? 'gain' : ''}">${ask ? num(ask) : '—'}</b><small>${ownText}</small></span></button>`
    })
    .join('')
  const also = extra
    .map((g) =>
      go(
        'market',
        `<span class="pq-art">${image(g)}</span><span class="pq-name"><b>${esc(g.name)}</b><small>${esc(g.sub)}</small></span><span class="pq-mini">${g.kind === 'parts' ? '装备' : '货物'} ↗</span>`,
        { tab: g.kind, item: g.item },
        'pq-choice',
      ),
    )
    .join('')
  return `<aside class="pq-list">
 <div class="pq-search">${icon('target', 15)}<input type="search" data-pq="needle" aria-label="在所有市场品种中搜索" placeholder="搜索舰船、装备、原料…" autocomplete="off" maxlength="36" value="${esc(v.needle || '')}"></div>
 <div class="pq-options">${b('owned', '持有', {}, v.ownedOnly ? 'on' : '')}${b('sales', '玩家在售', {}, v.onlySales ? 'on' : '')}<span>${rows.length + extra.length} 项</span></div>
 ${head(term ? '搜索结果' : groups[m.kind], '<span>星域最低卖价</span>')}
 <div class="pq-track">${list + also || empty('未找到商品', '', b('clear', '重置筛选'))}</div>
 <div class="pq-listfoot">玩家卖价不含官方现货和整装合同</div>
 </aside>`
}
function hero(s, m) {
  const { g, kind } = m,
    i = g.item
  const h = s.catalog.hulls[i],
    a = s.catalog.skills[i]
  let media, eyebrow, detail, links, facts
  if (kind === 'hull') {
    const frame = currentFrame(s, i)
    media = `<div data-persist data-key="trade-${i}" data-model="${shipModel(i)}" data-fit="0" data-paint="0" class="model-holder" style="--portrait:url('media/hulls/${shipModel(i)}.webp')"></div><span class="pq-length">${num(h.length)} m</span>`
    eyebrow = esc(h.code + '　 /　 ' + h.family)
    detail = esc(h.role)
    links =
      go('ship', '机库与采购', { tab: 'fleet', item: i }, 'pq-btn') +
      go('ship', '模拟装配', { tab: 'outfit', item: i }, 'pq-btn') +
      go(
        'industry',
        '制造',
        {
          tab: 'design',
          item: s.catalog.recipes.findIndex((r) => r.kind === 'ship' && r.product === i),
          packed: true,
        },
        'pq-btn',
      )
    facts = [
      ['高 / 中 / 低 / 改装', frame.slots.join(' / ')],
      ['货舱', num(h.hold) + ' m³'],
      ['包装', num(g.volume) + ' m³'],
    ]
  } else {
    media = `<span class="pq-object">${image(g)}</span>`
    eyebrow = esc(groups[kind] + '　/　' + details(s, g))
    if (kind === 'book') {
      detail = injected(s, i) ? '已注入，仍可交易多余的实物书' : '书库中的实物可注入并开始训练'
      facts = [
        ['训练系数', '× ' + a.trainingFactor],
        ['技能等级', s.brief.career.ranks[i] + ' / 5'],
        ['体积', '1 m³'],
      ]
      links = go('skills', '技能研习', { tab: 'books', item: i, explicitBook: true }, 'pq-btn')
    } else if (kind === 'pack') {
      detail = '未装入设备的整包补给可以交易'
      facts = [
        ['每包', num(g.units) + ' 单位'],
        ['体积', g.volume + ' m³'],
      ]
      links = go('ship', '补给管理', { tab: 'battery', item: i }, 'pq-btn')
    } else {
      detail = '仅原封原件可挂单。已使用的原件与副本通过蓝图合同转让。'
      facts = [
        ['材料效率', '0%'],
        ['时间效率', '0%'],
        ['流程', '无限'],
      ]
      links =
        go('industry', '蓝图档案与合同', { tab: 'press', part: i, listKind: 'own' }, 'pq-btn') +
        go('market', '成品行情', { tab: 'parts', item: i }, 'pq-btn')
    }
  }
  return `<section class="pq-hero ${kind}"><div class="pq-stage">${media}</div><div class="pq-lead">
 <small>${eyebrow}</small><h2>${esc(g.name.replace(' · 蓝图原件', '').replace(' · 技能书', ''))}</h2><p>${detail}</p>
 <div class="pq-facts">${facts.map(([a, l]) => `<span>${a}<b>${l}</b></span>`).join('')}</div><div class="pq-links">${links}</div>
 </div></section>`
}
function sub(v, m) {
  const tabs = {
    book: '买卖盘',
    ...(m.kind === 'hull' ? { deeds: '整装合同' } : {}),
    open: '我的委托',
    assets: '库存与寄存',
    tape: '成交记录',
  }
  const count = { deeds: m.offers.length, open: m.orders.length }
  return `<div class="pq-tabs">${Object.entries(tabs)
    .map(([id, label]) =>
      b('section', label + (count[id] ? ' ' + count[id] : ''), { id }, m.view === id ? 'on' : ''),
    )
    .join('')}</div>`
}
function rangeBar(v, m) {
  return `<div class="pq-scope">${['region', 'system', 'station'].map((range, i) => b('range', ['星域', '星系', '本港'][i], { range }, (v.range || 'region') === range ? 'on' : '')).join('')}<span>${m.view === 'deeds' ? '逐份受让 · 保留装配' : '价格优先 · 同价按时间'}</span></div>`
}
function orderRows(m, sell) {
  const rows = sell ? m.asks : m.bids
  const title = sell ? '玩家卖单' : '玩家收购单'
  const total = rows.reduce((n, o) => n + o.units, 0)
  const cap = head(title, `<span>${rows.length} 单　/　${num(total)} ${type(m.g)}</span>`)
  const key = sell ? 'takeAsk' : 'takeBid'
  const seen = new Set()
  if (!rows.length) {
    const desc = sell ? '可发布收购单，等待玩家交货。' : '可挂卖单，离线仍能成交。'
    return cap + empty(sell ? '暂无玩家出售' : '暂无玩家收购', desc, act(sell ? 'bid' : 'ask'))
  }
  return (
    cap +
    `<div class="pq-grid"><div class="pq-tr pq-th"><span>单价 / CR</span><span>数量</span><span>交割站 · 挂单人</span><span>剩余</span><span>操作</span></div>${rows
      .map((o) => {
        const next = !o.mine && !seen.has(o.sector)
        if (!o.mine) seen.add(o.sector)
        const remote = o.sector !== m.port
        const ctl = o.mine
          ? act('cancel', '撤单', { id: o.id })
          : !sell && remote
            ? jump(o.sector, '前往')
            : next
              ? act(key, sell ? '买入' : '卖出', { id: o.id }, 'prime')
              : tag('候补')
        return `<div class="pq-tr ${o.mine ? 'mine' : ''}" data-key="o${o.id}"><b class="${sell ? 'sky' : 'gain'}">${num(o.price)}</b><span>${num(o.units)}</span><div><span>${waypoint(m, o.sector)} ${port(o.sector)}</span><small>${o.mine ? '我的订单' : esc(o.name)}</small></div><span>${validity(o.expires, m.now)}</span><div>${ctl}</div></div>`
      })
      .join('')}</div>`
  )
}
function retail(m) {
  const { g, kind } = m
  if (!g.dealer)
    return `<div class="pq-retail">${tag('工业限定', 'gold')}<span>船厂不供应此型号，可向玩家购买或自行制造。</span></div>`
  return `<div class="pq-retail">${tag('NPC', 'gold')}<span>${issueAt[kind]}<small>本港交付包装商品</small></span><b>${cash(g.dealer)}</b>${act('dealer', '购买现货')}</div>`
}

function itemRow(title, sub, tail = '', cls = '') {
  return `<div class="pq-item ${cls}"><div><strong>${title}</strong><small>${sub}</small></div><div class="pq-controls">${tail}</div></div>`
}
function fitList(s, code, mini = false) {
  const f = unpack(s, code || '')
  if (!f) return ''
  return `<div class="pq-fit ${mini ? 'mini' : ''}">${
    f.slots
      .map((v, i) => {
        if (!v) return ''
        const k = idOf(v),
          g = s.catalog.hardware[k]
        const desc = labelOf(i) + (off(v) ? ' · 离线' : '') + (free(k) ? ' · 配发' : '')
        return `<span title="${esc(desc + ' · ' + g.name)}">${tile(k)}${mini ? '' : `<span><small>${desc}</small>${esc(g.name)}</span>`}</span>`
      })
      .join('') || '<small>空船体</small>'
  }</div>`
}
function offerList(s, m) {
  const { offers, port: p } = m
  const publicRows = offers
    .map(
      (o) =>
        `<div class="pq-deed" data-key="sale${o.id}">${itemRow((o.mine ? '我的合同' : esc(o.name)) + '　' + tag(cash(o.price), 'gold'), port(o.port) + '　·　' + validity(o.expires, m.now), waypoint(m, o.port) + (o.mine ? (o.port === p ? act('recall', '撤回', { id: o.id }) : '') : act('accept', '查看合同', { id: o.id }, 'prime')))}${fitList(s, o.code)}</div>`,
    )
    .join('')
  return (
    head('整装舰船', act('offer', '发布合同')) +
    (publicRows || empty('暂无在售合同', '设备和改装件随船交付。')) +
    (m.rows.length
      ? head('我的寄存舰船', b('section', '管理', { id: 'assets' })) +
        m.rows.map((e) => deedRow(s, m, e)).join('')
      : '') +
    small('合同按整艘定价。涂装权限、个人补给和货运保险留给原船主。受让后，舰船寄存在合同指定站。')
  )
}
function deedRow(s, m, e) {
  const f = unpack(s, e.code)
  const ready = e.port === m.port && m.d.docked,
    active = e.price && e.expires > m.now
  const options = active
    ? act('recall', '撤回合同', { id: e.id })
    : act('launch', '整装入库', { id: e.id }, 'prime') +
      act('relist', '再发布', { id: e.id }) +
      act('strip', '打包', { id: e.id })
  return `<div class="pq-deed" data-key="stored-${e.id}">${itemRow(nameAt(m, shipKey(f.hull)) + '　' + tag(active ? '在售 · ' + cash(e.price) : '寄存', 'gold'), port(e.port) + '　·　№ ' + e.id, ready ? options : jump(e.port))}${fitList(s, e.code, !ready)}</div>`
}
function orders(s, m) {
  const list = m.orders
    .map((o) =>
      itemRow(
        tag(o.side === 'buy' ? '收购' : '出售', o.side === 'buy' ? 'green' : 'sky') +
          ' ' +
          nameAt(m, o.item) +
          ' × ' +
          num(o.units),
        cash(o.price) + '　·　' + port(o.sector) + '　·　' + validity(o.expires, m.now),
        b('select', '查看', { id: o.item }) + act('cancel', '撤回', { id: o.id }),
      ),
    )
    .join('')
  return (
    head('包装商品委托', tag('全品种共用 ' + m.d.openCount + ' / 32')) +
    (list || empty('没有未完成的包装商品委托', '成交后的货款和买单差额进入待清算。')) +
    head('整装寄售') +
    (m.d.deeds
      ?.filter((e) => e.price && e.expires > m.now)
      .map((e) => deedRow(s, m, e))
      .join('') || empty('未发布整装合同')) +
    `<div class="pq-shortcuts">${go('market', '货物委托 ↗', { tab: 'open' }, 'pq-btn')}${go('market', '装备委托 ↗', { tab: 'parts', section: 'history' }, 'pq-btn')}${go('industry', '蓝图合同 ↗', { tab: 'press', listKind: 'own' }, 'pq-btn')}</div>`
  )
}
function assets(s, m) {
  const { d, port: p, k } = m,
    c = s.brief.career
  const show = (id, title, desc, actions) =>
    itemRow(
      b('select', nameAt(m, id), { id }, 'pq-text') + '　' + title,
      desc,
      actions,
      id === k ? 'selected' : '',
    )
  const here = d.catalog
    .map((g) => {
      const i = g.key,
        n = d.stock[i],
        f = d.cargo[i]
      if (!n && !f) return ''
      return show(
        i,
        n ? '包装 × ' + num(n) : '随舰 × ' + num(f),
        port(p) + (f && n ? '　·　随舰另有 ' + num(f) + ' 件' : '') + '　·　' + g.volume + ' m³ / 件',
        (n ? act('use', makeUse[g.kind], { key: i }, 'prime') + act('ask', '挂卖单', { key: i }) : '') +
          (f ? act('store', '卸货', { key: i }) : ''),
      )
    })
    .join('')
  const ships = s.catalog.hulls
    .map((h, i) => {
      if (!i || !own(c, i)) return ''
      const station = c.berths?.[i] ? c.berths[i] - 1 : p
      const active = i === c.active
      return show(
        shipKey(i),
        active ? '驾驶中' : '已组装',
        active ? '当前驾驶，换乘后可出售' : port(station),
        active
          ? go('ship', '换乘', { tab: 'fleet', item: 0 }, 'pq-btn')
          : station === p
            ? go('ship', '换乘此船', { tab: 'fleet', item: i }, 'pq-btn prime') +
              act('pack', '重新包装', { key: shipKey(i) }) +
              act('offer', '发布合同', { key: shipKey(i) })
            : jump(station),
      )
    })
    .join('')
  const remote = (d.assets || [])
    .map((x) => show(x.item, '× ' + num(x.units), port(x.port), jump(x.port, where(m, x.port) + ' ↗')))
    .join('')
  const deeds = (d.deeds || []).map((e) => deedRow(s, m, e)).join('')
  return (
    head('本港与随舰包装', tag('可用 ' + num(d.free) + ' m³')) +
    (here || empty('本港和船上没有包装商品', '可从买卖盘购买或在工业台生产。')) +
    head('其他空间站') +
    (remote || empty('暂无异地库存')) +
    head('整装寄存') +
    (deeds || empty('没有寄存的整装舰船')) +
    head('已组装舰船', go('ship', '机库 ↗', { tab: 'fleet' }, 'pq-btn')) +
    (ships || empty('仅有配发舰船', '初始配发的巡光者不可交易。'))
  )
}
function tape(m) {
  const { d, k } = m
  const logs = {
    dealer: '现货采购',
    buy: '市场买入',
    sell: '市场卖出',
    craft: '制造交付',
    'cancel-sell': '撤回卖单',
    'cancel-buy': '撤回买单',
    'expired-buy': '买单到期',
    'expired-sell': '卖单到期',
    'contract-sale': '合同转出',
    'contract-buy': '合同受让',
  }
  const trade = d.tape || [],
    mine = d.receipts || []
  const chart = trade.length > 1 ? graph(trade) : ''
  return (
    head('本港玩家成交', tag('最近 ' + trade.length + ' 笔')) +
    chart +
    (trade.length
      ? `<div class="pq-history">${trade
          .slice()
          .reverse()
          .map((t) =>
            itemRow(
              cash(t.price) + ' × ' + num(t.volume),
              day(t.at) + '　' + clock(t.at),
              cash(t.price * t.volume),
            ),
          )
          .join('')}</div>`
      : empty('暂无本港成交', '船厂现货和整装合同不计入市场价格。')) +
    head('我的近期记录', tag('包装与合同')) +
    (mine
      .slice()
      .reverse()
      .map((t) =>
        itemRow(
          (logs[t.side] || '结算') + '　' + nameAt(m, t.item) + ' × ' + num(t.units),
          port(t.sector) + '　·　' + day(t.at) + ' ' + clock(t.at),
          t.price ? cash(t.price * t.units) : '入库',
          t.item === k ? 'selected' : '',
        ),
      )
      .join('') || empty('暂无记录'))
  )
}
function graph(a) {
  const lo = Math.min(...a.map((t) => t.price)),
    hi = Math.max(...a.map((t) => t.price)),
    vol = Math.max(...a.map((t) => t.volume))
  const x = (i) => 10 + (460 * i) / (a.length - 1),
    y = (t) => (hi === lo ? 46 : 82 - (72 * (t.price - lo)) / (hi - lo))
  const bars = a
    .map(
      (t, i) =>
        `<path d="M${x(i)} 123v-${(26 * t.volume) / vol}"><title>${cash(t.price)} × ${num(t.volume)}</title></path>`,
    )
    .join('')
  return `<div class="pq-chart"><span>${cash(lo)}　—　${cash(hi)}</span><svg viewBox="0 0 480 125" role="img" aria-label="按时间先后排列的成交价格与成交量"><g stroke="#7ca7b431" fill="none"><path d="M0 10h480 M0 46h480 M0 82h480 M0 123h480"/></g><g stroke="#438ca6" stroke-width="${Math.min(10, 320 / a.length)}">${bars}</g><polyline points="${a.map((t, i) => x(i) + ',' + y(t)).join(' ')}" fill="none" stroke="#efd197" stroke-width="2"/></svg></div>`
}
function book(s, v, m) {
  const content =
    m.view === 'open'
      ? orders(s, m)
      : m.view === 'tape'
        ? tape(m)
        : m.view === 'assets'
          ? assets(s, m)
          : m.view === 'deeds'
            ? rangeBar(v, m) + offerList(s, m)
            : rangeBar(v, m) + orderRows(m, true) + orderRows(m, false) + retail(m)
  return `<main class="pq-main">${hero(s, m)}${sub(v, m)}<div class="pq-scroll" data-key="pq-${m.view}-${m.k}">${m.ready ? content : small('正在读取订单…')}</div></main>`
}

function context(s, m) {
  const { d, g, kind, k, ready, ownShip, port: p } = m
  if (kind === 'hull') {
    const c = s.brief.career,
      station = (c.berths?.[g.item] || p + 1) - 1
    if (!ownShip)
      return small(
        d.stock[k] ? '组装后可从私人机库换乘。保留包装可直接交易。' : '可将包装舰船组装入机库，或直接挂单。',
      )
    if (c.active === g.item)
      return (
        small('正在驾驶。先换乘其他舰船，才能办理包装或整装寄售。') +
        go('ship', '前往机库换乘', { tab: 'fleet', item: 0 }, 'pq-btn')
      )
    if (station !== p) return small('已组装舰船停在' + port(station)) + jump(station)
    return (
      go('ship', '前往机库换乘', { tab: 'fleet', item: shipItem(k) }, 'pq-btn prime') +
      small((ready && d.ready) || '普通卖单须先打包。保留装配和改装件请发布合同。')
    )
  }
  if (kind === 'book') return small('可直接出售书库里的实体书。注入后消耗，已学等级保留。')
  if (kind === 'plate') return small('档案内原封原件可以转入标准品仓库。旧版无封签的原件仍可制造和签订合同。')
  return small(eligible(s, g, d, k))
}
function tools(s, m) {
  const { d, g, k, kind, ready, ownShip, ask, bid, sellable } = m
  const why = ready ? '' : '正在刷新'
  const sr = kind === 'hull' ? d.ready : !d.sellable[k] ? '无可转入库存' : ''
  const ship = kind === 'hull'
  const next = ship && ownShip ? act('offer', '整装寄售', {}, '', why || d.ready || d.contractIssue) : ''
  return `<div class="pq-actionset">
 ${act('bid', labels.bid, {}, 'prime')}
 ${act('ask', labels.ask, {}, 'gold', why || (sellable ? '' : '请先将实物打包入库'))}
 ${ask ? act('takeAsk', '买入最低卖单', { id: ask.id }) : ''}${bid ? act('takeBid', '卖给本港买家', { id: bid.id }, '', sellable ? '' : '可售库存不足') : ''}
 ${g.dealer ? act('dealer', issueAt[kind]) : ''}
 </div>${head('本港库存', tag('已包装 × ' + num(d.stock[k]), 'sky'))}
 <div class="pq-funds">${line(sources[kind], num(d.sellable[k]))}${line('随舰包装', num(d.cargo[k]))}</div>
 <div class="pq-actionset">${act('use', makeUse[kind], {}, '', !d.stock[k] ? '没有包装库存' : ship && ownShip ? '已有同型组装舰船' : '')}${act('pack', packageLabel[kind], {}, '', why || sr)}${next}
 ${d.stock[k] ? act('load') : ''}${d.cargo[k] ? act('store') : ''}
 </div>${context(s, m)}${ownShip && d.contractIssue ? small(esc(d.contractIssue), 'warn') : ''}`
}
function ticketSummary(s, m) {
  const { q, op, req, g } = m
  if (!q || q.blocked) return ''
  const priceOnly = standing(op)
  const names = (ids) => ids.map((id) => esc(s.catalog.hardware[id].name)).join('、')
  let text = line('交割站', port(q.port), q.port !== m.port ? 'gold' : '')
  if (op === 'settle') return line('从待清算转入钱包', cash(q.collect), 'gain')
  if (priceOnly) text += line('有效期', req.days + ' 天')
  if (req.price)
    text += line(
      op === 'offer' || op === 'relist' ? '合同金额' : '数量与单价',
      num(req.count) + ' × ' + cash(req.price),
    )
  if (q.debit) text += line(op === 'bid' ? '全额托管' : '钱包支出', cash(q.debit), 'gold')
  if (q.fromDepot && op !== 'pack') text += line('从本港书库取出', q.fromDepot + ' 本')
  if (q.total) text += line('立即成交', num(req.count - q.left) + ' 件 · ' + cash(q.total), 'gain')
  if (q.left && op !== 'cancel') text += line('剩余挂单', num(q.left) + ' 件')
  if (q.left && op === 'cancel') text += line('余货退回原站', num(q.left) + ' 件')
  if (q.clear) text += line(op === 'bid' ? '价差待清算' : '转入待清算', cash(q.clear), 'gain')
  if (op === 'load' || op === 'store')
    text += line('货舱占用变化', (op === 'load' ? '+' : '−') + num(req.count * g.volume) + ' m³')
  if (q.port !== m.port && op !== 'cancel') text += small('异地交付。付款后需前往上方空间站提货。', 'warn')
  if (q.returned?.length) text += small('退回装备机库　' + names(q.returned))
  if (q.lost?.length) text += small('永久销毁改装件　' + names(q.lost), 'danger')
  if (q.serials?.length) text += small('移出档案　' + q.serials.map((n) => '№' + n).join('、'))
  if (g.kind === 'hull' && ['offer', 'pack'].includes(op))
    text += small('补给卸回个人备舱，船体恢复出厂涂装。旧授权、配发件与货运保险不折现。')
  if (['offer', 'relist', 'accept', 'recall'].includes(op))
    text += small(
      op === 'accept'
        ? '整船与下列装配一同交付，提入机库时检查技能和核心权限。'
        : '整装合同保留实物装备和改装件，合同撤回或到期后整船留在本站寄存处。',
    )
  if (op === 'use' && g.kind === 'book') text += small('转入书库后可在技能窗口注入。')
  return text
}
function quantity(v, key, value, title, max) {
  return `<label class="pq-field"><span>${title}</span><input type="text" inputmode="numeric" autocomplete="off" maxlength="10" data-pq="${key}" data-key="field-${key}" aria-label="${title}" aria-invalid="${v.invalid === key}" value="${esc(value ?? '')}" data-max="${max}"></label>`
}
function orderForm(s, v, m) {
  const { d, g, k, title, op, q, kind, req } = m
  const hasQty = !(
    isOffer(op) ||
    ['settle', 'cancel'].includes(op) ||
    (kind === 'hull' && ['pack', 'use'].includes(op))
  )
  const can = !!(q?.key && !q.blocked && m.ready && !v.invalid && !v.sentRef)
  const input = hasQty ? quantity(v, 'quantity', v.quantity, '数量', 10000) : ''
  const unit = standing(op)
    ? quantity(v, 'limitPrice', v.limitPrice, isOffer(op) ? '合同总价 / CR' : '单价 / CR', shipCeiling(k))
    : ''
  const reason = v.invalid
    ? '请输入有效的正整数，最多 10,000 件，单价上限 ' + num(shipCeiling(k)) + ' CR。'
    : q?.blocked
  const sgn = q?.lost?.length ? 'danger' : isBid(op) ? 'prime' : 'gold'
  const quote = q?.fit || v.pickedFit
  const extra =
    op === 'accept' && v.before
      ? '来自 ' + esc(v.before.name)
      : op === 'takeAsk' || op === 'takeBid'
        ? '可成交 ' + num(v.before.units) + ' 件'
        : op === 'dealer'
          ? issueAt[kind] + ' · ' + cash(g.dealer)
          : op === 'ask'
            ? '可售 ' + num(m.sellable) + ' 件'
            : op === 'bid'
              ? '最高买价 · 预付全款'
              : op === 'pack' && kind !== 'hull'
                ? '可转入 ' + num(d.sellable[k]) + ' 件'
                : ''
  return `<div class="pq-form" data-key="trade-${k}-${op}">${head(title, b('stop', '返回', {}, 'pq-flat'))}
 ${extra ? small(extra) : ''}${input}${unit}
 ${standing(op) ? `<div class="pq-days">${terms.map((n) => b('days', n + ' 天', { n }, v.due === n ? 'on' : '')).join('')}</div>` : ''}
 <div class="pq-summary">${reason ? small(esc(reason), 'warn') : !q || !req ? small('正在核算…') : ticketSummary(s, m)}</div>
 ${isOffer(op) && quote ? fitList(s, quote) : ''}
 ${b('commit', v.sentRef ? '正在办理…' : q?.lost?.length ? '核对销毁清单' : '核对并' + title, {}, 'pq-confirm ' + sgn, can ? '' : reason || '请等待报价')}
 </div>`
}
function trade(s, v, m) {
  const { d, g, k, kind, op } = m
  const done = v.flash?.op
  let offer = ''
  if (done === 'use') {
    if (kind === 'hull' || kind === 'book' || kind === 'plate' || kind === 'pack')
      offer =
        kind === 'hull'
          ? go('ship', '前往机库换乘', { tab: 'fleet', item: shipItem(k) }, 'pq-btn')
          : kind === 'book'
            ? go('skills', '前往书库注入', { tab: 'books', item: g.item, explicitBook: true }, 'pq-btn')
            : kind === 'plate'
              ? go('industry', '打开蓝图档案', { tab: 'press', part: g.item, listKind: 'own' }, 'pq-btn')
              : go('ship', '查看补给', { tab: 'battery', item: g.item }, 'pq-btn')
  } else if (done === 'pack' || done === 'strip') offer = act('ask', '发布卖单', {}, 'prime')
  else if ((done === 'store' && kind === 'hull') || done === 'takeAsk' || done === 'dealer')
    offer =
      v.flash.port === m.port
        ? kind === 'hull' && m.ownShip
          ? go('ship', '查看同型船', { tab: 'fleet', item: shipItem(k) }, 'pq-btn')
          : act('use', makeUse[kind], {}, 'prime')
        : jump(v.flash.port)
  else if (['accept', 'recall', 'launch'].includes(done))
    offer =
      done === 'launch'
        ? go('ship', '前往机库换乘', { tab: 'fleet', item: shipItem(k) }, 'pq-btn')
        : b('section', '查看寄存', { id: 'assets' })
  else if (['bid', 'ask', 'offer', 'relist'].includes(done)) offer = b('section', '查看委托', { id: 'open' })
  const shown =
    v.flash && !op
      ? `<div class="pq-flash ${done ? '' : 'warning'}" role="status">${esc(v.flash.message)} ${offer}</div>`
      : ''
  const body = !d.docked
    ? small('当前在航。停靠空间站后可交易和提取资产。')
    : op
      ? orderForm(s, v, m)
      : tools(s, m)
  return `<aside class="pq-desk">${head('交易与交付', tag(groups[kind]))}<div class="pq-trade-scroll"><div class="pq-selected">${image(g)}<span><b>${esc(g.name)}</b><small>${d.docked ? port(d.port) : '浏览行情'}</small></span></div>
 ${shown}${body}</div>
 <div class="pq-wallet">${line('可用余额', cash(d.credits))}${line('待清算', cash(d.proceeds), d.proceeds ? 'gain' : '')}
 ${!op && d.proceeds && d.docked ? act('settle', '提取至钱包', {}, 'prime') : ''}</div>
 </aside>`
}
export function body(s, v, m) {
  if (!m) return `<div class="pq-sync">${icon('market', 23)} 正在同步星域委托…</div>`
  if (v.allGoods) return allGoods(s, v, m)
  return `<div class="pq" data-small="${esc(v.small || 'book')}" data-key="exchange-parcels">${nav(s, v, m)}<div class="pq-gridset">${shelf(s, v, m)}${book(s, v, m)}${trade(s, v, m)}</div></div>`
}
export function invoice(s, m) {
  const el = document.createElement('div')
  el.className = 'pq-invoice'
  el.innerHTML =
    (m.op === 'settle' ? '' : `<div class="pq-selected">${image(m.g)}<b>${esc(m.g.name)}</b></div>`) +
    ticketSummary(s, m) +
    (isOffer(m.op) && m.q.fit ? fitList(s, m.q.fit) : '')
  return el
}
