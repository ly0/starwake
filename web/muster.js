// Membership changes always round-trip through the fleet service. Never
// infer authority from a seat number or a local pending application.
import { escapeHTML as esc, icon } from './icons.js'
import { button, go, tab } from './controls.js'
import { shipImg, loc, pads } from './ui.js'
import { crewWarning } from './berthwatch.js'

const policies = {
  open: ['开放加入', '知道代号即可加入，也可在招募板直接加入。', 'locals'],
  review: ['申请审批', '队长或副队长批准后，申请人须亲自确认。', 'shield'],
  invite: ['仅限邀请', '仅接受定向邀请，停止在作战行动中招募。', 'mail'],
}
const ranks = { chief: '队长', deputy: '副队长', member: '队员' }
const duty = ['', '火力', '维修', '供电', '破译', '采掘', '运输', '打捞']
const feedback = {
  found: '舰队已组建',
  apply: '申请已发送，等待审批',
  approve: '已批准，等待对方确认',
  reject: '申请已谢绝',
  withdraw: '已撤回申请',
  invite: '邀请已发出，等待对方确认',
  cancel: '邀请已撤回',
  decline: '已婉拒邀请',
  accept: '已加入舰队',
  settings: '入队设置已更新',
  promote: '已委任副队长',
  demote: '已解除副队长职务',
  hand: '队长已移交',
  remove: '队员已移出，本队已限制其重新加入',
  restore: '已解除入队限制',
  quiet: '本次登录暂停接收定向邀请',
  listen: '已恢复接收定向邀请',
}
const clock = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})
const risk = '入队后队友可以互相查看位置、取走彼此残骸中的物资。交接需要 10 秒。'
const policyName = (k) => policies[k]?.[0] || '开放加入'
export const pendingMuster = (s) => s.features?.muster && count(desk(s)) > 0
const rank = (m, id) => (id === m.chiefId ? 'chief' : m.deputies?.includes(id) ? 'deputy' : 'member')
const member = (s, id) => s.fleet.members.find((q) => q.id === id)
const desk = (s) => (s.muster?.code === s.fleet.code ? s.muster : null)
const officer = (s, m = desk(s)) => m?.code && rank(m, s.id) !== 'member'
const option = (key, value, selected) =>
  `<option value="${key}"${key === selected ? ' selected' : ''}>${value}</option>`
const tag = (k, size = 15) => icon(k, size)
const rankMark = (k) =>
  `<span class="ms-grade" data-grade="${k}"><svg width="15" height="14" viewBox="0 0 16 15" aria-hidden="true"><path d="M2 12l6-3 6 3v2l-6-3-6 3z${k !== 'member' ? ' M2 8l6-3 6 3v2l-6-3-6 3z' : ''}${k === 'chief' ? ' M2 4l6-3 6 3v2l-6-3-6 3z' : ''}" fill="currentColor"/></svg>${ranks[k]}</span>`
const ctl = (mode, label, extra = {}, style = '', why = '') =>
  button('muster', label, { muster: mode, ...extra }, 'small ' + style, why)
const count = (m) =>
  m?.pending?.filter((p) => (m.code ? p.kind === 'request' : p.kind !== 'request') && timeLeft(m, p) > 0)
    .length || 0
const timeLeft = (m, p) => Math.max(0, Math.ceil((p.until - m.now - (performance.now() - m.received)) / 1000))
const timeMark = (n) => Math.floor(n / 60) + ':' + pads(n % 60)
const record = (glyph, name, sub, extra = '') =>
  `<span class="ms-insignia">${tag(glyph, 18)}</span><div class="ms-name"><b>${esc(name)}</b><small>${esc(sub)}</small></div>${extra}`
const label = (name, glyph, n = '') =>
  `<div class="ms-label">${tag(glyph)}<b>${name}</b><span>${n}</span></div>`

