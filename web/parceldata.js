// The server selects marketable types, resolves custody and prices the exact fills.
// A read-only report may be older than a market choice or a station change.
import { herePort, stars, systemOf, atShelter } from './galaxy.js'
import { route } from './graph.js'
import { free, unpack } from './fitdata.js'
import { num } from './icons.js'
import { own } from './ui.js'

export const groups = { hull: '舰船', book: '技能书', pack: '补给包', plate: '蓝图原件' }
export const symbol = { hull: 'ship', book: 'infoBook', pack: 'hold', plate: 'industry' }
export const issueAt = { hull: '船厂现货', book: '学宫现货', pack: '补给处现货', plate: '制图所现货' }
export const makeUse = { hull: '组装入机库', book: '存入书库', pack: '补给入舱', plate: '登记到蓝图档案' }
export const packageLabel = { hull: '重新包装', book: '书库转入', pack: '备舱打包', plate: '原封入库' }
export const sources = { hull: '可包装', book: '书库', pack: '可封装', plate: '原封档案' }
export const labels = {
  dealer: '购买现货',
  takeAsk: '立即买入',
  takeBid: '立即卖出',
  bid: '挂收购单',
  ask: '挂卖单',
  offer: '发布整装合同',
  accept: '受让整装船',
  cancel: '撤回委托',
  recall: '撤回合同',
  relist: '再次发布',
  settle: '提取至钱包',
  strip: '重新包装寄存舰船',
  launch: '整装入机库',
  load: '装入货舱',
  store: '卸至本港',
}
export const terms = [1, 3, 7, 14, 30]
export const isBid = (a) => ['bid', 'takeAsk', 'dealer', 'accept'].includes(a)
export const isOffer = (a) => ['offer', 'relist', 'accept', 'recall', 'launch', 'strip'].includes(a)
export const standing = (a) => ['bid', 'ask', 'offer', 'relist'].includes(a)
export const cash = (n) => num(n) + ' CR'
export const validity = (until, now) => {
  const seconds = Math.max(0, until - now)
  if (seconds >= 86400)
    return Math.floor(seconds / 86400) + '天 ' + Math.floor((seconds % 86400) / 3600) + '时'
  if (seconds >= 3600) return Math.floor(seconds / 3600) + '时 ' + Math.floor((seconds % 3600) / 60) + '分'
  return seconds >= 60 ? Math.floor(seconds / 60) + '分' : seconds > 0 ? seconds + '秒' : '已到期'
}
export const label = (a, g) =>
  a === 'use' ? makeUse[g.kind] : a === 'pack' ? packageLabel[g.kind] : labels[a]
