import { vehicleSpec, pilotingPod } from './capspec.js'
import { stars, groups } from './galaxy.js'
import { icon, escapeHTML as esc, num } from './icons.js'
import { button, empty, updateDOM } from './controls.js'
import { separation } from './astrometry.js'
import {
  currentTrial,
  lineState,
  courseName,
  label,
  door,
  target,
  local,
  order,
  selected,
  reference,
  medal,
  racing,
  elapsed,
  rating,
  timeText,
  splitTime,
  scoreSummary,
  plotCourse,
} from './racepath.js'

const serial = (n) => String(n + 1).padStart(2, '0')
const trophy = (
  r = 0,
  size = 26,
) => `<svg class="cup-badge cup-m${r}" width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
<g stroke="currentColor" stroke-width="1.5"><path d="M18 3l10 5-1 14-9 10-9-10L8 8z" fill="currentColor" fill-opacity=".09"/>
<path d="M7 11L1 8l4 8 3 3M29 11l6-3-4 8-3 3M11 24l7-3 7 3" stroke-width="2"/>
</g><path d="M18 6l6 13-6-3-6 3z" fill="currentColor"/></svg>`
const money = (n) => num(n) + ' CR'
const nodeIcon = (m) => icon(door(m) == null ? 'station' : 'gate', 17)
const ruleBlock = `<aside data-persist><details class="race-rules"><summary>计时与奖金规则</summary>
<p>在指定起点停靠或停在信标 12.5 km 内报名。可换船、选路线，第一次折航开始校准时起表。之后等候或取消校准仍然计时。</p>
<p>按次序抵达每个计时点，进入星门或停靠信标 12.5 km 内即过线。提前经过后续计时点不计。抵达门区即可，无须跳往对侧。手动选 23 km 落距时还要接近。</p>
<p>十分钟内完赛得铜标。进站、获救、退出或断线结束本轮。每条航线只支付达到的最高档奖金，升级补差额。各舰型同榜，平局同名次，保留最早上榜的十人。</p></details></aside>`

