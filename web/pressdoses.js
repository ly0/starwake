import { credit, esc, form, field, go, grade, icon, num, option, portName, pair } from './chartkit.js'
import { timer } from './ui.js'

// The film is a serialized item. A station contract transfers the whole
// remainder. Only material identities are interchangeable on the market.
const level = ['基础', '标准', '改良', '强效']
export const foilArt = (d, cls = '') =>
  `<img class="rx-film ${cls}" src="/art/formulary/${d.feed}.webp" alt="" loading="lazy" draggable="false">`
const line = (a, b, t = '') => `<div class="pb-value"><span>${a}</span><b class="${t}">${b}</b></div>`
const pick = (task, label, arg = '', cls = '') =>
  `<button type="button" class="pb-btn ${cls}" data-do="press" data-task="${task}" data-arg="${arg}">${label}</button>`
const link = (product, label, more = {}) =>
  go('market', label, { tab: 'supply', product, ...more }, 'pb-link')
const show = (id, label, extra = {}) =>
  go('industry', label, { tab: 'press', part: id, filterPlan: 'dose', ...extra }, 'small')
const place = (b) => (b.forge ? '工单 #' + b.forge : b.port === -1 ? '随舰货舱' : esc(portName(b.port)))
const serial = (n) => '#' + String(n).padStart(5, '0')
const group = (s, d) => esc(s.catalog.workshops[d.issuer - 1]?.name)
const posted = (m) => m.offers.filter((x) => x.item === m.item)
const version = (d) => level[d.grade] + ' · ' + num(d.runs) + ' 次'
const ledger = (d) => `<span class="rx-corner">RX <b>${d.feed}</b>　${grade[d.grade + 1]}</span>`

export function doseGallery(m) {
  const { dose: d, sheet: b, item } = m
  const variants = m.m.formulary.filter((x) => x.feed - x.grade === d.feed - d.grade)
  const remaining = b?.runs ?? d.runs
  const material = link(
    d.feed,
    `<img src="/art/mill/${d.feed}.webp" alt=""><span>浓缩液<b>${esc(d.stock)}</b></span>`,
  )
  const out = link(item, `<img src="/art/mill/${d.art}.webp" alt=""><span>成品<b>${esc(d.name)}</b></span>`)
  return `<div class="pb-centre rx-gallery">
 <div class="rx-lightbox" data-foil="${d.feed}">
   ${ledger(d)}
   <span class="rx-type">${b ? serial(b.id) : '样本'}　/　${level[d.grade]}</span>
   ${foilArt(d, 'rx-master')}
   <div class="rx-tally"><span>${b ? '剩余次数' : '初始次数'} <strong>${num(remaining)}</strong> / ${num(d.runs)}</span><i style="--charge:${(100 * remaining) / d.runs}%"></i></div>
 </div>
 <div class="rx-list">${variants.map((x) => pick('doctors', foilArt(x) + `<span>${level[x.grade]}<b>${num(x.runs)} 次</b></span>`, x.item, x.item === item ? 'is-on' : '')).join('')}</div>
 <div class="rx-feed">${material}${icon('right', 16)}${out}</div>
 <div class="rx-links">
 ${link(item, '材料与生产技能', { stall: 'tooling', fields: { shopRuns: 1, match: String(item) } })}
 ${go('industry', '前往设施生产', { tab: 'estates', yardTab: 'workshop', product: item, ...(b && !b.offer && !b.forge && !m.remote ? { fields: { ['dose' + item]: b.id } } : {}) }, 'pb-btn')}
 </div></div>`
}

