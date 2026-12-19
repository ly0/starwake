import { night,realmOf,shelterAt } from './reach.js'
import { freightChart } from './freightchart.js'
import { installation } from './installation.js'
import { portDesign } from './dockplans.js'
import {
  atShelter, wayAt, portRating, portAt,
  bodyCode,
  stars,
  high,
  herePort,
  isPort,
  systemOf,
  gridOf,
  portName,
  gateDest,
  orbitalCode,
  plateColor,
  passages,
} from './galaxy.js'
import { compareFlights } from './fastest.js'
import { separation, orbitOf, underway } from './astrometry.js'
import { num, icon, gateSymbol } from './icons.js'
import { good, items, available, grade, price, clock, seconds } from './ui.js'
import { button, go, empty, notice, funding } from './controls.js'

// Each candidate includes the actual port at both ends. Keeping only one
// duration per star would miss the final transfer to a moon or an inner port.
// Cache the immutable plans separately from prices, pilot balance and cargo.
const itineraries = [new WeakMap(), new WeakMap(), new WeakMap()]
function planner(s, v, aboard, from = null) {
  const sys = from == null ? s.scene.sector.id : systemOf(from),
    origin = from != null ? gridOf(from) : aboard ? orbitOf(s) : gridOf(herePort(s))
  const prefs = s.route.rules()
  const sea=realmOf(sys,origin)===6694
  const safe = !sea&&(prefs.safe || (v.secure ?? high(sys)))
  const avoid = prefs.avoid()
  const machine = {
    safe,
    avoid,
    hull: s.self.class || 0,
    speed: s.self.maxSpeed,
    drive: s.brief?.stats?.drive,
  }
  if (aboard) {
    machine.range = s.entities.find((e) => e.kind === 'gate')?.distance
    machine.stationRange = s.entities.find((e) => e.kind === 'station')?.distance
  }
  const stamp = [
    sys,
    origin,
    safe,
    machine.hull,
    machine.speed,
    machine.drive?.mass,
    machine.drive?.inertia,
    machine.range,
    machine.stationRange,
    ...avoid,
  ].join('/')
  const bank = itineraries[from == null ? Number(aboard) : 2]
  let cache = bank.get(s)
  if (cache?.stamp !== stamp) {
    cache = { stamp, byPort: new Map() }
    bank.set(s, cache)
  }
  const plans = (port) => {
    if(atShelter(port)!==sea||night(origin)&&!sea)return
    if (!cache.byPort.has(port)) {
      const id = systemOf(port)
      cache.byPort.set(
        port,
        compareFlights(sys, origin, sys === id ? [] : [id], { ...machine, arrival: gridOf(port) }),
      )
    }
    return cache.byPort.get(port)
  }
  return { plans, sea,safe, locked: prefs.safe, fast: v.quick ?? prefs.fast }
}

