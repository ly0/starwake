import { shipKey, shipItem } from './shipkeys.js'
import { ask, desk, matches, begin, nextSelection, selection, isOffer } from './parceldata.js'
import { unpack } from './fitdata.js'
import { body, invoice } from './parcelview.js'

export { ask }

function reconcile(s, v) {
  const d = matches(s)
  if (v.sentRef) {
    if (d && d !== v.pending && d.message) {
      const ok = d.ref === v.sentRef && d.done === v.operation
      const flash = { op: ok ? d.done : '', port: v.targetPort, message: d.message }
      Object.assign(v, nextSelection(d.key), { sentRef: 0, pending: null, flash })
      s.request()
      if (ok) {
        if (['bid', 'ask', 'cancel'].includes(d.done)) v.section = 'open'
        if (['offer', 'relist'].includes(d.done)) v.section = 'deeds'
        if (['accept', 'recall', 'launch', 'strip', 'store', 'load'].includes(d.done)) v.section = 'assets'
      }
    } else if (performance.now() - v.sentAt > 5000) {
      Object.assign(v, nextSelection(selection(s, v)), {
        pending: null,
        sentRef: 0,
        flash: { message: '正在重新读取成交结果，请先查看委托和库存。' },
      })
      ask(s, v)
    }
  } else if (v.operation && d && (!d.docked || v.chosenPort !== d.port || v.pilot !== s.id)) {
    Object.assign(v, nextSelection(selection(s, v)), {
      flash: { message: '交割站或飞行员已变更，请重新选择。' },
    })
  }
  if (v.section === 'deeds' && shipItem(selection(s, v)) < 0) v.section = 'book'
}
export function render(s, v) {
  reconcile(s, v)
  return body(s, v, desk(s, v))
}
function update(ctx, patch, send = true) {
  const { s, v, refresh } = ctx
  if (v.sentRef) return
  Object.assign(v, patch)
  if (send) ask(s, v)
  refresh()
}
function select(ctx, key, patch = {}) {
  const { s } = ctx
  if (!matches(s)?.catalog.some((t) => t.key === key)) return
  update(ctx, { ...nextSelection(key), section: 'book', small: 'book', ...patch })
}
function prepare(ctx, m, op, id, key) {
  let row = {}
  const { d, k, map } = m
  if (id) {
    if (op === 'cancel') row = m.orders.find((o) => o.id === id)
    else if (op === 'takeAsk' || op === 'takeBid')
      row = (op === 'takeAsk' ? m.asks : m.bids).find((o) => o.id === id)
    else if (op === 'accept') row = m.offers.find((o) => o.id === id)
    else row = (d.deeds || []).find((e) => e.id === id)
    if (!row) {
      ask(ctx.s, ctx.v)
      return ctx.toast('订单已更新，请重新选择')
    }
    if (row.code) row = { ...row, item: shipKey(unpack(ctx.s, row.code)?.hull) }
  }
  const target = row.item || key || k
  const g = map.get(target)
  if (!g) return
  const defaults =
    target === k
      ? m
      : {
          ...m,
          k: target,
          g,
          price: g.dealer || ctx.s.catalog.hulls[g.item]?.price || 1,
          ask: null,
          bid: null,
        }
  // A recalled contract has zero price. The seller chooses a fresh amount.
  if (op === 'relist') row = { ...row, price: defaults.price }
  const next = begin(defaults, op, { ...row, item: target })
  update(ctx, {
    ...next,
    pilot: ctx.s.id,
    invalidFields: {},
    ...(isOffer(op) && op === 'offer' ? { section: 'deeds' } : {}),
  })
}
function sign(ctx, m) {
  const { s, v, confirm, refresh, commit } = ctx
  if (!m.q?.key || m.q.blocked || !m.req || v.sentRef || !m.d.docked || v.invalid) return
  const packet = { op: 'parcel', origin: m.port + 1, ref: m.d.ref + 1, parcel: m.req, target: m.q.key }
  const identity = s.id
  const ok = () => {
    if (s.id !== identity || v.sentRef) return
    v.sentRef = packet.ref
    v.sentAt = performance.now()
    v.pending = s.parcel
    refresh()
    commit(packet)
  }
  confirm(m.title, invoice(s, m), ok, m.q.lost?.length ? '销毁改装件并打包' : m.title)
}
export function action(op, d, ctx) {
  if (op !== 'parcel') return
  const { v, s } = ctx
  if (v.sentRef) return
  const m = desk(s, v)
  if (!m) return
  const show = (patch) => update(ctx, patch, false)
  switch (d.act) {
    case 'index':
      return update(ctx, { ...nextSelection(m.k), allGoods: !v.allGoods })
    case 'guide':
      return show({ saleGuide: !v.saleGuide })
    case 'stockOnly':
      return show({
        saleGuide: false,
        skuQuery: '',
        family: 'all',
        inPort: true,
        quoted: false,
        listed: false,
      })
    case 'family':
      return show({ family: d.id, skuPage: 0 })
    case 'skuPage':
      return show({ skuPage: Number(d.num) })
    case 'toggle':
      return show({ [d.id]: !v[d.id], skuPage: 0 })
    case 'sort':
      return show({
        sortField: d.field,
        skuPage: 0,
        reverse: v.sortField === d.field ? !v.reverse : ['stock', 'bid'].includes(d.field),
      })
    case 'unfilter':
      return show({ skuPage: 0, skuQuery: '', family: 'all', inPort: false, quoted: false, listed: false })
    case 'small':
      return show({ small: d.panel })
    case 'group': {
      const key = m.d.catalog.find((x) => x.kind === d.kind)?.key
      return select(ctx, key, { needle: '', ownedOnly: false, onlySales: false, small: 'list' })
    }
    case 'select':
      return select(ctx, +d.id)
    case 'range':
      return show({ range: d.range })
    case 'section':
      return update(ctx, { section: d.id, small: 'book', ...nextSelection(m.k) })
    case 'owned':
      return show({ ownedOnly: !v.ownedOnly })
    case 'sales':
      return show({ onlySales: !v.onlySales })
    case 'clear':
      return show({ needle: '', onlySales: false, ownedOnly: false })
    case 'stop':
      return update(ctx, { ...nextSelection(m.k), small: 'book' })
    case 'begin':
      return prepare(ctx, m, d.op, +d.id || 0, +d.key || 0)
    case 'days':
      return update(ctx, { due: +d.n })
    case 'commit':
      return sign(ctx, m)
    case 'reload':
      return ask(s, v)
  }
}
export function input(el, ctx, kind) {
  const key = el.dataset.pq
  if (!key || ctx.v.sentRef || kind !== 'input') return
  if (key === 'needle' || key === 'skuQuery') return update(ctx, { [key]: el.value, skuPage: 0 }, false)
  if (!['quantity', 'limitPrice'].includes(key)) return
  const errors = { ...ctx.v.invalidFields }
  const valid =
    /^\d+$/.test(el.value) &&
    Number.isSafeInteger(+el.value) &&
    +el.value >= 1 &&
    +el.value <= +el.dataset.max
  if (valid) delete errors[key]
  else errors[key] = true
  update(
    ctx,
    { [key]: valid ? +el.value : el.value, invalidFields: errors, invalid: Object.keys(errors)[0] || '' },
    valid,
  )
}
const seen = new WeakMap()
export function after({ s, v }) {
  const m = desk(s, v)
  if (!m || !m.ready || (m.req && !m.q) || (v.allGoods && !m.d.index)) {
    if (!v.sentRef && performance.now() - (v.requested || 0) > 380) ask(s, v)
  }
  const root = document.querySelector('#content .pq')
  if (!root) return
  for (const el of root.querySelectorAll('input[data-pq]')) {
    if (el === document.activeElement) continue
    const val = String(v[el.dataset.pq] ?? '')
    if (el.value !== val) el.value = val
  }
  const trade = root.querySelector('.pq-trade-scroll')
  const focus = [v.operation, v.ticket, v.parcelKey, v.flash?.message, v.small].join('/')
  if (trade && seen.get(trade) !== focus) {
    seen.set(trade, focus)
    trade.scrollTop = 0
  }
  const track = root.querySelector('.pq-track'),
    chosen = track?.querySelector('.pq-choice.active')
  if (chosen && seen.get(track) !== chosen && track.clientHeight) {
    seen.set(track, chosen)
    const pane = track.getBoundingClientRect(),
      hit = chosen.getBoundingClientRect()
    if (hit.top < pane.top || hit.bottom > pane.bottom)
      track.scrollTop += hit.top - pane.top - (pane.height - hit.height) / 2
  }
}
export function dismiss(ctx) {
  if (ctx.v.sentRef) return false
  if (ctx.v.allGoods && ctx.v.saleGuide) {
    update(ctx, { saleGuide: false }, false)
    return true
  }
  if (ctx.v.allGoods) {
    update(ctx, { allGoods: false })
    return true
  }
  if (ctx.v.operation) {
    update(ctx, { ...nextSelection(selection(ctx.s, ctx.v)), small: 'book' })
    return true
  }
  return false
}