export function selection(s, v) {
  return Number.isInteger(v.parcelKey) && v.parcelKey > 0 ? v.parcelKey : 1
}
export function matches(s) {
  return s.parcel && s.parcel.port === herePort(s) && s.parcel.docked === !!s.self?.docked ? s.parcel : null
}
export function nextSelection(k) {
  return {
    parcelKey: k,
    operation: '',
    ticket: 0,
    targetPort: null,
    quantity: 1,
    limitPrice: null,
    invalid: '',
    due: 3,
    focusPrice: 0,
    flash: null,
    pickup: false,
  }
}
export function destination(s, v) {
  const d = matches(s)
  if (!d || d.key !== selection(s, v) || !v.operation || !d.docked || v.invalid) return null
  return {
    action: v.operation,
    key: d.key,
    port: v.targetPort ?? d.port,
    count: v.quantity || 1,
    price: v.limitPrice || 0,
    days: v.due || 3,
    ticket: v.ticket || 0,
  }
}
const fields = ['action', 'key', 'port', 'count', 'price', 'days', 'ticket']
export const sameRequest = (a, b) => !!a && !!b && fields.every((k) => (a[k] ?? 0) === (b[k] ?? 0))
export function ask(s, v) {
  if (v.sentRef || !s.features?.shipMarket) return
  v.requested = performance.now()
  const item = selection(s, v),
    parcel =
      destination(s, v) ||
      (v.pickup &&
      s.self?.docked &&
      v.chosenPort === herePort(s) &&
      v.pilot === s.id &&
      ['use', 'launch', 'store'].includes(v.operation)
        ? { action: v.operation, key: item, port: v.chosenPort, count: 1, days: 3, ticket: v.ticket || 0 }
        : null)
  s.request('parcel', v.allGoods ? { item, value: 1 } : parcel ? { item, parcel } : { item })
}
const jumpMap = new Map()
export function hops(here, to) {
  if (atShelter(here) !== atShelter(to)) return Infinity
  const a = systemOf(here),
    b = systemOf(to)
  if (a === b) return 0
  const k = a * stars.length + b
  if (!jumpMap.has(k)) {
    if (jumpMap.size > 1024) jumpMap.clear()
    jumpMap.set(k, route(a, b)?.length ?? Infinity)
  }
  return jumpMap.get(k)
}
export function eligible(s, c, d, k) {
  if (c.kind === 'hull') return d.ready || ''
  if (c.kind === 'book') return '仅限未注入的实体书'
  if (c.kind === 'plate') return '仅限原封原件，研究、复制或生产后请走合同'
  return '备舱每 ' + c.units + ' 单位可封装一包'
}
export const details = (s, c) => {
  const i = c.item
  switch (c.kind) {
    case 'hull':
      return s.catalog.hulls[i].family
    case 'book':
      return s.catalog.skills[i].group || '技能书'
    case 'pack':
      return '每包 ' + c.units + ' 单位'
    default:
      return s.catalog.hardware[i].category + ' · 原封'
  }
}
export function catalog(s, v, m) {
  const { d, kind } = m,
    term = (v.needle || '').trim().toLowerCase()
  const rows = d.catalog.filter((g) => {
    if (
      v.ownedOnly &&
      !d.stock[g.key] &&
      !d.cargo[g.key] &&
      !d.sellable[g.key] &&
      !(g.kind === 'hull' && own(s.brief.career, g.item)) &&
      !d.assets?.some((r) => r.item === g.key) &&
      !d.deeds?.some((x) => g.kind === 'hull' && unpack(s, x.code)?.hull === g.item)
    )
      return false
    if (v.onlySales && !d.asks[g.key] && !d.contracts[g.key]) return false
    return term
      ? [g.name, groups[g.kind], details(s, g), g.kind === 'hull' ? s.catalog.hulls[g.item].code : '']
          .join(' ')
          .toLowerCase()
          .includes(term)
      : kind === g.kind
  })
  const extra = []
  if (term && !v.ownedOnly && !v.onlySales) {
    s.catalog.hardware.forEach((x, id) => {
      if (
        id &&
        !free(id) &&
        [x.name, x.category, '舰船装备', x.corp ? '势力' : ''].join(' ').toLowerCase().includes(term)
      )
        extra.push({ kind: 'parts', item: id, name: x.name, sub: x.category })
    })
    s.catalog.goods.forEach((x, id) => {
      if (x.tradable && [x.name, x.family, '货物'].join(' ').toLowerCase().includes(term))
        extra.push({ kind: 'desk', item: id, name: x.name, sub: x.family })
    })
  }
  return { rows, extra, term }
}
export function desk(s, v) {
  const d = matches(s),
    k = selection(s, v)
  if (!d) return null
  const map = new Map(d.catalog.map((g) => [g.key, g])),
    g = map.get(k) || map.get(1)
  const ready = d.key === k,
    kind = g.kind,
    now = s.now(),
    port = d.port
  const view = v.section || (v.page === 'cargo' ? 'assets' : 'book')
  const coverage = (p) =>
    v.range === 'station' ? p === port : v.range === 'system' ? systemOf(p) === systemOf(port) : true
  const book = ready ? (d.book || []).filter((o) => o.expires > now && coverage(o.sector)) : []
  const orders = (d.open || []).filter((o) => o.expires > now)
  const offers = ready ? (d.offers || []).filter((o) => o.expires > now && coverage(o.port)) : []
  const asks = book.filter((o) => o.side === 'sell'),
    bids = book.filter((o) => o.side === 'buy')
  const ask = asks.find((o) => !o.mine),
    bid = bids.find((o) => !o.mine && o.sector === port)
  const sellable = d.stock[k] + (kind === 'book' ? d.sellable[k] : 0)
  const req = destination(s, v),
    q = ready && sameRequest(req, d.request) ? d.quote : null
  const op = v.operation,
    here = v.targetPort ?? port
  const price = g.dealer || s.catalog.hulls[g.item]?.price || 1
  const rows = kind === 'hull' ? (d.deeds || []).filter((e) => unpack(s, e.code)?.hull === g.item) : []
  const title = op ? label(op, g) : ''
  const ownShip = kind === 'hull' && own(s.brief.career, g.item)
  return {
    d,
    g,
    k,
    map,
    ready,
    sellable,
    kind,
    now,
    port,
    view,
    asks,
    bids,
    ask,
    bid,
    orders,
    offers,
    req,
    q,
    op,
    here,
    price,
    rows,
    title,
    ownShip,
  }
}
export function begin(m, op, row = {}) {
  const { d, k, g, ask, bid, map, port } = m
  const orderKey = row.item || k
  const selected = map.get(orderKey) || g
  const whole = op === 'cancel'
  const present =
    op === 'dealer'
      ? selected.dealer
      : (row.price ??
        (op === 'bid' ? bid?.price || ask?.price || m.price : ask?.price || bid?.price || m.price))
  const price =
    standing(op) || whole || ['takeAsk', 'takeBid', 'dealer', 'recall', 'accept'].includes(op) ? present : 0
  return {
    ...nextSelection(orderKey),
    operation: op,
    quantity: whole ? row.units : 1,
    limitPrice: price,
    focusPrice: price,
    targetPort: row.sector ?? row.port ?? port,
    ticket: row.id || 0,
    small: 'trade',
    pickedFit: row.code || '',
    before: row,
    chosenPort: d.port,
  }
}
