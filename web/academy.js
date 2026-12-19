import { icon, num, escapeHTML as esc } from './icons.js'
import { $, roman, timer, seconds, items } from './ui.js'
import { portName } from './galaxy.js'
import { go } from './controls.js'
import {
  books,
  bookCommand,
  studyCommand,
  injected,
  queuedRanks,
  pips,
  curriculum,
  nextRequirement,
  skillState,
} from './education.js'

import { displayPlans, goal, planAction } from './studyplan.js'
import { skillLedger } from './skillledger.js'
import { ledger, threshold } from './skillpoints.js'
function init(s, v) {
  if (v.academy === s.id) return
  v.academy = s.id
  const at = s.catalog.skills[v.item] ? v.item : 0
  const fresh = !v.explicitBook && !v.item && v.tab === 'books'
  const first = s.catalog.skills.findIndex((g, i) => {
    const a = books(s, i)
    return v.page === 'cargo' ? a.nearby || a.ports.length : !a.known
  })
  v.item = fresh && first >= 0 ? first : at
  v.locate = true
  v.needle = ''
  v.filter = v.page === 'cargo' && first >= 0 ? 'mine' : 'any'
  v.zone = 'info'
  v.hiddenGroups = {}
  v.level = 0
  v.section = v.tab === 'books' ? 'books' : 'training'
  v.alert = ''
  v.revision = 0
}
const btn = (op, label, attrs = '', why = '', cl = '') =>
  `<button type="button" data-do="${op}" ${attrs} class="ed-button ${cl}" ${why ? 'disabled title="' + esc(why) + '"' : ''}>${label}</button>`
const title = (label, right = '') =>
  `<div class="ed-heading">${label}<span class="grow"></span>${right}</div>`