export function doseRecord(s, m, v) {
  const { dose: d, sheet: b, mode, possible } = m
  const offers = posted(m)
  const balance = d.issuer ? m.m.loyalty[d.issuer - 1] : 0
  const owned = b && !m.sale
  const ready = owned && !b.forge && !b.offer && b.port === m.port
  const active = (a, t, cls = '') => pick('activity', t, a, (a === mode ? 'is-on ' : '') + cls)
  let body = `<div class="rx-identity"><small>制剂蓝图　/　${b ? serial(b.id) : '发行资料'}</small><strong>${esc(d.name)}</strong><span>${b ? place(b) + ' · 余 ' + num(b.runs) + ' 次' : version(d)}</span></div>`
  if (m.sale || b?.offer) {
    if (m.sale) body += line('发布人', m.sale.own ? '本人' : esc(m.sale.seller))
    body +=
      line('合同总价', credit(b.ask), 'pb-gold') +
      line('有效期', timer(b.until, '已到期')) +
      line('每次均价', credit(Math.ceil(b.ask / b.runs)))
  } else if (v.contract) {
    body += '<p class="pb-hint">这份合同已撤回、成交或到期。</p>'
  } else if (b?.forge) {
    body += '<p class="pb-hint">生产中。交付后扣除实际批次，剩余副本归还。设施损毁会损失这份蓝图。</p>'
  } else if (m.remote) {
    body += go('map', '规划去库存港的航线', { item: b.port, berth: true }, 'pb-link')
  } else if (ready) {
    body += `<div class="pb-tools">${active('pack', '随舰携带')}${active('list', '出售合同')}${active('retire', '销毁', 'danger')}</div>`
    if (mode === 'list')
      body += `<label class="pb-price">合同总价 <input type="number" min="1" max="1000000" data-pb="ask" aria-label="合同总价" inputmode="numeric" value="${esc(v.ask || '')}"> CR</label><p class="pb-hint">7 天内整份转让。撤回后才能投产。</p>`
    if (mode === 'retire') body += '<p class="pb-hint">确认销毁后无法取回。</p>'
  } else if (owned && b.port === -1) {
    body += '<p class="pb-hint">随舰占用 1 m³。可以带到制造设施装入工单，或停靠后转入港内档案。</p>'
  }
  if (!b || owned) {
    if (d.issuer) {
      body +=
        line('发行机构', group(s, d)) +
        line('机构余额', num(balance) + ' LP', balance >= d.lp ? 'pb-plus' : 'pb-gold')
      body += `<div class="pb-tools">${go('wallet', '忠诚点明细', { tab: 'loyalty', lpOrg: d.issuer }, 'pb-link')}${b ? pick('another', '再兑换一份') : ''}</div>`
    } else {
      body +=
        line('勘探线索', esc(d.mist)) +
        `<p class="pb-hint">去盛产这种气云的星域，搜索低安与零安的蒸馏厂或零安的镜港密档。击退守卫后解码，接近至 2.5 km 内回收。</p>
   ${go('scan', '打开探针扫描', { tab: 'signal', signalPane: 'scan' }, 'pb-link')}`
    }
  }
  const related = `<div class="pb-tools">${pick('custody', '持有 ' + possible.length)}${pick('contracts', '本港合同 ' + offers.length)}</div>`
  return `<div class="pb-detail rx-book">${body}${related}
 <p class="pb-hint">一批用一次。每张工单只用一份副本，不可复制或研究。反应配方另行保管。</p></div>`
}
export function doseFooter(m) {
  const sale = posted(m).find((x) => !x.own)
  return `<div class="pb-pay">${sale ? `<button type="button" class="pb-btn pb-confirm" data-do="press" data-task="entry" data-arg="${m.item}" data-id="0" data-bid="${sale.offer}">查看合同 · ${credit(sale.ask)}</button>` : m.sheet ? '' : line('本港在售', '暂无副本')}${link(m.item, '查看成品行情')}</div>`
}

export function dossierSource(s, a) {
  const d = a.dossier
  if (!d) return ''
  const src = d.issuer
    ? group(s, d) + ' · ' + num(d.lp) + ' LP + ' + credit(d.cost)
    : '蒸馏厂与镜港密档 · 解码回收'
  return `<div class="rx-note">${foilArt(d)}<span><b>${level[d.grade]}制剂蓝图 · ${num(d.runs)} 次</b><small>${src}</small></span>${show(a.id, '蓝图档案')}</div>`
}

export function chosenDossier(v, a) {
  const id = a?.dossier ? Number(field(v, 'dose' + a.id, 0)) : 0
  return Number.isSafeInteger(id) && id > 0 ? { blueprint: id } : {}
}

export function dossierPicker(s, v, a, m) {
  const info = m?.dossier
  if (!info) return ''
  const key = 'dose' + a.id
  const copies = info.copies || []
  const options = [[0, '自动选择 · 优先使用余次较少的副本']]
  const selected = chosenDossier(v, a).blueprint
  if (selected && !copies.some((b) => b.id === selected))
    options.push([selected, serial(selected) + ' · 已转移或用尽'])
  for (const b of copies) {
    options.push([b.id, serial(b.id) + '　余 ' + num(b.runs) + ' 次 · ' + (b.why || place(b))])
  }
  const debit = info.ticket
  return `<div class="rx-pick">${dossierSource(s, a)}
 ${form('生产副本', option(v, key, options, 0, '生产副本'))}
 ${debit ? debitBill(debit) : `<small>${esc(info.why)}</small>`}</div>`
}
export function debitBill(d) {
  if (!d) return ''
  return `<div class="rx-debit" data-print="${d.id}">${pair('蓝图 ' + serial(d.id), d.return ? '交付扣次' : '开工锁定')}
 ${pair('剩余次数', num(d.before) + ' − ' + num(d.spent) + ' = ' + num(d.after), d.after ? 'ct-good' : 'ct-gold')}</div>`
}
