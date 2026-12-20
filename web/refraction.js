import {
  esc,
  num,
  dots,
  credit,
  cubic,
  grade,
  stamp,
  remaining,
  modify,
  tab,
  item,
  pads,
  form,
  field,
  number,
  option,
  input,
  qty,
  quote,
  learn,
  empty,
  note,
  stat,
  pair,
  jump,
} from './chartkit.js'
import { plate, weatherShort } from './batchcard.js'
import { pulseColour } from './projectors.js'
import { mountedPrism, comparePrism, pulseKeys, phaseNames, waveNames, sizeNames } from './prismatic.js'

const work = (label, data, cls = '', why = '') => tab('prism', label, data, cls, why)
const choices = (entries) => [
  ['', '全部'],
  ...entries.flatMap((label, i) => (label ? [[String(i), label]] : [])),
]
const find = (rows, q) => (!q ? rows : rows.filter((row) => row.match.toLowerCase().includes(q)))
const d3 = (n) => dots(n, 3)
const colour = (a) => '#' + pulseColour(a, a.stats.waveType + 1).toString(16)
const placeName = (id) => (id === 'cargo' ? '货舱' : '机库')
const groupTitle = (k) => sizeNames[k.pulseSize] + ' · ' + waveNames[k.waveType]
const reagent = (a) => phaseNames[a.stats.phaseRank] + '型'
const count = (b, id, side) => b[side === 'cargo' ? 'cargo' : 'stock']?.[id] || 0
const stock = (b, id) => count(b, id, 'vault') + count(b, id, 'cargo')
const active = (row, b) => row.deal?.until > b.time
const canOpen = (row, b) => row.own && row.here && !row.slotID && !active(row, b) && !row.claimID
const want = (s, t) => (t?.want ? esc(item(s, t.want).name) + ' × ' + num(t.units) : '')
const cost = (s, t) =>
  [t.price || !t.want ? credit(t.price) : '', want(s, t)].filter(Boolean).join(' ＋ ')
const badges = (v, rows, key) =>
  `<div class="ps-tabs">${rows.map(([k, label, tag]) => work(label + (tag !== undefined ? `<small>${tag}</small>` : ''), { [key]: k }, v[key] === k || (!v[key] && rows[0][0] === k) ? 'selected' : '')).join('')}</div>`
const sourceList = (s, b, v) => {
  const entries = s.products.articles.filter(
    (a) => a.pattern && (!v.psOnly || a.pattern.accepted.includes(v.psOnly)),
  )
  const stockOnly = field(v, 'psOwned', '') === 'have'
  const q = field(v, 'psSearch', '').trim().toLowerCase()
  const filters = [
    ['psBand', 'waveType'],
    ['psSize', 'pulseSize'],
    ['psGrade', 'phaseRank'],
  ]
  const rows = entries.filter(
    (a) =>
      filters.every(([k, id]) => field(v, k, '') === '' || a.stats[id] === +field(v, k)) &&
      (!stockOnly || stock(b, a.id)) &&
      [a.id, a.name, weatherShort[a.stats.weather]].join(' ').toLowerCase().includes(q),
  )
  const rank = (a) =>
    stock(b, a.id) && a.pattern.accepted.some((k) => stock(b, k)) ? 2 : stock(b, a.id) ? 1 : 0
  return rows.sort(
    (a, b) =>
      rank(b) - rank(a) ||
      a.stats.waveType - b.stats.waveType ||
      a.stats.pulseSize - b.stats.pulseSize ||
      a.stats.phaseRank - b.stats.phaseRank,
  )
}