const key = (i) => `data-i="${i}"`
const levelTag = (s, i, l = 1) => {
  const [kind, status] = skillState(s, i, l)
  return `<span class="ed-tag ${kind}" title="${status}">${kind === 'book' ? icon('infoBook', 15) : kind === 'ready' ? icon('check', 15) : kind === 'queued' ? icon('study', 15) : '<i></i>'}</span>`
}
function skillChip(g, i) {
  const tint = ['#9ad0e7', '#91bbcb', '#70cce2', '#bec7d7', '#efaa75', '#bc9fde', '#9dddd3'][i % 7]
  return `<div class="ed-chip" style="--chip:${tint}" aria-hidden="true"><svg viewBox="0 0 100 100" fill="none">
 <path d="M17 22 58 7l26 13 3 59-46 15L15 79Z" fill="#05111c" stroke="#405463" stroke-width="1.6"/>
 <path d="m17 22 24 12v56L17 77Z" fill="#1c354a" stroke="#6891a9"/>
 <path d="m17 22 41-14 25 12-42 14Z" fill="#43758b" stroke="#78a6b5"/>
 <path d="m22 23 36-12 18 9-35 11Z" fill="var(--chip)" opacity=".32"/>
 <path d="m41 34 43-14 2 57-45 14Z" fill="#0c2236" stroke="var(--chip)"/>
 <path d="m46 38 33-11 1 38-34 11Z" fill="var(--chip)" fill-opacity=".13" stroke="var(--chip)" stroke-opacity=".55"/>
 <path d="m52 82 26-8M23 30l12 5m-12-1 12 5m-12-1 12 5M21 71l14 7m-14-3 14 7" stroke="var(--chip)" stroke-width="2"/>
 <path d="M31 47v24M25 45v23" stroke="#0c1c2e" stroke-width="3"/>
 <path d="M31 55v10" stroke="#edac58" stroke-width="2"/>
 </svg><div>${icon(g.icon, 25)}</div></div>`
}
function browser(s, v) {
  const data = s.catalog.skills,
    ranks = queuedRanks(s),
    bins = new Map(),
    needle = v.needle.toLowerCase().trim()
  const c = s.brief.career
  for (const [i, g] of data.entries()) {
    const a = books(s, i)
    if (needle && ![g.name, g.effect, g.group].join(' ').toLowerCase().includes(needle)) continue
    if (
      (v.filter === 'missing' && a.known) ||
      (v.filter === 'mine' && !a.nearby && !a.ports.length) ||
      (v.filter === 'able' && (!a.known || ranks[i] >= 5 || nextRequirement(s, i)))
    )
      continue
    if (!bins.has(g.group)) bins.set(g.group, [])
    bins.get(g.group).push(i)
  }
  const rows = [...bins]
    .map(([name, ids]) => {
      const hidden = v.hiddenGroups[name] && !needle
      const block = ids
        .map((i) => {
          const g = data[i],
            a = books(s, i)
          let status = a.known ? (c.ranks[i] ? '已训练 ' + roman[c.ranks[i]] : '已注入') : '未注入'
          if (v.section === 'books')
            status = a.nearby
              ? '本地 ' + a.station + ' · 货舱 ' + a.cargo
              : a.ports.length
                ? '异地库存'
                : a.known
                  ? '已注入'
                  : num(a.fee) + ' CR'
          return `<button type="button" class="ed-row ${v.item === i ? 'selected' : ''}" data-key="s-${i}" data-do="edPick" ${key(i)} draggable="true" title="${esc(g.effect + ' · ' + status)}">
    ${levelTag(s, i)}<span><b>${g.name}</b><small>${status}</small></span>
    ${pips(s, i, 0, ranks[i])}</button>`
        })
        .join('')
      return `<div data-key="${esc(name)}" class="ed-school">
  <button type="button" class="ed-heading" data-do="edGroup" data-group="${esc(name)}" aria-expanded="${!hidden}">${icon(hidden ? 'right' : 'down', 13)}${name}
    <span class="grow"></span><small>${ids.filter((i) => injected(s, i)).length} / ${ids.length}</small></button><div ${hidden ? 'hidden' : ''}>${block}</div></div>`
    })
    .join('')
  return `<section class="ed-library" data-key="library">
 <div class="ed-search">${icon('search', 15)}
 <input type="search" id="edSearch" data-key="search-${v.revision}" autocomplete="off" aria-label="搜索技能" maxlength="60" value="${esc(v.needle)}" placeholder="搜索技能或效果"></div>
 <div class="ed-pills">${[
   ['any', '全部'],
   ['able', '可训练'],
   ['missing', '未注入'],
   ['mine', '有书'],
 ]
   .map(([k, name]) => btn('edFilter', name, `data-filter="${k}"`, '', k === v.filter ? 'active' : ''))
   .join('')}</div>
 <div class="ed-scroll">${rows || `<div class="ed-note">没有符合条件的技能。${btn('edReset', '显示全部')}</div>`}</div>
 <div class="ed-foot">${icon('infoBook', 15)} 已注入 ${data.filter((_, i) => injected(s, i)).length} / ${data.length}<span class="grow"></span>${c.ranks.reduce((a, n) => a + n, 0)} / ${data.length * 5} 级</div>
 </section>`
}
function requirementList(s, i, prefix = []) {
  const g = s.catalog.skills[i]
  return (g.prerequisites || [])
    .map(([id, r]) => {
      const name = s.catalog.skills[id].name,
        [kind, line] = skillState(s, id, r)
      return (
        `<button type="button" class="ed-require" style="padding-left:${8 + prefix.length * 16}px" data-do="edPick" ${key(id)}>
   ${levelTag(s, id, r)}<span>${name} ${roman[r]}</span><em class="${kind}">${line}</em>${pips(s, id, r)}${icon('right', 12)}</button>` +
        requirementList(s, id, [...prefix, id])
      )
    })
    .join('')
}
function acquisition(s, v, i) {
  const a = books(s, i)
  const book = (mode, name, qty, why = '', cl = '') =>
    btn('edBook', name + (qty ? '　' + num(qty) + ' CR' : ''), `data-mode="${mode}" ${key(i)}`, why, cl)
  const fail = (price) => (s.self.credits < price ? '余额不足' : '')
  const direct = nextRequirement(s, i)
  const market = book(
    'buy',
    a.sale ? '学宫购书 −15%' : '在本站购买',
    a.fee,
    !s.self.docked ? '停靠后可购买实体书' : fail(a.fee),
  )
  const sources = []
  if (a.station) {
    sources.push(`<div data-key="station" class="ed-stack" draggable="true" data-copy="depot" ${key(i)}>
  <div class="ed-data">${icon('station', 16)} 本地机库 <b>× ${a.station}</b> <span class="grow"></span>${book('load', '装入货舱', 0, items(s.self) >= s.self.capacity ? '货舱已满' : '')}</div>
  ${a.known ? '' : `<div class="ed-line">${book('depot', '注入技能', 0, '', 'prime')}${book('trainDepot', '注入并训练', 0, direct)}</div>`}
  </div>`)
  }
  if (a.cargo) {
    sources.push(`<div data-key="hold" class="ed-stack" draggable="true" data-copy="hold" ${key(i)}>
  <div class="ed-data">${icon('cargo', 16)} 舰船货舱 <b>× ${a.cargo}</b><span class="grow"></span>${book('store', '存入机库', 0, s.self.docked ? '' : '停靠后存入机库')}</div>
  ${a.known ? '' : `<div class="ed-line">${book('hold', '注入技能', 0, '', 'prime')}${book('trainHold', '注入并训练', 0, direct)}</div>`}
  </div>`)
  }
  const remote = a.ports
    .map(
      (p) =>
        `<button type="button" class="ed-data" data-do="edPort" ${key(p.id)}>${icon('station', 14)} ${esc(portName(p.id))} <span class="grow"></span>× ${p.count} ${icon('right', 13)}</button>`,
    )
    .join('')
  if (a.known && v.section !== 'books' && !a.nearby && !a.ports.length) return ''
  return `<div class="ed-shop" data-key="store-${i}">
 ${title(icon('infoBook', 15) + ' 技能书', s.features?.shipMarket ? go('market','技能书玩家订单 ↗',{tab:'parcel',parcelKey:10+i},'ed-btn') : '<small>每本 1 m³</small>')}
 ${sources.join('')}${remote}
 ${
   !a.known
     ? `<div class="ed-line">${market}${book('direct', '购买并注入', a.direct, fail(a.direct), a.nearby ? '' : 'prime')}</div>
 <div class="ed-note">${a.nearby ? '已有可用技能书，可直接注入。' : ''}本站购书存入本地机库。远程购买按标准价格加收 30%，直接注入至 0 级。${direct ? '前置要求只限制训练。' : ''}</div>`
     : `<div class="ed-note">已掌握该技能，后续训练不再需要技能书。</div>`
 }</div>`
}
function training(s, v, i) {
  const c = s.brief.career,
    skill = s.catalog.skills[i],
    ranks = queuedRanks(s),
    current = c.ranks[i],
    rank = ranks[i],
    owned = injected(s, i)
  const next = rank + 1,
    end = Math.min(5, Math.max(next, v.level || 0))
  const plan = curriculum(s, i, end)
  const pending = nextRequirement(s, i)
  const kind = pending ? 'path' : end > next ? 'level' : 'next'
  const hint = plan.lacks.map((j) => s.catalog.skills[j].name)
  const label = rank >= 5 ? '已排至 V' : kind === 'path' ? '前置技能一起加入队列' : '训练至 ' + roman[end]
  const blocked = !owned
    ? '请先注入技能书'
    : rank >= 5
      ? '已满级或已排满'
      : hint.length
        ? '需要先注入 ' + hint.join('、')
        : ''
  const rows = Array.from({ length: 5 }, (_, h) => {
    const n = h + 1,
      progress = n === current + 1 ? c.books?.progress?.[i] || 0 : 0
    const state =
      n <= current ? '已掌握' : n <= rank ? '已排队' : !owned ? '需技能书' : n === next ? '下一级' : '计划'
    return `<button type="button" class="ed-level ${n === end && n > rank ? 'selected' : ''}" data-do="edLevel" ${key(n)} ${n <= rank ? 'disabled' : ''}>
    <b>${roman[n]}</b><small class="ed-rank-cost">${num(threshold(skill, n))} SP</small><span>${seconds(skill.seconds * n * n - progress)}</span>
    <em>${state}</em></button>`
  }).join('')
  const command = btn('train', label, `data-mode="${kind}" data-level="${end}" ${key(i)}`, blocked, 'prime')
  const firstMissing = plan.lacks.find((j) => j !== i)
  return `<section class="ed-program">
 ${title(icon('skills', 15) + ' 技能等级', pips(s, i, end, rank))}
 <div class="ed-levels">${rows}</div>
 ${rank < 5 ? `<div class="ed-summary"><span>${plan.jobs.length} 项　${seconds(plan.total)}</span><span class="grow"></span><span>训练费用　0 CR</span></div>` : ''}
 ${rank < 5 && s.features?.studyPlans ? `<div class="ed-line">${owned ? command : ''}${btn('edMakePlan', icon('study', 14) + ' 制定计划', key(i) + ' data-level="' + end + '"')}</div>` : owned && rank < 5 ? `<div class="ed-line">${command}</div>` : ''}
 ${firstMissing != null ? btn('edPick', '先获取 ' + esc(s.catalog.skills[firstMissing].name) + ' 技能书　›', key(firstMissing), '', 'missing') : ''}
 ${pending || (blocked && !owned) ? `<div class="ed-note">${esc(pending || blocked)}${pending && owned ? ' · 队列中将按顺序训练。' : ''}</div>` : ''}
 </section>`
}
function info(s, v) {
  const i = v.item,
    c = s.brief.career,
    g = s.catalog.skills[i],
    a = books(s, i)
  const head = c.ranks[i] ? roman[c.ranks[i]] : '0'
  const requirements = requirementList(s, i)
  const enabled =
    s.catalog.hardware?.flatMap((k, j) =>
      k.requires?.[0] === i ? [btn('edGear', k.name + ' ' + roman[k.requires[1]] + '　›', key(j))] : [],
    ) || []
  const unlock = s.catalog.skills.flatMap((k, j) =>
    k.prerequisites?.some(([n]) => n === i) ? [btn('edPick', k.name + '　›', key(j))] : [],
  )
  const next = training(s, v, i),
    buy = acquisition(s, v, i)
  return `<section class="ed-info ed-scroll" data-key="info-${i}">
 <div class="ed-hero">
 ${skillChip(g, i)}
 <div><small>${g.group}　/　${a.known ? (g.starter ? '基础技能' : '已注入') : '需技能书'}</small>
 <h3>${g.name}<em>${head}</em></h3>
 <div>${esc(g.effect)}</div>
 <div class="ed-score" title="按服务器上的等级及本级进度换算，部分进度可以保留"><span data-skill-sp="${i}">${num(ledger(s, i).score)}</span> / ${num(threshold(g, Math.min(5, c.ranks[i] + 1)))} SP　·　${g.trainingFactor || 1}×</div></div></div>
 ${!a.known || v.section === 'books' ? buy + next : next + buy}
 ${requirements ? title(icon('overview', 15) + ' 训练前置', '<small>满足后可训练</small>') + requirements : ''}
 ${enabled.length || unlock.length ? title(icon('tune', 15) + ' 相关装备和技能') + '<div class="ed-links">' + enabled.join('') + unlock.join('') + '</div>' : ''}
 <div class="ed-note ed-end">每项技能只需注入一次。拖动技能或实体书到队列中添加训练，离线期间仍会继续。暂停或移除当前项目可保留进度。</div>
 </section>`
}
function timeline(s, v) {
  const c = s.brief.career,
    b = c.books || {},
    q = c.study || [],
    paused = b.paused || 0
  const left = (t) => (paused ? seconds(t - paused) : timer(t, '完成'))
  const list = q
    .map((job, i) => {
      const g = s.catalog.skills[job.skill],
        span = job.end - job.start
      const done = b.progress?.[job.skill] || 0
      const start = job.start - (job.rank === 1 + c.ranks[job.skill] ? done : 0)
      const fill = i
        ? ''
        : paused
          ? `<i style="width:${((paused - start) * 100) / (job.end - start)}%"></i>`
          : `<i data-fill="${job.end}" data-start="${start}"></i>`
      const rev = `data-rev="${b.order || 0}"`
      return `<div class="ed-lesson ${i === 0 ? 'training' : ''}" data-key="lesson-${job.skill}-${job.rank}" data-row="${i}" draggable="true">
   <button type="button" data-do="edPick" ${key(job.skill)} class="ed-course">${icon(g.icon, 18)}
    <span><b>${g.name}　${roman[job.rank]}</b><small>${i ? '等待' : paused ? '已暂停' : '训练中'}　${i ? seconds(span) : left(job.end)}${job.cost ? ' · 旧课程' : ''}</small></span></button>
   <div class="ed-arrows">
    ${i ? btn('edMove', icon('up', 14), key(i) + ' data-delta="-1" ' + rev + ' title="上移"') : ''}
    ${i + 1 < q.length ? btn('edMove', icon('down', 14), key(i) + ' data-delta="1" ' + rev + ' title="下移"') : ''}
   </div>
   ${btn(i === q.length - 1 ? 'untrain' : 'edRemove', icon('close', 15), key(i) + ' ' + rev + ' title="移出队列"')}
   ${fill}
  </div>`
    })
    .join('')
  const label = paused ? '继续训练' : '暂停训练'
  const bar = `<div class="ed-brief"><div>${icon(paused ? 'pause' : 'study', 20)}<span>${paused ? '暂停中' : q.length ? '剩余时间' : '暂无训练'}<b>${q.length ? left(q.at(-1).end) : '队列空闲'}</b></span></div>
 ${btn('edPause', icon(paused ? 'play' : 'pause', 14) + label, `data-mode="${paused ? 'resume' : 'pause'}"`, q.length ? '' : '队列空闲')}</div>`
  return `<aside class="ed-queue" data-key="queue" data-queue>
 ${title('训练队列', '<span>' + q.length + ' / 150</span>')}
 ${bar}
 <div class="ed-scroll" data-key="schedule">${list || `<div class="ed-idle">${icon('skills', 44)}<b>添加技能开始训练</b><span>拖入技能或选中等级后加入队列</span></div>`}</div>
 <div class="ed-foot">${icon('study', 15)} 第一个项目完成后自动训练下一项</div>
 </aside>`
}
export function render(s, v) {
  init(s, v)
  if (v.tab === 'ranks') return skillLedger(s, v, { btn, key, pips, levelTag, timeline })
  if (v.tab === 'plans') {
    const tabs = [
      ['browse', '技能目录'],
      ['info', '计划目标'],
      ['queue', '购书与排队'],
    ]
    const nav = tabs
      .map(([k, name]) => btn('edZone', name, `data-name="${k}"`, '', v.zone === k ? 'active' : ''))
      .join('')
    return displayPlans(s, v, browser(s, v), nav)
  }
  const tabs = [
    ['browse', '技能目录'],
    ['info', '详情'],
    ['queue', '队列 ' + (s.brief.career.study?.length || 0)],
  ]
  return `<div class="academy" data-key="academy-${esc(s.id)}" data-zone="${v.zone}">
 <div class="ed-mobile">${tabs.map(([k, name]) => btn('edZone', name, `data-name="${k}"`, '', v.zone === k ? 'active' : '')).join('')}</div>
 ${browser(s, v)}${info(s, v)}${timeline(s, v)}</div>`
}