export function takeMuster(s, m, toast, line) {
  const prior = s.muster
  s.muster = m ? { code: '', ...m, received: performance.now() } : null
  const rail = document.querySelector('nav [data-page="fleet"]')
  const total = count(s.muster)
  let badge = rail?.querySelector('.ms-badge')
  if (total && rail) {
    if (!badge) {
      badge = document.createElement('span')
      badge.className = 'ms-badge'
      rail.appendChild(badge)
    }
    badge.textContent = String(total)
    badge.title = m.code ? '待审批入队申请' : '待确认入队邀请'
    badge.setAttribute('aria-label', badge.title + ' ' + total)
  } else badge?.remove()
  if (!m) return
  if (m.notice && m.code && (prior?.code !== m.code || prior.notice !== m.notice))
    line('team', '舰队公告', m.notice)
  const note = m.message || feedback[m.done]
  if (note) toast(note, !!m.failed)
  else if (
    m.code &&
    !m.done &&
    m.pending?.some((p) => p.kind === 'request' && !prior?.pending?.some((q) => q.ref === p.ref))
  )
    toast('收到入队申请　·　按 F 查看', false)
}

export function canRecruit(s, id) {
  return !!(
    s.features?.muster &&
    id &&
    id !== s.id &&
    !s.social?.book?.muted?.includes(id) &&
    !member(s, id) &&
    (!s.fleet.code || officer(s))
  )
}
export function inviteLink(s, id, name) {
  if (!canRecruit(s, id)) return ''
  return go(
    'fleet',
    s.fleet.code ? '邀请入队' : '组队邀请',
    { tab: 'muster', candidate: id, who: name, msPage: 'invite' },
    'small text ms-invite',
  )
}

export function musterHint(s) {
  if (!s.features?.muster) return ''
  const m = desk(s)
  const pending = count(m)
  const btn = tab(
    'muster',
    tag(pending ? 'mail' : 'locals') +
      ' ' +
      (pending ? (m.code ? '待审批 ' : '待确认 ') + pending : m?.code ? '入队管理' : '组建舰队 / 申请入队'),
    pending ? 'small primary ms-access' : 'small ms-access',
  )
  if (!m?.code)
    return `<div class="ms-join">${btn}<small>${m?.pending?.length ? '有 ' + m.pending.length + ' 项邀请与申请' : '可设为审批或仅限邀请'}</small></div>`
  return `<div class="ms-brief">${rankMark(rank(m, s.id))}<span>${policyName(m.policy)}</span>
 <div title="${esc(m.notice || '')}">${m.notice ? tag('flag', 13) + esc(m.notice) : '队长　' + esc(member(s, m.chiefId)?.name || '—')}</div>${btn}</div>`
}

function header(s, m, letters) {
  const aboard = !!m.code
  const name = aboard ? m.code : letters ? '舰队邀请与申请' : '组建舰队'
  const hero = aboard ? tag('fleet', 28) : tag(letters ? 'mail' : 'locals', 26)
  const rule = aboard
    ? rankMark(rank(m, s.id)) + `<span>${policyName(m.policy)}</span>`
    : letters
      ? '核对队长、岗位和集合点后再确认'
      : '跨星系组队　·　下线后自动离队'
  const size = aboard ? s.fleet.members.length : 0
  const strength = aboard
    ? `<div class="ms-strength" aria-label="${size} 人，上限 ${m.limit} 人"><strong>${pads(size)}</strong><small>／ ${pads(m.limit)}</small><div>${Array.from({ length: 12 }, (_, i) => `<i class="${i < size ? 'lit' : i >= m.limit ? 'off' : ''}"></i>`).join('')}</div></div>`
    : ''
  return `<header class="ms-head" data-active="${aboard}">
   <div class="ms-seal">${hero}</div><div class="ms-command"><h3>${esc(name)}</h3><div>${rule}</div></div>
   ${strength}</header>`
}

