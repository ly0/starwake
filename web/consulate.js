import {
  esc,
  num,
  act,
  stars,
  go,
  learn,
  item,
  names,
  tab,
  jump,
  pair,
  qty,
  number,
  pads,
  quote,
  note,
  form,
  modify,
  empty,
  title,
  cubic,
} from './chartkit.js'
import { exchangeDocks, archiveStar, isolated } from './reach.js'
import { orbitOf, leg, separation, underway } from './astrometry.js'
import { plate, preflight } from './batchcard.js'
import { originOf } from './provenance.js'

export const source = (_s, v) => ({ item: v.certificate || 7316 })
const selection = (s, v) => {
  const kiosk = exchangeDocks.findIndex((d) => d.way === orbitOf(s))
  return v.tender === 1 || (v.tender == null && kiosk === 1) ? 1 : 0
}
const held = (d, i) => d.cargo[i] + (i === 0 ? d.hold : 0)
function passage(s, d, i) {
  const counter = exchangeDocks[i]
  if (!d.available)
    return isolated(orbitOf(s))
      ? jump('soundchart', '核对出口', { chartMode: 'chain' })
      : go('map', '规划星门航线', { tab: 'planner', item: archiveStar }, 'primary')
  if (s.self.docked) return tab('castoff', '离港')
  if (underway(s)) return note('航行中　·　请等待抵达')
  if (d.local !== i) return act('跃迁至' + counter.name + ' · 7 km', 'kiosk', { slot: i }, 'primary')
  if (!d.object) return note('正在定位兑换信标')
  return (
    tab('pilot', '跟随镜头', { id: d.object, kind: 'focusTarget' }, 'small') +
    tab('pilot', '接近交易馆', { id: d.object, kind: 'approach' }, 'small')
  )
}
function focus(s, v, b, d, i, pick) {
  const site = exchangeDocks[i],
    m = pick.stats
  const seal = pick.branch === 'seal',
    a = seal ? item(s, m.imprint) : pick
  const n = number(v, 'lots', 1, 1, 100),
    cost = n * m[site.rate]
  const stock = held(d, i)
  const why =
    d.local !== i
      ? '请前往' + site.name
      : !d.ready
        ? '请在交易馆 5 km 内完成交割'
        : stock < cost
          ? '所需物资不足'
          : ''
  const book = originOf(s.products, a)
  return `<article class="ct-card ct-contract">
 ${title(seal ? '单批制造' : '专业课程', '#' + pick.id)}
 <div class="ct-die-inspect">${plate(a, '', false)}<div><small>${seal ? '制造产物 ' + num(m.lotSize) + ' 件' : '训练倍率 × ' + s.products.courses[m.course].factor}</small>
 <strong>${esc(a.name)}</strong><small>${seal ? '基准制造时间 ' + num(a.batch[0] / 60) + ' 分钟' : '注入一次，最高 V 级'}</small>
 ${pads(learn(a.id, '查看市场', 'text small'), seal ? jump('stead', '计算配方', { yardTab: 'workshop', product: a.id }, 'text small') : jump('course', '检查先修技能', { course: m.course }, 'text small'))}</div></div>
 ${title(seal ? '成品使用要求' : '先修技能')}
 ${preflight(s, b, a)}
 <section class="ct-deal">
 ${pair('货舱接收', esc(pick.name) + ' × ' + num(n) + '　' + cubic(n * pick.volume))}
 ${pair('交付至' + site.name, names(s, site.item) + ' × ' + num(cost), 'ct-gold')}
 ${pair('可用 / 缺口', num(stock) + ' / ' + num(Math.max(0, cost - stock)), stock < cost ? 'ct-bad' : 'ct-good')}
 ${pads(form('份数', qty(v, 'lots', 1, 100)), quote('核对兑换', 'barter', { slot: i, count: n }, pick.id, 'primary', why))}
 ${why ? note(why) : ''}
 </section>${note(book.hint)}</article>`
}
export function render(s, v, b) {
  const d = b.pages?.consulate
  if (!d) return empty('等待云海交易馆回应')
  const i = selection(s, v),
    site = exchangeDocks[i]
  const options = s.products.articles.filter((a) => a.stats?.keys)
  const a = options.find((x) => x.id === v.certificate) || options[0]
  const distance =
    d.local === i
      ? d.km.toFixed(2) + ' km'
      : d.available
        ? separation(leg(archiveStar, orbitOf(s), site.way, s.self.class || 0).au)
        : '异地'
  const choose = exchangeDocks
    .map((k, j) =>
      modify(
        `<strong>${k.name}</strong><span>${names(s, k.item)} · ${num(held(d, j))}</span>`,
        { tender: j },
        'ct-trader' + (j === i ? ' active' : ''),
      ),
    )
    .join('')
  const columns = options
    .map((x) => {
      const m = x.stats,
        count = held(d, i),
        debit = m[site.rate]
      return modify(
        `${plate(x, '', false)}<span>${esc(x.name.replace(/^(蓝图匣|教材) · /, ''))}<small>${m.imprint ? '蓝图匣　·　产量 ' + m.lotSize : '技能书'}</small></span>
  <b class="${count >= debit ? 'ct-good' : ''}">${num(debit)}</b>`,
        { certificate: x.id, fields: {} },
        'ct-contract-line ' + (a.id === x.id ? 'selected' : ''),
      )
    })
    .join('')
  return `<div class="ct-top"><div><strong>云海交换所</strong><small>${esc(stars[archiveStar].name)}　·　零安　/　${site.name}　·　${distance}</small></div>
 ${passage(s, d, i)}${tab('refresh', '刷新', {}, 'small')}</div>
 <main class="ct-tenders"><aside>
 <div class="ct-choose-desk">${choose}</div>
 <div class="ct-barter-header">${learn(site.item, names(s, site.item), 'text small')}<small>货舱 ${num(d.cargo[i])}${!i ? '　货架 ' + num(d.hold) : ''}</small></div>
 <div class="ct-deals" data-key="list">${columns}</div></aside>
 <section data-key="selected-${a.id}" class="ct-scroll-deal">${focus(s, v, b, d, i, a)}
 <div class="ct-card">${title('交割须知', '单种凭证')}
 ${note('两馆分处不同轨道，默认落点距馆 7 km。每次仅用一种凭证，须在太空中靠近至 5 km 内，光隐状态也可交割。站内与异地仓库无法远程扣款。')}
 ${pads(learn(site.item, '收购凭证', 'small'), i ? jump('survey', '寻找遗迹', { signalPane: 'scan' }, 'small') : jump('stead', '部署边卫栖舱', { product: 5034, yardTab: 'deploy' }, 'small'), jump('cargo', '随舰物资', { product: site.item }, 'small'))}</div>
 </section></main>`
}
