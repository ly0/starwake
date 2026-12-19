import { num, escapeHTML as esc } from './icons.js'
import { available, price } from './ui.js'
import { funding, go, button, section, amount, pick } from './controls.js'
import { portName, herePort } from './galaxy.js'
import { hops } from './parceldata.js'

export function sellingVault(s, v) {
  return s.features?.shipMarket && v.orderSource === 'vault'
}
export function stockTabs(s, v) {
  if (!s.features?.shipMarket || v.side !== 'sell') return ''
  const cargo = available(s, v.item)
  const vault = s.exchange.vault[v.item] || 0
  return `<div class="origin-stock">卖出来源
 ${pick('随舰货舱　' + num(cargo), { orderSource: 'cargo' }, !sellingVault(s, v) ? 'small primary' : 'small')}
 ${pick('本港仓库　' + num(vault), { orderSource: 'vault' }, sellingVault(s, v) ? 'small primary' : 'small')}</div>`
}
export function regionalBook(s, v) {
  const e = s.exchange
  if (!s.features?.shipMarket || !e?.regional?.length || e.item !== v.item || e.sector !== herePort(s))
    return ''
  const rows = e.regional
    .map((o) => {
      const selling = o.side === 'sell',
        n = hops(e.sector, o.sector)
      const purchase = selling
        ? amount('goodsTake' + o.id, 1, o.units, '买入数量　' + portName(o.sector)) +
          button('buyRemote', '买入', { offer: o.id }, 'primary small', funding(s, o.price))
        : '<small>运抵后可卖出</small>'
      return `<div class="port-offer" data-key="port-${o.id}">
 <div><b>${selling ? '卖出' : '收购'}　${price(o.price)}</b><small>× ${num(o.units)}　·　${esc(o.name)}</small></div>
 <div><b>${esc(portName(o.sector))}</b><small>${n ? n + ' 跳' : '同星系'}　·　到站交割</small></div>
 <div>${purchase}${go('map', '航线', { item: o.sector, berth: true }, 'text small')}</div>
 </div>`
    })
    .join('')
  return `<div class="port-offers">${section('同星域其他空间站', '各站最优价　·　原站提货')}${rows}</div>`
}
export function remoteOrder(ctx, d, value) {
  const { s, v, toast, confirm, commit } = ctx
  const e = s.exchange
  const row = e?.regional?.find((o) => o.id === +d.offer && o.side === 'sell')
  if (!row || e.item !== v.item || e.sector !== herePort(s) || !s.self.docked)
    return toast('请刷新交割站和报价')
  const n = value('goodsTake' + row.id)
  if (!n) return
  if (row.units < n || n * row.price > s.self.credits) return toast('余量或余额不足')
  const packet = {
    op: 'order',
    mode: 'takeAsk',
    item: v.item,
    slot: row.sector + 1,
    origin: e.sector + 1,
    ref: e.dealRef + 1,
    trade: row.id,
    price: row.price,
    value: n,
  }
  const id = s.id
  confirm(
    '确认异地买入',
    s.catalog.goods[v.item].name +
      ' × ' +
      num(n) +
      '，共 ' +
      price(n * row.price) +
      '。货物将存入' +
      portName(row.sector) +
      '的仓库，需自行前往提货。',
    () => {
      if (s.id === id) commit(packet)
    },
    '买入并存入异地仓库',
  )
}
