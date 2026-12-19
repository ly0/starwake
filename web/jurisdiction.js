import { icon, num, escapeHTML as esc, dist } from './icons.js'
import { button, go } from './controls.js'
import { vesselID, vesselInfo } from './vessels.js'
import {
  outlawLimit,
  outlawText,
  levels,
  safetyLevel,
  pursuitLimit,
  mineralRisk,
  patrolOn,
  ruleTime,
  sampleSeconds,
  warrant,
  watchDuty,
} from './mandate.js'

const agencies = { patrol: '巡防', marshal: '巡缉', police: '执法', sentry: '哨卫' }
const identity = { criminal: '刑事', suspect: '嫌疑', outlaw: '通缉', belt: '矿匪' }
const formatStanding = (value) => (value / 100).toFixed(2).replace('-', '−')

// All counts are local. A visual copy of the pilot's flag on each drone
// must never turn one offender into an entire squad of criminals.
function localContacts(s) {
  const counts = new Map()
  const post = watchDuty(s)
  for (const e of s.entities) {
    if (e.docked || e.action === 'cross' || e.kind === 'drone') continue
    const flag = post?.ship.id === e.id ? 'watch' : e.flag
    if (agencies[flag] || identity[flag] || flag === 'watch') counts.set(flag, (counts.get(flag) || 0) + 1)
  }
  return [...Object.keys(agencies), 'watch', ...Object.keys(identity)]
    .filter((flag) => counts.has(flag))
    .map(
      (flag) =>
        `<span data-count="${flag}">${flag === 'watch' ? '值守' : agencies[flag] || identity[flag]} <b>${counts.get(flag)}</b></span>`,
    )
    .join('')
}

function assessment(s, e, w) {
  if (!w) {
    return `<div class="jr-empty">${icon('target', 23)}<div><b>尚未选择本地目标</b>
      <p>先在空间总览选择舰船或设施，再点左上角安等核对身份和交战权限。</p></div></div>`
  }
  const patrol = patrolOn(s, e)
  const tracked =
    agencies[w.tag] && e.target && w.tag !== 'patrol'
      ? s.entities.find((a) => a.id === e.target && a.kind === 'player')
      : null
  const extra = patrol
    ? patrol.flag === 'marshal'
      ? '当地巡缉舰正在追踪该飞行员。单凭巡缉记录，旁观者没有交战许可。'
      : patrol.flag === 'police'
        ? '联防执法舰正在处理该飞行员的刑事事件。双方可能短暂同场。'
        : '哨卫正在响应当地违法事件。'
    : tracked
      ? '正在追踪 ' + tracked.name + '。' + (w.tag === 'marshal' ? '巡缉舰的目标仍可能受到保护。' : '')
      : ''
  const verdict = w.blocked
    ? '不可交战'
    : w.risk === 'criminal'
      ? '攻击后本舰将被追缉'
      : w.risk === 'suspect'
        ? '攻击后本舰将被标记为嫌疑'
        : w.right && !w.hostile
          ? '双边许可'
          : '允许交战'
  const state = w.blocked ? 'blocked' : w.risk || 'permitted'
  return `<section class="jr-contact" data-rule="${state}">
    <div class="jr-row"><b title="${esc(e.name)}">${esc(e.name)}</b><strong>${verdict}</strong></div>
    <div class="jr-id"><span style="color:${w.tone || 'inherit'}">${esc(w.short || '本地目标')}</span>　${dist(e.distance)}</div>
    <p>${esc(w.detail || '仅可锁定')}</p>
    ${extra ? '<p class="jr-event">' + esc(extra) + '</p>' : ''}
  </section>`
}

