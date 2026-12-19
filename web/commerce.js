import { vehicleSpec } from './capspec.js'
import { regionalBook, remoteOrder, stockTabs, sellingVault } from './regionalgoods.js'
import { shipDirectory, otherOrders, mixedAssets } from './marketdirectory.js'
import { loyaltyDesk, focusLoyalty } from './loyaltydesk.js'
import { books, injected } from './education.js'
import { tile as partTile } from './fitmedia.js'
import { training as partSkill } from './partsdata.js'
import { herePort, portName, systemOf, gridOf, stars, orbitalCode } from './galaxy.js'
import { icon, num, escapeHTML as esc } from './icons.js'
import {
  $,
  loc,
  price,
  clock,
  day,
  timer,
  at,
  items,
  shipImg,
  good,
  cargo,
  available,
  fill,
  deadline,
} from './ui.js'
import {
  button,
  go,
  pick,
  cmd,
  tab,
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
  listItem,
  funding,
  port,
  manifest,
  product,
  recipeFor,
} from './controls.js'

const seats = (s) => s.entities.filter((e) => e.kind === 'player' && e.docked && e.id !== s.id)
const group = (html, label = '') =>
  `<div class="gridscroll"><table aria-label="${label}">${html}</table></div>`
const table = (headers, body, label = '') =>
  group(
    `<thead><tr>${headers.map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>${body}</tbody>`,
    label,
  )
const capacityLeft = (s) => s.self.capacity - items(s.self)
const goTo = (_s, id) => go('map', at(id), { item: id, berth: true }, 'text small')
const signed = (n) => (n > 0 ? '+' : '') + num(n)
const amountOf = (id, fallback = 1) =>
  Number.isSafeInteger(+$('#' + id)?.value) && +$('#' + id).value >= 1 ? +$('#' + id).value : fallback