function controls(s, v, m) {
  const fresh = !m.code
  const choice = m.policy || (v.candidate ? 'invite' : 'review')
  const example = v.candidate
    ? Array.from(s.name || s.self.name || '')
        .slice(0, 11)
        .join('') + '小队'
    : ''
  const limit = m.limit || 12
  const link = fresh ? '组建舰队' : '保存变更'
  // Keep in-progress edits through a roster poll. A changed policy, cap or
  // bulletin gets its own form; a moving pilot or new application does not.
  const key = JSON.stringify([m.code, m.policy, m.limit, m.notice])
  return `<form data-form="musterSettings" data-key="ms-config-${esc(key)}" class="ms-config">
  <div class="ms-identity">${fresh ? `<label>舰队代号<input name="code" placeholder="输入新的舰队代号" maxlength="14" autocomplete="off" required value="${esc(example)}"></label>` : `<label>队长<strong>${esc(member(s, m.chiefId)?.name || '—')}</strong></label>`}
    <label>人数上限<select name="limit" aria-label="人数上限">${Array.from({ length: 12 }, (_, i) => i + 1)
      .map((i) => option(i, pads(i) + ' 人', limit))
      .join('')}</select></label>
  </div>
  <fieldset><legend>入队方式</legend>
   ${Object.entries(policies)
     .map(
       ([id, [name, why, symbol]]) => `<label class="ms-policy">
   <input type="radio" name="policy" value="${id}" ${choice === id ? 'checked' : ''}>
   ${tag(symbol, 18)}<span><b>${name}</b><small>${why}</small></span></label>`,
     )
     .join('')}
  </fieldset>
  <label>舰队公告<input name="notice" value="${esc(m.notice || '')}" maxlength="160" placeholder="选填，队员入队时可在舰队频道查看" autocomplete="off"></label>
  <div class="ms-submit"><small>${fresh ? esc(crewWarning(s) || '上限包含你自己，组队交接需要 10 秒。') : '更改入队方式会撤下招募并清空未处理的邀请与申请。'}</small>
  <button class="btn primary" type="submit" ${fresh && crewWarning(s) ? 'disabled' : ''}>${link}</button></div>
 </form>`
}

function inbox(s, m) {
  const items = m.pending || []
  const granted = !!m.code
  const title = granted ? '申请与邀请' : '我的邀请与申请'
  const content = items
    .map((q) => {
      const left = timeLeft(m, q)
      const ask = q.kind === 'request'
      const meta = q.origin
        ? loc(q.origin - 1) + ' · ' + duty[q.role]
        : q.code
          ? '代号 ' + q.code
          : !granted
            ? '队长 ' + q.chief
            : '定向邀请'
      const text = granted
        ? ask
          ? '申请入队'
          : q.kind === 'invite'
            ? '已邀请'
            : '已批准'
        : ask
          ? '等待审批'
          : q.kind === 'invite'
            ? '邀请你入队'
            : '申请通过'
      const no = left ? '' : '已到期'
      const full = granted ? s.fleet.members.length >= m.limit : q.size >= q.limit
      const hold = no || (full ? '舰队已满' : '')
      const ref = { ref: q.ref }
      const choices = granted
        ? ask
          ? ctl('approve', full ? '已满' : '批准', ref, 'primary', hold) + ctl('reject', '谢绝', ref, '', no)
          : q.canCancel
            ? ctl('cancel', '撤回邀请', ref, '', no)
            : ''
        : ask
          ? ctl('withdraw', '撤回申请', ref, '', no)
          : ctl('accept', full ? '等待空位' : '确认入队', ref, 'primary', hold || crewWarning(s)) +
            ctl('decline', '婉拒', ref, '', no)
      const extra =
        !granted && !ask
          ? crewWarning(s) || policyName(q.policy) + ' · ' + q.size + ' / ' + q.limit + ' 人'
          : ''
      return `<article data-key="ms-paper-${q.ref}" data-ticket="${q.ref}" class="ms-paper" data-kind="${q.kind}">
    <div>${record(ask ? 'player' : 'mail', q.name, meta)}<time class="${left < 30 ? 'urgent' : ''}">${no || timeMark(left)}</time></div>
    <footer><span>${text}</span>${choices}</footer>
    ${extra ? `<small>${esc(extra)}</small>` : ''}</article>`
    })
    .join('')
  const blank = granted ? '收到申请后可在这里批准或谢绝。' : '收到邀请或提出申请后，可在这里确认。'
  return `<section class="ms-inbox">${label(title, 'mail', items.length || '')}
 <div class="ms-papers">${content || `<p class="ms-empty">${blank}</p>`}</div></section>`
}