function courseMenu(s, index) {
  const { courses, ms } = s.regatta,
    run = currentTrial(s)
  const best = s.brief.career.times || {}
  const count = Object.keys(best).length
  return `<aside class="race-menu">
  <header>${trophy(3, 30)}<b>折光杯</b><span>${count} / ${courses.length}</span></header>
  <div class="race-events" role="group" aria-label="计时航线">${courses
    .map((c, i) => {
      const t = best[i]?.ticks,
        rank = rating(t, c, ms),
        active = run?.course === i && racing(run)
      return `<button type="button" data-do="regSelect" data-cup="${i}" aria-pressed="${i === index}">
   <span>${serial(i)}</span><div><b>${c.name}</b><small>${courseName(c)}</small></div>
   ${active ? '<em>进行中</em>' : rank ? trophy(rank, 21) : c.path[0].id === s.scene.sector.id ? '<i>本地</i>' : icon('right', 13)}</button>`
    })
    .join('')}</div>
  <label>选择航线<select aria-label="选择计时航线" data-regatta>${courses.map((c, i) => `<option value="${i}" ${i === index ? 'selected' : ''}>${serial(i)}　${c.name}　${best[i] ? medal[rating(best[i].ticks, c, ms)] : courseName(c)}</option>`).join('')}</select></label>
  <footer><kbd>Alt</kbd> + <kbd>Y</kbd>　打开赛事</footer>
 </aside>`
}
function timeline(s, c, f, r) {
  const ms = s.regatta.ms
  const time = r && r.stage !== 'retired' ? (elapsed(s, r) * ms) / 1000 : 0
  const sum = Math.max(f.time, c.gold, time) * 1.05
  const pc = (n) => ((100 * n) / sum).toFixed(3) + '%'
  const events = f.events
    .map((e) => {
      const base = stars[e.exit].name
      const desc = base + ' · 折航 ' + separation(e.au) + '，' + e.travel.toFixed(1) + ' 秒'
      const jump =
        e.jump == null
          ? ''
          : `<b style="left:${pc(e.at + e.travel)};width:${pc(e.span - e.travel)}" title="${base} → ${stars[e.jump].name}　${e.ly.toFixed(3)} 光年 · 接近与交接 ${(e.span - e.travel).toFixed(1)} 秒"></b>`
      return `<i title="${desc}" style="left:${pc(e.at)};width:${pc(e.travel)}"></i>${jump}`
    })
    .join('')
  return `<div class="race-timeline">
 <div><b>全程高安参考</b><span>${f.folds} 段折航</span><span>${f.jumps} 跳</span><strong>${f.time.toFixed(1)} s</strong></div>
 <div class="race-bar" aria-label="全程预计 ${f.time.toFixed(1)} 秒，各段宽度按预计时间绘制">${events}
 ${f.stages.map(({ time }, i) => `<u style="left:${pc(time)}" title="${label(c.path[i + 1])} · ${time.toFixed(1)} 秒"></u>`).join('')}
 <em style="left:${pc(c.gold)}" title="金标 · ${c.gold} 秒"></em>
 ${time ? `<mark style="left:${pc(time)}" aria-label="本轮 ${time.toFixed(1)} 秒"></mark>` : ''}
 </div>
 <small>${esc(vehicleSpec(s.catalog, s.self.class || 0).name)}　·　${separation(f.au)}${f.ly ? '　·　' + f.ly.toFixed(2) + ' 光年' : ''}　·　未计手动停留</small>
 </div>`
}
function sequence(s, c, f, r, index) {
  const ms = s.regatta.ms
  return `<div class="race-sequence" role="group" aria-label="本场计时点">
 ${c.path
   .map((m, i) => {
     const star = stars[m.id]
     const start = !i,
       passed = r && r.count >= i && !(start && r.stage === 'waiting'),
       next = r && racing(r) ? r.count + 1 === i : i === 0
     const tick = start ? 0 : r?.split?.[i - 1],
       pred = start ? 0 : f?.stages[i - 1].time
     const when = passed
       ? splitTime(tick, ms) + ' s'
       : start
         ? '起点'
         : i === c.path.length - 1
           ? '终点'
           : '第 ' + i + ' 标'
     const tip = (start ? '起点' : label(m)) + ' · ' + star.name + ' · 查看轨道'
     return `<button type="button" data-do="regChart" data-i="${i}" data-cup="${index}" class="${passed ? 'done' : next ? 'next' : ''}" title="${tip}">
    <span>${nodeIcon(m)}</span>
    <span><b>${label(m)}</b><small>${star.name}　·　${groups[star.group].name}</small></span>
    <span><b>${when}</b><small>${start ? '12.5 km' : pred ? '参考 ' + pred.toFixed(1) + ' s' : ''}</small></span>${icon('right', 13)}</button>`
   })
   .join('')}</div>`
}
function prize(c, r, ms) {
  const best = rating(r?.ticks, c, ms)
  return `<div class="race-prizes">${[3, 2, 1].map((v, i) => `<div class="cup-m${v}${best === v ? ' mine' : ''}">${trophy(v, 25)}<div><span>${[c.gold + ' s', c.silver + ' s', '完赛'][i]}</span><b>${money((c.prize * (v + 1)) / 4)}</b></div></div>`).join('')}</div>`
}
function leaderboard(s, c, id) {
  const { leaders, ms } = s.regatta,
    rows = leaders[id] || []
  const best = s.brief.career.times?.[id]
  const message = best
    ? `<b>${timeText(best.ticks, ms)}</b><span>${esc(vehicleSpec(s.catalog, best.hull).name)}　·　${scoreSummary(best)}</span>`
    : '<b>—</b><span>完赛后自动记录</span>'
  let place = 1
  const html = rows
    .map((entry, i) => {
      if (i > 0 && entry.ticks !== rows[i - 1].ticks) place = i + 1
      const m = rating(entry.ticks, c, ms)
      const details = entry.split
        .filter(Boolean)
        .map((n) => splitTime(n, ms) + ' s')
        .join(' → ')
      return `<div class="ranking${entry.mine ? ' self' : ''}" title="${scoreSummary(entry)} · ${details}">
    <span class="cup-m${Math.max(0, 4 - place)}">${serial(place - 1)}</span>
    <div><b>${esc(entry.name)}</b><small>${esc(vehicleSpec(s.catalog, entry.hull).name)} · ${entry.jumps} 跳</small></div>
    <strong class="cup-m${m}">${timeText(entry.ticks, ms)}</strong></div>`
    })
    .join('')
  return `<div class="race-board">
   <div class="race-pb">${trophy(rating(best?.ticks, c, ms), 46)}<div><small>个人最佳</small>${message}</div></div>
   <h4>本服前十 ${button('regRefresh', icon('repeat', 15) + ' 刷新', {}, 'race-refresh')}</h4>
   ${html || `<div class="race-empty">${trophy(0, 51)}<b>暂无成绩</b><small>通过所有计时点即可上榜</small></div>`}
 </div>`
}