function supplyPicker(s, v, b, rows, a) {
  const filters = `<div class="ps-filters">${option(
    v,
    'psSize',
    choices(sizeNames).map(([k, l]) => [k, k ? l : '尺寸']),
    '',
    '重构剂尺寸',
  )}${option(
    v,
    'psBand',
    choices(waveNames).map(([k, l]) => [k, k ? l : '频段']),
    '',
    '重构剂频段',
  )}${option(
    v,
    'psGrade',
    choices(phaseNames).map(([k, l]) => [k, k ? l : '强度']),
    '',
    '重构剂强度',
  )}</div>`
  const list = rows
    .map((o) => {
      const k = o.stats,
        w = stock(b, o.id)
      const bases = o.pattern.accepted.filter((id) => stock(b, id)).length
      return work(
        `${plate(o)}<span><b>${groupTitle(k)}</b><small>${reagent(o)}　${weatherShort[k.weather]} T${2 * k.phaseRank}+</small></span><em class="${w && bases ? 'available' : ''}">${w ? '× ' + w : '—'}</em>`,
        { psDose: o.id, psSrc: '', psInv: '' },
        'ps-row band' + k.waveType + (o === a ? ' selected' : ''),
      )
    })
    .join('')
  return `<aside class="ps-index"><div class="ps-search">${input(v, 'psSearch', '', '查找重构剂或环境')}${option(
    v,
    'psOwned',
    [
      ['', '全部'],
      ['have', '持有'],
    ],
    '',
    '库存范围',
  )}</div>
 ${v.psOnly ? work('适配 · ' + esc(item(s, v.psOnly).name) + '　×', { reset: true }, 'ps-reset') : filters}
 <div class="ps-head"><span>重构剂　${rows.length} / 36</span><span>持有</span></div>
 <div class="ps-scroll" data-key="ps-doses"><div class="ps-rows">${list || empty('没有匹配的重构剂', 'info') + work('清空筛选', { reset: true }, 'small')}</div></div></aside>`
}