const prof = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + num(Math.abs(n))
const net = (n) => `<span class="${n > 0 ? 'gain' : n < 0 ? 'loss' : ''}">${prof(n)}</span>`
const keyOf = (item, port) => item + '-' + port
const duration = (n) => (n < 100 ? n.toFixed(1) + ' 秒' : seconds(n))
const segment = (plan, fast) => plan?.[fast ? 'quick' : 'short']
const ranks = {
  rate: (a, b) => b.rate - a.rate || b.margin - a.margin,
  margin: (a, b) => b.margin - a.margin || a.elapsed - b.elapsed,
  time: (a, b) => a.elapsed - b.elapsed || b.margin - a.margin,
  au: (a, b) => a.flight.report.au - b.flight.report.au || b.margin - a.margin,
}
const pageSize = 60
export function opportunities(s, v) {
  const e = s.exchange,
    qty = v.batch ?? 0,
    space = Math.max(0, s.self.capacity - items(s.self))
  const policy = planner(s, v, false)
  const selected = v.commodity || 0
  const supply = e.quotes
    .map((q, i) => ({
      ...q,
      item: i,
      units:
        !i || !q.ask
          ? 0
          : Math.max(0, Math.min(Math.floor(s.self.credits / q.ask), space, q.stock, qty || Infinity)),
    }))
    .filter((r) => r.item > 0 && r.ask > 0)
  const rates = []
  let blocked = 0
  for (const { port, bids } of e.markets) {
    if (!isPort(port) || port === e.sector) continue
    const eligible = supply.filter(
      (r) =>
        bids[r.item] > 0 && (!selected || r.item === selected) && (v.allQuotes || bids[r.item] > r.ask),
    )
    if (!eligible.length) continue
    const routes = policy.plans(port),
      flight = segment(routes, policy.fast)
    if (!flight) {
      blocked++
      continue
    }
    if (!policy.sea && v.hops != null && v.hops !== flight.path.length) continue
    for (const { item, ask, stock, units } of eligible) {
      const bid = bids[item],
        unit = bid - ask,
        margin = unit * units,
        elapsed = flight.time.seconds
      rates.push({
        key: keyOf(item, port),
        port,
        item,
        units,
        ask,
        bid,
        stock,
        unit,
        margin,
        flight,
        routes,
        elapsed,
        rate: (margin * 60) / elapsed,
      })
    }
  }
  const cmp = ranks[v.rank] || ranks.rate
  rates.sort(
    (a, b) => Number(!a.units) - Number(!b.units) || cmp(a, b) || a.port - b.port || a.item - b.item,
  )
  const index = Math.min(Math.max(0, Math.ceil(rates.length / pageSize) - 1), v.marketPage || 0)
  const visible = rates.slice(index * pageSize, (index + 1) * pageSize)
  return {
    rates,
    choice: visible.find((r) => r.key === v.marketKey) ?? visible[0],
    policy,
    space,
    supply,
    blocked,
  }
}
const option = (k, title, active) => `<option value="${k}" ${active ? 'selected' : ''}>${title}</option>`
const select = (id, label, values, current) =>
  `<label><small>${label}</small><select data-stock="${id}" aria-label="${label}">${values.map(([key, name]) => option(key, name, key === current)).join('')}</select></label>`
const sortButton = (rank, id, label) =>
  button(
    'ranking',
    label + (id === rank ? (rank === 'time' || rank === 'au' ? ' ↑' : ' ↓') : ''),
    { rank: id },
    'text small ' + (id === rank ? 'current' : ''),
  )
const systemGrade = (id) => grade(stars[id].security)
function marketList(s, v, info, visible) {
  const { policy, supply, rates, choice, blocked } = info
  const rank = v.rank || 'rate'
  const ship = select(
    'batch',
    '每批上限',
    [
      [0, '最大'],
      [1, '1 m³'],
      [10, '10 m³'],
      [30, '30 m³'],
      [100, '100 m³'],
    ],
    v.batch ?? 0,
  )
  const goods = select(
    'commodity',
    '商品',
    [[0, '全部商品'], ...supply.map((r) => [r.item, s.catalog.goods[r.item].name])],
    v.commodity || 0,
  )
  const hops = select(
    'hops',
    '跳数',
    [
      [-1, '不限'],
      [0, '本星系'],
      [1, '一跳'],
      [2, '两跳'],
    ],
    v.hops ?? -1,
  )
  const controls = `<div class="freight-sort">${goods}${ship}${policy.sea?`<span class="loss">−1.0　同星系</span>`:hops}
        ${policy.sea?'':button('merchantSafety', policy.safe ? '仅高安' : '含低安', {}, 'small ' + (policy.safe ? 'secure' : 'danger'), policy.locked ? '星图已启用仅高安，修改请前往星图' : '')}
        ${button('merchantLoss', v.allQuotes ? '含折价' : '正差价', {}, 'small ' + (v.allQuotes ? '' : 'current'))}
        <select data-orderby aria-label="报价排序">${[
          ['rate', '每分 ↓'],
          ['margin', '单趟 ↓'],
          ['time', '航时 ↑'],
          ['au', '航距 ↑'],
        ]
          .map(([k, t]) => option(k, t, rank === k))
          .join('')}</select>
      </div>`
  const size = pageSize,
    pages = Math.ceil(rates.length / size)
  const page = Math.min(Math.max(0, pages - 1), v.marketPage || 0)
  const pagination =
    pages > 1
      ? `<span class="merchant-pages">${button('merchantPage', '‹', { index: page - 1 }, 'small', page ? '' : '第一页')}${page + 1} / ${pages}${button('merchantPage', '›', { index: page + 1 }, 'small', page + 1 === pages ? '最后一页' : '')}</span>`
      : ''
  const rows = rates
    .slice(page * size, (page + 1) * size)
    .map((o) => {
      const active = visible && choice === o
      const unit = s.catalog.goods[o.item].name
      const risk = o.flight.risk
      return `<button type="button" data-do="merchantPick" data-quote="${o.key}" class="market-line ${active ? 'chosen' : ''}" aria-pressed="${active}">
        <span>${good(o.item)}<span><b>${unit}</b><small>${o.units ? '× ' + num(o.units) : '不可购'}</small></span></span>
        <span><b>${grade(portRating(o.port))} ${portName(o.port)}</b><small>${risk ? '<i>低安 ' + risk + '</i> · ' : ''}${o.flight.path.length ? o.flight.path.length + ' 跳' : '同星系'}　${num(o.ask)} → ${num(o.bid)}</small></span>
        <span><b>${duration(o.elapsed)}</b><small>${separation(o.flight.report.au)}</small></span>
        <span><b>${net(o.margin)}</b><small>${prof(o.unit)} / 件</small></span>
        <span><b>${net(Math.round(o.rate))}</b><small class="mer-unit">${net(o.margin)}</small></span></button>`
    })
    .join('')
  return `<div class="merchant-board">${controls}
        <div class="market-line market-legend"><span>货物</span><span>收货港 · 买卖价</span><span>${sortButton(rank, 'time', '航时')}${sortButton(rank, 'au', '航距')}</span><span>${sortButton(rank, 'margin', '单趟')}</span><span>${sortButton(rank, 'rate', '每分')}</span></div>
        <div class="merchant-scroll" data-key="quotes-${page}-${rank}-${v.commodity || 0}-${v.hops ?? 'x'}-${policy.safe}-${!!v.allQuotes}">
            ${rows || empty('此条件下没有报价', blocked ? '航线经过低安或星图中排除的星系，可调整航线偏好。' : '试试其他跳数，或比较折价出售的港口。', button('merchantReset', '查看全部差价') + go('map', '航线偏好', { tab: 'planner' }, 'text'), 'market')}
        </div>
        <div class="merchant-foot"><span>${rates.length} 条报价${pages > 1 ? '' : ' · 按可装货量计算'}</span>${pagination}${button('merchantFast', policy.fast ? '优先省时' : '优先少跳', {}, 'small text current')}</div>
    </div>`
}

