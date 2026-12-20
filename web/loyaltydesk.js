// Wallet and market share the same issuer, job and per-unit quotations.
import { icon, escapeHTML as esc, num } from './icons.js'
import { clock, portrait, taskNames } from './ui.js'
import { go, pick, button } from './controls.js'
import { pips, skillState } from './education.js'
import { training } from './partsdata.js'
import { tile } from './fitmedia.js'
import { accounts, issuerJob, redemption, stationPrices } from './loyalty.js'
import { herePort, portName } from './galaxy.js'

const emblems = [
  'M5 35 23 3l-3 16-9 14 10-4-2 6-16 6Zm38 0L25 3l3 16 9 14-10-4 2 6 16 6ZM24 19l4 7-4 15-4-15Z',
  'M6 9h36v6H6zM3 18h13v5H3zm29 0h13v5H32zM9 25h7l5 7V18h6v14l5-7h7L29 40H19Z',
  'M24 3 6 13v22l18 10V38l-12-7V17l12-7ZM28 6l14 8v20l-14 8v-7l8-5V18l-8-5ZM24 15l-8 5v8l8 5 8-5v-8Zm0 6 3 2v2l-3 2-3-2v-2Z',
  'M5 5 21 10v6l-10-3v12l10 9v8L5 28ZM43 5 27 10v6l10-3v12l-10 9v8l16-14ZM24 14l10 8-10 8-10-8Z',
  'M3 36 17 9l6 10-4 7-2-4-8 14Zm12 0L30 8l15 28h-7l-8-15-2 4 6 11h-7l-3-5-3 5ZM6 40h36v3H6Z',
  'M4 13 19 6v7L10 18v12l9 5v7L4 35zm40 0L29 6v7l9 5v12l-9 5v7l15-7ZM21 15h6v6h6v6h-6v6h-6v-6h-6v-6h6Z',
]
export const seal = (corp) =>
  `<svg class="lp-seal" viewBox="0 0 48 48" width="32" height="32" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="${emblems[corp - 1]}"/></svg>`
const cash = (n) => num(n) + ' CR'
const signed = (value, unit = '') => (value > 0 ? '+' : value < 0 ? '−' : '') + num(Math.abs(value)) + unit
const tone = (n) => (n == null || n === 0 ? '' : n < 0 ? 'lp-neg' : 'lp-pos')
const ratio = (n) =>
  n == null
    ? '—'
    : (n > 0 ? '+' : n < 0 ? '−' : '') +
      Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const price = (n) => (n == null ? '—' : num(n))
function budget(row) {
  const { short, funds, units } = row
  const words = []
  if (short) words.push(num(short) + ' LP')
  if (funds) words.push(cash(funds))
  return words.length ? '还差 ' + words.join(' · ') : '余额可兑 ' + num(units) + ' 件'
}
function mission(s, corp, small = false) {
  const { agent, job, current, index, chapter, other } = issuerJob(s, corp)
  const label = current ? '查看进度' : '查看委托'
  const link = agent
    ? go('tasks', label, { tab: current ? 'active' : 'offers', item: current ? 0 : index }, 'lp-visit')
    : ''
  const extra = chapter
    ? go('tasks', '航篇 · ' + esc(chapter.title) + '  +120 LP', { tab: 'story' }, 'lp-chapter')
    : ''
  const progress =
    current && job.event !== 'deliver' && job.required
      ? ' · ' + Math.min(job.count || 0, job.required) + '/' + job.required
      : ''
  const info = job
    ? `<div class="lp-job">${portrait(agent.portrait, agent.name)}<span><b>${esc(agent.name)}<small>${current ? '执行中' : esc(agent.role)}</small></b><span>${esc(taskNames[job.event] || '星港委托')}${progress} · 结算 +160 LP</span></span>${link}</div>`
    : '<p class="lp-message">当前没有这家机构的本港委托。</p>'
  return (
    info + (small ? '' : (other ? '<p class="lp-busy">先结清正在执行的委托，再接新委托。</p>' : '') + extra)
  )
}
function rate(row, resale) {
  const n = resale ? row.spread : row.saved,
    price = resale ? row.bid : row.ask
  const desc = resale ? '收购价' : '卖价'
  if (price == null) return `<span>本港暂无玩家${resale ? '收购单' : '卖单'}</span>`
  const compare = resale ? '单件差额' : n >= 0 ? '兑换少付' : '买入少付'
  return `<span>本港${desc}　<b>${cash(price)}</b></span><span>${compare}　<b class="${resale ? tone(n) : ''}">${resale ? signed(n, ' CR') : cash(Math.abs(n))}</b></span>`
}

