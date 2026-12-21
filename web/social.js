import { seatAction, seatChart, seatLabel } from './formationseats.js'
import { musterPanel, musterHint, musterAction, musterSubmit, inviteLink } from './muster.js'
import { crewWarning } from './berthwatch.js'
import { vehicleSpec } from './capspec.js'
import { opinions, personalMark, personalLabel } from './relations.js'
import { wingPanel, wingAction, mountWing } from './wing.js'
import { meetingPanel, meetingCount, mountMeeting, meetingInput, meetingAction } from './meeting.js'
import { formationLeg, formationRange, bearingLabel, rosterBeacon } from './formation.js'
import { crewKey } from './crewplot.js'
import { wingNote } from './standby.js'
import { orbitOf } from './astrometry.js'
import { icon, num, dist, escapeHTML as esc } from './icons.js'
import { $, loc, clock, day, bar, at, shipImg } from './ui.js'
import {
  button,
  data,
  go,
  pick,
  cmd,
  fly,
  tab,
  section,
  title,
  inset,
  notice,
  empty,
  actions,
  split,
  cols,
  row,
  listItem,
} from './controls.js'

import { campaignBoard, campaignClick } from './campaign.js'
import { corporation, guildAction, guildSubmit, crest } from './corporation.js'

const communication = (mode, target, extra = {}) => ({ op: 'contact', mode, target, ...extra })
const mailTo = (id, name, label = '写信') =>
  go('mail', icon('mail', 14) + ' ' + label, { tab: 'write', target: id, name }, 'small')
