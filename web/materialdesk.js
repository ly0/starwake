// The client selects an offered route. Both its warehouse draws and
// per-line freight charges come from the server's inventory snapshot.
import {
  esc,
  num,
  credit,
  cubic,
  item,
  loadOf,
  rowItems,
  note,
  meter,
  pct,
  pads,
  pair,
  title,
  modify,
  quote,
  jump,
  learn,
  tab,
} from './chartkit.js'

const localStore = (b) => (b.port >= 0 ? '本站仓库' : '随舰货舱')
const label = (b, k) =>
  ({
    local: localStore(b),
    private: '仅个人仓',
    blend: '个人仓 + ' + localStore(b),
    station: '仅主站驳运',
    barge: '委托主站驳运',
  })[k] || ''
const output = (b, k) => (k === 'private' ? '设施个人仓' : k === 'hull' ? '整舰泊位' : localStore(b))
const active = (on) => 'small' + (on ? ' selected' : '')
const token = (b, d) => [d.id, b.sector, b.port, b.docked ? 1 : 0].join('/')
const counts = (r) => rowItems(r?.missing).length
export function materialSelection(v, b, d, m) {
  const desk = m?.desk
  if (!desk) return {}
  const local = v.pickScope === token(b, d)
  const options = desk.picks
  const pick =
    (local && options.find((p) => p.key === v.pickSource)) || options.find((p) => p.key === desk.default)
  const dispatch =
    m.reactor?.remote || (local && desk.canKeep && v.pickDelivery === 'private') ? 'private' : 'local'
  return { pick, dispatch, params: { feed: pick.key, dispatch } }
}
function allocations(b, route, id) {
  const parts = []
  for (const [k, name] of [
    ['private', '个人仓'],
    ['truss', '货架'],
    ['hold', '货舱'],
    ['port', b.port >= 0 ? '本站' : '主站'],
  ]) {
    if (route[k]?.[id]) parts.push(name + ' ' + num(route[k][id]))
  }
  return parts.join(' ＋ ')
}
function ingredient(s, b, d, m, route, id, need) {
  const a = item(s, id),
    missing = loadOf(route.missing, id),
    base = m.unadjusted?.[id] || need
  const part = allocations(b, route, id)
  const local = route.key !== 'private' && b.port >= 0
  const buy = missing && local && !a.field
  const recipe = a.branch === 'keelPieces' || !!a.fabrication
  const next = recipe
    ? jump('stead', '制造', { product: id, focusPost: d.id, yardTab: 'workshop' }, 'small text')
    : a.role === 'worn' || (a.branch === 'partsShop' && a.role === 'recovered')
      ? jump('market', '拆检', { product: id, stall: 'tooling' }, 'small text')
      : ''
  const after = base === need ? num(need) : ' <del>' + num(base) + '</del> ' + num(need)
  return `<li data-key="draw-${id}" data-material="${id}" class="${missing ? 'mk-short' : ''}">
  <div class="mk-heading"><strong>${esc(a.name)}</strong><b>${after}</b></div>
  <div class="mk-caption"><span>${part || '尚未备料'}${missing ? '　<em>缺 ' + num(missing) + '</em>' : ''}</span>
  <span>可用 ${num(loadOf(route.available, id))}</span></div>
  <div class="mk-bottom"><span>${cubic(need * a.volume)}${base > need ? '　节省 ' + num(base - need) + ' 件' : ''}</span>
   ${pads(next, buy ? quote('补齐', 'dealer', { count: Math.min(missing, 10000), price: a.price }, id, 'small') : '', learn(id, '市场', 'small text'))}
  </div>
 </li>`
}
export function materialPanel(s, v, b, d, m, choice) {
  const { pick, dispatch } = choice
  const all = rowItems(m.inputs)
  const total = all.length
  if (!pick)
    return `<section class="ct-card">${title('原料清单', '仅查看')}${note('请到设施内、附近 5 km 或本地空间站选择取料仓。')}
  ${all.map(([id, n]) => pair(esc(item(s, id).name), num(n))).join('')}</section>`
  const missing = counts(pick),
    selected = token(b, d)
  const only = missing > 0 && v.pickShort === true
  const routes = m.desk.picks.map((p) =>
    modify(
      label(b, p.key),
      { pickScope: selected, pickSource: p.key, pickDelivery: dispatch },
      active(p.key === pick.key),
    ),
  )
  const setDelivery = (key) =>
    modify(
      key === 'local' ? '现场领取' : output(b, key),
      { pickScope: selected, pickSource: pick.key, pickDelivery: key },
      active(dispatch === key),
    )
  const usesVault = ['private', 'blend', 'barge'].includes(pick.key)
  const hint =
    pick.key === 'private'
      ? '只从你在本设施的个人仓取料。原料备齐后即可签单。'
      : pick.key === 'barge'
        ? '先取设施个人仓，缺额由本星系主站的个人库存驳运。'
        : pick.key === 'station'
          ? '全部从本星系主站个人仓驳运。'
          : (usesVault ? '先取设施个人仓，再从' : '从') +
            (b.port >= 0 ? '本站个人仓调拨。' : '随舰货舱及可用货架取料。')
  return `<section class="ct-card mk-desk" data-route="${pick.key}" data-target="${dispatch}">
 ${title('取料仓', total - missing + ' / ' + total + ' 种备齐')}
 ${meter(pct(total - missing, total), missing ? '' : 'good')}
 ${pads(...routes)}
 ${note(hint)}
 <div class="mk-dispatch"><span>成品交付</span>${m.reactor?.remote ? '<b>设施个人仓</b>' : m.hull ? '<b>整舰泊位</b>' : m.desk.canKeep ? pads(setDelivery('local'), setDelivery('private')) : '<b>' + localStore(b) + '</b>'}</div>
 ${m.reactor?.remote ? note('远程签单和交付均使用当地设施个人仓，不能调拨本站库存。') : dispatch === 'private' ? note('领货时核验个人仓权限和容量，可改为现场领取。') : m.hull ? '' : note('在设施内或附近领取时送入货舱，在空间站领取时收取驳运费。')}
 <div class="mk-total">
 ${pair('开工费', credit(m.fee))}${pair(missing ? '现有原料运费' : '取料运费', credit(pick.freight))}
 ${pair(missing ? '未备齐' : '开工合计', missing ? '缺 ' + num(missing) + ' 种' : credit(m.fee + pick.freight))}
 </div>
 <div class="mk-dispatch"><b>原料清单</b>
 ${missing ? modify(only ? '显示全部' : '只看缺料', { pickShort: !only }, active(only)) : ''}</div>
 <ul>${all
   .filter(([id]) => !only || pick.missing[id])
   .map(([id, qty]) => ingredient(s, b, d, m, pick, id, qty))
   .join('')}</ul>
 ${all.some(([id]) => item(s, id)?.branch === 'recipe') ? note('暂存一份配方，交付时随成品返还。') + (m.inputs[7136] ? pads(tab('postTab', '压缩', { k: 'mill', product: 7135 }, 'small'), tab('postTab', '气体分馏', { k: 'mill', product: 7074 }, 'small')) : '') : ''}
 </section>`
}
export function factorySheet(b, q) {
  const f = q.factory
  if (!f) return ''
  return `<div class="mk-bill ct-facts">
 ${f.feed ? pair('取料仓', label(b, f.feed)) : ''}
 ${pair('成品交付', f.feed && f.delivery === 'local' ? '现场领取' : output(b, f.delivery))}
 ${f.feed ? pair('开工费', credit(f.install)) : ''}
 ${pair(f.feed ? '取料运费' : '交付运费', credit(f.freight))}
 </div>`
}
export function receiving(b, d, j, guard, work, remote = false) {
  if (remote)
    return work(
      '远程交付个人仓',
      'yardDeliver',
      d,
      { node: j.id, dispatch: 'private' },
      j.product,
      'small',
      guard,
    )
  const args = { node: j.id }
  const ready = work(j.private ? '交付个人仓' : '交付', 'yardDeliver', d, args, j.product, 'small', guard)
  return j.private
    ? pads(
        ready,
        work('改为现场领取', 'yardDeliver', d, { ...args, dispatch: 'local' }, j.product, 'small', guard),
      )
    : ready
}
