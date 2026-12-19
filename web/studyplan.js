import { icon, num, escapeHTML as esc } from './icons.js'
import { $, roman, seconds } from './ui.js'
import { books, planLevels, queuedRanks, studyCommand } from './education.js'
import { projection } from './fitcourses.js'
import { fmt } from './fitphysics.js'

// Drafts are free. A quote covers only the courses not already in the
// queue, including any prerequisite levels shared by several goals.
const labels = { depot: '本地机库', hold: '舰船货舱', remote: '远程购买' }
const same = (x, y) =>
  x.length === y.length && x.every((g, j) => g.skill === y[j].skill && g.rank === y[j].rank)
const plans = (s) => s.brief.career.books?.plans || []
const selected = (s, v) => plans(s).find((p) => same(p.goals, v.goals))
const label = (s, g) => s.catalog.skills[g.skill].name + ' ' + roman[g.rank]
const button = (op, title, attrs = '', cl = '', why = '') =>
  `<button type="button" class="ed-button ${cl}" data-do="${op}" ${attrs} ${why ? 'disabled title="' + esc(why) + '"' : ''}>${title}</button>`
const byId = (i) => `data-i="${i}"`
const note = (t, cl = '') => `<div class="ed-note ${cl}">${t}</div>`
const head = (txt, rest = '') => `<div class="ed-heading">${txt}<span class="grow"></span>${rest}</div>`