const status = (u) => (u?.active ? (u.location >= 0 ? loc(u.location) : '在线') : '离线')
function crewSymbol(e) {
  const glyph = rosterBeacon(e.sector, e.orbit ?? 0)
  return `<span class="crew-symbol ${glyph}">${icon(glyph, 23)}</span>`
}
function viewCrew(s, e, can, img, name, sub) {
  const own = s.id === e.id
  if (!own && !can) return row(img, name, sub)
  const opts = { tab: 'planner', watch: { key: own ? 'me' : crewKey(e.id) } }
  const tip = '在星图上查看' + (own ? '本舰' : e.name) + '的位置'
  return `<button type="button" class="crew-track" ${data({ do: 'go', go: 'map', options: JSON.stringify(opts) })} title="${esc(tip)}">${row(img, name, sub, `<span class="track-symbol">${icon('map', 16)}<span>星图</span></span>`)}</button>`
}
function distanceBadge(s, e) {
  const r = formationRange(s, e)
  return `<span class="crew-range" title="${esc(r.tip || '')}"><small>${esc(r.label)}</small><b>${esc(r.value)}</b></span>`
}
function fleet(s,v) {
  const f = s.fleet
  if (!f.code) {
    const aboard =
      s.self?.action === 'cross' ? [] : s.entities.filter((e) => e.kind === 'player' && e.id !== s.id)
    return `<div class="fleet-spread"><div class="assembly">
      <div>${shipImg(2)}${shipImg(3)}${shipImg(4)}</div>
      <div><small>战术网络　/　临时编组</small><h3>与其他飞行员组队</h3></div></div>
      ${inset(
        `<p>输入代号可加入开放舰队。代号未被占用时，将新建一支最多 12 人的开放舰队。下线后自动退队。</p>
      <form class="line" data-form="fleet"><input id="fleetName" maxlength="14" placeholder="舰队代号" aria-label="舰队代号" required autocomplete="off"><button class="btn primary" ${crewWarning(s) ? 'disabled':''}>加入舰队</button></form><p class="seat-limit">${crewWarning(s)||'加入、离开或更换舰队后需交接 10 秒。'}</p>` +
          musterHint(s) +
          (s.features?.rally ? go('tasks','作战行动 · 寻找舰队',{tab:'operations',opFamily:'rally'},'small'):'') +
          (s.features?.fleetAid ? '<a class="btn small" href="/clinic.html" target="_blank" rel="noopener noreferrer">飞行学院 · 单人救援演练 ↗</a>' : '') +
          section('同场飞行员', tab('beacon', '查看全部 ' + icon('right', 14), 'text')) +
          (aboard
            .slice(0, 3)
            .map((e) => player(s, e))
            .join('') ||
            empty(
              '未见其他飞行员的舰船',
              '可在通讯录向其他舰长留言并约定代号。',
              go('mail', '通讯录', { tab: 'friends' }),
              'fleet',
            )),
        'paper',
      )}</div>`
  }
  const ordered = [...f.members].sort(
    (a, b) => Number(b.id === s.id) - Number(a.id === s.id) || a.name.localeCompare(b.name),
  )
  const members = ordered
    .map((e) => {
      const inFlight = s.scene.entities?.find((q) => q.id === e.id && q.action === 'cross')
      const ship = s.self?.action === 'cross' ? null : s.entities.find((p) => p.id === e.id)
      if (inFlight || (e.moving && !ship)) {
        const q = formationLeg(s, e)
        const point = q ? q.text : loc(inFlight ? s.scene.sector.id : e.sector)
        const badge = q ? shipImg(q.hull || 0) : inFlight ? shipImg(inFlight.class || 0) : icon('send', 23)
        return `<div class="squadron formation" data-key="${esc(e.id)}">
        ${viewCrew(s, e, !!q, badge, seatLabel(s,e) + esc(e.name) + (e.id === s.id ? ' · 我' : '') + '　<em>折航中</em>', esc(point))}
        <div class="fleet-stats">${q ? `<span data-span="${q.range}" title="全程 ${q.range} · 以两座固定航标为准">${q.waiting ? '等待回报' : '余 ' + q.remaining + '　约 ' + q.seconds.toFixed(1) + ' s'}</span>${bar(q.fraction, 1)}` : '已离开本地航区'}</div>
        <div class="crew-actions">${e.id === s.id ? '' : mailTo(e.id, e.name)}</div>
      </div>`
      }
      return `<div class="squadron" data-key="${esc(e.id)}">
     ${viewCrew(s, e, !!ship || (e.sector >= 0 && e.orbit >= 0), ship ? shipImg(ship.class || 0) : crewSymbol(e), seatLabel(s,e) + esc(e.name) + (e.id === s.id ? ' · 我' : ''), ship ? (wingNote(ship, s.scene.sector.id, s) || vehicleSpec(s.catalog, ship.class || 0).name) + (e.id !== s.id && !ship.docked ? '　·　' + dist(ship.distance) : '') : e.sector < 0 ? '离线' : esc(loc(e.sector) + ' · ' + bearingLabel(s, e.sector, e.orbit ?? 0)))}
     <div class="fleet-stats">${ship?.docked ? '已停靠' : ship ? `<span>护盾　${num(ship.shield)}　舰体　${num(ship.hp)}</span>${bar(ship.hp, ship.maxHp)}` : distanceBadge(s, e)}</div>
     <div class="crew-actions">${ship ? (e.id === s.id ? '' : fly('', '选中', e.id, 'small')) : go('map', e.orbit < 0 ? '查看星系' : '前往编队', e.orbit >= 0 && e.sector === s.scene.sector.id ? { tab: 'orbits', way: e.orbit || 0 } : { item: e.sector }, 'small')}
     ${e.id === s.id ? '' : mailTo(e.id, e.name)}</div>
   </div>`
    })
    .join('')
  return inset(
    title(
      '舰队　' + esc(f.code),
      icon('fleet', 36),
      button('roster', '刷新位置', {}, 'small'),
      ordered.length + ' / ' + (s.muster?.code === f.code ? s.muster.limit : 12) + ' 名飞行员',
    ) +
      musterHint(s) +
      (s.features?.fleetCalls ? button('callDesk', icon('flag', 15) + ' 报靶记录', {}, 'small') + '　' : '') +
      (s.features?.fleetAid ? button('aidWatch', icon('rescue', 15) + ' 舰队支援 · Shift+J', {}, 'small') + '　' : '') +
      (s.features?.wing
        ? tab(
            'wing',
            icon('fleet', 15) + (f.wing ? ' 编队折航 · ' + f.wing.members.length + ' 艘确认' : ' 编队折航'),
            f.wing ? 'primary' : 'small',
          ) + '　'
        : '') +
      tab(
        'meeting',
        icon('flag', 15) + ' 会合航标' + (meetingCount(s) ? ' · ' + meetingCount(s) + ' 份待接收' : ''),
        meetingCount(s) ? 'primary' : 'small',
      ) +
      seatChart(s,v)+members +
      notice(
        '点击队友名看星图。选中身边的队友按 Shift+V 双舰同框。报靶后，队友可在通讯区选中目标、申请锁定或回复收到。',
        '',
        'flag',
      ) +
      actions(
        button('leave', '离开舰队', {}, 'red',crewWarning(s)),
        button('channel', '舰队频道', { channel: 'team' }),
        button(
          'broadcast',
          (s.features?.fleetCalls ? '报靶 · ' : '广播目标 · ') + esc(s.target()?.name || '未选择'),
          {},
          'primary',
          s.target() ? '' : '请先选中目标',
        ),
      ),
    'crew-list',
  )
}
function player(s, e) {
  return `<div class="contactrow">${row(shipImg(e.class || 0), personalLabel(s, e.id) + esc(e.name), vehicleSpec(s.catalog, e.class || 0).name + (e.badge ? '　[' + esc(e.badge) + ']' : ''))}
 <span>${e.docked ? '已停靠' : dist(e.distance)}</span>${go('inspect', '档案', { target: e.id }, 'text small')}${inviteLink(s, e.id, e.name)}${markTool(s, e.id, e.name)}${mailTo(e.id, e.name)}</div>`
}
function around(s) {
  const crew = s.entities
    .filter((e) => e.kind === 'player' && e.id !== s.id)
    .sort((a, b) => a.distance - b.distance)
  return inset(
    section(
      esc(loc(s.scene.sector.id) + ' · ' + bearingLabel(s, s.scene.sector.id, orbitOf(s))),
      crew.length + ' 人',
    ) +
      (crew.map((e) => player(s, e)).join('') ||
        empty(
          '暂时只有你在这里',
          '可在星系轨道图查看其他航区的在线人数。',
          go('map', '星系轨道', { tab: 'orbits' }),
          'location',
        )),
  )
}
function markTool(s, id, name) {
  if (!s.features?.privateMarks || !id || id === s.id) return ''
  const grade = personalMark(s, id)
  return go(
    'mail',
    grade ? personalLabel(s, id) : '私人标记',
    { tab: 'friends', marked: id, markname: name },
    'text small private-entry',
  )
}

