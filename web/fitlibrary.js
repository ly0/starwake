import { icon, escapeHTML as esc, num } from './icons.js'
import { own, shipImg } from './ui.js'
import { foundation } from './workshop.js'
import {
  slots,
  off,
  idOf,
  labelOf,
  rackSlots,
  hotkey,
  incompatibility,
  partNo,
  recommendations,
  readFit,
  writeList,
} from './fitdata.js'
import {
  description,
  choice,
  tile,
  resources,
  mountIcon,
  iconBtn,
  rackTints,
  groupable,
  feed,
  teammates,
} from './fitmedia.js'
import { missing, spend, modeName, fmt } from './fitphysics.js'

const entries = [
  ['gear', '装备'],
  ['ships', '舰船'],
  ['plans', '装配方案'],
  ['ammo', '弹药'],
]
const sortID = [
  21,
  22,
  23,
  24,
  26,
  27,
  28,
  31,
  29,
  8,
  30,
  13,
  44,
  32,
  19,
  34,
  4,
  42,
  40,
  9,
  7,
  12,
  45,
  33,
  5,
  41,
  35,
  6,
  43,
  11,
  16,
  2,
  1,
  15,
  18,
  17,
  3,
  20,
  36,
  37,
  38,
  39,
  46,
  14,
  10,
  25,
  ...Array.from({ length: 78 }, (_, i) => 47 + i),
]
const matchName = (g, id) =>
  [
    g.name,
    g.category,
    slots[g.position],
    { emitter: '武器 交战', boost: '推进器', shield: '护盾修', repair: '装甲修', mine: '采矿', link: '支援' }[
      g.active
    ],
    g.corp ? '势力 忠诚 LP' : '',
    g.edition === 'two' ? '科技 II T2' : '',
    id === 19 ? 'mwd' : g.active === 'boost' ? 'ab' : id === 36 ? 'cpu' : '',
    g.position === 3 ? '插件 rig' : '',
    g.position === 4 ? 'drone' : '',
  ]
    .join(' ')
    .toLowerCase()