function quotes(s, id) {
  const e = s.exchange
  if (id === 0) return { ask: s.scene.price + 12, bid: s.scene.price, stock: s.self.capacity }
  return e.quotes[id]
}
function shelf(s, v) {
  const term = v.filter?.trim() || ''
  const l = s.catalog.sectors[s.scene.sector.id % 16]
  const list = s.catalog.goods
    .map((g, i) => {
      if (!g.tradable || (term && !g.name.includes(term) && !g.family.includes(term))) return ''
      const tag = l.supply === i ? '特产' : l.demand === i ? '需求' : g.family
      const q = quotes(s, i)
      return listItem(
        good(i, g.name),
        g.name,
        tag,
        i === v.item,
        { item: i, side: null, limit: null, volume: null },
        `<em class="quote-num">${q.ask ? num(q.ask) : '仅收购'}</em>`,
      )
    })
    .join('')
  const parts =
    s.features?.equipmentMarket && v.tab === 'desk' && term
      ? s.catalog.hardware
          .map((g, i) => {
            if (
              !i ||
              ![
                g.name,
                g.category,
                partSkill(s, g),
                s.catalog.workshops[g.corp - 1]?.name,
                '舰船装备',
                g.corp ? '势力' : '',
              ]
                .join(' ')
                .toLowerCase()
                .includes(term.toLowerCase())
            )
              return ''
            const offer = g.corp
              ? g.lp + ' LP'
              : g.cost
                ? num(g.cost)
                : [21, 27, 32, 33].includes(i)
                  ? '配发'
                  : '制造'
            return go(
              'market',
              row(partTile(i), g.name, '装备 · ' + g.category, `<em class="quote-num">${offer}</em>`),
              { tab: 'parts', item: i },
              'shelf-item school-item gear-item',
            )
          })
          .join('')
      : ''
  const lots = v.tab === 'desk' ? shipDirectory(s,term) : ''
  const texts =
    s.features?.skillbooks && v.tab === 'desk'
      ? s.catalog.skills
          .map((g, i) => {
            if (g.starter || (term && ![g.name, '技能书', g.group].join(' ').includes(term))) return ''
            const a = books(s, i)
            return go(
              'market',
              row(
                icon('infoBook', 21),
                g.name,
                '技能书 · ' + g.group,
                `<em class="quote-num">${injected(s, i) ? '已注入' : num(a.fee)}</em>`,
              ),
              { tab: 'books', item: i, explicitBook: true },
              'shelf-item school-item',
            )
          })
          .join('')
      : ''
  return `<label class="itemSearch">${icon('target', 15)}<input type="search" id="findGoods" maxlength="18" placeholder="货品 / 舰船 / 装备 / 技能书" aria-label="搜索货品" autocomplete="off" value="${esc(v.filter || '')}"></label>
   ${v.tab==='desk'&&s.features?.shipMarket?`<div class="pq-quick">${go('market','全部商品',{tab:'parcel',allGoods:true},'small')}${go('market','买卖舰船',{tab:'parcel'},'small')}${go('market','原封蓝图',{tab:'parcel',parcelKey:177},'small')}</div>`:''}
   ${section('商品目录', '星港卖价')}
   <div class="shelf-track">${list}${lots?section(term?'包装商品':'舰船','玩家市场')+lots:''}${parts ? section('舰船装备', '查看市场') + parts : ''}${texts ? section('技能书', 'NPC') + texts : list || parts || lots ? '' : empty('未找到商品')}</div>`
}
function settle(s) {
  const e = s.exchange
  return `<div class="payable">${icon('wallet')}<span>待提取资金</span><b>${price(e.clearing)}</b>
 ${cmd('提取至钱包', { op: 'settle' }, 'small', funding(s, 0, !e.clearing ? '没有可提取资金' : ''))}</div>`
}
function graph(s, i) {
  const e = s.exchange,
    q = quotes(s, i)
  const data = [{ id: e.sector, quotes: e.quotes }, ...e.route].map(({ id, quotes }) => [
    id,
    id === e.sector ? q : quotes[i],
  ])
  const w = Math.max(570, data.length * 74 + 12),
    h = 134,
    yMax = Math.max(1, ...data.map(([, q]) => Math.max(q.ask, q.bid)))
  const rows = data
    .map(([id, tr], index) => {
      const x = 6 + (index * (w - 12)) / data.length,
        y = (t) => Math.round(100 - (t / yMax) * 76)
      const profit = tr.bid - q.ask
      const tint = index === 0 ? '#a5edff' : q.ask && profit > 0 ? '#78e5b1' : '#b0bfd0'
      return `<g><title>${loc(id)}　收购 ${tr.bid} CR　出售 ${tr.ask || '—'} CR</title>
    ${tr.ask ? `<rect x="${x + 18}" y="${y(tr.ask)}" width="14" height="${100 - y(tr.ask)}" fill="url(#offerShade)"/>` : ''}
    <rect x="${x + 35}" y="${y(tr.bid)}" width="14" height="${100 - y(tr.bid)}" fill="url(#bidShade)"/>
    <text x="${x + 33}" y="${y(Math.max(tr.ask, tr.bid)) - 6}" fill="${tint}">${num(tr.bid)}</text>
    <text x="${x + 33}" y="120" fill="${tint}">${index ? (systemOf(id) === s.scene.sector.id ? orbitalCode(stars[systemOf(id)], gridOf(id)) : loc(id)) : '本星港'}</text></g>`
    })
    .join('')
  return `<svg class="marketplot" role="img" aria-label="相邻星港价格，单位 CR" viewBox="0 0 ${w} ${h}">
   <defs><linearGradient id="offerShade" x1="0" y1="0" x2="0" y2="100%"><stop stop-color="#e8b461"/><stop offset="100%" stop-color="#7a532e"/></linearGradient><linearGradient id="bidShade" x1="0" y1="0" x2="0" y2="100%"><stop stop-color="#70d5eb"/><stop offset="100%" stop-color="#1e5979"/></linearGradient></defs>
    <g stroke="#abcdee24" stroke-width=".8">${[20, 40, 60, 80, 100].map((y) => `<path d="M5 ${y} H${w - 5}"/>`).join('')}</g>${rows}</svg>`
}
function history(s, i) {
  const list = s.exchange.tape || []
  if (s.exchange.item !== i) return notice('正在同步成交记录…')
  if (!list.length) return empty('还没有成交记录', '本地星港和玩家的成交都会出现在这里。', '', 'market')
  const max = Math.max(...list.map((pt) => pt.price)),
    min = Math.min(...list.map((pt) => pt.price))
  const maxVolume = Math.max(1, ...list.map((pt) => pt.volume))
  const x = (j) => 40 + 505 * (j / Math.max(1, list.length - 1))
  const y = (val) => (max === min ? 51 : 90 - ((val - min) / (max - min)) * 78)
  const prices = list.map((t, j) => x(j) + ',' + y(t.price)).join(' ')
  return (
    `<svg class="marketplot" role="img" aria-label="逐笔成交价与成交量" viewBox="0 0 570 161">
   <g fill="#a2b9cf"><text x="19" y="16">${max}</text><text x="19" y="92">${min}</text>
    <text x="47" y="157">${clock(list[0].at)}</text><text x="530" y="157">${clock(list.at(-1).at)}</text></g>
   <g stroke="#a4cbdf2c">${[12, 38, 64, 90, 137].map((y) => `<path d="M38 ${y} H565"/>`).join('')}</g>
   <polyline points="${prices}" fill="none" stroke="#7ad7ef" stroke-width="1.5"/>
   ${list
     .map((t, j) => {
       const h = (28 * t.volume) / maxVolume
       return `<g fill="${t.source === 'bid' ? '#7fd3e4' : t.source === 'ask' ? '#f3b960' : '#75e0a0'}">
      <title>${clock(t.at)}　单价 ${t.price} × ${t.volume}</title>
      <circle cx="${x(j)}" cy="${y(t.price)}" r="2.7"/>
      <rect x="${x(j) - 3}" y="${137 - h}" width="6" height="${h}" opacity=".71"/></g>`
     })
     .join('')}</svg>` +
    table(
      ['时间', '来源', '价格', '成交量'],
      list
        .slice(-16)
        .reverse()
        .map(
          (t) =>
            `<tr><td>${day(t.at)} ${clock(t.at)}</td><td>${{ ask: '星港出售', bid: '星港收购', cross: '玩家撮合' }[t.source]}</td><td>${price(t.price)}</td><td>${num(t.volume)}</td></tr>`,
        )
        .join(''),
    )
  )
}
function regional(s, v) {
  const e = s.exchange,
    i = v.item,
    q = quotes(s, i)
  const rivals = e.route.map(({ id, quotes }) => [id, quotes[i]]).sort((a, b) => b[1].bid - a[1].bid)
  const detail = rivals
    .map(([id, a]) => {
      const profit = a.bid - q.ask
      return `<tr><td>${goTo(s, id)}</td><td>${a.ask ? num(a.ask) : '—'}</td><td>${num(a.bid)}</td><td>${a.ask ? num(a.stock) : '—'}</td><td class="${!q.ask ? '' : profit > 0 ? 'gain' : 'loss'}">${q.ask ? signed(profit) : '—'}</td></tr>`
    })
    .join('')
  return (
    `<div class="plothead">
    ${pick('区域比价', { chart: false }, v.chart ? 'text' : 'text current')}${pick('逐笔成交', { chart: true }, v.chart ? 'text current' : 'text')}
    <span class="grow"></span><small><i></i>港口收购 <i></i>港口出售</small></div>` +
    (v.chart
      ? history(s, i)
      : graph(s, i) +
        table(['本地及邻星港口', '卖价', '收购价', '货源', '每单位差价'], detail, '区域价格') +
        `<p class="note">差价按在本港买入、邻港卖出计算。星砂邻港显示基准价，实际价格随供需变动。选中星系可规划航线。</p>`)
  )
}
function trading(s, v) {
  const i = v.item,
    g = s.catalog.goods[i],
    q = quotes(s, i),
    stock = available(s, i)
  const limit = q.ask ? Math.min(Math.floor(s.self.credits / q.ask), capacityLeft(s), q.stock) : 0
  return cols(
    shelf(s, v),
    inset(
      title(
        g.name,
        good(i, g.name),
        (s.features?.stores ? button('inventory', '货舱同屏', {}, 'small') : '') +
          go('market', '玩家订单 ↗', { item: i, tab: 'book' }, 'small'),
        g.description,
      ) +
        `<div class="bidask">
    <div><small>星港出售　/　${q.ask ? '库存 ' + num(q.stock) : '暂无供应'}</small>
      <div class="gold">${q.ask ? price(q.ask) : '—'}</div>
      <small>可购买　${num(limit)}</small>
    </div>
    <div><small>星港收购　/　可售 ${num(stock)}</small><div class="cyan">${price(q.bid)}</div>
      <small>已存入本港　${num(s.exchange.vault[i])}</small>
    </div></div>
    <div class="tradebar" data-key="vendor-${i}">${field('数量', amount('quantity', 1, 10000))}
     ${button('maxBuy', '最大', {}, 'text small', limit ? '' : '舱位、库存或余额不足')}
     <span class="grow"></span>
     ${button('buy', '买入', { price: q.ask }, 'primary', funding(s, 0, !limit ? '库存、余额或舱位不足' : ''))}
     ${button('sell', '卖出', { price: q.bid }, '', funding(s, 0, !stock ? '货舱暂无可售库存' : ''))}
     ${button('all', '全部卖出', { price: q.bid }, 'text', funding(s, 0, !stock ? '货舱暂无可售库存' : ''))}
    </div>
    <div class="quote-total" id="costPreview" data-persist></div>` +
        port(s, '停靠后可在本港交易') +
        regional(s, v),
      'exchange-room',
    ),
    'broker',
  )
}
// The previous tab can already show the returned stack while its regional
// order sequence is still in flight. Keep the form editable during that gap.
function vaultPending(s, v) {
  const e = s.exchange
  return e?.sector !== herePort(s) || e.item !== v.item || !Number.isSafeInteger(e.dealRef)
}
function orderPad(s, v) {
  const i = v.item,
    e = s.exchange,
    g = s.catalog.goods[i],
    q = quotes(s, i),
    side = v.side || 'buy'
  const orders = e.item === i ? e.book || [] : []
  function depth(mode) {
    const sorted = orders.filter((o) => o.side === mode)
    const max = Math.max(1, ...sorted.map((o) => o.units))
    return `<div class="depth">${section(mode === 'buy' ? '买方出价' : '卖方要价', sorted.length + ' 笔')}
   ${sorted.map((o) => button('fillBook', `<span class="depthbar" style="width:${(o.units * 100) / max}%"></span><span>${esc(o.name)}${o.owner === s.id ? ' · 我' : ''}</span><b>${num(o.price)}</b><small>× ${num(o.units)}</small>`, { order: o.id }, 'depthorder ' + mode, o.owner === s.id ? '自己的订单不可撮合' : '')).join('') || '<p class="silence">暂未挂单</p>'}</div>`
  }
  const buy = side === 'buy'
  const waiting = !buy && sellingVault(s, v) && vaultPending(s, v)
  const quote = v.limit || (buy ? q.bid : q.ask || q.bid)
  const order = `<div class="orderform" data-key="${i}-${side}-${v.fill || 0}">
  <div class="polarity">${pick('买入', { side: 'buy', limit: 0, volume: 0, fill: 0 }, buy ? 'primary' : '')}${pick('卖出', { side: 'sell', limit: 0, volume: 0, fill: 0 }, buy ? '' : 'warm')}</div>
  ${field('限价', amount('orderPrice', quote, 1000000, '每单位限价'))}
  ${field('数量', amount('orderQty', v.volume || 1, 10000, '下单数量'))}
  ${button('order', waiting ? '正在核对仓库…' : buy ? '提交买单' : '提交卖单', { side }, buy ? 'primary' : 'warm', funding(s, 0, waiting ? '等待本港交易流水' : ''))}
 </div><div id="orderPreview" data-persist class="quote-total"></div>`
  return cols(
    shelf(s, v),
    inset(
      title(
        g.name,
        good(i),
        go('market', '我的委托', { tab: 'open' }, 'small'),
        portName(e.sector) + ' · 限价订单　/　72 小时',
      ) +
        stockTabs(s,v) + order +
        port(s) +
        `<div class="depthpair">${depth('sell')}${depth('buy')}</div>` + regionalBook(s,v) +
        notice(
          '选中挂单可带入价格和数量。订单以价格优先、同价按时间优先撮合，可部分成交。买单预扣全款，卖单冻结货品。货物进入本港仓库，余额与差价可在任意星港提取。',
        ) +
        settle(s) +
        actions(
          go('cargo', '本港仓库', { tab: 'vault', item: i }),
          go('wallet', '成交凭据', { tab: 'fills' }),
        ),
    ),
    'broker',
  )
}
function openOrders(s) {
  const additional = otherOrders(s,goTo)
  const list = s.exchange.open || []
  const rows = list
    .map((o) => {
      const g = s.catalog.goods[o.item]
      return `<tr><td>${o.side === 'sell' ? '<span class="gold">卖出</span>' : '<span class="cyan">买入</span>'}</td><td>${good(o.item)}${g.name}</td>
   <td>${goTo(s, o.sector)}</td><td>${price(o.price)}</td><td>${num(o.units)}</td><td>${timer(o.expires, '到期')}</td>
   <td>${cmd('撤单', { op: 'cancel', ref: o.id }, 'small', funding(s))}</td></tr>`
    })
    .join('')+additional
  return inset(
    section(
      '托管委托　' + (list.length+(s.exchange.otherOrders?.length||0)) + ' / 32',
      button('reload', icon('reset', 13) + ' 刷新', {}, 'text small'),
    ) +
      settle(s) +
      (rows
        ? table(['方向', '商品', '交割地点', '单价', '剩余', '到期', ''], rows)
        : empty(
            '没有未完成的委托',
            s.features?.shipMarket?'可发布货物、实物装备与包装商品的玩家委托。':'可发布长达 72 小时的玩家订单。',
            tab('book', '查看买卖盘', 'primary'),
            'market',
          )) +
      notice('可以在任一港口撤单。卖方撤单时，商品退回原港的仓库。买方的托管金额进入待提取资金。') +
      port(s) +
      actions(go('wallet', '成交凭据', { tab: 'fills' }), go('cargo', '星际资产', { tab: 'assets' }), s.features?.shipMarket?go('market','整装合同与委托',{tab:'parcel',section:'open'}):''),
  )
}