function initialize(s, v) {
  if (v.planOwner === s.id) return
  const init = !v.planOwner && v.goals
  v.planOwner = s.id
  v.goals = init ? v.goals.map((g) => ({ ...g })) : []
  v.planName = init ? v.planName : ''
  v.fromShip = init ? v.fromShip : ''
  v.routes = init ? v.routes : null
  if (
    v.routes?.length === 2 &&
    planned(s, v.goals).price > s.self.credits &&
    planned(s, v.routes[1]).price <= s.self.credits
  )
    v.goals = v.routes[1].map((g) => ({ ...g }))
  v.library = plans(s).length > 0 && !init
  v.importText = ''
  v.planSerial = 0
}
export function planned(s, goals) {
  const { jobs, lacks, total } = planLevels(s, goals)
  const training = { goals: goals.map((g) => ({ ...g })), depot: 0, hold: 0, remote: 0 }
  let price = 0
  const missing = lacks.map((i) => {
    const a = books(s, i)
    const src = a.station ? 'depot' : a.cargo ? 'hold' : 'remote'
    training[src] |= 1 << i
    const amount = src === 'remote' ? a.direct : 0
    price += amount
    return { i, src, amount, away: a.ports.length > 0 }
  })
  const command = {
    ...studyCommand(s, 'applyPlan'),
    training,
    price,
    origin: s.scene.sector.id + 1,
    slot: s.scene.sector.orbit || 0,
    value: jobs.length,
  }
  return { jobs, total, missing, price, command }
}
export function parseGoals(s, text) {
  const goals = []
  const find = new Map(s.catalog.skills.map((g, i) => [g.name.toLocaleLowerCase(), i]))
  const lines = text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
  if (!lines.length) return { error: '请先粘贴技能和等级，每行一项' }
  for (const line of lines) {
    const parts = line.match(/^(.+?)\s+([1-5]|I|II|III|IV|V)$/i)
    const skill = parts ? find.get(parts[1].trim().toLocaleLowerCase()) : null
    if (skill == null) return { error: '无法识别「' + line.slice(0, 36) + '」' }
    const rank = Number(parts[2]) || roman.indexOf(parts[2].toUpperCase())
    if (rank < 1 || rank > 5) return { error: '等级应在 I 到 V 之间' }
    const same = goals.find((x) => x.skill === skill)
    if (same) same.rank = Math.max(same.rank, rank)
    else goals.push({ skill, rank })
  }
  return { goals }
}
function savedPlans(s, v) {
  const rows = plans(s)
    .map((a) => {
      const q = planned(s, a.goals)
      const n = a.goals.filter((g) => s.brief.career.ranks[g.skill] >= g.rank).length
      return `<div class="sp-record" data-key="p-${a.id}"><button type="button" data-do="spLoad" ${byId(a.id)}><span>${icon('study', 18)}</span>
   <span><b>${esc(a.name)}</b><small>完成 ${n} / ${a.goals.length}　${q.jobs.length ? '还需排入 ' + seconds(q.total) : n === a.goals.length ? '已完成' : '已在队列'}</small></span>${icon('right', 14)}</button>
   ${button('spDelete', icon('close', 14), byId(a.id) + ' title="删除计划"', 'sp-icon')}</div>`
    })
    .join('')
  const lines = v.goals.map((g) => label(s, g)).join('\n')
  return `<section class="ed-info ed-scroll sp-editor" data-key="archive">
  ${head('个人计划　' + plans(s).length + '/10', button('spEdit', '返回编辑'))}
  ${rows || note('计划会随角色保存。加载或分享计划不会开始训练。')}
  <div class="sp-block">${button('spNew', '新建计划') + button('spEdit', '继续编辑')}</div>
  ${head('导入技能目标')}
  <div class="sp-block"><textarea id="spImport" aria-label="导入技能目标" maxlength="3000" placeholder="航行学 III&#10;CPU 管理学 II">${esc(v.importText)}</textarea>
   ${button('spRead', '导入至草稿', '', 'prime')}</div>
  ${head('导出技能目标')}
  <div class="sp-block"><textarea id="spExport" aria-label="导出技能目标" readonly data-key="${esc(lines)}">${esc(lines)}</textarea>
   ${button('spCopy', '复制目标', '', '', lines ? '' : '尚无技能目标')}</div>
 </section>`
}
function editor(s, v, q) {
  if (v.library) return savedPlans(s, v)
  const draft = selected(s, v)
  const current = s.brief.career.ranks,
    queued = queuedRanks(s)
  const g = s.catalog.skills[v.item]
  const focus = v.goals.find((x) => x.skill === v.item)
  const choice = focus?.rank || Math.min(5, queued[v.item] + 1)
  const buttons = [1, 2, 3, 4, 5]
    .map((k) =>
      button(
        'spSet',
        roman[k],
        byId(k) + ' aria-label="规划 ' + g.name + ' ' + roman[k] + '"',
        focus?.rank === k ? 'active' : k === choice ? 'hint' : '',
      ),
    )
    .join('')
  const rows = v.goals
    .map(({ skill: i, rank }, j) => {
      const level = current[i]
      const stage =
        level >= rank ? '已完成' : queued[i] >= rank ? '已排队' : books(s, i).known ? '已注入' : '需技能书'
      const show = level ? '已学 ' + roman[level] : level === 0 ? '0 级' : ''
      return `<div class="sp-goal ${v.item === i ? 'marked' : ''}" data-key="goal-${i}">
   <button type="button" data-do="edPick" ${byId(i)}><em>${j + 1}</em>${icon(s.catalog.skills[i].icon, 17)}
     <span><b>${s.catalog.skills[i].name}　${roman[rank]}</b><small>${show} · ${stage}</small></span></button>
   ${button('spUp', icon('up', 12), byId(j) + ' title="优先训练"', 'sp-icon', j ? '' : '首项目标')}
   ${button('spDown', icon('down', 12), byId(j) + ' title="稍后训练"', 'sp-icon', j < v.goals.length - 1 ? '' : '末项目标')}
   ${button('spRemove', icon('close', 12), byId(j) + ' title="移除目标"', 'sp-icon')}
  </div>`
    })
    .join('')
  return `<section class="ed-info sp-editor" data-key="goals" data-queue>
  ${head((v.fromShip ? '装配所需技能' : '技能目标') + ' · ' + v.goals.length, button('spLibrary', icon('infoBook', 14) + ' 个人计划'))}
  <div class="sp-name"><input id="spName" data-key="name-${v.planSerial}" placeholder="为计划命名" aria-label="技能计划名称" maxlength="40" autocomplete="off" value="${esc(v.planName)}">
  ${button('spSave', draft ? '已保存' : '保存', '', '', draft ? '已保存为 ' + draft.name : !v.goals.length ? '请先选择目标' : '')}</div>
  <div class="sp-skill"><span>${icon(g.icon, 26)}</span><div><b>${esc(g.name)}</b><small>${esc(g.effect)}</small></div>
    ${button('spInfo', '技能详情', byId(v.item))}</div>
  <div class="sp-levels"><span>目标等级</span>${buttons}</div>
  <div class="ed-scroll sp-goals" data-key="goal-list">${rows || `<div class="ed-idle">${icon('skills', 41)}<b>点选目标等级，整理个人计划</b><span>也可以将技能拖到这里</span></div>`}</div>
  <div class="sp-base">${v.fromShip ? button('back', icon('left', 12) + ' 返回装配') : button('spLibrary', '导入 / 导出')}
   <span class="grow"></span>${button('spNew', '清空草稿', '', '', !rows ? '暂无目标' : '')}</div>
 </section>`
}
function addQueue(s, v, q) {
  const c = s.brief.career
  const blocked = !q.jobs.length
    ? v.goals.length
      ? '已学会或已在队列'
      : '还没有技能目标'
    : q.price > s.self.credits
      ? '余额不足'
      : q.jobs.length + (c.study?.length || 0) > 150
        ? '队列空间不足'
        : ''
  const list = q.jobs
    .map(
      (a) => `<button type="button" data-do="edPick" ${byId(a.i)} class="sp-job">
   ${icon(s.catalog.skills[a.i].icon, 16)}<b>${esc(a.name)} ${roman[a.rank]}</b><span class="grow"></span><small>${seconds(a.duration)}</small></button>`,
    )
    .join('')
  const bill = q.missing
    .map(
      (a) => `<button type="button" class="sp-purchase" data-do="spBook" ${byId(a.i)}>
   ${icon('infoBook', 15)}<span>${s.catalog.skills[a.i].name}<small>${labels[a.src]}${a.away && a.amount ? ' · 异地有书' : ''}</small></span><span class="grow"></span>
   <b>${a.amount ? num(a.amount) + ' CR' : '× 1'}</b></button>`,
    )
    .join('')
  const progress = v.goals.filter((g) => s.brief.career.ranks[g.skill] >= g.rank).length
  const done = !q.jobs.length && v.goals.length
  const next = (c.study || []).length
  const when = c.books?.paused ? '当前队列已暂停' : next ? '追加到队尾' : '确认后开始训练'
  return `<aside class="ed-queue sp-quote" data-key="estimate" data-queue>
   ${head('将追加 ' + q.jobs.length + ' 项', icon('study', 14) + seconds(q.total))}
   <div class="ed-scroll" data-key="invoice">
   ${fitForecast(s, v, q)}
   ${q.missing.length ? head('待注入技能书 · ' + q.missing.length) + bill + note('优先用机库和货舱中的书。远程直购加收 30%，可点技能书查看本站价。') : ''}
   ${list ? head('训练顺序 · 含前置技能') + list : note(done ? '目标完成 ' + progress + ' / ' + v.goals.length : '选取技能后，自动补齐前置并跳过已学和已排队的等级。')}
   </div>
   <div class="sp-check">
    <div>技能书合计<span class="grow"></span><b>${num(q.price)} CR</b></div>
    <small>${blocked || when}　·　队列 ${next} / 150</small>
    ${done ? button('spQueue', '查看技能队列', '', 'prime') : button('spApply', q.missing.length ? '核对技能书并排队' : '加入训练队列', '', 'prime', blocked)}
    ${v.fromShip ? button('back', '返回装配') : ''}
   </div></aside>`
}
export function displayPlans(s, v, library, nav) {
  initialize(s, v)
  const q = planned(s, v.goals)
  return `<div class="academy study-plans" data-key="plans-${esc(s.id)}" data-zone="${v.zone}"><div class="ed-mobile">${nav}</div>
 ${library}${editor(s, v, q)}${addQueue(s, v, q)}</div>`
}

