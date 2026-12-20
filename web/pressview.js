import { icon, num, escapeHTML as esc } from './icons.js'
import { go } from './controls.js'
import { roman, good, clock, day, seconds, timer } from './ui.js'
import { cast, tile } from './fitmedia.js'
import { localUnits, labelOf, currentFrame } from './fitdata.js'
import { trial } from './partsdata.js'
import { fmt } from './fitphysics.js'
import { portName } from './galaxy.js'
import {doseGallery,doseRecord,doseFooter,foilArt} from './pressdoses.js'
import { issue, modes, maxRuns, ingredients, decide, cardFor, gearFor, itemPlan } from './pressdata.js'

const cash = (n) => num(n) + ' CR'
const value = (k, v, c = '') => `<div class="pb-value"><span>${k}</span><b class="${c}">${v}</b></div>`
const bt = (id, title, arg = '', css = '', tip = '', disabled = false) =>
  `<button type="button" data-do="press" data-task="${id}" data-arg="${esc(arg)}" class="pb-btn ${css}" ${tip ? 'title="' + esc(tip) + '" aria-label="' + esc(tip) + '"' : ''} ${disabled ? 'disabled' : ''}>${title}</button>`
const label = (b) => (b.runs ? '副本 × ' + b.runs : '原件 ∞')
const record = (b) => (b.forge ? '工单 #'+b.forge : b.port === -1 ? '随舰货舱' : esc(portName(b.port)))
const flag = (k, t, tone = '') => `<span class="pb-flag ${tone}">${k}<b>${t}</b></span>`
const names = { all: '全部', original: '原件', adaptation: '改良', invention: '发明', loyalty: '势力', dose: '制剂' }
const active = (now, j) => Math.max(0, Math.min(1, (now - j.start) / (j.end - j.start)))
const pct = (n) => Math.round(n * 100) + '%'
const jobLabel = (j) =>
  ({ me: '材料研究', te: '时间研究', make: '制造', copy: '复制', invent: '发明', adapt: '改良' })[j.mode]
const route = (port) => go('map', '规划航线', { item: port, berth: true }, 'pb-link')
const sheetNo = (b) => '№ ' + String(b.id).padStart(5, '0')
const btype = (plan) => (plan.source === 'original' ? '蓝图原件' : issue[plan.source] + '副本')
const toMarket = (item, title = '区域行情') => go('market', title, { tab: 'parts', item }, 'pb-link')
const catalogButton = (key, txt, mark) => bt('shelf', txt, key, mark ? 'is-on' : '')
export function shelfMode(v) {
  return v.listKind || (v.page === 'cargo' ? 'own' : 'catalog')
}