function legLabel(id, w) {
  const a = stars[id],
    gate = gateDest(a, w)
  if (gate != null) return stars[gate].name + '门 · ' + orbitalCode(a, w)
  return wayAt(a,w)[5] ? portName(portAt(id, w)).split(' · ').at(-1) : orbitalCode(a, w)
}
function passage(flight) {
  const { report, time } = flight,
    legs = report.legs,
    total = time.seconds
  const bar = (seconds, i) =>
    `<i style="flex:${seconds};--dye:${i === 3 ? '#8690a5' : plateColor[i] || '#74b8df'}"></i>`
  const rows = legs
    .concat(report.landing)
    .map((l, i) => {
      const end = i === legs.length
      const from = end ? l.id : l.from
      const start = legLabel(from, l.origin),
        stop = legLabel(from, end ? l.way : l.gate)
      const last = end ? time.docking : time.approaches[i]
      return `<li>
        <div class="trade-track">
          <span>${end&&shelterAt(from,l.way)?grade(-1):systemGrade(from)} <b>${end&&shelterAt(from,l.way)?'沉舟海':stars[from].name}</b></span><span>${separation(l.au)}</span><span>${duration(l.time)}</span>
        </div>
        <div class="trade-passage">
          <span>${start} → ${stop}</span>
          ${end ? `<span>${icon('station', 13)} 进港 · ${duration(last)}</span>` : `<span style="color:${plateColor[l.type]}">${icon(gateSymbol(l.type), 15)} ${passages[l.type]} · ${l.d.toFixed(3)} 光年 · ${duration(last)}</span>`}
        </div></li>`
    })
    .join('')
  let parts = legs.map((l, i) => bar(l.time, -1) + bar(time.approaches[i], l.type)).join('')
  parts += bar(report.landing.time, -1) + bar(time.docking, 3)
  return `<div class="trade-range">
         <b>${flight.path.length ? flight.path.length + ' 跳' : '同星系'}　${separation(report.au)}</b>
         <small>${report.length ? report.length.toFixed(3) + ' 光年' : '站间直达'}</small>
         <strong>${duration(total)}</strong></div>
       <div class="trade-meter" aria-hidden="true">${parts}</div>
       <ol class="merchant-steps">${rows}</ol>`
}
function heading(s, item, port, units, status) {
  const a = stars[systemOf(port)],
    w = gridOf(port)
  const variant = installation(a, w, s.catalog).variant
  const frame = portDesign(a, w, variant)
  return `<div class="trade-cover"><img src="media/plan/port${frame}.webp" alt="" />
        <div><small>${status}　/　${atShelter(port)?'沉舟海':a.name+' '+bodyCode(wayAt(a,w))}</small>
        <h3>${grade(portRating(port))} ${portName(port)}</h3>
        <b>${s.catalog.goods[item].name} × ${num(units)}</b></div></div>`
}
function amounts(paid, bid, units, detail = '预计毛利') {
  const amount = (bid - paid) * units
  return `<div class="trade-sums">
        <span><small>进货 · ${num(paid)} / 件</small><b>${price(paid * units)}</b></span>
        <span><small>收购 · ${num(bid)} / 件</small><b>${price(bid * units)}</b></span>
        <span><small>${detail}</small><b>${net(amount)} <small>CR</small></b></span>
      </div>`
}
const intoChart = (port, txt = '看星图') => go('map', txt, { item: port, berth: true }, 'small text')
function riskMessage(flight) {
  return flight.risk
    ? `<span class="loss">途经低安 · ${flight.path
        .filter((id) => !high(id))
        .map((id) => stars[id].name)
        .join('、')}　</span>`
    : ''
}
const numbers = (o) =>
  `<small>每分钟毛利 ${net(Math.round(o.rate))} CR · 不计装卸、排队、补能与等候</small>`