export function marketBanner(s, v, box) {
  const prices = stationPrices(s, box)
  const row = redemption(s, v.item, prices)
  if (!row || row.g.corp !== v.corp) return ''
  const org = s.catalog.workshops[row.g.corp - 1]
  return `<div class="lp-snippet" style="--issuer:${org.color}">
 <div class="lp-head">${seal(v.corp)}<div><b>${esc(org.name)} · ${esc(org.brand)}</b><span>${budget(row)}</span></div>
 ${go('wallet', '忠诚点明细', { tab: 'loyalty', lpOrg: v.corp, lpGear: v.item }, 'lp-visit')}</div>
 <div class="lp-snippet-quote">${!s.self.docked ? '停靠后可核对本站报价' : prices ? rate(row, false) : '等待本港报价'}</div>
 ${mission(s, v.corp, true)}
 </div>`
}

function firms(s, v, m) {
  const one = (key, title) => {
    const active = key === v.lpSort
    const arrow = active ? (v.lpRev ? ' ↓' : ' ↑') : ''
    return pick(
      title + arrow,
      { lpSort: key, lpRev: active ? !v.lpRev : key === 'balance' },
      'lp-sort' + (active ? ' selected' : ''),
    )
  }
  const list = m.members
    .map((c) => {
      const name = `<span class="lp-issuer" data-issuer="${c.id}" style="--issuer:${c.color}">${seal(c.id)}<span><b>${esc(c.name)}</b><small>${esc(c.brand)} · ${c.items.length} 款</small></span><strong>${num(c.balance)} <em>LP</em></strong></span>`
      return pick(name, { lpOrg: c.id, lpGear: 0 }, 'lp-member' + (m.org === c.id ? ' selected' : ''))
    })
    .join('')
  return `<aside class="lp-firms"><div class="lp-sorter">${one('name', '机构名称')}${one('balance', '余额')}</div>${pick(icon('flag', 15) + '全部机构<span>' + m.rows.length + ' 款</span>', { lpOrg: 0, lpGear: 0 }, 'lp-every' + (!m.org ? ' selected' : ''))}${list}<p>忠诚点分机构结算。点选机构查看对应的势力装备和代理人。</p></aside>`
}

const cell = (label, options, cls = '', active = false) =>
  pick(label, options, 'lp-control ' + cls + (active ? ' selected' : ''))