function markEditor(s, v) {
  if (!s.features?.privateMarks || !v.marked || v.marked === s.id) return ''
  const { book, lookup, people } = s.social
  const id = v.marked
  const contact = lookup?.[id] || people?.find((p) => p.id === id) || s.entities.find((e) => e.id === id)
  const name = contact?.name || v.markname || id
  const current = personalMark(s, id)?.score || 0
  const total = Object.keys(book.marks || {}).length
  const full = total >= 64 && !current
  const choices = opinions
    .map(({ score, label, tone }) => {
      const mark = score === 0 ? '◇' : score < 0 ? (score === -2 ? '−−' : '−') : score === 2 ? '++' : '+'
      const why = score === current ? '当前标记' : full ? '已达 64 项，请先清除其他标记' : ''
      return cmd(
        '<span style="--ink:' +
          tone +
          '"><i aria-hidden="true">' +
          mark +
          '</i>' +
          label +
          (current === score ? '<span class="mark-tick" aria-label="当前标记">✓</span>' : '') +
          '</span>',
        communication('mark', id, { item: score, ref: current + 3 }),
        'mark-choice' + (score === current ? ' chosen' : ''),
        why,
        { score },
      )
    })
    .join('')
  return (
    '<section class="mark-editor" aria-label="私人标记" data-key="mark-' +
    esc(id) +
    '">' +
    '<div class="mark-head"><b>' +
    icon('player', 18) +
    ' ' +
    esc(name) +
    '</b><small>私人标记</small>' +
    pick('完成', { marked: null, markname: null }, 'small text') +
    '</div>' +
    '<div class="mark-options" role="group" aria-label="选择私人标记">' +
    choices +
    '</div>' +
    '<p>选中即保存。仅自己可见，选「中立」清除。标红不会授予交战许可，也不会关注对方或分享位置。</p>' +
    (full ? '<p class="mark-full">已保存 64 项，请先清除另一位飞行员的标记。</p>' : '') +
    '</section>'
  )
}
function markList(s, list) {
  if (!s.features?.privateMarks) return ''
  const marks = s.social.book.marks || {}
  const ids = Object.keys(marks).sort((a, b) => marks[a] - marks[b] || a.localeCompare(b))
  return (
    section('私人标记', ids.length + ' / 64') +
    (ids.length
      ? '<div class="personal-list">' + list(ids) + '</div>'
      : '<p>在档案或搜索结果中选择「私人标记」。颜色只表示自己的判断，能否交战请看许可。</p>')
  )
}