function dispatch(s, c, r, index) {
  const run = currentTrial(s),
    ms = s.regatta.ms,
    active = racing(r)
  const a = active ? c.path[r.count + 1] : c.path[0]
  const entity = target(s, a)
  const within = s.self.docked || entity?.distance <= s.regatta.radius
  const here = local(s, a)
  const atStart = here && within
  const select = button('regPlan', icon('map', 15) + ' 查看路线', {
    i: active ? r.count + 1 : 1,
    cup: index,
  })
  const exit = run
    ? button('regExit', racing(run) ? '退出赛事' : '收起成绩', { cup: run.course }, 'race-cancel')
    : ''
  if (!active && racing(run))
    return `<div class="race-cta">${button('regSelect', '返回进行中的赛事', { cup: run.course }, 'primary')}${select}</div>`
  const moving = s.self.action !== 'idle' && !s.self.docked
  const action = active
    ? here && !within
      ? button('regAdvance', '接近计时点', { cup: index }, 'primary')
      : select
    : atStart
      ? button(
          'regJoin',
          icon('flag', 15) + ' 报名并选路线',
          { cup: index },
          'primary',
          pilotingPod(s) ? '请换乘舰船后报名' : moving ? '在起点停船后方可报名' : '',
        )
      : button('regStart', here ? '接近起点' : '规划至起点', { cup: index }, 'primary')
  const detail = active
    ? r.stage === 'waiting'
      ? '已报名　·　首次折航校准起表'
      : '进行中　·　进入下一标 12.5 km 内'
    : atStart
      ? moving
        ? '请先停船'
        : '已在起点　·　首次折航校准起表'
      : here
        ? '离起点 ' +
          (entity ? entity.distance.toFixed(2) + ' km' : '较远') +
          '　·　请接近到 12.5 km 以内'
        : '起点　' + stars[a.id].name + ' › ' + label(a)
  const time = active ? `<b class="race-clock">${timeText(elapsed(s, r), ms)}</b>` : ''
  return `<div class="race-cta"><span>${time}${detail}</span><div>${active || (run && r?.course === index) ? exit : ''}${active ? '' : select}${action}</div></div>`
}

function finish(s, c, r) {
  if (!r || racing(r)) return ''
  const { ms } = s.regatta
  const diff = r.previous ? splitTime(Math.abs(r.previous - r.ticks), ms) : null
  const stamp =
    r.stage === 'retired'
      ? r.note
      : r.note ||
        (r.improved
          ? diff
            ? '个人最佳 · 快了 ' + diff + ' 秒'
            : '首次完赛'
          : r.previous === r.ticks
            ? '追平个人最佳'
            : '距个人最佳 ' + diff + ' 秒')
  const star = r.stage === 'finished' ? rating(r.ticks, c, ms) : 0
  return `<section class="race-result">${trophy(star, 36)}<div><b>${stamp}</b><small>${scoreSummary(r)}</small></div>
    <div><strong>${timeText(r.ticks, ms)}</strong><small>${r.earned ? '+ ' + money(r.earned) : star ? medal[star] : '退赛'}</small></div></section>`
}
export function render(s, v) {
  if (!s.regatta) return empty('正在同步赛事航标')
  const i = selected(s, v),
    c = s.regatta.courses[i]
  if (!c) return empty('航线不存在')
  const f = reference(c, s.self.class || 0, s.self.maxSpeed, s.brief?.stats?.drive)
  const best = s.brief.career.times?.[i]
  const r = currentTrial(s)?.course === i ? currentTrial(s) : null
  return `<section class="regatta">
  ${courseMenu(s, i)}
  <main class="race-venue">
    <header class="race-hero">
     <span>${icon('flag', 15)} 折光杯　/　航线 ${serial(i)}</span>
     <h2>${c.name}</h2>
     <p>${c.description}</p>
    </header>
    <div class="race-body">
     <section class="race-left">
       ${finish(s, c, r)}
       <h4>航道计时 <small>${c.path.length - 1} 个计时点　·　判线半径 12.5 km</small></h4>
       ${sequence(s, c, f, r, i)}
       ${f ? timeline(s, c, f, r) : ''}
       ${prize(c, best, s.regatta.ms)}
       ${ruleBlock}
     </section>
     ${leaderboard(s, c, i)}
    </div>
  </main>
  ${dispatch(s, c, r, i)}
 </section>`
}
export function input(el, { update }, type) {
  if (type === 'change' && el.hasAttribute('data-regatta')) update({ cup: +el.value })
}
export function action(op, d, ctx) {
  const { s, send, open, choose, confirm, update, need } = ctx
  if (op === 'regRefresh') return need()
  if (!s.regatta) return
  const index = +d.cup,
    c = s.regatta.courses[index],
    r = currentTrial(s)
  if (!c) return
  const step = c.path[+d.i]
  switch (op) {
    case 'regSelect':
      update({ cup: index })
      document.querySelector('.race-venue')?.scrollTo(0, 0)
      return
    case 'regChart':
      return open('map', { tab: 'orbits', system: step.id, way: step.orbit })
    case 'regPlan':
      return plotCourse(open, step)
    case 'regJoin':
      if (send('joinTrial', { value: index })) {
        s.request()
        plotCourse(open, c.path[1])
      }
      return
    case 'regAdvance':
    case 'regStart': {
      const m = c.path[op === 'regStart' ? 0 : r.count + 1]
      const t = target(s, m)
      if (t) return choose(t.id, 'approach')
      return plotCourse(open, m)
    }
    case 'regExit': {
      const release = () => {
        send('cancelTrial', { value: index })
        s.request()
        need()
      }
      return racing(r)
        ? confirm('退出折光杯', '本轮计时会清空，现有航行指令保持不变。', release, '确认退出')
        : release()
    }
  }
}