function sheet(s, v, m) {
  const change = (val) => cell(val ? '转卖' : '自用', { lpResale: val }, 'lp-mode', m.resale === val)
  const check = (key, text) =>
    cell((v[key] ? icon('check', 13) : '') + text, { [key]: !v[key] }, 'lp-filter', v[key])
  const headings = [
    ['name', '势力装备'],
    ['points', '需 LP'],
    ['cost', '另付 CR'],
    ['short', '还缺 LP'],
    ['quote', m.resale ? '收购价' : '卖价'],
    ['compare', 'CR / LP'],
  ]
  const headers = headings
    .map(([key, label]) => {
      const active = v.lpBy === key
      return cell(
        label + (active ? (v.lpDesc ? ' ↓' : ' ↑') : ''),
        { lpBy: key, lpDesc: active ? !v.lpDesc : key === 'compare' || (key === 'quote' && m.resale) },
        'lp-head-sort',
        active,
      )
    })
    .join('')
  const list = m.visible
    .map((row) => {
      const { id, g, short, trained } = row
      const chosen = m.chosen === row
      const n = m.compare(row)
      return pick(
        `<span data-lp-item="${id}" class="lp-line" style="--issuer:${s.catalog.workshops[g.corp - 1].color}">
   <span class="lp-title">${tile(id)}<span><b>${esc(g.name)}</b><small class="${trained ? '' : 'lp-warn'}">${trained ? '已学' : '要求'} · ${esc(training(s, g))}</small></span></span>
   <span>${num(g.lp)}</span><span>${num(g.cost)}</span>
   <span class="${short ? 'lp-warn' : 'lp-pos'}">${short ? num(short) : '已足'}</span>
   <span>${price(m.quote(row))}</span><span class="${tone(n)}">${ratio(n)}</span>
   </span>`,
        { lpGear: id },
        'lp-row' + (chosen ? ' selected' : ''),
      )
    })
    .join('')
  const status = !s.self.docked ? '停靠后可核对订单' : !m.prices ? '核对中…' : clock(m.prices.time)
  return `<section class="lp-catalog">
  <div class="lp-bar">
   <div class="lp-switch">${change(false)}${change(true)}</div>
   <div class="lp-filters">${check('lpReady', '余额足够')}${check('lpSkilled', '技能满足')}${check('lpQuoted', m.resale ? '有收购单' : '有卖单')}</div>
   <small><span class="lp-swipe">左右滑动查看价格　</span>${m.visible.length} / ${m.all.length}</small>
  </div>
  <div class="lp-port"><span>${s.self.docked ? esc(portName(herePort(s))) : '航行中'}</span><span>${status}</span>${s.self.docked ? button('reload', icon('repeat', 15) + ' 刷新', {}, 'lp-reload') : ''}</div>
  <div class="lp-grid" data-key="offers-${m.org}-${+m.resale}-${v.lpBy || 'id'}-${+!!v.lpDesc}-${+!!v.lpReady}${+!!v.lpSkilled}${+!!v.lpQuoted}" role="region" aria-label="忠诚商店型号，左右滑动查看更多报价" tabindex="0">
    <div class="lp-columns">${headers}</div>
    ${list || '<div class="lp-empty">没有符合条件的型号。' + cell('清除筛选', { lpReady: false, lpSkilled: false, lpQuoted: false }) + '</div>'}
  </div>
  <div class="lp-basis">${m.resale ? '单点差额 =（本港最高收购价 − 兑换费）÷ 所需 LP。无收购单时不估价。' : '单点节省 =（本港最低卖价 − 兑换费）÷ 所需 LP。负值表示直接购买更省星币。'}</div>
 </section>`
}

function prescriptions(s,issuer) {
  if(!s.features?.industryPrints)return ''
  const rows=s.products?.articles.filter(x=>x.dossier?.issuer===issuer)||[]
  if(!rows.length)return ''
  return `<section class="rx-issuer"><b>制剂蓝图 · 机构兑换</b>${rows.map(a=>go('industry',`<img src="/art/formulary/${a.dossier.feed}.webp" alt=""><span>${esc(a.name)}<small>${num(a.dossier.lp)} LP + ${cash(a.dossier.cost)} · ${num(a.dossier.runs)} 次</small></span>`,{tab:'press',filterPlan:'dose',part:a.id,newSheet:true},'lp-visit')).join('')}</section>`
}