// Comparison is presentation only. Never replace the live sector, its
// permissions, the active route or the dispatch clock with preview values.
function comparison(s, view, standing) {
  const actual = s.scene.sector.security
  const tier = [9, 8, 7, 6, 5].includes(view.checkTier) ? view.checkTier : null
  const value = tier == null ? actual : tier / 10
  const limit = pursuitLimit(value)
  const chase = limit !== null && standing <= limit
  const title = (tier === null ? '本地 ' : '预览 ') + value.toFixed(1)
  const effect = limit === null ? '港口与星门有哨卫' : chase ? '达到巡缉门槛' : '未达到巡缉门槛'
  const choices = [null, 9, 8, 7, 6, 5].map((key) => {
    const label = key == null ? '本地' : (key / 10).toFixed(1)
    const changes = JSON.stringify({ checkTier: key })
    return `<button type="button" data-do="pick" data-grade="${key || 0}" data-changes='${changes}' aria-pressed="${tier === key}">${label}</button>`
  })
  const delay = s.responseGuide?.[Math.round(value * 10) - 5]
  const post = tier === null ? watchDuty(s) : null
  const timing = post
    ? '现场值守期间，新发案件约 ' + num(post.delay) + ' 秒。已出警案件按原倒计时处置。'
    : '执法舰在场时可能更快，在别处时可能更慢。'
  const rule =
    limit === null
      ? '违法交战会留下嫌疑记录。哨卫在港区和门区响应。'
      : '个人安等 ≤ ' +
        formatStanding(limit) +
        ' 时触发当地巡缉。' +
        (standing <= outlawLimit(s)
          ? '你已被公开通缉，高安区拒绝停靠。'
          : '个人安等 ≤ ' + outlawText(s) + ' 时公开通缉。') +
        (s.features?.safety ? '通缉线按一位小数显示为 −5.0。' : '')
  return `<section class="jr-chart">
    <div class="jr-row"><b>辖区对照</b><small>本舰安等 ${formatStanding(standing)}</small></div>
    <div class="jr-grades" role="group" aria-label="对照安等，不改变航线">${choices.join('')}</div>
    <div class="jr-check" aria-live="polite">
      <div class="jr-row"><span>${title}</span><b class="${chase ? 'loss' : ''}">${effect}</b></div>
      <p>${rule}</p>
      ${delay ? '<p class="jr-response">基础刑事响应约 <b>' + num(delay) + ' 秒</b>。' + timing + '</p>' : ''}
      <div class="jr-belt">${icon('asteroid', 16)}<span>${mineralRisk(value).text}</span></div>
    </div>
  </section>`
}

// The four ship cards open an identification page. They never change
// the flight target. Use only contacts already visible on this grid.
function civicShips(s) {
  if (!s.features?.safety) return ''
  const local = new Map()
  for (const e of s.entities) {
    if (e.kind !== 'guard' || e.docked || e.action === 'cross') continue
    const i = vesselID(e)
    local.set(i, (local.get(i) || 0) + 1)
  }
  const selected = s.target?.()
  const card = (i) => {
    const h = vesselInfo(i, s.catalog)
    if (!h) return ''
    const onGrid = local.get(i) || 0
    const role = { 9: '巡防', 19: '哨卫', 20: '巡缉', 21: '执法' }[i]
    const label = `<img src="media/hulls/${i}.webp" alt=""><span><b>${esc(h.name)}</b><small>${role}${onGrid ? ' · ' + onGrid : ''}</small></span>`
    const target = vesselID(selected) === i ? selected.id : undefined
    return go('scan', label, { tab: 'signals', item: i, target }, 'jr-ship' + (onGrid ? ' on-grid' : ''))
  }
  return `<div class="res-heading"><b>值勤舰型</b><small>数字为本地数量 · 点击看档案</small></div>
    <div class="jr-ships">${[9, 19, 20, 21].map(card).join('')}</div>`
}

function watchReport(s) {
  const duty = watchDuty(s)
  if (!duty) return ''
  return `<section class="jr-watch" data-duty-id="${esc(duty.ship.id)}">
    <div class="jr-row"><b>${icon('shield', 15)} 联防现场值守</b><time>${duty.left}</time></div>
    <p>案件已结，飞行员的刑事标记仍按原倒计时到期。本航区新案约 ${num(duty.delay)} 秒后首次处置。</p>
  </section>`
}

function pendingCase(s, intercept) {
  if (!intercept || s.self.docked || s.scene.sector.security < 0.5) return ''
  const left = (intercept - s.scene.sampled) / 1000
  const state = left > 1 ? '执法响应' : left > 0 ? '执法抵达' : '执法中'
  return `<section class="res-clause active jr-incident" style="--light:#a1caff">
    <div class="jr-row"><b>${state}</b><time>${left > 0 ? ruleTime(left) : '处置中'}</time></div>
    <p>${left > 0 ? '预计至首次处置。' : ''}公开标记和执法分别计时。离线不会撤销已派出的执法任务。</p></section>`
}