export function runAction(s, op, api) {
  const run = currentTrial(s)
  if (!run) return
  if (op === 'runDismiss') {
    if (!racing(run)) {
      api.send('cancelTrial', { value: run.course })
      s.request()
    }
    return
  }
  if (racing(run)) order(s, s.regatta?.courses?.[run.course]?.path[run.count + 1], api)
}

export function raceReadout(s, root) {
  if (!root) return
  const r = currentTrial(s)
  const data = s.regatta
  if (!r && !root.firstChild) return
  const heading = document.getElementById('missionTitle')
  const title =
    r && data
      ? heading?.closest('.collapsed')
        ? '折光杯 · ' + timeText(elapsed(s, r), data.ms)
        : '折光杯'
      : '任务追踪'
  if (heading && heading.textContent !== title) heading.textContent = title
  if (!r || !data) {
    if (root.firstChild) root.replaceChildren()
    root._template = null
    return
  }
  const c = data.courses[r.course]
  if (!c) return
  const active = racing(r)
  const next = c.path[r.count + 1]
  const line = active && target(s, next)
  const far = line && line.distance > data.radius
  const current = elapsed(s, r)
  const inline = document.querySelector('#itinerary .race-inline time')
  if (inline) inline.textContent = timeText(current, data.ms)
  const index = active ? r.count + 1 : c.path.length - 1
  const note = active
    ? far
      ? '还差 ' + (line.distance - data.radius).toFixed(1) + ' km'
      : stars[next.id].name + ' · ' + label(next)
    : r.stage === 'retired'
      ? r.note
      : (r.improved ? '个人最佳 · ' : '') +
        medal[rating(current, c, data.ms)] +
        (r.earned ? '　+' + num(r.earned) + ' CR' : '')
  const go = active
    ? ((!s.route.active() && !line) || far) && ['idle', 'docked'].includes(s.self.action)
    : false
  const overhead =
    lineState(s) && s.self.action !== 'spool'
      ? `<button type="button" data-act="viewLine" title="查看 12.5 km 计时线 · 再点一次返回">俯视</button>`
      : ''
  const actions = go
    ? `<button type="button" data-act="runNext">${far ? '接近' : s.scene.sector.id === next.id ? '折航' : '选路线'} ${icon('right', 12)}</button>`
    : !active
      ? `<button type="button" data-act="runDismiss" title="收起成绩" aria-label="收起成绩">${icon('close', 14)}</button>`
      : ''
  updateDOM(
    root,
    `<div><button type="button" data-page="map" data-tab="regatta" title="折光杯 · 查看成绩和计时点">
   <span>${icon('flag', 14)} ${c.name}<small>${active ? index + ' / ' + (c.path.length - 1) : r.stage === 'retired' ? '退赛' : '完赛'}</small></span>
   <strong class="cup-m${rating(current, c, data.ms)}">${timeText(current, data.ms)}</strong>
   <i>${c.path
     .slice(1)
     .map((_, i) => `<b class="${i < r.count ? 'passed' : i === r.count && active ? 'target' : ''}"></b>`)
     .join('')}</i>
 </button>
 <footer><span title="${esc(note)}">${note}</span>${overhead}${actions}</footer></div>`,
  )
}