function entry(s, v, m, letters) {
  const candidate = v.candidate && v.who
  const form = `<div class="ms-notes">${candidate ? tag('flag') + ' 组队后即可邀请 ' + esc(candidate) : ''}</div>
   ${controls(s, v, m)}`
  const quick = `<div class="ms-links">${ctl('view', tag('locals') + ' 组建舰队', { view: 'create' })}${tab('roster', '用开放代号入队', 'text small')}</div>`
  return `<div class="ms-columns ${letters ? 'ms-letters' : 'ms-start'}">
  <section>${letters ? inbox(s, m) + '<p>邀请和申请不占名额。确认加入一支舰队时，其他邀请与申请将自动结束。</p>' + quick : form}</section>
  <aside>
   ${letters ? '' : inbox(s, m)}
   <section class="ms-apply">${label('申请加入其他舰队', 'send')}
   <form data-form="musterApply"><input required name="code" autocomplete="off" maxlength="14" aria-label="申请加入的舰队代号" placeholder="需要审批的舰队代号">
   <button class="btn" type="submit">申请</button></form>
   <small>审批通过后有两分钟确认。${esc(risk)}</small>
   </section>
   <div class="ms-links">${s.features?.rally ? go('tasks', tag('scan') + ' 寻找舰队', { tab: 'operations', opFamily: 'rally' }, 'text small') : ''}
   ${ctl(m.quiet ? 'listen' : 'quiet', tag(m.quiet ? 'mail' : 'mute') + (m.quiet ? ' 恢复邀请' : ' 暂停邀请'), {}, 'text')}</div>
  </aside>
 </div>`
}

function crew(s, m) {
  const chief = m.chiefId === s.id
  const rows = [...s.fleet.members]
    .sort((a, b) => a.seat - b.seat)
    .map((q) => {
      const own = q.id === s.id
      const grade = rank(m, q.id)
      const pilot = s.entities.find((e) => e.kind === 'player' && e.id === q.id)
      const image = pilot ? shipImg(pilot.class || 0) : tag('ship', 21)
      const where = q.moving ? '航行中' : q.sector >= 0 ? loc(q.sector) : '远方'
      const target = { target: q.id, stamp: m.stamp }
      const actions =
        chief && !own
          ? ctl(grade === 'deputy' ? 'demote' : 'promote', grade === 'deputy' ? '卸任' : '委任', target) +
            ctl('hand', '移交', target) +
            ctl('remove', '移出', target, 'ms-red')
          : own
            ? '<small>本舰</small>'
            : go('mail', '写信', { tab: 'write', target: q.id, name: q.name }, 'small text')
      return `<div class="ms-person" data-key="${esc(q.id)}">
    <span class="ms-seat">${pads(q.seat)}</span><div class="ms-face">${image}</div>
    <div class="ms-name"><b>${esc(q.name)}</b><small>${esc(where)}</small></div>${rankMark(grade)}
    <div class="ms-buttons">${actions}</div></div>`
    })
    .join('')
  const barred = (m.excluded || [])
    .map(
      (q) =>
        `<div class="ms-person" data-key="ms-block-${q.ref}">${record('lock', q.name, '本次编队中限制加入')}${ctl('restore', '解除限制', { ref: q.ref, stamp: m.stamp })}</div>`,
    )
    .join('')
  const caption = chief
    ? '副队长可定向邀请飞行员、审批申请。队长离线时优先由入队最早的副队长接任。'
    : '管理职务独立于会合席位，编队航程仍须驾驶员亲自确认。'
  return `<section class="ms-crew">${rows}<p>${caption}</p>
  ${barred ? label('限制名单', 'lock', m.excluded.length) + barred : ''}</section>`
}