function inspection(s, v, m) {
  const row = m.chosen
  if (!row) return '<section class="lp-empty lp-nothing">选择一件装备查看所需技能和代理人。</section>'
  const { g, id, balance, short } = row
  const org = m.selected
  const name = esc(g.name)
  const req = esc(training(s, g))
  const stop = Math.min(100, (100 * balance) / g.lp)
  const order = { tab: 'parts', item: id }
  const bp = s.features?.industryPrints && s.catalog.pressPlans?.[id]
  const queued = g.requires && skillState(s, ...g.requires)[0] === 'queued'
  const study = g.requires
    ? go(
        'skills',
        row.trained ? '查看技能' : queued ? '训练队列' : '规划训练',
        {
          tab: row.trained ? 'ranks' : queued ? 'queue' : 'plans',
          item: g.requires[0],
          ...(!row.trained && !queued
            ? { goals: [{ skill: g.requires[0], rank: g.requires[1] }], planName: g.name }
            : {}),
        },
        'lp-visit',
      )
    : ''
  return `<section class="lp-inspect" style="--issuer:${org.color}" data-lp-item-id="${id}">
    <div class="lp-showcase">
       <div class="lp-brand">${seal(org.id)}${esc(org.name)}</div>
       ${tile(id)}
    </div>
    <h3>${name}</h3>
    <div class="lp-eligibility"><span class="${row.trained ? 'lp-pos' : 'lp-warn'}">${req} · ${row.trained ? '已满足' : queued ? '已排队' : '未满足'}${g.requires ? pips(s, ...g.requires) : ''}</span>${study}</div>
    <div class="lp-budget">
      <span>忠诚点<b>${num(balance)} / ${num(g.lp)} LP</b></span>
      <div class="lp-progress" aria-hidden="true"><i style="width:${stop}%"></i></div>
      <span>兑换费<b>${cash(g.cost)}</b></span>
      <p class="${short || row.funds ? 'lp-warn' : 'lp-pos'}">${budget(row)}</p>
      <div class="lp-deal">${!s.self.docked ? '停靠后查看报价' : m.prices ? rate(row, m.resale) : '核对本港报价中…'}</div>
    </div>
    <div class="lp-links">${go('market', '忠诚商店', { ...order, view: 'lp', issuer: g.corp }, 'lp-primary')}${go('market', m.resale ? '查看收购' : '市场详情', order, 'lp-visit')}${go('market', '属性比较', { ...order, launchComparison: true }, 'lp-visit')}</div>
    ${bp?.source === 'loyalty' ? go('industry', '蓝图副本 × ' + bp.runs + ' 次　' + num(bp.lp) + ' LP + ' + cash(bp.price), { tab:'press', part:id, newSheet:true },'lp-visit lp-print') : ''}
    ${prescriptions(s,org.id)}
    <div class="lp-agency">${mission(s, org.id)}${short ? `<p class="lp-more">仅靠本机构委托，还需结算 ${Math.ceil(short / 160)} 份。</p>` : ''}</div>
    </section>`
}

export function loyaltyDesk(s, v) {
  const m = accounts(s, v)
  return `<div class="lp-box"><div class="lp-board">
  ${firms(s, v, m)}${sheet(s, v, m)}${inspection(s, v, m)}
 </div></div>`
}

// Reveal a newly selected or re-sorted row once. Subsequent market ticks
// must not reset the horizontal scroll position of either pane.
const lastSelection = new WeakMap()
export function focusLoyalty(root) {
  if (!root) return
  const list = root.querySelector('.lp-grid'),
    row = list?.querySelector('.lp-row.selected')
  const company = root.querySelector('.lp-member.selected, .lp-every.selected')
  if (!row || !company) return
  const id = row.querySelector('[data-lp-item]')?.dataset.lpItem
  if (lastSelection.get(list) === id) return
  lastSelection.set(list, id)
  const bounds = list.getBoundingClientRect(),
    r = row.getBoundingClientRect(),
    h = list.querySelector('.lp-columns').offsetHeight
  const inset = r.top - bounds.top
  if (inset < h || inset + r.height > list.clientHeight)
    list.scrollTop += inset - (list.clientHeight + h - r.height) / 2
  const bar = company.parentElement,
    card = company.getBoundingClientRect(),
    box = bar.getBoundingClientRect()
  const left = card.left - box.left,
    top = card.top - box.top
  if (left < 0 || left + card.width > bar.clientWidth)
    bar.scrollLeft += left - (bar.clientWidth - card.width) / 2
  if (top < 0 || top + card.height > bar.clientHeight)
    bar.scrollTop += top - (bar.clientHeight - card.height) / 2
}
