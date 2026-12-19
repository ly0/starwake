import { icon, num, escapeHTML as esc } from './icons.js'
import { roman } from './ui.js'
import { books, queuedRanks, nextRequirement } from './education.js'
import { ledger, totalPoints } from './skillpoints.js'

const filters = [
  ['all', '全部'],
  ['missing', '需技能书'],
  ['studying', '队列中'],
  ['progress', '有进度'],
  ['ready', '可训练'],
  ['master', '已满级'],
]
export function skillLedger(s, v, { btn, key, pips, levelTag, timeline }) {
  const skills = s.catalog.skills,
    ranks = queuedRanks(s),
    now = s.now(),
    all = new Map()
  const c = s.brief.career
  const stats = skills.map((g, i) => {
    if (!all.has(g.group)) all.set(g.group, [])
    all.get(g.group).push(i)
    const a = books(s, i),
      p = ledger(s, i, now)
    const pending = ranks[i] > p.level,
      next = nextRequirement(s, i)
    const state = p.active
      ? p.paused
        ? '已暂停'
        : '训练中'
      : pending
        ? '排队至 ' + roman[ranks[i]]
        : p.partial
          ? '保留进度'
          : !a.known
            ? a.nearby
              ? '有书待注入'
              : '未注入'
            : p.level === 5
              ? '全部掌握'
              : next || (p.level ? '已学 ' + roman[p.level] : '已注入')
    const kinds = ['all']
    if (!a.known) kinds.push('missing')
    if (pending) kinds.push('studying')
    if (p.partial || p.active) kinds.push('progress')
    if (a.known && !next && ranks[i] < 5) kinds.push('ready')
    if (p.level === 5) kinds.push('master')
    return { ...p, state, kinds, pending, known: a.known }
  })
  const filter = v.ledgerFilter || 'all'
  const needle = (v.needle || '').trim().toLowerCase()
  const active = v.group
  const match = (i) => {
    const g = skills[i]
    return (
      stats[i].kinds.includes(filter) &&
      (!needle || [g.name, g.effect, g.group].join(' ').toLowerCase().includes(needle))
    )
  }
  const training = c.study?.[0]?.skill
  const info = (i) => {
    const g = skills[i],
      x = stats[i]
    const spend = x.known ? '技能详情' : '技能书'
    return `<div class="sk-card ${x.active ? 'learning' : ''}" data-key="sk-${i}">
    <button type="button" data-do="edPick" ${key(i)} class="ed-row sk-skill" draggable="true" title="${esc(g.effect + ' · ' + spend)}">
     <span class="sk-glyph">${icon(g.icon, 20)}</span>
     <span><b>${esc(g.name)}</b><small>${levelTag(s, i)}${esc(x.state)}</small></span>
     <span class="sk-results">${pips(s, i, 0, ranks[i])}<small><span data-skill-sp="${i}">${num(x.score)}</span> SP</small></span>
    </button>
    ${x.level < 5 && s.features?.studyPlans ? btn('edMakePlan', icon('plus', 13), key(i) + ' title="制定升级计划" aria-label="为' + esc(g.name) + '制定升级计划"', '', 'sk-plus') : ''}
    ${x.partial || x.active ? `<i class="sk-progress" data-skill-fill="${i}" style="width:${x.portion * 100}%"></i>` : ''}
   </div>`
  }
  const groupButtons = [],
    cards = []
  for (const [name, indices] of all) {
    const shown = indices.filter(match)
    groupButtons.push(
      btn(
        'edFamily',
        icon(skills[indices[0]].icon, 15) +
          esc(name) +
          `<span class="grow"></span>${shown.length} / ${indices.length}`,
        `data-name="${esc(name)}"`,
        '',
        name === active ? 'active' : '',
      ),
    )
    if (!shown.length || (active && name !== active)) continue
    const completed = indices.reduce((sum, k) => sum + c.ranks[k], 0)
    cards.push(`<div class="sk-group" data-key="table-${esc(name)}">
    <div class="ed-heading">${esc(name)}<span class="grow"></span><small>等级　${completed} / ${indices.length * 5}</small></div>
    <div class="sk-cards">${shown.map(info).join('')}</div>
   </div>`)
  }
  const tabs = [
    ['info', '技能总览'],
    ['queue', '训练队列 ' + (c.study?.length || 0)],
  ]
  return `<div class="academy sk-ledger" data-key="ledger-${esc(s.id)}" data-zone="${v.zone}">
 <div class="ed-mobile">${tabs.map(([k, n]) => btn('edZone', n, `data-name="${k}"`, '', v.zone === k ? 'active' : '')).join('')}</div>
 <div class="ed-info sk-body"><div class="sk-summary">
 <div class="sk-total">${icon('skills', 22)}<div><small>已获得的技能点</small><b><span data-skill-sp="all">${num(totalPoints(s, now))}</span> SP</b></div></div>
 <div><small>已注入</small><b>${stats.filter((x) => x.known).length} / ${skills.length}</b></div>
 <div><small>已学满</small><b>${stats.filter((x) => x.level === 5).length}</b></div>
 <div class="sk-active"><small>${training == null ? '队列空闲' : c.books?.paused ? '暂停中' : '训练中'}</small><b>${training == null ? '—' : esc(skills[training].name) + ' ' + roman[c.study[0].rank]}</b></div>
 </div><div class="sk-filters">
 <div class="ed-search">${icon('search', 15)}<input type="search" id="edSearch" data-key="catalog-${v.revision}" placeholder="搜索名称、分类或效果" aria-label="搜索全部技能" value="${esc(v.needle)}"></div>
 <select id="skCategory" aria-label="技能分类"><option value="">全部分类</option>${[...all.keys()].map((g) => `<option value="${esc(g)}"${active === g ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select>
 <div class="ed-pills">${filters.map(([k, n]) => btn('edFilterLedger', n, `data-name="${k}"`, '', filter === k ? 'active' : '')).join('')}</div>
 </div><div class="sk-lists">
 <div class="sk-groups ed-scroll">${btn('edFamily', icon('overview', 15) + '全部分类', 'data-name=""', '', active ? '' : 'active')}${groupButtons.join('')}</div>
 <div class="sk-deck ed-scroll" data-key="results-${esc(active || 'all')}-${filter}-${v.revision}">
 ${cards.join('') || `<div class="ed-idle">${icon('search', 26)}<span>没有匹配的技能</span>${btn('edLedgerReset', '清除筛选')}</div>`}
 </div></div>
 <div class="ed-foot">${icon('infoBook', 15)} 选择技能可查看训练条件与技能书。${s.features.studyPlans ? '点击 + 创建目标。' : ''}</div>
 </div>${timeline(s, v)}</div>`
}