function contacts(s, v, m) {
  const people = new Map()
  const add = (q) => {
    if (q?.id && canRecruit(s, q.id) && !people.has(q.id)) people.set(q.id, q)
  }
  const chosen = v.candidate
  if (v.query) {
    if (s.social?.query === v.query) for (const q of s.social.people || []) add(q)
  } else {
    if (chosen && v.who) add({ id: chosen, name: v.who, chosen: true })
    for (const e of s.entities) if (e.kind === 'player') add({ ...e, local: true })
    for (const id of s.social?.book?.contacts || [])
      if (s.social.lookup?.[id]?.active) add(s.social.lookup[id])
  }
  const disabled = s.fleet.members.length >= m.limit ? '编队已满' : ''
  const results = Array.from(people.values())
    .map((q) => {
      const where = q.chosen ? '选中的飞行员' : q.local ? '同场' : q.active ? '在线' : '离线'
      return `<div class="ms-person" data-key="ms-candidate-${esc(q.id)}">
    ${record('player', q.name, where + '　·　' + q.id)}
    ${ctl('invite', '邀请入队', { target: q.id, who: q.name, stamp: m.stamp }, 'primary', disabled || (!q.local && !q.chosen && !q.active ? '飞行员已离线' : ''))}
    </div>`
    })
    .join('')
  const blank = v.query
    ? s.social?.query === v.query
      ? '未找到可邀请的飞行员'
      : '正在搜索…'
    : '没有其他同场飞行员。可以搜索呼号，或从通讯录、飞行员档案中邀请。'
  return `<section class="ms-people"><form data-form="lookup">
 <input type="search" aria-label="搜索飞行员" autocomplete="off" maxlength="30" placeholder="呼号或飞行员编号" value="${esc(v.query || '')}" data-key="ms-query-${esc(v.query || '')}" id="searchPeople">
 <button type="submit" class="btn">${tag('search')} 搜索</button>${v.query ? ctl('clear', '清空', {}, 'text') : ''}</form>
 ${label(v.query ? '搜索结果' : '可邀请的飞行员', 'locals', people.size || '')}
 ${results || `<p class="ms-empty">${blank}</p>`}
 <p>邀请两分钟内有效。对方确认后入队，发出邀请不占名额。</p></section>`
}

const history = (m, take) =>
  `<div class="ms-log">${[...(m.log || [])]
    .reverse()
    .slice(0, take)
    .map((q) => `<div><time>${clock.format(q.at)}</time><span>${esc(q.text)}</span></div>`)
    .join('')}</div>`

function onboard(s, v, m) {
  const chief = s.id === m.chiefId
  const admin = officer(s, m)
  const pages = [['crew', '队员', 'locals']]
  if (admin) pages.push(['invite', '邀请飞行员', 'send'])
  if (chief) pages.push(['settings', '入队设置', 'tune'])
  pages.push(['log', '成员记录', 'log'])
  const page = pages.some(([key]) => key === v.msPage) ? v.msPage : 'crew'
  const nav = pages
    .map(([key, name, glyph]) => ctl('view', tag(glyph, 14) + name, { view: key }, key === page ? 'on' : ''))
    .join('')
  const main =
    page === 'invite'
      ? contacts(s, v, m)
      : page === 'log'
        ? history(m)
        : page === 'settings'
          ? controls(s, v, m)
          : crew(s, m)
  const routine =
    chief && m.policy !== 'invite' && s.features?.rally
      ? go('tasks', tag('scan') + ' 作战招募', { tab: 'operations', opFamily: 'rally' }, 'small text')
      : ''
  return `<div class="ms-notice" data-key="ms-notice">
  ${tag('flag', 14)}<b>舰队公告</b><span>${esc(m.notice || '暂无公告')}</span>
 </div>
 <div class="ms-columns"><section>
    <div class="ms-nav">${nav}</div>
    <div data-key="ms-page-${page}" class="ms-page">${main}</div>
 </section><aside>
    ${admin ? inbox(s, m) : ''}
    <section class="ms-timeline">${label('近期变动', 'clock', ctl('view', '全部记录', { view: 'log' }, 'text'))}${history(m, admin ? 4 : 8)}</section>
    <div class="ms-links">${tab('roster', tag('fleet') + ' 舰队编组', 'small text')}${routine}</div>
 </aside></div>`
}

export function musterPanel(s, v) {
  const m = desk(s) || { code: '', received: performance.now(), now: Date.now() }
  if (s.fleet.code !== m.code) return '<p class="ms-empty">正在同步舰队权限…</p>'
  const letters = !m.code && v.msPage === 'inbox'
  return `<section class="ms-desk" data-key="desk-${esc(m.code)}" aria-label="舰队入队管理">
 ${header(s, m, letters)}${m.code ? onboard(s, v, m) : entry(s, v, m, letters)}
 </section>`
}

function submitOrder(s, mode, details = {}) {
  const crew = desk(s)
  return { mode, note: crew?.code || '', stamp: crew?.stamp || 0, ...details }
}