export function records(s, view) {
  const z = s.scene.sector
  const law = s.self.law || {}
  const now = sampleSeconds(s)
  const rights = (law.rights || []).filter((r) => r.until > now)
  const e = s.target?.()
  const w = warrant(s, e)
  const high = z.security >= 0.5
  const entry = (title, end, note, tone = '') =>
    `<section class="res-clause ${end > now ? 'active' : ''}" style="--light:${tone || '#8dd7e8'}">
      <div class="jr-row"><b>${esc(title)}</b><time>${end > now ? ruleTime(end - now) : '无'}</time></div>
      <p>${note}</p></section>`
  const parties = rights
    .map((r) =>
      entry(s.entities.find((a) => a.id === r.peer)?.name || '异地飞行员', r.until, '限双方及所属机群'),
    )
    .join('')
  const controls =
    w && e.kind === 'player' && !w.blocked && !w.open && !s.me?.flag
      ? button('practice', '邀请限时演练', {}, 'primary')
      : ''
  const counts = localContacts(s)
  const mark = (law.standing || 0) <= outlawLimit(s)
  return `<div class="res-law">
    <div>
      <div class="res-heading"><b>${esc(z.name)} · ${z.security.toFixed(1)} ${high ? '高安' : '低安'}</b>${s.features?.safety ? `<button class="jr-open" type="button" data-duty-open aria-haspopup="dialog" aria-controls="duty-room">${icon('play', 14)}治安回放</button>` : '<small>当前航区</small>'}</div>
      <div class="jr-census">${counts || '当前没有巡防舰或公开标记'}</div>
      ${watchReport(s)}
      ${assessment(s, e, w)}
      ${s.features?.safety ? `<button type="button" class="jr-protection" data-safety-open aria-haspopup="dialog" aria-controls="safety-settings" data-level="${levels[safetyLevel(s)].code}">${icon('shield', 17)}<span>交战保护</span><strong>${levels[safetyLevel(s)].name}</strong>${icon('right', 15)}</button>` : ''}
      <p class="jr-legend">${high ? '联防舰在违法后响应，可能与刑事目标同场。' : '哨卫在港区和门区响应，嫌疑标记会随舰离开。'}锁定本身不触发处罚。攻击受保护设施即使没有造成损伤，也会留下记录。</p>
      ${comparison(s, view, law.standing || 0)}
    </div>
    <div>
      <div class="res-heading"><b>本舰记录 · ${z.security.toFixed(1)}</b><small>个人安等 ${formatStanding(law.standing || 0)}</small></div>
      ${
        mark
          ? '<p class="loss">已公开通缉。所有飞行员都可以交战，高安区拒绝停靠。</p>'
          : high && (law.standing || 0) <= pursuitLimit(z.security)
            ? '<p class="loss">个人安等已触发本地巡缉。仅被巡缉不影响停靠，亦不授予他人交战权。</p>'
            : ''
      }
      ${pendingCase(s, law.intercept)}
      ${entry('刑事标记', law.criminal, '所有人可合法交战。高安区执法追缉，限制跃迁、停靠及过门。', '#ff8778')}
      ${entry('嫌疑标记', law.suspect, '所有人可合法交战。低安港区与门区的哨卫会响应。', '#f4bf71')}
      ${entry('交战计时', law.weapons, '交战后 60 秒内禁止停靠和过门。支援时继承对方剩余计时。')}
      ${entry(
        '巡防复核',
        law.review,
        law.review > now
          ? '本轮最高贡献折合 ' + num(law.bounty) + ' CR 赏金。五分钟结算一次，跨星系保留。'
          : '击败海盗后按五分钟内的最高赏金恢复个人安等，上限 +5.00。',
      )}
      <div class="res-heading"><b>双边交战许可</b><small>${rights.length} / 8</small></div>
      <p class="jr-legend">演练经双方同意后生效 5 分钟。加入舰队或军团不会自动授予交战许可。</p>
      ${parties ? '<div class="res-peers">' + parties + '</div>' : ''}
      ${controls}
      ${civicShips(s)}
    </div>
  </div>`
}