const backList = () => button('merchantBack', '‹ 报价表', {}, 'small text trade-back')
const mapToggle = button('merchantSegments', '分段图', {}, 'small text current')
function offer(s, o, v, info) {
  const { port, units, item, ask, bid, flight } = o
  const busy = s.exchange.lot?.state === 'open'
  const why = funding(
    s,
    units * ask,
    busy ? '先完成或终止当前商路记录' : !units ? '库存、余额或舱位不足' : '',
  )
  const toggle = info.policy.fast ? '比较少跳路线' : '比较省时路线'
  return `<div class="trade-buttons">${backList()}${intoChart(port)}${mapToggle}
        ${button('merchantSimilar', v.commodity === item ? '看全部货品' : '比较同种货物', { item }, 'small text')}
        ${o.routes.quick !== o.routes.short ? button('merchantFast', toggle, {}, 'small text') : ''}</div>
        ${heading(s, item, port, units, '预估到港')}
        ${amounts(ask, bid, units)}
        ${passage(flight)}
        <div class="trade-check">
        <div>${riskMessage(flight)}${numbers(o)}</div>
        <div class="trade-buttons">
           <small>${why || '货源 ' + num(o.stock) + ' m³ · 到港价浮动'}</small>
           ${busy ? button('merchantLot', '回到当前批次', {}, 'primary') : s.self.docked ? button('merchantBuy', '购入并记账', { key: o.key, ask, bid, units }, o.unit > 0 ? 'primary' : 'warning', why) : intoChart(s.exchange.sector, '前往进货港')}</div></div>`
}
function tradeLot(s, v, lot) {
  const { to, from, no, units, item, paid } = lot
  const atPort = s.self.docked && s.exchange.sector === to
  const done = lot.state === 'done'
  const policy = planner(s, v, true)
  const plans = atPort || done ? null : policy.plans(to)
  const flight = segment(plans, policy.fast)
  const bid = done
    ? lot.sold
    : atPort
      ? s.exchange.quotes[item].bid
      : s.exchange.markets.find((r) => r.port === to)?.bids[item]
  const onHand = inventory(s, item)
  const why = onHand < units ? '货舱缺少 ' + num(units - onHand) + ' 件，请补齐同种货物' : ''
  const left = `<div class="trade-buttons">${backList()}${mapToggle}${go('cargo', '货舱', { tab: 'hold', item }, 'text small')}${go('wallet', '流水', { tab: 'ledger' }, 'text small')}${!done ? button('merchantVoid', '终止记录', { no }, 'small text') : ''}</div>`
  const summary = `${left}${heading(s, item, to, units, '批次 ' + String(no).padStart(4, '0') + ' · ' + (done ? '已成交' : atPort ? '已到港' : '已购入'))}
        ${amounts(paid, bid ?? lot.bid, units, done ? '实际毛利' : atPort ? '当前毛利' : bid ? '预计毛利' : '装货时预计')}
        <div class="trade-receipt">
          <span><small>进货港</small> ${portName(from)}</span><span>${clock(lot.loaded)}</span>
        </div>`
  const diff = bid != null ? (bid - lot.bid) * units : null
  const quote = `<small>${diff == null ? '暂时超出报价范围' : '装货时收购价 ' + num(lot.bid) + ' / 件 · ' + (diff ? '整批变化 ' + net(diff) + ' CR' : '价格未变')}</small>`
  if (done)
    return `${summary}<div class="trade-receipt">
          <span><small>到货港</small> ${portName(to)}</span><span>${clock(lot.closed)}</span>
        </div><div class="merchant-stamp">${icon('wallet', 29)}<div>结算完成 · ${seconds(lot.closed - lot.loaded)}<br/>${quote}</div></div>
        <p>按服务端实际买卖价结算。总用时包含等候和离线，毛利未扣补货及途中开销。</p>
        <div class="trade-buttons">${button('merchantBack', '选择下一批', {}, 'primary')}</div>`
  const transit = s.route.active() && s.route.end() === systemOf(to) && s.route.port() === gridOf(to)
  const jump = underway(s)
  const controls = atPort
    ? button('merchantSell', '按现价出售', { no, bid }, bid >= paid ? 'primary' : 'warning', why)
    : atShelter(to)||night(orbitOf(s))?intoChart(to,flight?'定位深空港':'查看通行记录'): transit
      ? button('merchantDeck', '查看导航', {}, 'primary')
      : flight
        ? button('merchantGuide', '标记', { no }, 'small', jump ? '等待到达航点' : '') +
          button('merchantSail', '导航到港', { no }, 'primary', jump ? '等待到达航点' : '')
        : ''
  return `${summary}${flight ? passage(flight) : atPort ? notice('已经停靠目的港。请核对收购价再出售。', '', 'station') : notice(atShelter(to)||night(orbitOf(s))?'无法用星门自动导航。请先查找通往目的地的虫洞。':'没有符合当前偏好的航线，可检查星图中的避让和安全设置。', 'warning')}
      <div class="trade-check">
      <div>${flight ? riskMessage(flight) : ''}${quote}</div>
      <div class="trade-receipt"><span class="${why ? 'loss' : ''}">${why || '随舰 ' + num(onHand) + ' / ' + num(units) + ' 件'}</span>${intoChart(to)}</div>
      <div class="trade-buttons">${controls}</div>
      </div>`
}

