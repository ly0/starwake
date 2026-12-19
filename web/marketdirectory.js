import { shipKey, shipItem } from './shipkeys.js'
import { escapeHTML as esc, num, icon } from './icons.js'
import { go, row } from './controls.js'
import { shipImg, timer } from './ui.js'
import { entries, plate } from './batchcard.js'
import { tile } from './fitmedia.js'

export function parcelLabel(s, k) {
  if (shipItem(k) > 0) return s.catalog.hulls[shipItem(k)]?.name
  if (k >= 10 && k < 31) return s.catalog.skills[k - 10]?.name + ' · 技能书'
  if (k >= 40 && k < 46) return s.catalog.emitters[k - 40]?.name + ' · 补给包'
  if (k > 100) return s.catalog.hardware[k - 100]?.name + ' · 原封蓝图'
  return ''
}
export function shipDirectory(s, term) {
  if (!s.features?.shipMarket) return ''
  const result = []
  const include = (k, type, img, tags = '', right = '玩家订单') => {
    const name = parcelLabel(s, k)
    if (term && ![name, type, tags].join(' ').toLowerCase().includes(term.toLowerCase())) return
    result.push(
      go(
        'market',
        row(img, esc(name), type, `<em class="quote-num">${right}</em>`),
        { tab: 'parcel', parcelKey: k },
        'shelf-item school-item lot-item',
      ),
    )
  }
  s.catalog.hulls.forEach((h, i) => {
    if (i)
      include(shipKey(i), '舰船 · ' + h.family, shipImg(i), '船体 飞船 买船 卖船 ' + h.code + ' ' + h.role)
  })
  if (term) {
    s.catalog.skills.forEach((g, i) => include(10 + i, '技能书 · ' + g.group, icon('infoBook', 20), g.group))
    s.catalog.emitters.forEach((e, i) => {
      if (e.pack && e.magazine) include(40 + i, '补给 · ' + e.magazine + ' 单位', tile(21 + i))
    })
    s.catalog.pressPlans?.forEach((r, i) => {
      if (r?.source === 'original') include(100 + i, '蓝图原件', tile(i), '制造 原封 BPO')
    })
  }
  if (term) {
    const needle = term.trim().toLowerCase(),
      more = entries(s).filter((e) => e.tags.includes(needle))
    for (const { a, cat } of more.slice(0, 36)) {
      result.push(
        go(
          'market',
          row(
            plate(a),
            esc(a.name),
            esc(cat),
            `<em class="quote-num">${a.field ? '玩家供应' : num(a.price)}</em>`,
          ),
          { tab: 'supply', product: a.id },
          'shelf-item school-item lot-item',
        ),
      )
    }
    if (more.length > 36)
      result.push(
        go(
          'market',
          '查看全部 ' + more.length + ' 种相关物资',
          { tab: 'parcel', allGoods: true, skuQuery: term },
          'small',
        ),
      )
  }
  return result.join('')
}
export function otherOrders(s, goTo) {
  if (!s.features?.shipMarket) return ''
  return (s.exchange.otherOrders || [])
    .map((o) => {
      const lot = o.item >= 2000,
        id = o.item - (lot ? 2000 : 1000)
      const name =
        o.item >= 5000
          ? s.products?.articles[o.item - 5000]?.name || '星港物资'
          : lot
            ? parcelLabel(s, id)
            : s.catalog.hardware[id].name
      const page =
        o.item >= 5000
          ? { tab: 'supply', product: o.item, stall: 'own' }
          : lot
            ? { tab: 'parcel', section: 'open', parcelKey: id }
            : { tab: 'parts', item: id, section: 'history' }
      return `<tr><td>${o.side === 'sell' ? '<span class="gold">卖出</span>' : '<span class="cyan">买入</span>'}</td><td>${esc(name)}</td>
 <td>${goTo(s, o.sector)}</td><td>${num(o.price)} CR</td><td>${num(o.units)}</td><td>${timer(o.expires, '到期')}</td>
 <td>${go('market', '管理', page, 'small')}</td></tr>`
    })
    .join('')
}
export function mixedAssets(s, l) {
  let total = 0
  const items = []
  if (s.features?.shipMarket) {
    for (const g of l.parcels || []) {
      total += g.volume * g.vault
      items.push(
        go(
          'cargo',
          esc(g.name) + ' × ' + num(g.vault),
          { tab: 'parcel', section: 'assets', parcelKey: g.key },
          'small',
        ),
      )
    }
    l.parts?.forEach((n, i) => {
      if (!n) return
      const g = s.catalog.hardware[i]
      total += g.volume * n
      items.push(
        go('cargo', esc(g.name) + ' × ' + num(n), { tab: 'parts', item: i, section: 'assets' }, 'small'),
      )
    })
  }
  return { total, html: items.join('') }
}
