import { escapeHTML as esc } from './icons.js'
const pad = (n) => String(n).padStart(2, '0')
export function countdown(n) {
  const t = Math.ceil(Math.max(n, 0))
  const hours = Math.floor(t / 3600)
  return (hours ? hours + '∶' : '') + pad(Math.floor(t / 60) % 60) + '∶' + pad(t % 60)
}
export function minuteUTC(epoch, full = true) {
  const d = new Date(epoch * 1000)
  return (
    (full ? pad(d.getUTCMonth() + 1) + '/' + pad(d.getUTCDate()) + ' ' : '') +
    pad(d.getUTCHours()) +
    '∶' +
    pad(d.getUTCMinutes())
  )
}
export function warning(bay, now) {
  const ahead = bay.open - now
  if (!bay.open || now >= bay.close) return ['closed', '封存']
  if (ahead > 7200) return ['private', '已排期']
  if (ahead > 3600) return ['watch', '预告']
  if (ahead >= 600) return ['soon', '临近']
  if (ahead > 0) return ['near', '即将开放']
  if (bay.beam) return ['active', '接入中']
  return ['open', '开放中']
}
const percent = (b) => Math.floor(b.shield / 3) / 100
const duration = (s) => (s.self?.reagent?.friendly ? 300 : 600)
function diagnose(s, e) {
  const b = e?.silo
  if (!b || s.self?.docked) return '请在太空选择试剂仓'
  const m = s.self.reagent,
    now = s.now()
  if (m?.port === b.port) return ''
  if (!b.open || now < b.open || now >= b.close) return '试剂仓封存中'
  if (b.beam) return '已有舰船接入'
  if (m?.port) return '本舰已有接入'
  if (m?.until > now) return '机动约束 ' + countdown(Math.min(120, m.until - now))
  if (!m?.capable) return '需合资格作战舰或运输舰'
  if (now + duration(s) >= b.close) return '剩余时间不足'
  if (!(e.distance <= 30.018)) return '接近至 30 km 内'
  if (b.shield >= 3000) return '先将护盾击至低于 10%'
  return ''
}
const mark = `<svg viewBox="0 0 28 28" width="22" height="22" stroke="currentColor" stroke-width="1.3" fill="none" aria-hidden="true"><path d="M3 9l5-4h12l5 4v10l-5 4H8l-5-4ZM3 11h22M3 17h22M10 5v6m8-6v6M10 17v6m8-6v6"/><path d="M7 14h14" stroke-dasharray="2 2"/></svg>`
export function siloIndicator(s, selected, hud, glance) {
  const now = s.now(),
    m = s.self?.reagent
  if (s.self?.docked || !s.self) return false
  const u = m?.port && s.entities.find((e) => e.silo?.port === m.port)
  const e = u || (selected?.silo ? selected : null)
  const held = m?.until > now && !m.port
  if (!e && !held) return false
  const b = e?.silo
  const own = !!u
  const warn = diagnose(s, e)
  const link = b?.beam,
    live = b?.open <= now && now < b.close
  let title, mode, seconds, first, last, bar, button, action
  if (held) {
    title = '机动约束'
    mode = '解除'
    seconds = Math.min(120, m.until - now)
    first = '限速 1,000 m/s'
    last = '跃迁与离舰受限'
    bar = seconds / 1.2
    button = '明细'
    action = 'siloGuide'
  } else if (link) {
    const vessel = s.entities.find((q) => q.id === link.pilot)
    title = own ? '本舰接入' : '他舰接入'
    mode = '完成'
    seconds = Math.min(link.end - link.start, link.end - now)
    first = own ? '保持 30 km 内' : vessel?.name || '信号源未知'
    last = own ? e.distance?.toFixed(2) + ' km · 限速 1,000' : link.friendly ? '授权航次' : '普通航次'
    bar = ((now - link.start) * 100) / (link.end - link.start)
    button = own ? '断开' : '查看'
    action = own ? 'siloLink' : 'siloGuide'
  } else {
    title = live ? (b.shield >= 3000 ? '余量仓开放' : '护盾低于 10%') : '余量仓封存'
    seconds = (live ? b.close : b.open) - now
    mode = live ? '封存' : '开放'
    bar = percent(b)
    first = live ? '护盾 ' + bar + '%' : minuteUTC(b.open) + ' UTC'
    last = live ? warn || '可接入 · ' + duration(s) / 60 + ' 分钟' : '开放 2 小时'
    button = live && !warn ? '接入' : live ? '条件' : '排期'
    action = live ? 'siloLink' : 'siloGuide'
  }
  const pct = Math.min(100, Math.max(0, bar))
  const tone = held || (link && !own) ? 'alert' : own || (live && b.shield < 3000) ? 'live' : 'hold'
  const line = `<div class="mt-signal sw-handoff" data-tone="${tone}"><div class="mt-caption">${mark}<strong>${title}</strong><span>${mode}</span><b>${countdown(seconds)}</b></div><div class="mt-segments" role="meter" aria-label="${held ? '机动约束' : link ? '接入进度' : '试剂仓护盾'}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct}%"></i></div><div class="mt-facts"><span>${esc(first)}</span><b>${esc(last)}</b></div></div>`
  const copy = hud.firstElementChild
  if (copy.lastSignal !== line) {
    copy.innerHTML = line
    copy.lastSignal = line
  }
  const btn = hud.lastElementChild
  for (const n of [btn, glance]) {
    n.dataset.act = action
    n.dataset.id = e?.id || ''
    n.title = held ? '查看余量仓机动规则' : e.name + ' · ' + (warn || button)
    n.setAttribute('aria-label', n.title)
  }
  const brief = title + '　' + countdown(seconds)
  if (btn.textContent !== button) btn.textContent = button
  if (glance.textContent !== brief) glance.textContent = brief
  glance.style.setProperty('--claim-pct', pct + '%')
  hud.hidden = glance.hidden = false
  return true
}
export function siloDecision(s, id, send, toast, openPost) {
  const find = () => s.entities.find((q) => q.id === id && q.silo)
  const e = find()
  if (!e) return toast('目标已离场', false)
  const b = e.silo
  const m = s.self?.reagent
  const own = m?.port === b.port
  const span = duration(s)
  const note = diagnose(s, e)
  const frozen = {
    mode: own ? 'break' : 'start',
    ref: b.port,
    target: id,
    runId: b.open,
    item: s.self.class || 0,
    origin: s.scene.sector.id + 1,
    value: span,
  }
  const dialog = document.getElementById('silo-consent')
  const title = own ? '断开接入' : note ? '接入条件' : '接入余量仓'
  const notice = m?.friendly
    ? '授权接入立即通报本星系及两跳内的驾驶员。'
    : '开始时通报本星系，第 2 分钟通报相邻星系，第 5 分钟扩大到两跳内。'
  dialog.innerHTML = `<form method="dialog">
 <header><img src="media/tracks/9181.webp" alt=""><div><small>轨道作业　 /　 ${m?.friendly ? '已授权' : '未授权'}</small><h3 id="silo-caption">${title}</h3></div><button class="square" value="cancel" aria-label="关闭">×</button></header>
 <strong>${esc(e.name)}</strong>
 ${
   own
     ? `<p>进度会清零，试剂留在余量仓，其他舰船可立即接手。机动约束会再持续 120 秒。</p>`
     : `<dl><dt>开放时段 · UTC</dt><dd>${minuteUTC(b.open)} – ${minuteUTC(b.close, false)}</dd><dt>局部护盾　&lt; 10%</dt><dd class="${b.shield >= 3000 ? 'bad' : ''}">${b.shield.toLocaleString('zh-CN')} / 30,000</dd>
 <dt>作业范围　≤ 30 km</dt><dd class="${e.distance > 30 ? 'bad' : ''}">${e.distance.toFixed(2)} km</dd>
 <dt>接入时长</dt><dd>${span / 60} 分钟</dd></dl>
 ${note ? `<p class="bad">${esc(note)}</p>` : ''}
 <p>${notice} 完成后试剂进入公共货柜，任何人可在 2.5 km 内取走。</p>`
 }
 <p class="constraint">限速 1,000 m/s，禁止跃迁、跳跃、隐形、离舰与停靠。${own ? '' : '超距、断线或主动中断后继续约束 120 秒。'}</p>
 <footer><button value="cancel" autofocus>取消</button><button value="plan">吊港详情</button>${!note ? `<button class="primary" value="issue">${own ? '确认断开' : '接入 ' + span / 60 + ' 分钟'}</button>` : ''}</footer></form>`
  dialog.returnValue = ''
  dialog.onclose = () => {
    if (dialog.returnValue === 'plan') return openPost(b.port)
    if (dialog.returnValue !== 'issue' || note) return
    const fresh = find()
    if (
      !fresh ||
      fresh.silo.port !== b.port ||
      fresh.silo.open !== b.open ||
      own !== (s.self?.reagent?.port === b.port) ||
      (!own && (diagnose(s, fresh) || duration(s) !== span))
    )
      return toast('作业条件已变，请重新确认', false)
    send('siphon', frozen)
  }
  dialog.showModal()
}