function chart(s, v, lot, choice) {
  if (!lot) return choice && freightChart(choice.flight, v, '计划航段')
  const arrived = lot.state === 'done' || (s.self.docked && s.exchange.sector === lot.to)
  const policy = planner(s, v, !arrived, arrived ? lot.from : null)
  const trip = segment(policy.plans(lot.to), policy.fast)
  return trip && freightChart(trip, v, arrived ? '原起终点 · 参考航段' : '剩余航段')
}
function inventory(s, item) {
  return s.exchange.rev > (s.brief.rev || 0) && s.exchange.lot?.item === item && s.exchange.aboard != null
    ? s.exchange.aboard
    : available(s, item)
}
function ready(s) {
  return s.exchange?.sector === herePort(s) && !!s.exchange.markets
}
export function render(s, v) {
  if (!ready(s)) return empty('正在接收沿线星港报价…', '', button('merchantReload', '刷新'), 'market')
  const e = s.exchange,
    lot = e.lot,
    found = lot?.state === 'open' || lot?.state === 'done'
  if (e.rev > (s.self.rev || 0)) return empty('正在核对货物和资金…', '', '', 'cargo')
  const visible = found && v.browsing !== lot.no
  const info = opportunities(s, v)
  const want = v.showLegs ?? (visible && lot.state === 'open')
  const sheets = want && chart(s, v, visible ? lot : null, info.choice)
  const preview = visible
    ? tradeLot(s, v, lot)
    : info.choice
      ? offer(s, info.choice, v, info)
      : empty(
          '没有选中的目的港',
          '调整上方筛选条件，或从星图选择路线。',
          go('map', '打开星图', { tab: 'planner' }),
          'station',
        )
  const returnLot = found
    ? button(
        'merchantLot',
        (lot.state === 'open' ? '当前批次' : '最近结算') + ' · ' + s.catalog.goods[lot.item].name,
        { no: lot.no },
        'small ' + (visible ? 'primary' : 'warm'),
      )
    : ''
  return `<div class="merchant-desk ${sheets && v.onChart ? 'show-chart' : visible || v.sheet ? 'show-sheet' : ''}">
    <header>
       <div>${icon('station', 18)} <span><b>${portName(e.sector)}</b> <small>${s.self.docked ? (visible ? '已停靠' : '进货港') : '报价参考 · 停靠后可采购'}</small></span></div>
       <div><small>空舱</small> ${num(info.space)} m³</div>
       <div><small>${info.policy.sea?'本星系':'两跳内'}</small> ${num(e.markets.length)} 港</div>
       ${returnLot}
       <span class="grow"></span>${button('merchantReload', '更新 ' + clock(e.time), {}, 'small text')}
    </header>
    <div class="merchant-body">${sheets || marketList(s, v, info, !visible)}<section class="merchant-sheet" data-key="sheet-${visible ? lot.no + lot.state : info.choice?.key}">${preview}</section></div>
    <footer><small>本港买入，目的港卖出 · 星砂及无现货卖价的商品除外。航时按当前舰船估算。${info.policy.sea?'深空港之间没有警备护航。':'过门耗时含近场接近。'}</small></footer>
    </div>`
}
const browse = (s, more = {}) => ({
  browsing: s.exchange.lot?.no ?? 0,
  sheet: false,
  showLegs: null,
  onChart: false,
  ...more,
})
export function input(el, { s, update }, type) {
  if (type !== 'change' || !ready(s)) return
  if (el.hasAttribute('data-orderby'))
    return update(browse(s, { rank: el.value, marketKey: null, marketPage: 0 }))
  if (!el.dataset.stock) return
  const name = el.dataset.stock
  update(browse(s, { [name]: +el.value < 0 ? null : +el.value, marketKey: null, marketPage: 0 }))
}
export function after({ v }) {
  const sort = document.querySelector('#content select[data-orderby]')
  if (sort && sort.value !== (v.rank || 'rate')) sort.value = v.rank || 'rate'
  for (const el of document.querySelectorAll('#content select[data-stock]')) {
    const name = el.dataset.stock
    const value = String(v[name] ?? (name === 'hops' ? -1 : 0))
    if (el.value !== value && el.querySelector('option[value="' + value + '"]')) el.value = value
  }
}