export function contactTools(s, id, name) {
  const book = s.social.book
  const follow = book.contacts?.includes(id),
    mute = book.muted?.includes(id)
  return (
    cmd(follow ? '取消关注' : '关注', communication(follow ? 'unfollow' : 'follow', id), 'text small') +
    cmd(mute ? '解除屏蔽' : '屏蔽', communication(mute ? 'unmute' : 'mute', id), 'text small') +
    inviteLink(s, id, name) +
    markTool(s, id, name)
  )
}
function contact(s, u, picker = false) {
  if (!u || u.id === s.id) return ''
  const id = u.id,
    near = s.entities.some((e) => e.id === id)
  const glyph = u.tag ? crest(u.tag) : icon('player', 24)
  const affiliation = u.alliance ? '　·　[' + esc(u.alliance) + ']' : ''
  const relation = Number.isInteger(u.allianceMark)
    ? `　<span class="pact-grade" data-tone="${u.allianceMark}" title="联盟外交态度，交战请另查许可">联盟 ${u.allianceMark > 0 ? '+' : ''}${u.allianceMark*5}</span>`
    : ''
  return `<div class="contactrow" data-key="${esc(id)}">
   ${row(glyph, (u.tag ? '[' + esc(u.tag) + '] ' : '') + esc(u.name), esc(id) + affiliation + relation)}
   <span class="${u.active ? 'gain' : ''}">${u.location >= 0 ? go('map', at(u.location), { item: u.location }, 'text small') : status(u)}</span>
   ${picker ? pick('选择', { target: id, name: u.name }, 'small primary') : actions(near ? go('inspect', '档案', { target: id }, 'text small') : '', contactTools(s, id, u.name), mailTo(id, u.name))}
  </div>`
}
const search = (v) => `<form class="line" data-form="lookup">
 <input type="search" id="searchPeople" value="${esc(v.query || '')}" maxlength="30" placeholder="输入呼号或飞行员编号" aria-label="搜索飞行员" autocomplete="off">
 <button class="btn primary">${icon('search', 15)} 搜索</button></form>`