export function musterSubmit(form, ctx) {
  const { s, submitted, confirm, send, toast } = ctx
  const values = new FormData(submitted)
  const code = String(values.get('code') || '').trim()
  if (form === 'musterApply') {
    if (!code) return toast('请输入需要审批的舰队代号')
    return send('muster', { mode: 'apply', note: code })
  }
  const crew = desk(s)
  const fresh = !s.fleet.code
  if ((!fresh && !crew) || (fresh && crewWarning(s))) return toast(crewWarning(s) || '舰队已变化，请重新核对')
  if (fresh && !code) return toast('请输入新代号')
  const policy = values.get('policy')
  const limit = Number(values.get('limit'))
  const notice = String(values.get('notice') || '').trim()
  if (limit < s.fleet.members.length || limit < 1 || limit > 12) return toast('人数上限需容纳所有现有成员')
  const payload = submitOrder(s, fresh ? 'found' : 'settings', {
    note: fresh ? code : crew.code,
    muster: { policy, limit, notice },
  })
  const apply = () => send('muster', payload)
  if (fresh)
    return confirm(
      '组建「' + code + '」',
      policyName(policy) + '，最多 ' + limit + ' 人。' + policies[policy][1] + risk,
      apply,
      '确认组建',
    )
  if (policy !== crew.policy)
    return confirm(
      '变更入队方式',
      '改为「' + policyName(policy) + '」会撤下公开招募，结束当前的申请和邀请。已在队的成员保留原有席位。',
      apply,
      '确认变更',
    )
  return apply()
}

export function musterAction(d, ctx) {
  const { s, send, update, confirm, toast } = ctx
  const mode = d.muster
  const m = desk(s)
  if (mode === 'view') return update({ msPage: d.view })
  if (mode === 'clear') return update({ query: '' })
  if (d.stamp && Number(d.stamp) !== m?.stamp) return toast('舰队已变化，请重新选择')
  const q = m?.pending?.find((q) => q.ref === Number(d.ref))
  const name = d.target ? member(s, d.target)?.name : ''
  const payload = submitOrder(s, mode, { target: d.target || '', ref: Number(d.ref) || 0 })
  const apply = () => send('muster', payload)
  if (mode === 'accept') {
    if (!q || !timeLeft(m, q)) return toast('邀请已到期')
    if (crewWarning(s)) return toast(crewWarning(s))
    return confirm(
      '确认加入舰队',
      q.name +
        ' 邀请你加入' +
        q.chief +
        '的舰队。' +
        (q.origin ? '前往' + loc(q.origin - 1) + '集合，负责' + duty[q.role] + '。' : '') +
        risk +
        '其他待处理的邀请和申请会一起结束。',
      apply,
      '确认入队',
    )
  }
  if (mode === 'invite')
    return confirm(
      '邀请 ' + d.who,
      '将「' + s.fleet.code + '」的入队邀请发送给这名飞行员？确认入队后队员可查看彼此的位置。',
      apply,
      '发送邀请',
    )
  if (mode === 'quiet')
    return confirm(
      '暂停接收邀请',
      '清除尚未接受的定向邀请。本次登录期间可随时恢复，已提交的申请仍然有效。',
      apply,
      '暂停邀请',
    )
  if (mode === 'approve' && q)
    return confirm(
      '批准 ' + q.name + ' 的申请',
      '对方有两分钟确认入队。确认后可查看队友位置，并有权拾取队友残骸中的物资。',
      apply,
      '批准申请',
    )
  if (['remove', 'promote', 'demote', 'hand'].includes(mode)) {
    if (!name) return toast('队员已离开')
    const [what, detail] = {
      remove: ['移出', '该队员离开舰队并进入交接。解除限制前无法再次加入本队。'],
      promote: ['委任副队长', '可处理申请并邀请其他人。只有队长能设置入队方式和管理职务。'],
      demote: ['解除副队长职务', '对方已签发的邀请同时失效，保留队员身份。'],
      hand: ['移交队长', '你将成为普通队员。现有招募、邀请和申请将结束。'],
    }[mode]
    return confirm(what + ' · ' + name, detail, apply, '确认' + what)
  }
  return apply()
}