function toMarket(op, d, ctx, lot) {
  const { s, v, route, confirm, close, toast } = ctx
  const fast = op === 'merchantSail'
  const sail = () => {
    if (!ready(s) || s.exchange.lot?.no !== lot.no || s.exchange.lot.state !== 'open' || underway(s))
      return toast('位置或批次已变化，请重新选择')
    const policy = planner(s, v, true)
    const flight = segment(policy.plans(lot.to), policy.fast)
    if (!flight || (s.self.docked && s.exchange.sector === lot.to)) return toast('请重新核对目的港')
    if(atShelter(lot.to))return ctx.open('map',{item:lot.to,berth:true})
    route.start(flight.path, true, gridOf(lot.to), !fast)
    close()
  }
  if (!lot || lot.no !== +d.no || lot.state !== 'open') return toast('商路记录已变化')
  const policy = planner(s, v, true)
  const flight = segment(policy.plans(lot.to), policy.fast)
  if (!flight) return toast('航线不可达')
  const alerts = []
  if (route.active()) alerts.push('会替换当前导航。')
  if (flight.risk)
    alerts.push(
      '途经低安星系 ' +
        flight.path
          .filter((id) => !high(id))
          .map((id) => stars[id].name)
          .join('、') +
        '，可能损失舰船和货物。',
    )
  if (inventory(s, lot.item) < lot.units) alerts.push('货舱中的同种货品不足。')
  if (alerts.length) {
    const depart = s.scene.sector.id,
      origin = orbitOf(s),
      planned = flight.path.join(',')
    confirm(
      (fast ? '导航至' : '标记') + portName(lot.to),
      alerts.join(' '),
      () => {
        const current = planner(s, v, true)
        if (
          s.scene.sector.id !== depart ||
          orbitOf(s) !== origin ||
          segment(current.plans(lot.to), current.fast)?.path.join(',') !== planned
        )
          return toast('航线已变化')
        sail()
      },
      fast ? '开始导航' : '标记',
    )
  } else sail()
}