function matches(s, v, picker = false) {
  if (!v.query) return ''
  if (v.query !== s.social.query) return '<p>正在搜索…</p>'
  return (
    section('匹配结果', pick('清空', { query: '' }, 'text small')) +
    ((s.social.people || []).map((u) => contact(s, u, picker)).join('') || '<p>没有找到其他飞行员</p>')
  )
}
function directory(s, v) {
  const { book: b, lookup } = s.social
  const list = (ids = []) => ids.map((id) => contact(s, lookup[id])).join('')
  return inset(
    markEditor(s, v) +
      section('查找飞行员', button('reload', '刷新', {}, 'text small')) +
      search(v) +
      matches(s, v) +
      markList(s, list) +
      section('关注', num(b.contacts?.length) + ' / 64') +
      (list(b.contacts) ||
        notice(
          '关注一名舰长后，对方可以看到你的在线位置。同一军团成员也能共享位置。屏蔽会阻止站内信与本地、军团频道消息。',
        )) +
      section('屏蔽', num(b.muted?.length) + ' / 64') +
      (list(b.muted) || '<p>没有屏蔽的飞行员</p>'),
  )
}
function write(s, v) {
  const { book: b, lookup } = s.social
  const title = v.target
    ? `<div class="address">${row(icon('player', 19), esc(v.name || lookup[v.target]?.name || v.target), esc(v.target))}${pick('更改收件人', { target: null, name: '' }, 'text small')}</div>`
    : search(v)
  const writing = `<form data-form="write" class="letter-form">
      <textarea aria-label="信件正文" id="mailCopy" rows="6" maxlength="240" required placeholder="写下要留给对方的话…" autocomplete="off"></textarea>
      ${split('<small>每封信最多 240 字　/　发送间隔 3 秒</small>', `<button class="btn primary" ${!v.target ? 'disabled' : ''}>${icon('send', 15)} 发送信件</button>`)}
   </form>`
  const local = s.entities.filter((e) => e.kind === 'player' && e.id !== s.id)
  const contacts = v.query
    ? matches(s, v, true)
    : section('常用联系人') +
      ((b.contacts || []).map((id) => contact(s, lookup[id], true)).join('') ||
        local.map((e) => contact(s, { ...e, active: true, location: s.scene.sector.id }, true)).join('') ||
        '<p>可按呼号或飞行员编号搜索收件人。</p>')
  return inset(section('收件人') + title + writing + (!v.target ? contacts : ''), 'paper')
}
function mail(s, v) {
  const { lookup, book: b } = s.social,
    out = v.tab === 'outbox'
  const list = (b.letters || []).filter((t) => (out ? t.from === s.id : t.to === s.id)).reverse()
  const current = list.find((t) => t.id === v.ref) || list[0]
  const name = (t) => (out ? lookup[t.to]?.name || t.to : t.name)
  const shelf = list
    .map((t) =>
      listItem(
        icon(!t.read ? 'mail' : 'mailOpen', 16),
        esc(name(t)),
        esc(t.text),
        current?.id === t.id,
        { ref: t.id },
        `<em class="${t.read ? '' : 'gold'}">${clock(t.at)}</em>`,
      ),
    )
    .join('')
  const id = out ? current?.to : current?.from
  const letter = current
    ? inset(
        title(
          esc(name(current)),
          icon(out ? 'send' : 'mail', 28),
          `<small>${day(current.at)}　${clock(current.at)}</small>`,
          (out ? '发往　' : '来自　') + esc(id),
        ) +
          `<div class="letterbody">${esc(current.text)}</div>` +
          actions(
            button('deleteMail', '删除', { id: current.id }, 'red'),
            !current.read ? cmd('标为已读', communication('read', null, { ref: current.id })) : '',
            contactTools(s, id, name(current)),
            mailTo(id, name(current), out ? '继续写信' : '回复'),
          ),
      )
    : empty(
        out ? '还没有发出信件' : '收件箱为空',
        '可为离线的飞行员留信。收件与发件共保留最近 64 封。',
        tab('write', '写信', 'primary'),
        'mail',
      )
  return cols(
    section(out ? '已发送' : '最近通信', list.length + ' 封') + `<div class="shelf-track">${shelf}</div>`,
    letter,
    'postoffice',
  )
}
export function render(s, v) {
  if (v.tab === 'muster') return musterPanel(s, v)
  if (v.tab === 'wing') return wingPanel(s, v)
  if (v.tab === 'meeting') return meetingPanel(s, v)
  if (v.tab === 'roster') return fleet(s,v)
  if (v.tab === 'beacon') return around(s)
  if(v.page==='guild'&&v.tab==='campaign')return campaignBoard(s,v)
  if (!s.social) return empty('正在同步通讯记录')
  if (v.page === 'guild') return corporation(s, v)
  switch (v.tab) {
    case 'inbox':
    case 'outbox':
      return mail(s, v)
    case 'friends':
      return directory(s, v)
    case 'write':
      return write(s, v)
  }
}
export function submit(form, ctx) {
  if (form === 'musterSettings' || form === 'musterApply') return musterSubmit(form, ctx)
  const { s, v, update, commit, toast, send } = ctx
  if (form === 'fleet'&&crewWarning(s)) return toast(crewWarning(s))
  if (form === 'fleet') return send('fleet', { text: $('#fleetName').value.trim() })
  if (form === 'lookup') return update({ query: $('#searchPeople').value.trim(), rollPage: 0 })
  if (form === 'write') {
    const note = $('#mailCopy').value.trim()
    if (!v.target || !note) return toast('请确认收件人与正文')
    v.waiting = { target: v.target, note, last: s.social.book.letters?.at(-1)?.id || 0 }
    return commit(communication('mail', v.target, { note }))
  }
  if (v.page === 'guild') guildSubmit(form, ctx)
}
export function input(node, ctx, type) {
  if (ctx.v.tab === 'meeting') meetingInput(node, ctx, type)
}
export function after(ctx) {
  const { s, v, tab } = ctx
  if (v.tab === 'wing') return mountWing(ctx)
  if (v.tab === 'meeting') return mountMeeting(ctx)
  if (v.tab !== 'write' || !v.waiting) return
  const d = v.waiting
  if (
    s.social.book.letters?.some(
      (t) => t.id > d.last && t.from === s.id && t.to === d.target && t.text === d.note,
    )
  ) {
    v.waiting = null
    tab('outbox')
  }
}
export function action(op, d, ctx) {
  if (op === 'muster') return musterAction(d, ctx)
  const { s, v, send, close, commit, need, confirm } = ctx
  if(v.page==='guild'&&v.tab==='campaign'&&['warHop','warAim'].includes(op))return campaignClick(op,d,ctx)
  if (v.tab === 'wing' && ['wingUndock', 'sail'].includes(op)) return wingAction(op, d, ctx)
  if (v.tab === 'meeting' && (op === 'meetReply' || op === 'meetOffer' || op === 'meetSwitch'))
    return meetingAction(op, d, ctx)
  if (op === 'reload') return need()
  if (op === 'channel') {
    close()
    $('[data-channel=' + d.channel + ']').click()
    return
  }
  if (op === 'aidWatch') {
    close()
    s.aidWatch?.open()
    return
  }
  if (op === 'callDesk') {
    close()
    s.calls.open()
    return
  }
  if (op === 'broadcast') {
    close()
    s.calls.post(s.selected)
    return
  }
  if (v.tab==='roster'&&['previewSeat','changeSeat'].includes(op))return seatAction(op,d,ctx)
  if (op==='leave'&&crewWarning(s))return ctx.toast(crewWarning(s))
  if (op === 'leave') return send('fleet', { text: '' })
  if (op === 'roster') return send('roster')
  if (op === 'deleteMail')
    return confirm(
      '删除信件',
      '此操作会删除你的信件副本。',
      () => commit(communication('delete', null, { ref: +d.id })),
      '删除',
    )
  if (v.page === 'guild') guildAction(op, d, ctx)
}