function enroll(ctx, i, mode) {
  const { v, s, confirm, commit } = ctx
  const g = s.catalog.skills[i],
    a = books(s, i),
    cmd = bookCommand(s, i, mode)
  const doIt = () => {
    if (s.id === v.academy) commit(cmd)
  }
  if (mode === 'load' || mode === 'store') return doIt()
  const shop = mode === 'buy'
  const paid = cmd.price > 0
  const training = ['enroll', 'trainDepot', 'trainHold'].includes(mode)
  const inventory = a.nearby && paid ? '已有 ' + a.nearby + ' 本可用技能书。' : ''
  const place = mode === 'depot' || mode === 'trainDepot' ? '当地机库' : '舰船货舱'
  const info = shop
    ? '购入 1 本，' +
      (a.sale ? '已享受学宫折扣。' : '') +
      '交付至 ' +
      portName(a.local) +
      ' 的机库。不会立即注入。'
    : (paid ? '按标准书价加收 30% 立即注入。' : '消耗' + place + '中的 1 本技能书。') +
      (training ? '同时将 I 级加入训练队列。' : '注入后为 0 级，可随时加入训练队列。')
  const label = shop ? '购买技能书' : training ? '注入并训练' : paid ? '购买并注入' : '注入技能'
  confirm(
    label + ' · ' + g.name,
    inventory + info + (paid ? ' 共 ' + num(cmd.price) + ' CR。' : ''),
    doIt,
    label,
  )
}
function learn(ctx, i, target, mode) {
  const { s, v, commit, confirm, toast } = ctx
  if (!injected(s, i)) {
    const a = books(s, i)
    if (a.nearby && !nextRequirement(s, i)) return enroll(ctx, i, a.station ? 'trainDepot' : 'trainHold')
    return action('edPick', { i }, ctx)
  }
  const plan = curriculum(s, i, target)
  if (plan.lacks.length) {
    action('edPick', { i: plan.lacks[0] }, ctx)
    return toast('请先注入 ' + s.catalog.skills[plan.lacks[0]].name, false)
  }
  if (!plan.jobs.length) return toast('该等级已训练或已排队', false)
  const cmd = studyCommand(s, mode, i, target || 0)
  const doIt = () => {
    if (v.academy === s.id) commit(cmd)
  }
  if (plan.jobs.length === 1) return doIt()
  const list = plan.jobs.map((a) => a.name + ' ' + roman[a.rank]).join('、')
  confirm(
    '加入 ' + plan.jobs.length + ' 项训练',
    list + '。预计 ' + seconds(plan.total) + '。已注入的技能无需再次付费。',
    doIt,
    '加入队列',
  )
}
export function action(op, d, ctx, ev = {}) {
  const { s, v, confirm, refresh, commit, open } = ctx,
    i = Number(d.i ?? v.item)
  const q = s.brief.career.study || [],
    b = s.brief.career.books || {}
  if (d.rev != null && +d.rev !== (b.order || 0)) return
  if (v.tab === 'plans' && op.startsWith('sp')) return planAction(op, d, ctx)
  switch (op) {
    case 'edZone':
      v.zone = d.name
      v.locate = d.name === 'browse'
      break
    case 'edFilterLedger':
      v.ledgerFilter = d.name
      break
    case 'edFamily':
      v.group = d.name
      break
    case 'edLedgerReset':
      v.needle = ''
      v.revision++
      v.ledgerFilter = 'all'
      v.group = ''
      break
    case 'edMakePlan': {
      const rank = Math.min(5, Math.max(+d.level || 0, queuedRanks(s)[i] + 1))
      return open('skills', {
        tab: 'plans',
        item: i,
        goals: [{ skill: i, rank }],
        planName: s.catalog.skills[i].name + ' ' + roman[rank],
      })
    }
    case 'edPick':
      if (v.tab === 'ranks')
        return open('skills', { tab: injected(s, i) ? 'queue' : 'books', item: i, explicitBook: true })
      v.item = i
      v.level = 0
      v.zone = 'info'
      v.locate = true
      if (!$('.ed-row[data-i="' + i + '"]')) {
        v.needle = ''
        v.filter = 'any'
        v.revision++
        v.hiddenGroups[s.catalog.skills[i].group] = false
      }
      if (v.tab === 'plans') v.library = false
      if (ev.detail === 2) return v.tab === 'plans' ? goal(ctx, i) : learn(ctx, i, 0, 'path')
      break
    case 'edGroup':
      v.hiddenGroups[d.group] = !v.hiddenGroups[d.group]
      break
    case 'edFilter':
      v.filter = d.filter
      break
    case 'edReset':
      v.filter = 'any'
      v.needle = ''
      v.revision++
      v.hiddenGroups = {}
      break
    case 'edGear':
      return open('ship', { tab: 'outfit', equipment: i })
    case 'edPort':
      return open('map', { tab: 'planner', item: i, berth: true })
    case 'edLevel':
      v.level = i
      break
    case 'edBook':
      return enroll(ctx, i, d.mode)
    case 'train':
      return learn(ctx, i, +d.level || 0, d.mode || 'next')
    case 'edPause':
      return commit(studyCommand(s, d.mode))
    case 'edMove':
      return commit(studyCommand(s, 'move', 0, i + Number(d.delta), i))
    case 'untrain':
    case 'edRemove': {
      const j = q[i]
      if (!j) return
      const cmd = studyCommand(s, 'remove', 0, 0, i)
      const time = j.cost ? '旧版已预付课程按未学习时长退款。' : '技能和已完成的训练进度都会保留。'
      return confirm(
        '移出训练队列',
        '移除 ' + s.catalog.skills[j.skill].name + ' ' + roman[j.rank] + '？' + time,
        () => {
          if (s.id === v.academy) commit(cmd)
        },
        '移出',
      )
    }
    default:
      return
  }
  refresh()
}
export function input(el, { v, refresh }, event) {
  if (event === 'change' && el.id === 'skCategory') {
    v.group = el.value
    return refresh()
  }
  if (event === 'input' && el.id === 'spName') {
    v.planName = el.value
    return
  }
  if (event === 'input' && el.id === 'spImport') {
    v.importText = el.value
    return
  }
  if (el.id !== 'edSearch' || event !== 'input') return
  v.needle = el.value
  refresh()
}
export function after(ctx) {
  const root = $('.academy')
  if (!root) return
  const { v, s } = ctx
  if (v.locate) {
    const row = root.querySelector('.ed-row[data-i="' + v.item + '"]')
    if (row?.offsetHeight) row.scrollIntoView({ block: 'nearest' })
    v.locate = false
  }
  if (v.stash) {
    const mode = v.stash
    v.stash = null
    const a = books(s, v.item)
    if (!a.known && (mode === 'hold' ? a.cargo : a.station && a.local === v.port)) enroll(ctx, v.item, mode)
  }
  if (root._academy) {
    root._academy = ctx
    return
  }
  root._academy = ctx
  let source
  function cleanup() {
    source = null
    root.querySelectorAll('.ed-over').forEach((el) => el.classList.remove('ed-over'))
  }
  root.addEventListener('contextmenu', (ev) => {
    const stack = ev.target.closest('[data-copy]')
    if (stack) {
      ev.preventDefault()
      if (!injected(root._academy.s, +stack.dataset.i))
        enroll(root._academy, +stack.dataset.i, stack.dataset.copy)
      else root._academy.toast('已经注入过这项技能', false)
      return
    }
    const row = ev.target.closest('.ed-row')
    if (row) {
      ev.preventDefault()
      if (root._academy.v.tab === 'plans') return goal(root._academy, +row.dataset.i)
      learn(root._academy, +row.dataset.i, 0, 'path')
    }
  })
  root.addEventListener('dragstart', (ev) => {
    const a = ev.target.closest('[draggable=true]')
    if (!a || !ev.dataTransfer) return
    source = { ...a.dataset, rev: root._academy.s.brief.career.books?.order || 0 }
    ev.dataTransfer.setData('text/plain', a.innerText)
    ev.dataTransfer.effectAllowed = 'copyMove'
  })
  root.addEventListener('dragover', (ev) => {
    const a = ev.target.closest('[data-row],[data-queue]')
    if (!a || !source) return
    ev.preventDefault()
    ev.dataTransfer.dropEffect = source.row != null ? 'move' : 'copy'
    for (const x of root.querySelectorAll('.ed-over')) if (x !== a) x.classList.remove('ed-over')
    a.classList.add('ed-over')
  })
  root.addEventListener('dragend', cleanup)
  root.addEventListener('drop', (ev) => {
    const a = ev.target.closest('[data-row],[data-queue]')
    if (!a || !source) return cleanup()
    ev.preventDefault()
    const { s, commit } = root._academy,
      { row, i, copy, rev } = source
    cleanup()
    if (rev !== (s.brief.career.books?.order || 0)) return
    if (root._academy.v.tab === 'plans') return goal(root._academy, +i)
    if (row != null) {
      const n = +(a.dataset.row ?? s.brief.career.study.length - 1)
      if (n !== +row) commit(studyCommand(s, 'move', 0, n, +row))
      return
    }
    if (copy != null && !injected(s, +i)) {
      if (nextRequirement(s, +i)) return enroll(root._academy, +i, copy)
      return enroll(root._academy, +i, copy === 'depot' ? 'trainDepot' : 'trainHold')
    }
    learn(root._academy, +i, 0, 'path')
  })
}