function viewer(v, base, d, f) {
  const view = v.psShow === 'device' ? base : v.psShow === 'agent' ? d : f ? base : d
  const art = view.art
  return `<div class="ps-view">
 <div class="ct-casting" data-key="ps-view-${art}" data-casting="1" data-inspect="1" data-model="-1" data-equipment="${10000 + art}" data-explode="${Number(!!v.psExpand)}" data-reset="${v.psReset || 0}" data-role="" data-solo="0" data-persist aria-label="${esc(view.name)} 三维检视">${plate(view, '', false)}</div>
 <span class="ps-reticle"></span><span class="ps-corner">${f ? '№ ' + f.serial : 'ID ' + d.id}</span>
 <div class="ps-lens">${modify('重构剂', { psShow: 'agent' }, 'small' + (view === d ? ' selected' : ''))}${modify('设备', { psShow: 'device' }, 'small' + (view === base ? ' selected' : ''))}</div>
 <div class="ps-focus">${modify(v.psExpand ? '合拢' : '分解视图', { psExpand: !v.psExpand }, 'small')}${modify('复位', { psReset: (v.psReset || 0) + 1 }, 'small')}</div>
 <div class="ps-volume">${groupTitle(d.stats)}　${cubic(d.pattern.litres)}</div>
 </div>`
}
function gauges(base, d, f, comparison) {
  const model = comparePrism(base, d, f)
  const ref = comparison?.map((r) => r.value)
  return `<div class="ps-assay ${f ? 'fixed' : ''}" data-key="ps-${f?.serial || 0}-${d.id}">
 <div class="ps-scale"><span>${ref ? '对照值' : '原值'}</span><span>${f ? '实测分布' : '重构范围'}</span><span>${f ? '实测值' : '有利方向'}</span></div>
 ${model
   .map((r, i) => {
     const old = ref ? ref[i] : r.base
     const left = 100 * r.midpoint,
       stop = 100 * r.ratio
     const n = ref ? (r.value / old - 1) * 100 : r.delta
     const better = n * (r.positive ? 1 : -1)
     const col = better > 1e-6 ? 'ct-good' : better < -1e-6 ? 'ct-bad' : ''
     const diff = (n > 0 ? '+' : '') + dots(n, 2) + '%'
     const title =
       r.label +
       '　' +
       dots(r.value, 6) +
       ' ' +
       r.unit +
       '　' +
       dots(r.low, 4) +
       ' – ' +
       dots(r.high, 4) +
       ' ' +
       r.unit +
       '　' +
       (r.positive ? '数值越大越好' : '数值越低越好')
     return `<div class="ps-value ${r.positive ? 'up' : 'down'}" data-attr="${i}" data-value="${r.value}" title="${title}">
 <span><b>${r.label}</b><small>${d3(old)} ${r.unit}</small></span>
 <div class="ps-rail" style="--neutral:${left}%;--pin:${stop}%;"><i></i>${f ? '<u></u>' : ''}${ref ? `<em style="left:${Math.max(0, Math.min(100, ((old - r.low) / (r.high - r.low)) * 100))}%"></em>` : ''}<span>${d3(r.low)}</span><span>${d3(r.high)}</span></div>
 <strong class="${col}">${f ? `${d3(r.value)}<small>${diff}</small>` : `${r.positive ? '提高 ↑' : '降低 ↓'}<small>${r.unit}</small>`}</strong></div>`
   })
   .join('')}
 <footer><span><i></i>有利</span><span><i></i>不利</span><span>│ 原值</span>${ref ? '<span>◆ 对照</span>' : ''}${f ? '<span>▾ 实测</span>' : ''}</footer></div>`
}
function comparison(s, v, b, agent, base, f, bag) {
  const title = f ? base.name : agent.name
  const card = f ? agent : base
  const test = bag.find((r) => r.piece.serial === v.psCompare && r.piece.serial !== f?.serial)
  const cmp = test && comparePrism(item(s, test.piece.base), item(s, test.piece.dose), test.piece)
  const ref =
    cmp?.length && item(s, test.piece.dose).stats.waveType === agent.stats.waveType ? cmp : null
  return `<section class="ps-middle ps-scroll" style="--phase:${colour(agent)}" data-serial="${f?.serial || 0}" data-dose="${agent.id}">
 <header><h3>${esc(title)}</h3><span>${f ? '重构成品' : '改造预览'}</span></header>
 ${viewer(v, base, agent, f)}
 <div class="ps-origin">${plate(card, '', false)}<span><b>${esc(card.name)}</b><small>${f ? esc(f.maker) + '　·　' + stamp(f.at) : '六项独立变化　·　确认后生成序号'}</small></span>${learn(card.id, '市场', 'small')}</div>
 ${ref ? work('对照　#' + test.piece.serial + '　' + esc(item(s, test.piece.base).name) + '　×', { psCompare: 0 }, 'ps-reset') : ''}
 ${gauges(base, agent, f, ref)}
 ${f ? projection(s, b, base, f) : ''}</section>`
}
function projection(s, b, base, f) {
  const x = mountedPrism(base, f)
  const c = x.stats.cycleMS * (1 - (b.ranks?.[154] || 0) * 0.05)
  const d = Math.round(x.flight.flags[pulseKeys[item(s, f.dose).stats.waveType]])
  return `<div class="ps-cycle">${stat('按技能计算周期', d3(Math.round(c) / 1000) + ' s')}${stat('每秒耗电', d3((1000 * x.stats.drawGJ) / Math.round(c)) + ' GJ')}${stat('单次伤害', d + ' HP')}</div>`
}
function sourceSwitch(b, v, id, which) {
  const opt = which === 'base' ? 'psSrc' : 'psInv'
  const mode = !b.docked
    ? 'cargo'
    : v[opt] || (!count(b, id, 'vault') && count(b, id, 'cargo') ? 'cargo' : 'vault')
  return [
    mode,
    `<div class="ps-locations">${['vault', 'cargo'].map((k) => modify(placeName(k) + '　' + count(b, id, k), { [opt]: k }, 'small' + (mode === k ? ' selected' : ''), k === 'vault' && !b.docked ? '请先停靠' : '')).join('')}</div>`,
  ]
}
function assemble(s, v, b, d, a, base) {
  const [source, from] = sourceSwitch(b, v, base.id, 'base')
  const [store, via] = sourceSwitch(b, v, a.id, 'agent')
  const cartridges = a.pattern.accepted
    .map((id) => item(s, id))
    .sort((a, c) => stock(b, c.id) - stock(b, a.id) || a.id - c.id)
  const problem = !count(b, base.id, source)
    ? '缺少对应震波器'
    : !count(b, a.id, store)
      ? '缺少对应重构剂'
      : !d.local && (source === 'vault' || store === 'vault')
        ? '请检查停靠权限'
        : ''
  const payload = { mode: source, link: base.id, node: Number(store === 'cargo'), ticket: d.yard }
  return `<aside class="ps-right ps-scroll ps-make">
 <div class="ps-frame"><h4><span>01</span>重构剂 ${learn(a.id, '查货源', 'small')}</h4>${via}
 <p>${weatherShort[a.stats.weather]}深渊 T${2 * a.stats.phaseRank} 及以上　·　回收主储藏舱</p>
 ${pads(learn(7030 + a.stats.weather * 7 + 2 * a.stats.phaseRank, '查看引线', 'small'), jump('survey', '勘探阵列', {}, 'small'))}</div>
 <div class="ps-frame"><h4><span>02</span>匹配的震波器　${cartridges.length} ${learn(base.id, '查市场', 'small')}</h4>
 <div class="ps-choices ps-scroll" data-key="ps-base-${a.id}">${cartridges.map((k) => work(`${plate(k)}<span>${esc(k.name)}</span><em>${stock(b, k.id) || '—'}</em>`, { psBase: k.id, psSrc: '' }, 'ps-base' + (k === base ? ' selected' : ''))).join('')}</div>
 ${from}</div>
 <div class="ps-frame"><h4><span>03</span>永久改造</h4>
 ${pair('交付至', source === 'vault' ? esc(d.title) : '随舰货舱')}
 ${pair('成品体积', cubic(a.pattern.litres))}
 <p class="ps-warning">材料各消耗一件。结果可能变差，无法还原或再次改造。</p>
 ${quote(problem || '核对重构材料', 'prismCreate', payload, a.id, 'primary ps-submit', problem)}
 </div></aside>`
}
function custody(s, b, d) {
  const rows = [...(d.bank || [])]
  for (const piece of d.hold || [])
    rows.push({ piece, own: true, here: true, place: '随舰货舱', cargo: true })
  const m = b.pages.instruments
  for (const [i, piece] of (m.pieces || []).entries()) {
    if (piece?.serial)
      rows.push({
        piece,
        own: true,
        here: true,
        slotID: i + 1,
        place: '高槽 ' + (i + 1) + (m.slots[i] < 0 ? ' · 离线' : ' · 在线'),
      })
  }
  for (const lot of d.claims || [])
    rows.push({
      piece: lot.piece,
      claimID: lot.id,
      lot,
      own: true,
      here: false,
      place: (lot.free ? '现场残存' : '安全转移') + ' · ' + lot.title,
    })
  return rows
    .sort((a, c) => c.piece.serial - a.piece.serial)
    .map((row) => {
      const f = row.piece
      const base = item(s, f.base),
        agent = item(s, f.dose)
      return {
        ...row,
        base,
        agent,
        match: [
          base.name,
          f.serial,
          agent.name,
          f.maker,
          row.place,
          row.seller || '',
          row.deal?.id || '',
          row.audience || '',
        ].join(' '),
      }
    })
}
const scopeRow = (scope, row, b) => {
  if (scope === 'here') return row.here && !active(row, b)
  if (scope === 'all') return true
  if (scope === 'mine') return row.own
  if (scope === 'private') return row.deal?.pilot || row.deal?.company
  if (scope === 'public') return !row.deal?.pilot && !row.deal?.company
  if (scope === 'live') return active(row, b)
  if (scope === 'claims') return row.claimID
  return row.cargo || row.slotID
}
function serialPicker(s, v, b, book, rows, chosen) {
  const scopes = book
    ? { all: '所有合同', mine: '我的合同', private: '指定交付', public: '公开' }
    : { all: '全部位置', here: '本地可用', hull: '随舰', live: '已挂牌', claims: '安全转移' }
  const list = rows
    .map((row) => {
      const f = row.piece,
        agent = row.agent,
        open = active(row, b)
      const hint = book
        ? (row.own ? '我的' : esc(row.seller)) + ' · ' + esc(row.audience)
        : open
          ? '合同 #' + row.deal.id
          : esc(row.place)
      return work(
        `${plate(row.base)}<span><b>${groupTitle(agent.stats)}　#${f.serial}</b><small>${hint}</small>${book ? `<small>${cost(s, row.deal)}</small>` : ''}</span>`,
        { psId: f.serial, psAction: '' },
        'ps-row ps-instance band' + agent.stats.waveType + (chosen === row ? ' selected' : ''),
      )
    })
    .join('')
  const key = book ? 'psSort' : 'psWhere'
  return `<aside class="ps-index"><div class="ps-search">${input(v, book ? 'psBuyer' : 'psLocate', '', '序号、地点或驾驶员')}${option(v, key, scopes, 'all', '可见范围')}</div>
 <div class="ps-head"><span>${book ? '交换合同' : '序号档案'}　${rows.length}</span>${tab('refresh', '刷新', {}, 'small')}</div>
 <div class="ps-scroll" data-key="ps-serial-${key}"><div class="ps-rows">${list || empty(book ? '没有匹配的合同' : '此处没有重构装备', 'depot')}</div></div>
 ${work(book ? '前往我的设备' : '前往重构台', { psMode: book ? 'vault' : 'make' }, 'small ps-tail')}</aside>`
}
function liveDeal(s, b, r) {
  const d = r.deal
  const id = r.piece.serial
  const order = { profile: id, profileRevision: d.id, price: d.price }
  return `<div class="ps-frame">
 <h4>交换合同 #${d.id}</h4>
 ${pair('签发人', esc(r.seller))}${pair('可见范围', esc(r.audience))}
 ${pair('剩余', remaining(d.until - b.time))}${pair('到期', stamp(d.until))}
 ${pair('价格', credit(d.price), 'ct-gold')}
 ${d.want ? pair('另需交付', want(s, d)) + learn(d.want, '查询交换品', 'small') : ''}
 ${
   r.own
     ? pair('成交待收款', credit(d.net)) +
       pair('含退还保证金', credit(d.pledge)) +
       quote('撤销合同', 'prismCancel', order, 0, 'ps-submit')
     : note('接受后物品留在交割点，请确认航线和停靠权限。') +
       quote(
         '核对交割明细',
         'prismBuy',
         order,
         0,
         'primary ps-submit',
         !r.access ? '没有停靠权限' : b.balance < d.price ? '钱包余额不足' : '',
       )
 }
 </div>`
}
function offer(s, v, b, d, r) {
  const audience = field(v, 'psAudience', 'public')
  const price = number(v, 'psPrice', 1000000, 0)
  const days = +field(v, 'psDays', '7')
  const ask = +field(v, 'psAskItem', '0')
  const query = field(v, 'psAskSearch', '').trim().toLowerCase()
  const extra = field(v, 'psAsk', 'no') === 'yes'
  const selected = extra && ask ? item(s, ask) : null
  const list = extra
    ? s.products.articles
        .filter((o) => !query || String(o.id) === query || o.name.toLowerCase().includes(query))
        .slice(0, 100)
    : []
  if (selected && !list.includes(selected)) list.unshift(selected)
  const aim = audience === 'public' ? '' : field(v, 'psAim', '').trim()
  const payload = {
    mode: audience,
    profile: r.piece.serial,
    days,
    price,
    aim,
    link: selected?.id || 0,
    node: selected ? number(v, 'psAmount', 1, 1, 10000) : 0,
  }
  const block =
    d.count >= d.limit
      ? '未结合同达到上限'
      : audience !== 'public' && !aim
        ? '请填写收件人'
        : extra && !selected
          ? '请选择交换品'
          : !extra && !price && !aim
            ? '请指定赠送对象'
            : ''
  return `<div class="ps-frame ps-issue"><h4>签发交换合同　${d.count} / ${d.limit}</h4>
 ${form('可见范围', option(v, 'psAudience', { public: '所有驾驶员', pilot: '指定驾驶员', company: '指定军团' }, 'public', '合同范围'))}
 ${audience === 'public' ? '' : form('收件人', input(v, 'psAim', '', audience === 'pilot' ? '驾驶员名称或代号' : '军团名称或简称', 'maxlength="40"'))}
 ${form('收取 CR', qty(v, 'psPrice', 1000000, 999999999, 0, '合同价格'))}
 ${form(
   '有效期',
   option(
     v,
     'psDays',
     [1, 3, 7, 14, 28].map((days) => [days, days + ' 天']),
     7,
     '合同有效期',
   ),
 )}
 ${form('另需物品', option(v, 'psAsk', { no: '无', yes: '指定交换品' }, 'no', '另收物品'))}
 ${extra ? form('查找', input(v, 'psAskSearch', '', '名称或编号')) + form('交割物', option(v, 'psAskItem', [[0, '请选择物品'], ...list.map((o) => [o.id, o.name])], 0, '交换品')) + form('数量', qty(v, 'psAmount', 1, 10000, 1, '交换品数量')) : ''}
 <p>${aim ? '指定合同固定收取 10,000 CR，可将价格设为 0。' : '确认页列明手续费、保证金和成交税。物资在同一地点交割。'}</p>
 ${quote(block || '核对合同与费用', 'prismOffer', payload, 0, 'primary ps-submit', block)}
 ${work('返回设备', { psAction: '' }, 'small ps-submit')}
 </div>`
}
function recovery(s, v, b, r, bag, d) {
  const id = r.piece.serial
  const eligible = bag.filter((a) => canOpen(a, b) && !a.cargo && a.piece.serial !== id)
  const more = eligible.filter((a) => v.psGroup?.includes(a.piece.serial)).map((a) => a.piece.serial)
  const picks = eligible.map((a) => {
    const n = a.piece.serial
    const on = more.includes(n)
    return work(
      (on ? '✓ ' : '＋ ') + '#' + n + '　' + esc(a.base.name),
      { psGroup: on ? more.filter((i) => i !== n) : [...more, n] },
      'small' + (on ? ' selected' : ''),
      more.length >= 48 && !on ? '一批最多 49 件' : '',
    )
  })
  return `<div class="ps-frame"><h4>废料精炼　${grade[b.ranks?.[279] || 0]}</h4>
 ${pair('回收率', dots(d.recover / 100) + '%')}${pair('服务费率', d.share >= 0 ? dots(d.share / 100) + '%' : '未开放')}
 ${learn(8294, '查询精炼教材', 'small')}<p>同规格同频段先合计再取整。仅退回矿物，原设备和重构剂不返还。</p>
 <div class="ps-group">${picks.join('')}</div>
 ${quote('核对拆解　× ' + (more.length + 1), 'prismMelt', { profile: id, ticket: d.yard, path: more }, 0, 'red ps-submit', d.share < 0 ? '提炼服务未开放' : '')}
 ${work('返回设备', { psAction: '', psGroup: [] }, 'small ps-submit')}</div>`
}
function operations(s, v, b, d, r, bag) {
  const m = b.pages.instruments
  const f = r.piece
  const order = { profile: f.serial, ticket: d.yard, profileRevision: m.revision }
  const here = canOpen(r, b)
  const sale = r.own && !r.cargo && !r.slotID && !r.claimID && !active(r, b)
  const slot = r.slotID - 1
  const array = Array.from({ length: m.width[0] }, (_, i) => i)
  const free = (i) => !m.base[i] && !m.slots[i]
  const pick = free(v.psPick) && array.includes(v.psPick) ? v.psPick : array.find(free)
  const blocked =
    b.docked && !d.local
      ? '当前设施不提供整备服务'
      : !b.docked && !b.service
        ? '需要附近的整备服务'
        : !m.fitted
          ? '请先启用装配槽位'
          : b.service?.blocked || ''
  const controls = () => {
    if (r.claimID) {
      const time = r.lot.drop + (r.lot.free ? 7200 : 5 * 86400) - b.time
      return `<div class="ps-frame"><h4>领取物资</h4><p>${r.lot.free ? '剩余 ' + remaining(time) + '，在现场回收。' : time > 0 ? '安全转移中　' + remaining(time) : '前 20 天在原星系的空间站领取，之后可异地领取。'}</p>
   ${quote('领取序号 #' + f.serial, 'prismClaim', { profile: f.serial, ticket: r.claimID }, 0, 'primary ps-submit')}</div>`
    }
    if (active(r, b)) return liveDeal(s, b, r)
    if (v.psAction === 'offer' && sale) return offer(s, v, b, d, r)
    if (v.psAction === 'melt' && here && !r.cargo) return recovery(s, v, b, r, bag, d)
    if (r.slotID)
      return `<div class="ps-frame"><h4>高槽 ${r.slotID} · F${r.slotID}</h4>
     ${modify('查看操作与补给', { sysTab: 'rack', sysSlot: slot, product: f.base, sysMode: 'control', request: true }, 'primary ps-submit')}
     ${b.docked ? quote('卸入本地机库', 'prismRemove', { ...order, slot, mode: 'vault' }, 0, 'ps-submit', blocked) : ''}
     ${quote('卸入货舱', 'prismRemove', { ...order, slot, mode: 'cargo' }, 0, 'ps-submit', blocked)}
     ${note(esc(blocked))}</div>`
    return `${
      here
        ? `<div class="ps-frame">
   <h4>高槽装配</h4>
   <div class="ps-slots">${array.map((i) => modify(i + 1, { psPick: i }, i === pick ? 'selected' : '', free(i) ? '' : '高槽已占用')).join('')}</div>
   ${pair('CPU　tf', dots(m.usedCPU) + ' / ' + dots(m.cpu))}
   ${pair('电网　MW', dots(m.usedPG) + ' / ' + dots(m.pg))}
   ${pair('要求', esc(s.products.courses[154].name) + ' I', b.ranks?.[154] ? 'ct-good' : 'ct-bad')}
   ${pads(...['安装并上线', '离线安装'].map((label, node) => quote(label, 'prismMount', { ...order, slot: pick, mode: r.cargo ? 'cargo' : 'vault', node }, 0, node ? 'small' : 'primary small', blocked || (!Number.isInteger(pick) ? '没有空余高槽' : ''))))}
   ${note(esc(blocked || (!Number.isInteger(pick) ? '没有空余高槽' : '')))}</div>`
        : ''
    }
   <div class="ps-frame">
   ${r.deal?.id ? note('合同已到期，设备已解封。') : ''}
   ${here && b.docked ? quote(r.cargo ? '存入私人机库' : '装入随舰货舱', r.cargo ? 'prismUnload' : 'prismLoad', order, 0, 'ps-submit', !r.cargo && b.room < r.agent.pattern.litres / 1000 ? '随舰货舱空间不足' : '') : ''}
   ${sale ? work('签发交换合同', { psAction: 'offer', psId: f.serial }, 'ps-submit') : ''}
   ${here && !r.cargo ? work('拆解为矿物', { psAction: 'melt', psId: f.serial, psGroup: [] }, 'small ps-submit') : ''}
   ${!here ? note('设备位于其他港口，前往交割地点取用。') : ''}
   </div>`
  }
  const candidates = bag.filter(
    (a) => a.piece.serial !== f.serial && a.agent.stats.waveType === r.agent.stats.waveType,
  )
  return `<aside class="ps-right ps-scroll"><div class="ps-frame ps-meta"><h4>${r.cargo || r.slotID ? '随舰档案' : '交割地点'}</h4>
 <b>${esc(r.place)}</b>${r.yard && !r.access ? note('未获此设施停靠权限', 'alert') : ''}
 ${pair('改造人', esc(f.maker))}${pair('改造时间', stamp(f.at))}</div>${controls()}
 ${candidates.length ? `<div class="ps-frame"><h4>同频设备对比</h4><div class="ps-group">${candidates.map((o) => work('#' + o.piece.serial + '　' + esc(o.base.name), { psCompare: o.piece.serial, psId: f.serial }, 'small' + (v.psCompare === o.piece.serial ? ' selected' : ''))).join('')}</div></div>` : ''}
 </aside>`
}
function trades(s, b, d) {
  return `<div class="ps-journal ps-scroll">
 <header>${stat('未结合同', d.count + ' / ' + d.limit)}${stat('待清算收入', credit(b.proceeds))}${quote('提取待清算款', 'settle', {}, 0, 'small', !b.proceeds ? '没有待清算款' : b.port < 0 ? '请停靠空间站' : '')}</header>
 <div class="ps-frame"><h4>合同记录</h4>
 ${(d.history || []).map((r) => `<div class="ps-receipt">${plate(item(s, r.base))}<div><b>${esc(item(s, r.base).name)} #${r.serial}</b><small>合同 #${r.id}　·　${stamp(r.at)}</small></div><span>${r.side === 'sell' ? '交付给' : '购自'}　${esc(r.who)}</span><strong class="${r.amount < 0 ? 'ct-gold' : 'ct-good'}">${credit(r.amount)}<small>${want(s, r)}</small></strong></div>`).join('') || empty('暂时没有已成交的合同', 'wallet')}
 </div>
 <div class="ps-frame"><h4>合同技能</h4>
 ${pads(...[280, 281, 70, 282].map((n) => jump('course', esc(s.products.courses[n].name) + ' ' + grade[b.ranks[n]], { course: n }, 'small')))}
 <p>初始可签发一份。每级合同管理或高阶合同管理额外开放四份。成交记录中的卖家收入已扣税并计入返还的保证金。</p>
 </div></div>`
}
export function refraction(s, v, b) {
  const d = b.pages?.prism
  if (!d) return empty('同步设备序号与未结合同…', 'clock')
  const bag = custody(s, b, d)
  const book = v.psMode === 'book'
  const live = bag.filter((o) => active(o, b)),
    mine = bag.filter((o) => o.own)
  const head = `<div class="ps-bar">${badges(
    v,
    [
      ['make', '重构台'],
      ['vault', '我的设备', mine.length],
      ['book', '交换合同', live.length],
      ['record', '成交与清算'],
    ],
    'psMode',
  )}
 <span>${esc(d.title)}<b>余量　${num(b.room)} m³</b></span></div>`
  if (v.psMode === 'record') return head + trades(s, b, d)
  if (book || v.psMode === 'vault') {
    const matched = find(
      (book ? live : mine).filter((r) => scopeRow(field(v, book ? 'psSort' : 'psWhere', 'all'), r, b)),
      field(v, book ? 'psBuyer' : 'psLocate', '')
        .trim()
        .toLowerCase(),
    )
    const row = matched.find((a) => a.piece.serial === v.psId) || matched[0]
    const list = serialPicker(s, v, b, book, matched, row)
    const detail = row
      ? comparison(s, v, b, row.agent, row.base, row.piece, bag) + operations(s, v, b, d, row, bag)
      : `<section class="ps-empty">${empty(book ? '暂无可接受的交换合同' : '没有可检视的设备', 'info', book ? '已重构的设备可以指定驾驶员、军团或公开交易。' : '在重构台选择震波器和重构剂。成品可按序号装配、运输和交易。')}${work('查看重构剂', { psMode: 'make' }, 'small')}</section>`
    return head + `<div class="ps-bench" data-key="ps-${v.psMode}">${list}${detail}</div>`
  }
  const entries = sourceList(s, b, v)
  const a = entries.find((a) => a.id === v.psDose) || entries[0]
  const list = supplyPicker(s, v, b, entries, a)
  if (!a)
    return (
      head +
      `<div class="ps-bench">${list}<section class="ps-empty">${empty('请调整筛选条件', 'info', '重构需要同频段、同尺寸的震波器。微型与全谱设备没有对应重构剂。')}</section></div>`
    )
  const ids = a.pattern.accepted
  const base = item(s, ids.includes(v.psBase) ? v.psBase : ids.find((x) => stock(b, x)) || ids[0])
  return (
    head +
    `<div class="ps-bench" data-key="ps-make">${list}${comparison(s, v, b, a, base, null, [])}${assemble(s, v, b, d, a, base)}</div>`
  )
}
export function prismAct(x, c) {
  const v = c.v
  if (x.reset) {
    for (const key of ['psSize', 'psBand', 'psGrade', 'psSearch', 'psOwned'])
      if (v.fields) delete v.fields[key]
    delete v.psOnly
    delete x.reset
  }
  if (x.psMode || x.psId) {
    v.psAction = ''
    v.psPick = -1
    v.psShow = ''
    v.psExpand = false
  }
  if (x.psMode) {
    v.psCompare = 0
    v.psId = 0
    c.need()
  }
  Object.assign(v, x)
  c.refresh()
}
export function prismSigned(v, m) {
  if (!m.done.startsWith('prism')) return
  v.receipt = null
  const chosen = m.made?.serial || m.request.profile
  v.psAction = ''
  v.psExpand = false
  v.psShow = ''
  v.psPick = -1
  v.psCompare = 0
  v.psId = chosen
  if (v.fields) {
    for (const k of ['psSort', 'psWhere', 'psBuyer', 'psLocate']) delete v.fields[k]
  }
  if (v.sysTab === 'prism') {
    v.psMode = m.done === 'prismOffer' ? 'book' : 'vault'
    if (m.done === 'prismOffer') {
      v.fields ??= {}
      v.fields.psSort = 'mine'
    }
  }
}
export function prismSheet(s, w) {
  const q = w.quote
  if (q.blocked || !q.action?.startsWith('prism')) return ''
  const f = q.registered?.piece || q.piece
  const r = w.request
  const t = q.terms
  const title = (w.pages?.prism?.bank || []).find((x) => x.piece.serial === f?.serial)
  const fee =
    t && q.action === 'prismOffer'
      ? `<div class="ct-stats">${stat('手续费', credit(t.fee))}${stat('保证金', credit(t.pledge))}${stat('成交税', credit(t.tax))}</div>${pair('签发价格', cost(s, t))}${pair('成交待收款', credit(t.net), 'ct-good')}`
      : ''
  const where = title ? pair('交割点', esc(title.place)) : ''
  const summary = f?.serial ? pair('独立设备', esc(item(s, f.base).name) + '　#' + f.serial) : ''
  const risk =
    q.action === 'prismCreate'
      ? pair('交付至', r.mode === 'vault' ? esc(w.pages.prism.title) : '随舰货舱')
      : ''
  const detail =
    q.action === 'prismMelt'
      ? pair('销毁序号', [r.profile, ...(r.path || [])].map((n) => '#' + n).join('　'))
      : ''
  return `<div class="ps-confirm">${summary}${where}${risk}${fee}${detail}</div>`
}