function rename(v, name) {
  v.planName = name
  v.planSerial++
}
function adopt(v, goals, name = '') {
  v.goals = goals.map((g) => ({ ...g }))
  v.item = goals[0]?.skill ?? v.item
  v.locate = true
  v.zone = 'info'
  v.library = false
  v.importText = ''
  rename(v, name)
}
export function goal(ctx, i, rank = 0) {
  const { v, s, refresh } = ctx
  if (!s.catalog.skills[i]) return
  v.item = i
  v.locate = true
  v.library = false
  const prev = v.goals.find((x) => x.skill === i)
  const level = rank || Math.min(5, Math.max(prev?.rank || 0, queuedRanks(s)[i]) + 1)
  if (prev) prev.rank = level
  else v.goals.push({ skill: i, rank: level })
  v.zone = 'info'
  refresh()
  $('.sp-goal.marked')?.scrollIntoView({ block: 'nearest' })
}
export function planAction(op, d, ctx) {
  const { s, v, refresh, confirm, toast, commit, open } = ctx
  const get = () => plans(s).find((p) => p.id === i)
  const submit = (packet) => {
    if (v.planOwner === s.id) commit(packet)
  }
  const i = +d.i
  switch (op) {
    case 'spRoute': {
      if (!v.routes?.[i] || !v.routes.some((r) => same(r, v.goals))) return
      v.goals = v.routes[i].map((g) => ({ ...g }))
      if (!v.goals.some((g) => g.skill === v.item)) v.item = v.goals[0].skill
      break
    }
    case 'spInfo':
    case 'spBook':
      return open('skills', { tab: op === 'spInfo' ? 'queue' : 'books', item: i, explicitBook: true })
    case 'spQueue':
      return open('skills', { tab: 'queue', item: v.item })
    case 'spLibrary':
      v.library = true
      v.zone = 'info'
      break
    case 'spEdit':
      v.library = false
      v.zone = 'info'
      break
    case 'spLoad': {
      const a = get()
      if (!a) return
      const load = () => {
        adopt(v, a.goals, a.name)
        refresh()
      }
      if (v.goals.length && !selected(s, v))
        return confirm(
          '替换未保存的草稿',
          '载入「' + a.name + '」并替换当前草稿？不会购买或开始训练。',
          load,
          '替换草稿',
        )
      return load()
    }
    case 'spDelete': {
      const a = get()
      if (!a) return
      const pkt = { ...studyCommand(s, 'dropPlan', a.id), note: a.name }
      return confirm(
        '删除技能计划',
        '移除「' + a.name + '」？已获得的等级和队列中正在学习的技能不受影响。',
        () => submit(pkt),
        '删除计划',
      )
    }
    case 'spSet':
      return goal(ctx, v.item, i)
    case 'spUp':
    case 'spDown': {
      const j = i + (op === 'spUp' ? -1 : 1)
      if (v.goals[j] && v.goals[i]) [v.goals[i], v.goals[j]] = [v.goals[j], v.goals[i]]
      break
    }
    case 'spRemove':
      v.goals.splice(i, 1)
      break
    case 'spNew': {
      const start = () => {
        adopt(v, [])
        refresh()
      }
      if (!v.goals.length || selected(s, v)) return start()
      return confirm(
        '清空未保存的草稿',
        '目标会从当前草稿移除，个人计划和训练队列不受影响。',
        start,
        '清空草稿',
      )
    }
    case 'spSave': {
      const name = ($('#spName')?.value || '').trim()
      if (!name || Array.from(name).length > 20 || /[\p{Cc}\p{Cf}]/u.test(name))
        return toast('请填写 1 至 20 字的计划名称', false)
      if (selected(s, v) || !v.goals.length) return
      if (plans(s).some((x) => x.name === name)) return toast('请填写不同的计划名称', false)
      v.planName = name
      return submit({
        ...studyCommand(s, 'savePlan'),
        training: { goals: v.goals.map((g) => ({ ...g })) },
        note: name,
      })
    }
    case 'spRead': {
      const a = parseGoals(s, $('#spImport')?.value || '')
      if (a.error) return toast(a.error, false)
      const start = () => {
        adopt(v, a.goals)
        refresh()
      }
      if (v.goals.length && !selected(s, v))
        return confirm(
          '替换未保存的草稿',
          '用导入的目标替换当前草稿？不会购买或开始训练。',
          start,
          '替换草稿',
        )
      return start()
    }
    case 'spCopy': {
      const f = $('#spExport')
      if (!f) return
      f.focus()
      f.select()
      const copy = navigator.clipboard?.writeText(f.value)
      const manual = () => toast('已选中，使用系统复制即可')
      if (!copy) return manual()
      return copy.then(() => toast('已复制技能目标'), manual)
    }
    case 'spApply': {
      const q = planned(s, v.goals)
      if (!q.jobs.length || s.self.credits < q.price) return
      const bill = q.missing.map(
        (a) =>
          s.catalog.skills[a.i].name +
          ' · ' +
          labels[a.src] +
          (a.amount ? ' ' + num(a.amount) + ' CR' : ' ×1'),
      )
      const roster = q.jobs.map((j) => s.catalog.skills[j.i].name + ' ' + roman[j.rank]).join('、')
      const lines = [
        ...bill,
        bill.length ? '以上技能书将被消耗并注入，注入后为 0 级。' : '',
        '将追加 ' + q.jobs.length + ' 项 · ' + seconds(q.total),
        roster,
        s.brief.career.books?.paused ? '队列仍会暂停，需要手动恢复训练。' : '',
        '合计 ' + num(q.price) + ' CR',
      ]
      return confirm(
        '确认技能计划',
        lines.filter(Boolean).join('\n'),
        () => {
          if (!same(q.command.training.goals, v.goals)) return
          submit(q.command)
        },
        q.price ? '购买、注入并排队' : bill.length ? '注入并排队' : '加入队列',
      )
    }
    default:
      return
  }
  refresh()
}