// A fit can reuse an installed item, but it cannot sell it from the hangar.
// Keep the server's saved locations separate from quantities in this draft.
function supply(s, w, id) {
  const { q, fig } = w,
    g = s.catalog.hardware[id],
    mounted = q.mounted.get(id) || 0,
    local = q.hangar?.[id] || 0,
    total = q.stock[id],
    requested = fig.counts.get(id) || 0,
    free = total === Infinity,
    extra = free ? 0 : Math.max(0, total - mounted - local),
    unknown = s.features?.equipmentMarket && !q.hangar
  const quote = free
    ? '标配'
    : g.corp
      ? g.lp + ' LP + ' + num(g.cost) + ' CR'
      : g.cost
        ? num(g.cost) + ' CR'
        : '需制造'
  const places = [
    '已装 ' + mounted,
    s.features?.equipmentMarket && !free ? '机库 ' + (unknown ? '—' : num(local)) : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const gap = Math.max(0, requested - total)
  const demand =
    !w.phys && requested
      ? '试装 ' + requested + ' · ' + (gap ? (unknown ? '待核对' : '缺 ' + gap) : '已备齐')
      : ''
  const rights = extra ? '另有旧许可 ' + extra : ''
  const detail = [
    s.catalog.hulls[w.plan.hull].name + ' · ' + places,
    rights,
    demand,
    unknown && !free ? (s.self.docked ? '正在同步本港机库' : '停靠后核对本港机库') : '',
    g.corp ? '忠诚商店 / 玩家市场' : '',
  ].filter(Boolean)
  const label = free ? '标配' : mounted || local ? places : extra ? '旧许可 ' + extra : quote
  const hint = !g.corp && !free ? [...detail, quote] : detail
  return { label, detail, hint, demand, gap, requested, quote }
}
export function libraryIDs(s, v, w) {
  const filter = v.find.trim().toLowerCase()
  return sortID.filter((id) => {
    const g = s.catalog.hardware[id]
    if (!g) return false
    if (v.band >= 0 && g.position !== v.band) return false
    if (!v.unfit && incompatibility(s, w.plan.hull, id)) return false
    if (v.have && !w.q.stock[id]) return false
    if (v.mounted && !w.q.mounted.has(id)) return false
    if (v.hangar && !w.q.hangar?.[id]) return false
    if (v.trained && missing(s, g)) return false
    if (v.space) {
      const cost = spend(g, w.rank),
        n = w.fig
      if (
        cost.cpu + n.usedCPU > n.cpu ||
        cost.pg + n.usedPG > n.pg ||
        n.calibration + (g.calibration || 0) > w.frame.calibration
      )
        return false
      if (g.mount && n[g.mount + 's'] >= w.frame[g.mount + 's']) return false
      if (g.limit && (n.families.get(g.series || id) || 0) >= g.limit) return false
      if (!rackSlots(w.frame, g.position).some((i) => !w.plan.slots[i])) return false
    }
    return !filter || filter.split(/\s+/).every((t) => matchName(g, id).includes(t))
  })
}
function gear(s, v, w) {
  const devices = libraryIDs(s, v, w)
  const groups = (v.band >= 0 ? [v.band] : [0, 1, 2, 3, 4])
    .map((r) => {
      const pool = devices.filter((id) => s.catalog.hardware[id].position === r)
      if (!pool.length) return ''
      return `<section class="ft-category" style="--tone:${rackTints[r]}" data-key="cat-${r}">
   <button type="button" class="ft-section-title" data-do="ftCategory" data-index="${r}" aria-expanded="${!v.collapsed[r]}">${icon(v.collapsed[r] ? 'right' : 'down', 14)}${mountIcon(r, 14)}${slots[r]} <span class="grow"></span><small>${pool.length}</small></button>
   <div ${v.collapsed[r] ? 'hidden' : ''}>${pool
     .map((id) => {
       const g = s.catalog.hardware[id],
         wrong = incompatibility(s, w.plan.hull, id)
       const need = missing(s, g),
         { hint, requested: qty, gap } = supply(s, w, id)
       const msg = [
         g.name,
         ...description(s, w.plan, id, w.rank),
         wrong,
         ...hint,
         '双击装配 · 拖到槽位或舰船',
       ]
         .filter(Boolean)
         .join('\n')
       return `<div class="ft-card ${v.part === id ? 'chosen' : ''} ${wrong ? 'ineligible' : ''}" data-key="part-${id}">
     <button type="button" class="ft-part" data-do="ftSelect" data-part="${id}" draggable="true" title="${esc(msg)}">
     ${tile(id)}<span><b>${g.name}${qty ? ' <em>' + (w.phys ? '×' : '试装 ') + qty + '</em>' : ''}</b><small>${wrong || resources(g, w.rank)}${need ? ' · 需技能' : ''}</small></span>
     <i class="ft-source ${need ? 'lacks' : w.q.stock[id] && !gap ? 'owned' : ''}">${icon(need ? 'infoBook' : w.q.stock[id] && !gap ? 'check' : 'market', 13)}</i>
     </button>
     <button type="button" class="ft-add" data-do="ftAdd" data-id="${id}" title="${esc(wrong || '试装 ' + g.name)}" aria-label="试装 ${g.name}" ${wrong ? 'disabled' : ''}>＋</button></div>`
     })
     .join('')}</div></section>`
    })
    .join('')
  return `<div class="ft-filters" data-key="filters">
  <div class="ft-search">${icon('search', 15)}<input type="search" autocomplete="off" spellcheck="false" id="ftFind" aria-label="搜索装备" title="搜索装备或类别" placeholder="名称或类别" maxlength="60" data-key="query-${v.querySerial}" value="${esc(v.find)}">
  ${iconBtn('ftAdvanced', '筛选条件', 'tune', '', '', v.advanced || v.have || v.mounted || v.hangar || v.space || v.trained || v.unfit ? 'chosen' : '')}</div>
  <div class="ft-line ft-pills">${['全部', '高槽', '中槽', '低槽', '改装', '无人机'].map((tag, i) => choice('ftBand', tag, `data-index="${i - 1}"`, v.band === i - 1)).join('')}</div>
  ${
    v.advanced
      ? `<div class="ft-options">${[
          ['mounted', '本舰已装', '所选舰型实际安装的装备，含停用件'],
          ['hangar', '本港机库', '只看停靠站机库中的散件'],
          ['have', '已有装备', '含本舰已装、本港机库、标配与可用旧许可'],
          ['trained', '技能满足'],
          ['space', '剩余资源可装'],
          ['unfit', '显示不适配'],
        ]
          .map(([key, text, hint]) => {
            const why =
              key === 'hangar' && !w.q.hangar && !v.hangar
                ? s.self.docked
                  ? '等待本港机库同步'
                  : '停靠后可查询'
                : ''
            return choice(
              'ftFilter',
              text,
              `data-name="${key}" aria-pressed="${!!v[key]}" ${why ? '' : 'title="' + (hint || text) + '"'}`,
              v[key],
              why,
            )
          })
          .join('')}</div>`
      : ''
  }</div>
 <div class="ft-scroll ft-products" data-key="products-${v.band}">${groups || `<div class="ft-help">没有符合条件的装备。${choice('ftClear', '清除筛选')}</div>`}</div>`
}
function ships(s, v, w) {
  return `<div class="ft-scroll" data-key="hulls">
 <div class="ft-section-title">舰船 <span class="grow"></span><small>可模拟未拥有舰型</small></div>
 ${s.catalog.hulls
   .map((h, i) => {
     const f = s.catalog.frames[i]
     return `<button class="ft-ship ${w.plan.hull === i ? 'chosen' : ''}" type="button" data-do="ftHull" data-index="${i}" title="${esc(h.lore)}">
  ${shipImg(i)}<span><b>${h.name} <em>${h.family}</em></b><small>${f.slots
    .slice(0, 3)
    .map((n, j) => slots[j][0] + n)
    .join(
      ' · ',
    )}　${i === s.brief.career.active ? '当前' : own(s.brief.career, i) ? '已拥有' : '模拟'}</small></span>${icon('right', 14)}</button>`
   })
   .join('')}
 <div class="ft-section-title">核心阵列</div>
 ${foundation.map((a, i) => `<button class="ft-ship ${w.plan.core === i ? 'chosen' : ''}" type="button" data-do="ftArray" data-index="${i}" title="${a[1]}">${icon('energy', 20)}<span><b>${a[0]}</b><small>${a[1]}</small></span>${s.self.blueprints & (1 << i) ? icon('check', 14) : ''}</button>`).join('')}
 </div><div class="ft-line ft-pad">${choice('ftBuyHull', '机库与采购') + choice('ftMakeCore', '核心升级')}</div>`
}
function designs(s, v, w) {
  const saved = s.brief.career.designs || []
  const line = (a) => {
    const p = readFit(s, a.code)
    if (!p) return ''
    const h = s.catalog.hulls[p.hull]
    return `<div class="ft-card ${a.code === w.q.code ? 'chosen' : ''}">
   <button type="button" class="ft-ship" data-do="ftUse" data-code="${esc(a.code)}" data-name="${esc(a.name)}" title="${esc(a.name)} · 点击模拟，不会购买">
   ${shipImg(p.hull)}<span><b>${esc(a.name)}</b><small>${h.name} · ${p.slots.filter(Boolean).length} 件${a.code.startsWith('SW1') ? ' · 旧版' : ''}</small></span></button>
   ${a.id ? iconBtn('ftDelete', '移除保存的方案', 'close', `data-id="${a.id}"`) : icon('right', 14)}</div>`
  }
  return `<div class="ft-scroll" data-key="designs">
  <div class="ft-section-title">我的装配方案<span class="grow"></span>${saved.length} / 12</div>
  ${saved.map(line).join('') || '<div class="ft-help">保存后，可在任何星系重新试装。</div>'}
  <div class="ft-section-title">推荐装配<span class="grow"></span><small>仅供模拟</small></div>
  ${recommendations(s).map(line).join('')}</div><div class="ft-pad ft-line">${choice('ftShare', '导入 / 导出') + choice('ftBlank', '空白装配')}</div>`
}
function sharing(s, v, w) {
  const match = s.brief.career.designs?.find((d) => d.code === w.q.code)
  return `<div class="ft-scroll ft-share" data-key="share">
 <form data-form="ftSave"><div class="ft-section-title">保存装配</div>
 <input id="ftName" maxlength="40" autocomplete="off" placeholder="方案名 · 最多 20 字" aria-label="方案名" value="${esc(match?.name || v.name)}">
 ${choice('ftSave', match ? '已保存' : '保存装配方案', '', false, match ? '方案已保存' : '', 'accent')}</form>
 <div class="ft-section-title">导入</div>
 <textarea id="ftPaste" maxlength="4096" rows="4" placeholder="粘贴装配清单或 SW1 / SW2 方案码" aria-label="导入清单" spellcheck="false">${esc(v.paste || '')}</textarea>
 ${choice('ftImport', '导入并模拟')}
 <div class="ft-section-title">导出</div>
 <input id="ftCode" data-key="${w.q.code}" readonly value="${w.q.code}" aria-label="分享码">
 <div class="ft-line">${choice('ftCopy', '复制方案码') + choice('ftCopyList', '复制清单')}</div>
 <textarea id="ftList" spellcheck="false" rows="11" data-key="text-${w.q.code}" readonly aria-label="装配清单">${esc(writeList(s, w.plan, v.name))}</textarea>
 <div class="ft-help">在聊天中发送方案码，其他驾驶员可直接试装。清单只识别本游戏的舰船与装备名。</div></div>`
}
function ammo(s, v, w) {
  const b = s.self.rack || {}
  return `<div class="ft-scroll" data-key="munitions">
 <div class="ft-section-title">频段 · 拖至主组或点选</div>
 ${s.catalog.lenses
   .map(
     (
       g,
       i,
     ) => `<button type="button" class="ft-ship ${i === w.plan.lens ? 'chosen' : ''}" draggable="true" data-do="ftLens" data-lens="${i}" title="设为整舰频段">${icon('flare', 21)}
 <span><b>${g.name}</b><small>强度 ${g.strength}% · 射程 ${g.span}% · 耗电 ${g.draw}%</small></span></button>`,
   )
   .join('')}
 <div class="ft-section-title">弹药及无人机</div>
 ${s.catalog.emitters
   .map((g, k) => {
     if (!g.magazine) return ''
     const loaded = w.plan.slots.flatMap((n, i) => (n && partNo(idOf(n)) === k ? [i] : []))
     const block = !s.self.docked
       ? '请先停靠'
       : !((b.owned || 0) & (1 << k))
         ? '先装配该型号'
         : s.self.credits < g.pack
           ? '余额不足'
           : ''
     return `<div class="ft-munition"><div class="ft-ship">${tile(k + 21)}<span><b>${g.name}</b><small>备舱 ${b.stock?.[k] || 0} · ${g.magazine} / 包 · ${fmt(g.reload / 5)} s</small></span></div>
 ${loaded
   .map((i) => {
     const { rounds, ticks } = feed(s, w.plan, i)
     return `<div class="ft-line">${labelOf(i)}<span class="grow"></span>${w.phys ? rounds + '/' + g.magazine : '试装'}${choice('ftSwitch', ticks ? '装填中' : '装填', `data-mode="refill" data-index="${i}"`, false, !w.phys ? '实装后可用' : ticks || rounds === g.magazine || !b.stock?.[k] ? '已满、备舱不足或正在装填' : '')}</div>`
   })
   .join('')}
 ${choice('ftSupply', '购入一包 · ' + num(g.pack) + ' CR', `data-index="${k}"`, false, block)}</div>`
   })
   .join('')}
 </div><div class="ft-line ft-pad">${choice('ftBattery', '回路详情') + choice('ftRefill', '全部装填', '', false, w.phys ? '' : '请先实装')}</div>`
}
export function inspect(s, v, w, full = false) {
  const { plan: p, fig: n, q, phys } = w
  const index = v.focus,
    raw = p.slots[index],
    slot = raw && idOf(raw) === v.part && v.onSlot,
    id = v.part,
    g = s.catalog.hardware[id]
  if (!id) return ''
  const req = missing(s, g),
    name = g.name,
    wrong = incompatibility(s, p.hull, id),
    state = slot ? modeName(g, w.mode[index]) : ''
  const chunks = description(s, p, id, w.rank, slot ? index : -1, n),
    mates = slot && phys ? teammates(s, p, index) : [index]
  const { label, detail, hint, demand, gap, quote } = supply(s, w, id)
  const note = hint.join('\n')
  const line = slot
    ? [labelOf(index), state, hotkey(index)].filter(Boolean).join(' · ')
    : slots[g.position] + ' · ' + g.category
  const issue = slot && w.original.issues.find((x) => x.i === index)
  const hot = !!(s.self.rack?.switches?.hot & (1 << index))
  const wear = phys && slot ? s.brief.career.equipment?.wear?.[p.hull]?.[index] || 0 : 0
  const effect = chunks.slice(2).find((a) => !a.startsWith('尚缺'))
  const cmd = (mode, text, why = '') =>
    choice('ftSwitch', text, `data-mode="${mode}" data-index="${index}"`, false, why)
  const pair = slot && !off(raw) && groupable(g) && p.slots.filter((a) => a === id).length > 1
  return `<div class="ft-info ${full ? 'is-full' : ''}" data-key="ft-info" data-selected="${id}">
 <button type="button" class="ft-name" data-do="ftDetail" title="${esc([...chunks, ...hint].join('\n'))}">${tile(id)}<span><b>${name}</b><small>${line}</small></span>${icon('info', 16)}</button>
 <div class="ft-price"><span>${resources(g, w.rank)}</span><b title="${esc(note)}">${full ? quote : label}</b></div>
 ${
   full
     ? `<div class="ft-explain"><div class="ft-supply">${detail.map((text) => `<div>${esc(text)}</div>`).join('')}</div>${chunks
         .slice(2)
         .map((c) => `<div>${esc(c)}</div>`)
         .join('')}${wear ? '热损伤 ' + wear + '%' : ''}</div>`
     : `<div class="ft-one" title="${esc(effect)}">${demand ? `<strong class="${gap ? 'short' : ''}">${demand}</strong>` : ''}${esc(effect || '被动装备')}</div>`
 }
 ${wrong || req || issue ? `<button type="button" class="ft-miss" data-do="${req ? 'ftSkill' : 'ftDetail'}">${esc(wrong || (req ? '需 ' + req + '　›' : issue.text))}</button>` : ''}
 <div class="ft-line">
 ${slot ? choice('ftRemove', '卸下', `data-index="${index}"`) : choice('ftAdd', '试装', `data-id="${id}"`, false, wrong, 'accent')}
 ${slot && index < 24 ? (phys && !v.sim ? cmd(off(raw) ? 'online' : 'offline', off(raw) ? '启用' : '停用') : choice('ftCycle', '切换状态')) : ''}
 ${choice('ftModel', v.preview === id ? '舰船' : '查看模型')}
 ${s.features?.equipmentMarket && q.stock[id] !== Infinity ? choice('ftMarket', icon('market', 14) + ' 市场', 'title="查看本港库存、区域价格和衍生型"') : ''}
 </div>
 ${
   full
     ? `<div class="ft-options">
 ${s.features?.equipmentMarket ? choice('ftCompare', icon('ruler', 14) + ' 属性比较') : ''}
 ${slot && partNo(raw) >= 0 && p.primary !== index + 1 ? (phys && !v.sim ? cmd('lead', '设为默认组') : choice('ftLead', '设为默认组')) : ''}
 ${slot && phys && !v.sim && pair ? cmd(mates.length > 1 ? 'split' : 'group', mates.length > 1 ? '解除编组' : '同型编组') : ''}
 ${slot && phys && !v.sim && g.active && index < 24 && !s.self.docked ? cmd(hot ? 'cool' : 'heat', hot ? '取消超载' : '超载') : ''}
 ${slot && phys && partNo(raw) >= 0 && s.catalog.emitters[partNo(raw)].magazine ? cmd('refill', '装填') : ''}
 ${slot && index !== 27 ? choice('ftDuplicate', '再装一件') : ''}
 ${slot && v.sim && index < 24 ? choice('ftReverse', '反向切换') : ''}
 ${g.requires ? choice('ftSkill', '查看技能') : ''}
 ${slot && phys && wear ? choice('ftService', '维修热损伤') : ''}
 </div>`
     : ''
 }</div>`
}
export function library(s, v, w) {
  return `<aside class="ft-library" data-key="library" data-zone="library">
 <div class="ft-switcher">${entries.map(([key, label]) => choice('ftPage', label, `data-name="${key}"`, v.pagelet === key || (key === 'plans' && v.pagelet === 'share'))).join('')}</div>
 ${{ gear, ships, plans: designs, ammo, share: sharing }[v.pagelet](s, v, w)}
 ${v.pagelet === 'gear' ? inspect(s, v, w) : ''}</aside>`
}