export function action(op, d, ctx) {
  const { s, v, update, need, commit, confirm, toast } = ctx
  if (op === 'merchantReload' || !ready(s)) return need()
  if (op === 'merchantDeck') return ctx.close()
  const e = s.exchange,
    lot = e.lot
  if (op === 'merchantPage') return update(browse(s, { marketPage: +d.index, marketKey: null }))
  if (op === 'merchantPick') return update(browse(s, { marketKey: d.quote, sheet: true }))
  if (op === 'merchantBack') return update(browse(s))
  if (op === 'merchantLot')
    return update({ browsing: null, sheet: false, showLegs: null, onChart: false })
  if (op === 'merchantScale') return update({ expanded: !v.expanded })
  if (op === 'merchantSheets') return update(browse(s))
  if (op === 'merchantSegments') return update({ showLegs: true, onChart: true })
  if (op === 'merchantDetail') return update({ onChart: false, sheet: true })
  if (op === 'merchantReset')
    return update(
      browse(s, { hops: null, allQuotes: true, commodity: 0, marketKey: null, marketPage: 0 }),
    )
  if (op === 'merchantSimilar')
    return update(browse(s, { commodity: v.commodity === +d.item ? 0 : +d.item, marketPage: 0 }))
  if (op === 'ranking') return update(browse(s, { rank: d.rank, marketKey: null, marketPage: 0 }))
  if (op === 'merchantFast') return update({ quick: !planner(s, v, false).fast })
  if (op === 'merchantSafety') return update({ secure: !planner(s, v, false).safe })
  if (op === 'merchantLoss')
    return update(browse(s, { allQuotes: !v.allQuotes, marketPage: 0, marketKey: null }))
  if (op === 'merchantSail' || op === 'merchantGuide') return toMarket(op, d, ctx, lot)
  const origin = e.sector + 1
  const send = (packet) => {
    if (!s.self.docked || herePort(s) + 1 !== origin) return toast('请重新确认停靠港')
    update({ showLegs: null, onChart: false })
    commit({ op: 'vendor', origin, ...packet })
  }
  if (op === 'merchantBuy') {
    const o = opportunities(s, v).choice
    if (
      !o ||
      o.key !== d.key ||
      o.ask !== +d.ask ||
      o.bid !== +d.bid ||
      o.units !== +d.units ||
      o.units < 1 ||
      lot?.state === 'open'
    )
      return toast('报价已变化，请确认新价格')
    const ref = (lot?.no || 0) + 1
    const message = [
      '在' +
        portName(e.sector) +
        '买入' +
        s.catalog.goods[o.item].name +
        ' × ' +
        num(o.units) +
        '，支付上限 ' +
        num(o.ask * o.units) +
        ' CR。',
      '按' + portName(o.port) + '当前报价，预计毛利 ' + prof(o.margin) + ' CR。',
      o.flight.risk ? '此航线经过低安星系。' : '',
      '这是普通货物。收购价浮动，出航和出售均需另行确认。',
    ].join('')
    confirm(
      '确认购买并记录商路',
      message,
      () =>
        send({
          mode: 'load',
          ref,
          item: o.item,
          value: o.units,
          price: o.ask,
          y: o.bid,
          slot: o.port,
        }),
      '买入 ' + num(o.units) + ' 件',
    )
  }
  if (!lot || lot.no !== +d.no || lot.state !== 'open') return
  if (op === 'merchantVoid') {
    confirm(
      '终止商路记录',
      '保留现有货物和资金流水。终止记录不会退回货款。',
      () => send({ mode: 'forget', ref: lot.no }),
      '终止记录',
    )
  }
  if (op === 'merchantSell') {
    const bid = e.quotes[lot.item].bid
    if (lot.to !== e.sector || bid !== +d.bid || inventory(s, lot.item) < lot.units)
      return toast('请确认泊位、货物和报价')
    confirm(
      '在' + portName(lot.to) + '出售',
      s.catalog.goods[lot.item].name +
        ' × ' +
        lot.units +
        '，单价 ' +
        num(bid) +
        ' CR。整批收入至少 ' +
        num(bid * lot.units) +
        ' CR，毛利 ' +
        prof((bid - lot.paid) * lot.units) +
        ' CR。',
      () => send({ mode: 'deliver', ref: lot.no, item: lot.item, value: lot.units, price: bid }),
      '确认出售',
    )
  }
}