function quay(s) {
  const mine = s.me,
    peers = seats(s).filter((e) => e.offer > 0)
  const list = peers
    .map(
      (
        e,
      ) => `<div class="quayrow" data-key="${esc(e.id)}">${row(shipImg(e.class || 0), esc(e.name), vehicleSpec(s.catalog, e.class || 0).name)}
   <span>${price(e.offer)} × ${num(e.units)}</span>${amount('amt' + esc(e.id), 1, e.units, '购买数量')}${button('trade', '购买', { id: e.id, price: e.offer }, 'primary', funding(s))}</div>`,
    )
    .join('')
  const own = mine.offer
    ? `<div class="quayrow">${row(good(0), '我的挂单', price(mine.offer) + ' × ' + mine.units)}${button('cancel', '撤回挂单')}</div>`
    : `<div class="tradebar">${field('单价', amount('price', s.scene.price + 6, 1000000, '挂单单价'))}
   ${field('数量', amount('units', Math.max(1, s.self.cargo), s.self.cargo))}
   ${button('offer', '发布挂单', {}, 'primary', funding(s, 0, !s.self.cargo ? '货舱暂无星砂矿' : ''))}</div>`
  return inset(
    title(
      '星砂矿 · 同港交易',
      good(0),
      go('wallet', '直接划转', { tab: 'transfer' }, 'small'),
      '货舱 ' + s.self.cargo + ' m³　/　可用 ' + available(s, 0) + ' m³',
    ) +
      notice('与同一空间站内的飞行员即时交换星砂矿。离港或下线时，剩余挂单自动撤回。') +
      own +
      port(s) +
      section('同港卖家', peers.length + ' 位') +
      (list ||
        empty('还没有同港卖家', '可前往玩家订单查看可离线成交的委托。', tab('book', '玩家订单'), 'market')),
    'paper',
  )
}
function settlement(s) {
  const e = s.exchange
  const labels = {
    sell: '卖出',
    buy: '买入',
    'expired-sell': '卖单到期',
    'expired-buy': '买单到期',
    'cancel-sell': '卖单撤回',
    'cancel-buy': '买单撤回',
  }
  const list = (e.receipts || [])
    .slice()
    .reverse()
    .map(
      (r) => `<tr><td>${day(r.at)} ${clock(r.at)}</td>
   <td>${labels[r.side] || esc(r.side)}</td><td>${loc(r.sector)}</td>
   <td>${s.catalog.goods[r.item].name} × ${r.units}</td><td>${price(r.price)}</td><td>${price(r.amount)}</td></tr>`,
    )
    .join('')
  return inset(
    settle(s) +
      section('最近玩家订单记录', go('market', '我的委托', { tab: 'open' }, 'text')) +
      (list
        ? table(['时间', '方向', '星港', '商品', '单价', '入账与差额'], list)
        : empty('暂无成交凭据', '这里会保留最近 48 笔玩家限价成交、到期或撤单。', '', 'wallet')) +
      port(s),
  )
}
function ledger(s) {
  const j = s.brief.career.journal || []
  const recent = j.map(
    (e) => `<tr><td>${day(e.at)}　${clock(e.at)}</td><td>${loc(e.sector)}</td><td>${esc(e.label)}</td>
    <td class="${e.delta < 0 ? 'loss' : e.delta > 0 ? 'gain' : ''}">${e.delta ? signed(e.delta) : '—'}</td>
    <td>${num(e.balance)}</td></tr>`,
  )
  const values = j.map((e) => e.balance)
  if (!values.length) values.push(s.self.credits)
  const min = Math.min(...values),
    max = Math.max(...values)
  const line = values
    .map(
      (n, i) =>
        ((i * 326) / Math.max(1, values.length - 1)).toFixed(2) +
        ',' +
        (max === min ? 35 : 62 - (54 * (n - min)) / (max - min)).toFixed(2),
    )
    .join(' ')
  const graph =
    values.length > 1
      ? `<svg class="networth" viewBox="0 0 326 75" role="img" aria-label="近期余额变化">
   <defs><linearGradient id="worth" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#54cade" stop-opacity=".34"/><stop offset="100%" stop-color="#3887cf" stop-opacity="0"/></linearGradient></defs>
   <path d="M0 0H326 M0 25H326 M0 50H326 M0 74H326" stroke="#8bbcf624"/>
   <polygon points="0,75 ${line} 326,75" fill="url(#worth)"/>
   <polyline points="${line}" stroke="#80d1e9" stroke-width="1.6" fill="none"/></svg>`
      : ''
  return inset(
    `<div class="balance-banner"><div><small>可用余额</small><b>${price(s.self.credits)}</b><small>已托管买单　${price((s.exchange.open || []).filter((o) => o.side === 'buy').reduce((n, o) => n + o.units * o.price, 0))}</small></div>${graph}</div>` +
      settle(s) +
      section('最近 60 笔流水', go('market', '前往交易所', {}, 'text')) +
      (j.length
        ? table(['时间', '星系', '摘要', '本次收支', '余额 / CR'], recent.reverse().join(''))
        : empty('暂无资金变动', '市场买卖、任务结算和制造消费会记录在这里。', '', 'wallet')),
  )
}
function transfer(s) {
  const recipients = seats(s)
  if (!s.self.docked)
    return inset(port(s, '面对面划转需要双方停靠在同一空间站') + empty('尚未停靠', '', '', 'station'))
  if (!recipients.length)
    return empty(
      '当前没有其他舰长停靠',
      '可通过通讯录查找同行的飞行员，约定在同一星港交接。',
      go('mail', '通讯录', { tab: 'friends' }),
      'fleet',
    )
  const options = recipients.map((n) => `<option value="${esc(n.id)}">${esc(n.name)} · ${esc(n.id)}</option>`)
  return inset(
    title('直接划转', icon('wallet', 36), '', '仅限本港已停靠的飞行员') +
      KV('可用余额', price(s.self.credits)) +
      KV('可用星砂矿', num(available(s, 0)) + ' m³') +
      `<div class="line">${field('收件人', '<select id="recipient">' + options.join('') + '</select>')}${field('划转数量', amount('gift', 1, 1000000000000))}</div>` +
      actions(button('transfer', '划转 CR', {}, 'primary'), button('give', '赠送星砂矿')) +
      notice('请核对接收人和数量。完成后无法撤回。', 'warning'),
    'paper',
  )
}
function storage(s, v) {
  const i = v.item,
    e = s.exchange,
    c = s.brief.career,
    g = s.catalog.goods[i],
    vault = v.tab === 'vault',
    m = s.self
  const active = (n) => (vault ? e.vault[n] : cargo(s, n))
  const blocked = i === 0 && !vault ? s.me.units || 0 : 0
  const count = active(i) - blocked,
    room = capacityLeft(s)
  const goods = s.catalog.goods
    .map((g, n) => ({ g, n, count: active(n) }))
    .sort((a, b) => Number(!a.count) - Number(!b.count) || a.n - b.n)
  const list = goods
    .map(
      ({ g, n, count }) =>
        `<button class="store-tile ${i === n ? 'chosen' : ''} ${count ? '' : 'missing'}" data-do="item" data-item="${n}" title="${g.name} · ${g.family}">${good(n, g.name)}<span>${g.name}</span><b>${num(count)}</b></button>`,
    )
    .join('')
  const usages = []
  s.catalog.recipes.forEach((r, k) => {
    if (r.inputs[i]) usages.push(go('industry', product(s, k).meta.name, { item: k }, 'small'))
  })
  const recipe = recipeFor(s, 'good', i)
  const extra =
    (i === 14 || i === 15) && !vault
      ? cmd('使用补给', { op: 'consume', item: i }, '', m.docked ? '离港后使用' : count ? '' : '没有补给品')
      : ''
  const transfer = vault ? '装船' : '存入本港'
  const why = funding(s, 0, !count ? '暂无可转移货品' : vault && !room ? '货舱已满' : '')
  const pending = c.reserve
    ? notice(
        '待领取潮汐结晶 × ' +
          num(c.reserve) +
          ' ' +
          cmd('提取', { op: 'reserve' }, 'small', funding(s, 0, room ? '' : '货舱已满')),
      )
    : ''
  const detail = `<div class="store-detail" data-key="cargo-${i}">
    ${title(g.name, good(i), '', g.family + (g.tradable ? '　/　可交易' : '　/　绑定'))}
    <p>${g.description}</p>
    ${KV('随舰库存', num(cargo(s, i)) + ' m³')}${KV('本港库存', num(e.vault[i]) + ' m³')}${blocked ? KV('同港挂单', num(blocked) + ' m³') : ''}
    ${KV('本港收购价', g.tradable ? price(quotes(s, i).bid) : '—')}
    <div class="line">${field('数量', amount('moveQty', Math.max(1, vault ? Math.min(room, count) : count), Math.max(1, count)))}
     ${button('move', transfer, { item: i, mode: vault ? 'withdraw' : 'deposit' }, 'primary', why)}</div>
    ${actions(extra, vault&&g.tradable&&count&&s.features?.shipMarket?go('market','从仓库挂单',{tab:'book',item:i,side:'sell',orderSource:'vault'},'small'):'', !vault && g.tradable && available(s, i) ? go('tasks', '委托运输', { tab: 'freight', desk: 'issue', item: i }, 'small') : '', g.tradable ? go('market', '市场详情', { item: i }, 'small') : '', recipe >= 0 ? go('industry', '制造', { item: recipe }, 'small') : '')}
    ${usages.length ? section('可用于制造') + actions(...usages) : ''}</div>`
  const parcel =
    c.task?.units && !vault
      ? go(
          'tasks',
          row(
            icon('cargo', 21),
            '密封快件',
            (c.task.ports ? portName(c.task.ports.to) : loc(c.task.dest)) + '　/　' + c.task.units + ' m³',
            deadline(c.task),
          ),
          { tab: 'active' },
          'shelf-item',
        )
      : ''
  return `<div class="storeroom"><div class="hold-list">${manifest(s)}${section(
    vault ? portName(e.sector) + ' · 物品仓库' : '可用物资',
    vault
      ? go('cargo', '随舰货舱', { item: i }, 'text small')
      : cmd(
          '全部卸货',
          { op: 'warehouse', mode: 'unload' },
          'small',
          funding(s, 0, goods.some(({ n }) => available(s, n) > 0) ? '' : '没有可卸货品'),
        ),
  )}
   ${parcel}${!vault && s.self.manifest ? go('tasks', row(icon('cargo', 21), '保税货箱　' + s.self.sealed + ' m³', '送往 ' + loc(s.freight?.active?.dest), deadline({ until: s.self.arrival })), { tab: 'freight', desk: 'active' }, 'shelf-item') : ''}${pending}<div class="store-grid">${list}</div>${port(s, '停靠后可转移库存')}${settle(s)}</div>${detail}</div>`
}
function assets(s, v) {
  const e = s.exchange
  const all = (e.assets || []).slice()
  const depots = s.brief.career.books?.depots || {}
  for (const id of Object.keys(depots)) if (!all.some((x) => x.id === +id)) all.push({ id: +id, items: [] })
  if (v.warehouse != null) all.sort((a, b) => Number(b.id === v.warehouse) - Number(a.id === v.warehouse))
  return inset(
    section('分布于 ' + all.length + ' 座星港', go('market', '我的委托', { tab: 'open' }, 'text')) +
      settle(s) +
      (all
        .map((l) => {
          const here = l.id === e.sector
          const label = here
            ? tab('vault', '本地仓库', 'small')
            : go('map', '规划航线', { item: l.id, berth: true }, 'small')
          const list = l.items
            .map((n, i) =>
              n
                ? `<span${v.warehouse === l.id && v.item === i ? ' class="found-stock"' : ''}>${good(i)}${s.catalog.goods[i].name} <b>× ${num(n)}</b></span>`
                : '',
            )
            .join('')
          const shelf = depots[l.id] || []
          const texts = shelf
            .map((n, i) =>
              n
                ? go(
                    'cargo',
                    icon('infoBook', 15) + s.catalog.skills[i].name + ' × ' + num(n),
                    { tab: 'books', item: i, explicitBook: true },
                    'small',
                  )
                : '',
            )
            .join('')
          const extra = mixedAssets(s,l)
          const volume = [...l.items, ...shelf].reduce((a, b) => a + b, extra.total)
          return `<div class="vault">${section(at(l.id) + '　/　' + num(volume) + ' m³', label)}<div>${list}${texts}${extra.html}</div></div>`
        })
        .join('') ||
        empty(
          '暂无寄存物资',
          '星港仓库互相独立，要取回物资需返回存放它们的空间站。',
          tab('hold', '查看货舱'),
          'cargo',
        )),
  )
}
export function render(s, v) {
  if(v.tab === 'loyalty' && s.features?.equipmentMarket) return loyaltyDesk(s,v)
  if (s.features?.stores && (v.tab === 'hold' || v.tab === 'vault'))
    return '<div id="cargoDesk" data-persist></div>'
  if (!s.exchange || s.exchange.sector !== herePort(s))
    return empty('正在获取星港报价…', '', button('reload', '刷新'), 'market')
  switch (v.tab) {
    case 'desk':
      return trading(s, v)
    case 'book':
      return orderPad(s, v)
    case 'open':
      return openOrders(s)
    case 'quay':
      return quay(s)
    case 'ledger':
      return ledger(s)
    case 'fills':
      return settlement(s)
    case 'transfer':
      return transfer(s)
    case 'vault':
    case 'hold':
      return storage(s, v)
    case 'assets':
      return assets(s, v)
  }
}
export function after({ s, v }) {
  if (v.tab === 'loyalty') return focusLoyalty($('#content .lp-board'))
  const seat = $('#cargoDesk')
  if (seat && s.features?.stores) return s.stow.mount(seat, v)
  if ($('#costPreview')) {
    const q = quotes(s, v.item),
      n = amountOf('quantity', 0)
    fill(
      '#costPreview',
      `<span>买入总额　<b>${q.ask ? price(q.ask * n) : '—'}</b></span><span>卖出收入　<b>${price(q.bid * n)}</b></span>`,
    )
  }
  if ($('#orderPreview')) {
    const n = amountOf('orderQty', 0),
      val = amountOf('orderPrice', 0)
    fill(
      '#orderPreview',
      `<span>限价总额　<b>${price(n * val)}</b></span><span>${sellingVault(s,v) ?'本港仓库':'随舰货舱'}可售 ${num(sellingVault(s,v)?s.exchange.vault[v.item]:available(s, v.item))} 单位</span>`,
    )
  }
}
export function input(el, ctx, type) {
  if (el.id === 'findGoods' && type === 'input') ctx.update({ filter: el.value })
  if (el.id === 'quantity' || el.id === 'orderQty' || el.id === 'orderPrice') after(ctx)
}
export function action(op, d, ctx) {
  const { s, v, commit, confirm, update, need, toast } = ctx
  const i = v.item
  const value = (id) => {
    const el = $('#' + CSS.escape(id))
    if (!el || !el.value || !Number.isSafeInteger(+el.value) || !el.checkValidity()) {
      toast('请输入范围内的正整数')
      el?.focus()
      return
    }
    return +el.value
  }
  if (op === 'inventory') return s.stow.toggle()
  if (op === 'reload') return need()
  if (op === 'item') return update({ item: +d.item })
  if (op === 'move') {
    const n = value('moveQty')
    if (n) commit({ op: 'warehouse', mode: d.mode, item: +d.item, value: n })
  }
  if (op === 'maxBuy') {
    const q = quotes(s, i)
    $('#quantity').value = Math.max(1, Math.min(q.stock, capacityLeft(s), Math.floor(s.self.credits / q.ask)))
    return after(ctx)
  }
  if (['sell', 'buy', 'all'].includes(op)) {
    const n = op === 'all' ? available(s, i) : value('quantity')
    if (!n) return
    const mode = op === 'buy' ? 'buy' : 'sell'
    commit({ op: i ? 'vendor' : mode, mode, item: i, price: +d.price, value: n })
  }
  if (op === 'buyRemote') return remoteOrder(ctx,d,value)
  if (op === 'order') {
    const price = value('orderPrice'),
      n = value('orderQty')
    if (!price || !n) return
    const fromVault = d.side==='sell' && sellingVault(s,v)
    const e=s.exchange
    if (fromVault && vaultPending(s,v)) {
      need()
      return toast('正在确认交割站')
    }
    if (fromVault && n>e.vault[i]) return toast('本港仓库库存不足')
    return commit({ op: 'order', item: i, mode: d.side, price, value: n, ...(s.features?.shipMarket?{origin:e.sector+1}:{}), ...(fromVault?{target:'vault',ref:e.dealRef+1}:{}) })
  }
  if (op === 'fillBook') {
    const o = s.exchange.book?.find((o) => o.id === +d.order)
    if (!o || o.item !== i) return toast('挂单已有变动')
    update({
      side: o.side === 'buy' ? 'sell' : 'buy',
      limit: o.price,
      volume: o.units,
      fill: (v.fill || 0) + 1,
    })
  }
  if (op === 'offer') {
    const x = value('units'),
      p = value('price')
    if (x && p) commit({ op: 'offer', x, value: p })
  }
  if (op === 'cancel') commit({ op: 'offer', value: 0 })
  if (op === 'trade') {
    const n = value('amt' + d.id)
    if (n) commit({ op: 'trade', target: d.id, y: +d.price, value: n })
  }
  if (op === 'transfer' || op === 'give') {
    const n = value('gift'),
      target = $('#recipient')?.value
    const other = seats(s).find((u) => u.id === target)
    if (n && other)
      confirm(
        '确认划转',
        '将 ' +
          num(n) +
          (op === 'give' ? ' 单位星砂矿' : ' CR') +
          ' 转给 ' +
          other.name +
          '（' +
          target +
          '）？',
        () => commit({ op, target, value: n }),
        '划转',
      )
  }
}