// Reflect live edits to the draft and earlier queued courses. The preview
// covers fitting constraints only. It never grants, buys or installs gear.
function fitForecast(s, v, q) {
  if (!v.fromShip) return ''
  const future = projection(s, v.fromShip, q.jobs)
  if (!future) return ''
  const issue = future.issues[0]?.text
  const route = v.routes?.findIndex((goals) => same(goals, v.goals))
  let paths = ''
  if (route >= 0 && v.routes.length === 2 && q.jobs.length) {
    const bills = v.routes.map((goals) => planned(s, goals))
    const choices = bills.map(({ total, price }, i) => {
      const label =
        total < bills[1 - i].total ? '用时较短' : price < bills[1 - i].price ? '书费较低' : '备选方案'
      return `<button type="button" data-do="spRoute" data-i="${i}" aria-pressed="${i === route}">
        <b>${label}</b><span>${seconds(total)}</span><small>${num(price)} CR</small>
      </button>`
    })
    paths = `<div class="sp-routes">${choices.join('')}</div>`
  }
  return `<section class="sp-forecast ${issue ? 'deficit' : ''}" data-key="forecast">
    ${paths}
    <div><strong>${issue ? '训练后仍有缺口' : '训练后满足装配要求'}</strong></div>
    <div>CPU <span>${fmt(future.usedCPU)} / ${fmt(future.cpu)} tf</span></div>
    <div>能量栅格 <span>${fmt(future.usedPG)} / ${fmt(future.pg)} MW</span></div>
    ${issue ? `<p>${esc(issue)}</p>` : ''}
    <small>仅核算技能和装配资源。装备需另行备齐。</small>
  </section>`
}