// A progress tick must not rebuild the entire catalogue. Invalidate for
// every fresh server report or filter, and at contract expiry.
const shelves = new WeakMap()
function archive(s, v, m) {
  const now = s.now()
  const key = [v.page, shelfMode(v), v.filterPlan, v.needle, m.item, m.sheet?.id, m.sale?.offer].join('\0')
  const saved = shelves.get(m.m)
  if (saved?.key === key && saved.expires > now) return saved.html
  const html = drawArchive(s, v, m)
  let expires = Infinity
  for (const b of m.owned) if (b.offer && b.until > now) expires = Math.min(expires, b.until)
  shelves.set(m.m, { key, html, expires })
  return html
}
function drawArchive(s, v, m) {
  const kind = shelfMode(v),
    filter = v.filterPlan || 'all'
  const rows = []
  const term = (v.needle || '').trim().toLowerCase()
  const { hardware, pressPlans } = s.catalog
  const h = v.page === 'cargo'
  const countOwned = new Map()
  for (const x of m.owned) countOwned.set(x.item, (countOwned.get(x.item) || 0) + 1)
  function append(id, b, i) {
    const d=cardFor(s,id)
    const g = gearFor(s,id), r = itemPlan(s,id)
    if (!r || (filter === 'dose' ? !d : filter !== 'all' && filter !== r.source)) return
    const log = kind === 'log'
    const isSale = kind === 'offers'
    const isOwn = kind === 'own'
    if (
      term &&
      ![
        g.name,
        g.category,
        d?.stock, d?.mist, d?.feed,
        issue[r.source],
        id,
        isSale ? b.seller : '',
        b?.id || '',
        log ? modes[b.mode] : '',
        isOwn ? record(b) : '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(term)
    )
      return
    const chosen = isSale ? m.sale?.offer === b.offer : isOwn ? m.sheet?.id === b.id : !log && id === m.item
    const running = isOwn && (b.forge || m.jobs.find((j) => j.plate === b.id))
    const price = log
      ? b.amount
        ? cash(b.amount)
        : ''
      : isSale
        ? cash(b.ask)
        : isOwn
          ? b.offer
            ? s.now() >= b.until
              ? '已到期'
              : '出售中'
            : running
              ? '作业中'
              : b.port === m.port
                ? '本站'
                : ''
          : countOwned.has(id)
            ? '持有 ' + countOwned.get(id)
            : ''
    const top = log ? modes[b.mode] + ' · ' + g.name : g.name
    const bottom = log
      ? day(b.at) + ' ' + clock(b.at) + ' · ' + record(b)
      : isSale
        ? (b.own ? '我的合同' : esc(b.seller)) + ' · ' + label(b)
        : isOwn
          ? label(b) + ' · ' + record(b)
          : d ? (d.issuer?'机构兑换':'解码回收')+' · '+num(d.runs)+' 次' : btype(r) + ' · ' + (r.price ? cash(r.price) : '源自 ' + hardware[r.base].name)
    const small = [
      d ? 'RX '+d.feed : isOwn || isSale ? 'ME ' + b.me + '%  TE ' + b.te + '%' : '',
      log ? '№ ' + b.plate : '',
    ].join('')
    const glyph = isSale || isOwn ? (b.runs ? 'copy' : 'original') : r.source
    rows.push(`<button class="pb-row ${chosen ? 'chosen' : ''}" type="button" data-key="${kind}-${i}" data-do="press" data-task="entry" data-arg="${id}" data-id="${isOwn ? b.id : 0}" data-bid="${isSale ? b.offer : 0}" aria-pressed="${!!chosen}" title="${esc(top)} · ${bottom} ${small}">
      <span class="pb-stamp ${glyph}">${d?foilArt(d):tile(id)}</span><span><b>${esc(top)}</b><small>${bottom}</small></span>
      <span class="pb-aux">${price}<small>${small}</small></span>
    </button>`)
  }
  if (kind === 'catalog') {
    for (let i = 0; i < pressPlans.length; i++) {
      const id = (i + 77) % pressPlans.length
      append(id, null, id)
    }
    for (const d of m.m.formulary || []) append(d.item,null,d.item)
  } else if (kind === 'own') {
    for (const b of [...m.owned].reverse()) append(b.item, b, b.id)
  } else if (kind === 'offers') {
    for (const b of m.offers) append(b.item, b, b.offer)
  } else for (const [i, b] of [...m.log].reverse().entries()) append(b.item, b, i)
  const none =
    term || filter !== 'all'
      ? '没有符合条件的蓝图'
      : kind === 'offers'
        ? '暂无本港合同，可在「持有」中选一份蓝图发布。'
        : kind === 'own'
          ? '还没有蓝图。先从目录选择一份原件。'
          : '购买、研究、制造与转让记录会显示在这里。'
  const tabs = {
    catalog: '目录',
    own: '持有 ' + m.owned.length,
    offers: '合同 ' + m.offers.length,
    log: '记录',
  }
  return `<aside class="pb-archive"><div class="pb-tabs">${(h ? ['own', 'catalog', 'offers', 'log'] : Object.keys(tabs)).map((k) => catalogButton(k, tabs[k], kind === k)).join('')}</div>
   <label class="pb-search">${icon('search', 16)}<input type="search" data-pb="needle" placeholder="搜索型号、类别或编号" aria-label="搜索装备与制剂蓝图" maxlength="60" autocomplete="off" value="${esc(v.needle || '')}">${bt('clear', icon('close', 13), '', 'ghost', '清除搜索')}</label>
   <div class="pb-filter">${Object.entries(names)
     .map(([key, t]) => bt('filter', t, key, filter === key ? 'is-on' : ''))
     .join('')}</div>
   <div class="pb-index"><span>${{ catalog: '蓝图和来源', own: '蓝图和位置', offers: '本港合同', log: '最近操作' }[kind]}</span><span>${rows.length} 条</span></div>
   <div class="pb-list" data-key="${kind}">${rows.join('') || `<div class="pb-no">${none}${bt('catalog', '查看全部蓝图')}</div>`}</div>
   <div class="pb-archive-foot">${icon('cargo', 14)}档案位 ${m.owned.length} / 256<span>${m.owned.filter((b) => b.port === -1).length} 份随舰</span></div>
  </aside>`
}

function bay(s, v, m) {
  const { item, job, sheet, plan, gear, mode } = m
  const { model, whole, open } = cast(item)
  const art = v.unfold ? open : whole
  const status = v.preview
    ? '结构检视'
    : m.receipt
      ? outcome(m.receipt)
      : job
        ? job.end <= s.now()
          ? '等待交付'
          : jobLabel(job) + '中'
        : mode === 'acquire'
          ? '合同检视'
          : v.unfold
            ? '拆解检视'
            : '成品预览'
  const note = m.receipt
    ? '工单 ' + sheetNo(m.receipt) + '　' + esc(portName(m.receipt.port))
    : sheet
      ? (m.remote ? '异地 · ' : '') + sheetNo(sheet) + '　' + label(sheet)
      : btype(plan)
  const selected = job ? job.id : 0
  return `<div class="pb-stage">
   <div class="pb-background"></div>
   <div class="pb-bed" data-key="press-${item}-${selected}" data-persist data-press="1" data-solo="${v.solo ? 1 : 0}" data-reset="${v.resetBed || 0}" data-inspect="${v.preview ? 1 : 0}" data-role="${esc(v.heldPart || '')}" data-model="-1" data-equipment="${model}" data-explode="${v.unfold ? 1 : 0}" data-whole="${whole}" data-open="${open}" data-built-from="${job?.start || 0}" data-built-to="${job?.end || 0}">
     <img src="${art}" alt="${esc(gear.name)}" draggable="false">
   </div>
   ${bt('restore', '重试 3D 预览', '', 'glass pb-restore', '装配台加载失败，当前显示离线渲染图。重试加载模型')}
   <div class="pb-caption"><span>${note}</span><h3>${esc(gear.name)}</h3></div>
   <div class="pb-status ${job ? 'lit' : ''}"><i></i>${status}</div>
   <div class="pb-camera">
     ${job && !v.preview ? `<strong>${pct(active(s.now(), job))}　${timer(job.end, '已结束')}</strong>` : bt('unfold', icon('tune', 14) + (v.unfold ? ' 合起' : ' 拆解'), '', 'glass')}
     ${v.preview ? bt('reset', icon('repeat', 14) + ' 复位', '', 'glass') : ''}
     ${bt('inspect', icon(v.preview ? 'close' : 'expand', 14) + (v.preview ? ' 回作业台' : ' 结构检视'), '', 'glass')}
   </div>
   ${
     v.preview && v.roles?.length
       ? `<div class="pb-bearings">
    ${bt('role', '全件', '', !v.heldPart ? 'is-on' : '')}
    ${v.roles.map((role) => bt('role', esc(role), role, v.heldPart === role ? 'is-on' : '')).join('')}
    ${bt('solo', '单独显示', '', v.solo ? 'is-on' : '', '选中一个部件后可单独显示', !v.heldPart)}
    </div>`
       : ''
   }
   <div class="pb-bed-code">${String(item).padStart(3, '0')} / ${gear.volume} m³</div>
   ${job ? `<div class="pb-load"><i style="width:${pct(active(s.now(), job))}"></i></div>` : ''}
 </div>`
}

function relatives(s, m) {
  const group = [m.root, ...m.variants]
  return `<div class="pb-family">${
    m.variants.length
      ? group
          .map((id) => {
            const g = s.catalog.hardware[id],
              r = s.catalog.pressPlans[id]
            const cap =
              r.source === 'original'
                ? '基础 I'
                : r.source === 'invention'
                  ? '科技 II'
                  : g.corp
                    ? s.catalog.workshops[g.corp - 1].brand
                    : g.name.split('型')[0]
            return bt(
              'variant',
              tile(id) + '<span>' + esc(cap) + '</span>',
              id,
              id === m.item ? 'is-on' : '',
              g.name,
            )
          })
          .join('')
      : `<span>${esc(m.gear.category)}</span>${toMarket(m.item, '查看型号详情')}`
  }
  </div>`
}
function materialTable(s, v, m) {
  const { q, item, mode, sheet } = m
  const job = m.receipt || m.job
  const live = !job && ['make', 'adapt', 'invent'].includes(mode)
  const derived = mode === 'adapt' || mode === 'invent'
  const op = job?.mode || mode
  const creating = op === 'invent' || op === 'adapt'
  const me = !m.receipt && job?.mode === 'me' ? sheet.me + job.count : sheet?.me || 0
  const n = job?.mode === 'make' ? job.count : mode === 'make' ? m.count : 1
  const shown = job?.inputs?.length
    ? job.inputs
    : live && q?.lines?.length
      ? q.lines
      : creating
        ? [
            { item: op === 'invent' ? 9 : 4, need: op === 'invent' ? 1 : 2 },
            ...(v.keyStone && derived ? [{ item: 5, need: 1 }] : []),
          ]
        : ingredients(s, item, n, me)
  const quote = !!job?.inputs?.length || (live && !!q?.lines)
  const rows = shown
    .map((line) => {
      const kind = line.item >= 1000,
        id = line.item - (kind ? 1000 : 0)
      const g = kind ? s.catalog.hardware[id] : s.catalog.goods[id]
      const need = `<b>${line.need}</b>${line.need < line.full ? `<small class="pb-plus">省 ${line.full - line.need}</small>` : ''}`
      const thumb = kind ? tile(id) : good(id, g.name)
      const opts = kind ? { tab: 'parts', item: id } : { tab: 'desk', item: id }
      const active = quote
        ? `<span>${line.stored || '—'}</span><span>${kind ? '—' : line.held || '—'}</span><span>${line.peer || '—'}</span><span>${line.local || '—'}</span><span class="${line.missing ? 'pb-warn' : ''}">${line.missing ? '缺 ' + line.missing : line.cost ? num(line.cost) : '备齐'}</span>`
        : `<span>${kind ? '本港机库' : g.family}</span><span>${num((kind ? g.cost : g.base) * line.need)} CR</span>`
      return `<div class="pb-ingredient">${go('market', thumb + '<span>' + esc(g.name) + '</span>', opts, 'pb-material')}<span>${need}</span>${active}</div>`
    })
    .join('')
  const primary = live
    ? '本次投入'
    : job?.inputs?.length
      ? '已投入 · 本批次'
      : creating
        ? '研究用料'
        : '单件标准用料'
  return `<section class="pb-materials">
 <div class="pb-sub"><b>${primary}</b>${live ? bt('cargo', icon(v.takeHold === false ? 'cargo' : 'check', 13) + ' 可用随舰材料', '', v.takeHold === false ? '' : 'is-on', '允许使用尚未挂单的随舰材料') : ''}
  ${live ? bt('buyMissing', icon(v.fillOrder ? 'check' : 'market', 13) + ' 补购缺料', '', v.fillOrder ? 'is-on' : '', '优先使用库存，余量按本港卖价从低到高补购') : ''}</div>
 <div class="pb-table ${quote ? 'live' : ''}"><div class="pb-columns"><span>材料</span><span>${job?.inputs?.length ? '消耗' : '需求'}</span>${quote ? '<span>仓库</span><span>随舰</span><span>玩家</span><span title="本港供应处">供应</span><span>补购 CR</span>' : '<span>类别</span><span>参考价值</span>'}</div>${rows}</div>
 </section>`
}

function skillRow(s, need, heading, title) {
  const absent = need.filter(([id, k]) => s.brief.career.ranks[id] < k)
  if (!need.length) return value(title, '无额外要求')
  const desc = need.map(([id, k]) => esc(s.catalog.skills[id].name) + ' ' + roman[k]).join('、')
  return `<div class="pb-required ${absent.length ? 'short' : ''}"><span>${title}<b>${desc}</b></span>
  ${go('skills', absent.length ? '规划训练' : '已满足', absent.length ? { tab: 'plans', item: absent[0][0], goals: need.map(([skill, rank]) => ({ skill, rank })), planName: heading.slice(0, 20) } : { tab: 'ranks', item: need[0][0] }, 'pb-link')}</div>`
}
function quantity(s, m, v) {
  const { sheet, mode, count } = m
  const max = maxRuns(mode, sheet)
  const title = { me: '提升等级', te: '提升等级', make: '生产数量', copy: '副本可用次数' }[mode]
  if (!title) return ''
  return `<div class="pb-step"><span>${title}</span><div>
 ${bt('less', '−', '', '', '减少一次', count <= 1)}
 <input data-key="n-${mode}-${sheet?.id}" type="number" inputmode="numeric" min="1" max="${max}" value="${count}" data-pb="batch" aria-label="${title}">
 ${bt('more', '+', '', '', '增加一次', count >= max)}</div>${bt('max', '最大', '', '', '最多 ' + max + ' 次', count >= max)}</div>`
}
function efficiency(me, te) {
  return `<div class="pb-eff">${[
    ['材料效率', 'ME', me],
    ['时间效率', 'TE', te],
  ]
    .map(
      ([title, unit, n], i) =>
        `<div title="${title}"><span>${unit} · ${title}<b>${n}%</b></span><i><u style="width:${n * (i ? 5 : 10)}%"></u></i></div>`,
    )
    .join('')}</div>`
}
function owner(s, m, v) {
  const { mode, job, sheet: b, plan, gear, item, possible } = m
  const sealed = m.sale || b?.offer
  const ready = b && b.item === item && !sealed && !job && b.port === m.port
  const actions = ready ? ['make', ...(!b.runs ? ['me', 'te', 'copy'] : [])] : []
  const title = job ? jobLabel(job) + '作业' : m.sale ? '蓝图合同' : b ? (b.sealed ? '原封' : '') + label(b) : btype(plan)
  const badge = b
    ? record(b)
    : plan.source === 'loyalty'
      ? esc(s.catalog.workshops[gear.corp - 1].name)
      : m.creative
        ? '需要基础副本'
        : '星港制图所'
  let text = ''
  if (ready) {
    if (actions.length > 1)
      text += `<div class="pb-activities">${actions.map((a) => bt('activity', modes[a], a, mode === a ? 'is-on' : '', '', (a === 'me' && b.me === 10) || (a === 'te' && b.te === 20))).join('')}</div>`
    text += `<div class="pb-tools">${bt('activity', '转运', 'pack', mode === 'pack' ? 'is-on' : '', '将 1 份蓝图装入货舱')}
    ${bt('activity', '出售', 'list', mode === 'list' ? 'is-on' : '', '在本港发布蓝图合同')}
    ${bt('manage', icon('settings', 14), '', v.manage ? 'is-on' : '', '其他操作')}
    ${(mode === 'pack' || mode === 'list' || mode === 'retire') && actions.length === 1 ? bt('activity', '制造', 'make') : ''}</div>`
    if (v.manage)
      text += `<div class="pb-tools">${bt('another', '再取一份') + bt('activity', '销毁蓝图', 'retire', 'danger')}</div>`
  }
  if (b && !ready && !m.sale && !m.remote && !v.contract && b.item === item) {
    text += bt('another', b.runs ? '再取一份副本' : '另购原件', '', 'soft')
  }
  if (s.features?.shipMarket && plan.source === 'original' && !m.sale && !job) {
      text += `<div class="pb-tools">${go('market',b?.sealed ? '原封入库与交易 ↗' : '原封原件市场 ↗',{tab:'parcel',parcelKey:100+item},'pb-link')}${b && !b.sealed ? '<small>该份仅可签合同</small>':''}</div>`
    }
    if (b && b.port === -1) text += value('占用货舱', '1 m³')
  if (m.remote) text += `<div class="pb-address">请回到蓝图存放站${route(b.port)}</div>`
  if (m.sale && !m.sale.own) text += value('合同发布人', esc(m.sale.seller))
  if (sealed) text += value('合同总价', cash(b.ask)) + value('剩余时间', timer(b.until, '已到期'))
  if (!b && possible.length && !v.contract)
    text += bt('shelf', '持有 ' + possible.length + ' 份 · 查看位置', 'own', 'soft')
  return (
    `<div class="pb-ident">${icon(sealed ? 'market' : b ? 'infoBook' : 'industry', 19)}<b>${title}</b><span>${badge}</span></div>` +
    (b ? efficiency(b.me, b.te) : '') +
    text
  )
}
// The committed quote only charges for missing material. Use a separate
// same-quantity quotation to compare the full cost of replacing all inputs.
function compareCost(m) {
  const c = m.ready && m.m?.compare
  if (!c) return ''
  const offer = c.finished
  const row = offer.rows[0]
  const materials = c.inputs + c.fee
  const delta = offer.total - materials
  const enabled = !offer.blocked && !offer.missing
  const canCompare = enabled && !c.blocked
  const order = go('market', '查看成品', { tab: 'parts', item: m.item, lotToBuy: row.need }, 'pb-link')
  const source = [row.peer ? '玩家 ' + num(row.peer) : '', row.local ? '供应处 ' + num(row.local) : '']
    .filter(Boolean)
    .join(' · ')
  return `<section class="pb-compare">
  <div class="pb-route"><span>本港比价 × ${num(row.need)} 件</span>${order}</div>
  ${value('成品现货', enabled ? cash(offer.total) : offer.missing ? '缺 ' + offer.missing + ' 件' : '暂不可购')}
  ${source ? `<small>${source}</small>` : ''}
  ${value('重购材料和加工', c.blocked ? '货源不足' : cash(materials))}
  ${canCompare ? value(delta === 0 ? '价格相同' : delta > 0 ? '制造可省' : '直购可省', cash(Math.abs(delta)), 'pb-plus') : ''}
  <p class="pb-basis">按本港卖价，未计蓝图和研究费用。</p>
 </section>`
}
function explanation(s, m, v) {
  const { mode, sheet: b, plan, gear, job, q, item, root, original } = m
  const hint = (t) => `<p class="pb-hint">${t}</p>`
  const req = plan.skill ? [[7, plan.skill]] : []
  const skill = skillRow(s, req, gear.name + ' · 生产', '制造技能')
  const use = skillRow(s, gear.requires ? [gear.requires] : [], gear.name + ' · 装舰', '装舰技能')
  if (job)
    return (
      `<div class="pb-watch">${job.item !== b.item ? value('投入副本', esc(s.catalog.hardware[b.item].name) + ' · 1 次') : ''}${value('本次作业', jobLabel(job) + (job.count > 1 ? ' × ' + job.count : ''))}
    ${value('工位费', cash(job.fee))}${job.paid > job.fee ? value('开工时补购', cash(job.paid - job.fee)) : ''}
    ${value('实付合计', cash(job.paid), 'pb-gold')}${job.chance ? value('发明成功率', job.chance + '%') : ''}
    ${value('交付站', esc(portName(job.port)))}${value('剩余时间', timer(job.end, '等待交付'))}</div>` +
      hint(
        job.end > s.now()
          ? '离线后作业仍会继续，完成后回本站交付。'
          : '交付后释放工位。' + (job.mode === 'make' ? '成品将存入本站装备机库。' : ''),
      ) +
      (job.mode === 'make' ? use : '')
    )
  if (mode === 'make') {
    const n = m.count
    const base = ingredients(s, item, n, b.me)
    const reference = base.reduce(
      (a, r) =>
        a + (r.item >= 1000 ? s.catalog.hardware[r.item - 1000].cost : s.catalog.goods[r.item].base) * r.need,
      0,
    )
    const cost = Math.ceil((reference + plan.fee * n) / n)
    return (
      quantity(s, m, v) +
      value('产出', num(n) + ' 件 · 本港机库') +
      (compareCost(m) || value('单件参考成本', cash(cost))) +
      skill +
      use
    )
  }
  if (mode === 'buy')
    return (
      hint('原件可反复制造，也可以研究或复制。购买原件后还需备料和支付加工费。') +
      value('许可', '永久 · 不限次数') +
      value('单件加工费', cash(plan.fee)) +
      compareCost(m) +
      skill +
      use
    )
  if (mode === 'redeem')
    return (
      hint('兑换一份限次副本。每次制造还要投入一件基础型及对应材料。') +
      value('可制造', plan.runs + ' 件') +
      value('机构余额', num(s.brief.career.equipment?.loyalty?.[gear.corp - 1] || 0) + ' LP') +
      go('wallet', '对比成品兑换', { tab: 'loyalty', lpGear: item }, 'pb-link') +
      compareCost(m) +
      skill +
      use
    )
  if (mode === 'invent' || mode === 'adapt') {
    const isTech = mode === 'invent'
    const need = original(root)
    const name = esc(s.catalog.hardware[root].name)
    const source = m.sources.length
      ? `<div class="pb-choose">
      ${value('消耗', name + ' 副本 · 1 次')}
      <div class="pb-select" role="group" aria-label="选择投入的蓝图副本">${m.sources.map((copy) => bt('input', sheetNo(copy) + ' · 余 ' + copy.runs + ' 次 <small>ME ' + copy.me + '%　TE ' + copy.te + '%</small>', copy.id, m.source?.id === copy.id ? 'is-on' : '')).join('')}</div>
      <small>开发出的蓝图不继承效率</small></div>`
      : `<div class="pb-route">${icon('infoBook', 15)}<span>先取得${name}副本</span>${bt('base', need ? '去复制' : '查看原件', root)}</div>`
    return (
      source +
      hint(
        isTech
          ? '每次都会消耗副本次数和研究材料。成功获得高级副本，失败不产出。'
          : '用残骸零件改良基础副本，消耗 1 次副本使用次数。',
      ) +
      (isTech
        ? bt(
            'stabilize',
            (v.keyStone ? '✓ ' : '＋ ') + '使用星图密钥 · 成功率 +24%',
            '',
            v.keyStone ? 'is-on' : '',
          ) + value('成功率', q?.chance ? q.chance + '%' : '—', 'pb-gold')
        : '') +
      value('产出', '副本 × 1 · ' + plan.runs + ' 次') +
      skillRow(
        s,
        isTech
          ? [
              [7, 1],
              [8, 1],
            ]
          : [[7, 1]],
        gear.name + ' · 研究',
        '研究技能',
      ) +
      skill
    )
  }
  if (mode === 'copy')
    return (
      quantity(s, m, v) +
      value('产出', '1 份副本 · ' + m.count + ' 次') +
      hint('复制保留原件，副本继承原件当前的两项效率。可制造、转让或用于开发同系列型号。') +
      value('副本材料效率', b.me + '%') +
      value('副本时间效率', b.te + '%')
    )
  if (mode === 'te' || mode === 'me') {
    const te = mode === 'te',
      n = m.count * (te ? 2 : 1),
      old = te ? b.te : b.me
    return (
      quantity(s, m, v) +
      value('研究后', old + '% → ' + (old + n) + '%', 'pb-plus') +
      hint(
        te
          ? '每级提升 2% 时间效率，最多 20%。仅缩短制造时间。'
          : '每级提升 1% 材料效率，最多 10%。整批计算后取整，每项每件至少投入一份。',
      ) +
      (te
        ? value('单件基础用时', seconds(plan.seconds))
        : value(
            '每 10 件可省',
            ingredients(s, item, 10, old + n).reduce((n, r) => n + r.full - r.need, 0) + ' 份材料',
          ))
    )
  }
  if (mode === 'list')
    return (
      `<label class="pb-price">合同总价 <input type="number" min="1" max="1000000" inputmode="numeric" data-pb="ask" aria-label="合同总价" value="${esc(v.ask || '')}"> CR</label>` +
      hint('公开出售这份蓝图，7 天内可由其他玩家在本站购买。成交前随时可以撤回。成交款转入待清算余额。')
    )
  if (mode === 'acquire') return hint('按合同总价取得整份蓝图，继承当前研究等级和剩余次数。') + skill + use
  if (mode === 'cancel') return hint('合同撤回后，蓝图可以重新用于生产或转运。')
  if (mode === 'store') return hint('存入当前星港后才能制造或发布合同。')
  if (mode === 'pack')
    return hint('随舰携带占用 1 m³ 货舱。抵达另一座空间站后，在持有列表选中蓝图存入当地机库。')
  if (mode === 'retire') return hint('此操作会永久销毁所选蓝图，不退还购买和研究费用。')
  return ''
}

const verbs = {
  me: '开始材料研究',
  te: '开始时间研究',
  copy: '开始复制',
  adapt: '开始改良',
  invent: '开始发明',
  make: '开始制造',
  acquire: '接受合同',
}
function payment(s, v, m) {
  const { q, mode, job } = m
  const local = job && job.end > s.now()
  const msg = v.sentRef
    ? '正在确认订单'
    : m.invalid
      ? '请输入范围内的正整数'
      : local
        ? ''
        : q?.blocked || (!q ? '核对报价中…' : '')
  const alt = !m.m?.docked ? go('map', '查找空间站', { tab: 'orbits' }, 'pb-link') : ''
  const cost = q?.cost || 0
  const fees = q?.seconds ? value('作业时间', seconds(q.seconds)) + value('工位费', cash(q.fee)) : ''
  const materials = q?.lines && q.cost > q.fee ? value('补购费用', cash(q.cost - q.fee)) : ''
  const pay = mode === 'acquire' || mode === 'buy' || mode === 'redeem' || !!fees
  return `<div class="pb-pay">${fees}${materials}
  ${pay ? value('本次支付', q ? (q.lp ? num(q.lp) + ' LP + ' : '') + cash(cost) : '—', 'pb-gold') : ''}
  ${msg ? `<div class="pb-stop">${esc(msg)} ${alt}</div>` : ''}
  ${bt('sign', local ? timer(job.end, '等待同步') : verbs[mode] || modes[mode], mode, 'pb-confirm ' + (mode === 'retire' ? 'danger' : ''), '', !!v.sentRef || !m.quoteReady)}
 </div>`
}
function queue(s, m, v) {
  const { jobs, job } = m
  const credits = m.m?.proceeds
  return `<footer class="pb-queue">
  <div class="pb-usage">
   <b>${icon('industry', 16)} 作业</b>
   <span>制造 ${m.m.pending}/3　研究 ${m.m.science}/2</span>
  </div>
  <div class="pb-tickets">
   ${
     jobs.length
       ? jobs
           .map((j) => {
             const done = s.now() >= j.end
             const t = done ? '等待交付' : jobLabel(j)
             const cmd = `${tile(j.item)}<span><b>${esc(s.catalog.hardware[j.item].name)}</b><small>${t} · ${done ? esc(portName(j.port)) : timer(j.end, '就绪')}</small></span><i style="width:${pct(active(s.now(), j))}"></i>`
             return bt(
               'job',
               cmd,
               j.id,
               'pb-ticket ' + (job?.id === j.id ? 'is-on ' : '') + (done ? 'done' : ''),
               jobLabel(j) + ' · ' + s.catalog.hardware[j.item].name,
             )
           })
           .join('')
       : `<div class="pb-free">${m.m.pending ? '其他生产线正在工作，可在生产队列查看。' : '暂无装备作业。离线期间，已开始的作业会继续。'}</div>`
   }
  </div>
  ${credits ? bt('settle', '提取 ' + cash(credits), '', 'pb-plus') : go('industry', '生产队列', { tab: 'jobs' }, 'pb-link')}
 </footer>`
}
function installation(s, m, v) {
  const view = trial(s, m.item, v.seat)
  if (!view.plan)
    return `<div class="pb-fitcheck"><div class="pb-warn">${esc(view.reason || '当前舰型没有相应槽位')}</div></div>`
  const { before: a, after: b, plan, idx, allowed, previous } = view
  const frame = currentFrame(s, plan.hull)
  const change = (title, x, y, unit, lower = false) => {
    const old = fmt(x),
      next = fmt(y)
    const tint = old === next ? '' : y > x !== lower ? 'pb-plus' : 'pb-warn'
    return `<div class="pb-readout"><span>${title}</span><b class="${tint}">${old === next ? '' : '<small>' + old + ' → </small>'}${next} ${unit}</b></div>`
  }
  const swap =
    previous === m.item ? '已在此槽' : previous ? '替换 ' + s.catalog.hardware[previous].name : '空槽试装'
  const extra = m.gear.mount
    ? m.gear.mount === 'turret'
      ? change('炮台挂点余量', frame.turrets - a.turrets, frame.turrets - b.turrets, '')
      : change('发射器挂点余量', frame.launchers - a.launchers, frame.launchers - b.launchers, '')
    : m.gear.position === 3
      ? change('校准余量', frame.calibration - a.calibration, frame.calibration - b.calibration, '')
      : change('货舱容量', a.hold, b.hold, 'm³')
  const problems = [...new Set(b.issues.map((k) => k.text))]
  return `<section class="pb-fitcheck" data-seat="${idx}">
 <div class="pb-seats"><b>${esc(s.catalog.hulls[plan.hull].name)}</b>
  ${allowed.map((i) => bt('seat', labelOf(i), i, i === idx ? 'is-on' : '')).join('')}
  <span>${esc(swap)}</span>
 </div>
 <div class="pb-readings">
 ${
   change('CPU 余量', a.cpu - a.usedCPU, b.cpu - b.usedCPU, 'tf') +
   change('栅格余量', a.pg - a.usedPG, b.pg - b.usedPG, 'MW') +
   extra +
   change('静态质量', a.drive.mass / 1000, b.drive.mass / 1000, 't', true) +
   change('推进质量', a.drive.hotMass / 1000, b.drive.hotMass / 1000, 't', true) +
   change('对齐时间', a.align, b.align, 's', true) +
   change('巡航速度', a.drive.cruise, b.drive.cruise, 'm/s') +
   change('加力峰值', a.drive.peak, b.drive.peak, 'm/s')
 }
 </div>
 <div class="pb-conditions"><span class="${problems.length ? 'pb-warn' : 'pb-plus'}">${problems.length ? esc(problems.join(' · ')) : '符合装舰技能与装配资源要求'}</span>
 ${go('market', '属性比较', { tab: 'parts', item: m.item, seat: idx, launchComparison: true }, 'pb-link')}</div>
 </section>`
}
function selectionBar(s, m, v) {
  const { gear, item } = m
  const selected = m.receipt?.mode === 'make'
  const name = selected ? '成品已入库' : gear.category
  return `<div class="pb-cross"><span class="${selected ? 'pb-plus' : ''}">${selected ? icon('check', 14) : ''}${esc(name)}</span>
 ${go('cargo', '装备机库', { tab: 'parts', item }, 'pb-link')}${toMarket(item)}
 ${bt('checkfit', v.checkFit ? '材料清单' : '装舰预览', '', v.checkFit ? 'is-on' : '')}${bt('trial', '模拟装配')}</div>`
}

export function render(s, v) {
  if (!s.catalog?.pressPlans) return '<div class="pb-no">正在同步蓝图…</div>'
  const m = decide(s, v)
  if (!m.m) return '<div class="pb-no">正在查询蓝图档案…</div>'
  const narrow = m.showList
  const badges = m.dose ? flag('制剂副本','每批 1 次') : `${flag('材料', 'ME ' + (m.sheet?.me || 0) + '%')}${flag('时间', 'TE ' + (m.sheet?.te || 0) + '%')}`
  return `<div class="pb" data-state="${m.receipt ? 'receipt' : m.mode}" data-job="${m.job?.id || 0}" data-part="${m.item}" data-sheet="${m.sheet?.id || 0}">
  <div class="pb-main ${v.preview ? 'pb-zoom' : ''} ${narrow ? 'show-list' : ''}">
   <div class="pb-port">${bt('view', icon(narrow ? 'right' : 'search', 16) + (narrow ? ' 返回作业台' : ' 选择蓝图'), '', 'pb-mobile')}
    <span>${icon('dock', 15)} ${esc(portName(m.port))}</span>
    ${m.m.docked ? `<small>${m.m.specialty === 3 ? '制造用时 −25%' : '工业服务'}${m.m.shared ? ' · 协作 −20%' : ''}</small>` : '<small>航行中 · 仅查看</small>'}
    <div class="pb-push"></div>${badges} ${bt('refresh', icon('repeat', 14), '', 'ghost', '刷新档案和报价')}
   </div>
   ${archive(s, v, m)}
   ${m.dose?doseGallery(m):`<div class="pb-centre">${bay(s, v, m)}${relatives(s, m)}${selectionBar(s, m, v)}${v.checkFit ? installation(s, m, v) : materialTable(s, v, m)}</div>`}
   <section class="pb-work">
     ${m.dose ? doseRecord(s,m,v)+(m.mode==='discover'?doseFooter(m):payment(s,v,m)) : m.receipt ? delivery(s, m) : `<div class="pb-detail">${owner(s, m, v)}${explanation(s, m, v)}</div>${payment(s, v, m)}`}
   </section>
   ${queue(s, m, v)}
  </div>
 </div>`
}

export function invoice(s, m) {
  const { q, mode, sheet, gear, item, count } = m
  const form = document.createElement('div')
  const title =
    mode === 'acquire' ? '接受蓝图合同' : mode === 'list' ? '发布蓝图合同' : verbs[mode] || modes[mode]
  const text =
    mode === 'invent'
      ? '无论结果如何均会消耗 1 次副本和研究材料。'
      : mode === 'retire'
        ? '永久销毁这份蓝图，无法恢复。'
        : mode === 'list'
          ? '其他玩家可以按此总价购买整份蓝图。'
          : mode === 'make'
            ? '开工后材料会立即投入，完成后在本站交付。'
            : ''
  form.className = 'pb-invoice'
  form.innerHTML = `<div class="pb-signhead">${m.dose?foilArt(m.dose):tile(item)}<span><b>${esc(gear.name)}</b><small>${esc(portName(m.port))} ${sheet ? sheetNo(sheet) : ''}</small></span></div>
 ${mode === 'make' ? value('制造数量', count + ' 件') : mode === 'copy' ? value('副本可用次数', count + ' 次') : ''}
 ${mode === 'me' || mode === 'te' ? value('研究结果', 'ME ' + q.me + '% · TE ' + q.te + '%') : ''}
 ${mode === 'list' || mode === 'acquire' || mode === 'retire' ? value('蓝图', label(sheet)) + (m.dose?'':value('当前效率', 'ME ' + sheet.me + '% · TE ' + sheet.te + '%')) : ''}
 ${mode === 'acquire' ? value('发布人', esc(m.sale.seller)) : ''}
 ${mode === 'list' ? value('合同总价', cash(m.request.price)) + value('有效期', '7 天') : ''}
 ${mode === 'buy' ? value('取得原件', '永久使用') : mode === 'redeem' ? value('取得副本', q.runs + ' 次') : ''}
 ${mode === 'invent' || mode === 'adapt' ? value('消耗一次', esc(s.catalog.hardware[sheet.item].name) + ' · ' + sheetNo(sheet)) : ''}
 ${q.chance ? value('发明成功率', q.chance + '%') : ''}
 ${q.seconds ? value('作业时间', seconds(q.seconds)) : ''}
 ${(q.lines || [])
   .map((r) =>
     value(
       esc((r.item >= 1000 ? s.catalog.hardware[r.item - 1000] : s.catalog.goods[r.item]).name) +
         ' × ' +
         r.need,
       [
         r.stored ? '库 ' + r.stored : '',
         r.held ? '舱 ' + r.held : '',
         r.peer ? '玩家 ' + r.peer : '',
         r.local ? '供应 ' + r.local : '',
       ]
         .filter(Boolean)
         .join(' · '),
     ),
   )
   .join('')}
 ${q.lines?.length ? value('工位费', cash(q.fee)) + value('补购费用', cash(q.cost - q.fee)) : ''}
 ${q.lp ? value(esc(s.catalog.workshops[gear.corp - 1].name), num(q.lp) + ' LP') : ''}
 ${q.cost ? value('本次支付', cash(q.cost), 'pb-gold') + value('支付后余额', cash(m.m.credits - q.cost)) : ''}
 ${text ? `<p>${text}</p>` : ''}`
  return { form, title }
}

function outcome(j) {
  if (j.lost) return '发明未成功'
  return {
    make: '成品已入库',
    copy: '复制完成',
    me: '材料效率已提升',
    te: '时间效率已提升',
    invent: '发明成功',
    adapt: '改良完成',
  }[j.mode]
}
function delivery(s, m) {
  const { receipt: r, item, gear, plan, owned } = m
  const produced = r.mode === 'make'
  const print = owned.find((b) => b.id === r.result)
  const source = owned.find((b) => b.id === r.plate)
  const stock = localUnits(s)[item] || 0
  const next = r.lost ? '再次发明' : produced ? '返回作业台' : '使用这份蓝图'
  const title = outcome(r)
  const cue = r.lost ? icon('infoBook', 20) : icon('check', 20)
  const nextAction = bt(r.lost ? 'retry' : 'continue', next, '', produced ? '' : 'pb-confirm')
  return `<div class="pb-detail pb-delivery">
   <div class="pb-ident ${r.lost ? 'pb-gold' : 'pb-plus'}">${cue}<b>${title}</b><span>工单 ${sheetNo(r)}</span></div>
   <div class="pb-output">${tile(item)}<div><b>${esc(gear.name)}</b>
    <small>${produced ? '本批入库 ' + num(r.count) + ' 件' : r.lost ? '本次没有产出' : print ? label(print) + '　' + sheetNo(print) : '已归档'}</small></div></div>
   ${!produced && !r.lost && print ? efficiency(print.me, print.te) : ''}
   ${produced ? value('本港机库现有', num(stock) + ' 件', 'pb-plus') : ''}
   ${value('交付站', esc(portName(r.port)))}
   ${value('作业耗时', seconds(r.end - r.start))}
   ${value('工位费', cash(r.fee))}
   ${r.inputs?.length ? value('开工补购', cash(r.paid - r.fee)) : ''}
   ${value('本批实付', cash(r.paid), 'pb-gold')}
   ${produced ? value('原蓝图', source ? label(source) : '副本已用完') : ''}
   ${r.lost ? `<p class="pb-hint">本次成功率 ${r.chance}%。研究用料和副本的 1 次使用次数已经消耗。${source ? '原副本还可用 ' + source.runs + ' 次。' : '原副本已用完。'}</p>` : ''}
   ${
     produced
       ? skillRow(s, gear.requires ? [gear.requires] : [], gear.name + ' · 装舰', '装舰技能')
       : !r.lost
         ? skillRow(s, plan.skill ? [[7, plan.skill]] : [], gear.name + ' · 生产', '制造技能')
         : ''
   }
 </div>
 <div class="pb-pay">
   ${produced ? `<div class="pb-handoff">${bt('resale', '挂卖单') + nextAction}</div>${bt('trial', '模拟装配', '', 'pb-confirm')}` : nextAction}
 </div>`
}
