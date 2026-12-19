import { bodyCode, gateSite, stars, stationName, gateName } from './galaxy.js'
import { icon, num, escapeHTML as esc } from './icons.js'
import { portrait } from './ui.js'
import { button, go, pick, empty } from './controls.js'
import { orbitOf, KM_AU, needsCharge, travelTo } from './astrometry.js'
import { environment } from './regions.js'
import { flightDistance } from './course.js'
import { pinLocation } from './mooring.js'
import { relayState, relayPay, jobsAt } from './blindleg.js'

const au = (d) => d.toFixed(2) + ' AU'
const money = (d) => num(relayPay(d)) + ' CR'
const step = (m) => (m.receipt ? 4 : m.complete ? 3 : m.here ? 2 : m.site && m.order ? 1 : 0)
function strip(m) {
  const {
    offer: { au: span },
    sample,
    at,
    start,
    end,
    gap,
    order,
  } = m
  const left = 40,
    right = 820,
    scale = 780 / span
  const x = (d) => (left + scale * d).toFixed(2)
  const size = (n) => (scale * n).toFixed(2)
  const ticks = Array.from({ length: Math.ceil(span) }, (_, i) => {
    const v = i % 5 === 0
    return `<path d="M${x(i)} 120v${v ? 9 : 4}" opacity="${v ? 0.7 : 0.35}" stroke="#a2cfeb"/>${v && span - i > 2 ? `<text x="${x(i)}" y="149">${i}</text>` : ''}`
  }).join('')
  const glow = sample ?? span / 2
  const crown = (
    color,
    pos,
    flip,
  ) => `<g transform="translate(${pos} 92) scale(${flip} 1)" fill="none" stroke="${color}">
    <g fill="#060e16"><circle r="17" opacity=".9"/><circle r="21" stroke-opacity=".35"/></g>
    ${[28, 42, 61].map((k, i) => `<path opacity="${0.86 - i * 0.25}" d="M${k} ${-k * 0.46} q${k * 0.23} ${k * 0.46} 0 ${k * 0.92}"/>`).join('')}
 </g>`
  return `<svg class="rs-scale" viewBox="0 0 860 162" role="img" aria-label="委托航段 ${au(span)}，以空间站为零点。两端各按 12 AU 计算，盲区 ${au(gap)}，选址在 ${au(start)} 至 ${au(end)} 之间。">
 <defs>
 <linearGradient id="rs-reach"><stop stop-color="#53cab8" stop-opacity=".68"/><stop offset="1" stop-color="#70e9df" stop-opacity=".02"/></linearGradient>
 <pattern id="rs-stripes" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(40)"><line y2="7" stroke="#efbf77" stroke-width="2" opacity=".31"/></pattern>
 </defs>
 <path d="M${x(12)} 53v-13H${x(span - 12)}v13" fill="none" stroke="#ddae6c"/>
 <text x="430" y="29" fill="#ffdb9a" font-size="18">盲区　${au(gap)}</text>
 <text x="${x(5.9)}" y="55" fill="#89dbd7">站端　12 AU</text>
 <text x="${x(span - 5.9)}" y="55" fill="#89dbd7">门端　12 AU</text>
 <rect x="${left}" y="69" width="${size(12)}" height="46" fill="url(#rs-reach)" opacity=".64"/>
 <rect x="${left}" y="69" width="${size(12)}" height="46" fill="url(#rs-reach)" opacity=".64" transform="translate(860) scale(-1 1)"/>
 <rect x="${x(12)}" width="${size(gap)}" y="69" height="46" fill="#d5853e" opacity=".11"/>
 <rect x="${x(start)}" width="${size(end - start)}" y="69" height="46" fill="url(#rs-stripes)" stroke="#fac680" stroke-width="1.5"/>
 <path d="M40 92H820" stroke="#bcdfea" stroke-opacity=".64" stroke-dasharray="3 4"/>
 ${[12, span - 12].map((v) => `<path d="M${x(v)} 56v63" stroke="#93e2db" stroke-dasharray="4 2"/>`).join('')}
 ${crown('#8dfaf1', left, 1)}${crown('#8dfaf1', right, -1)}
 <g transform="translate(40 92)" fill="none" stroke="#b8f7ed" stroke-width="1.8"><path d="M-9 -9h18v18h-18zM-6 0H6M0 -6v12"/></g>
 <g transform="translate(820 92)" fill="none" stroke="#b8f7ed" stroke-width="1.8"><path d="M-10 0L0 -10L10 0L0 10z"/><circle r="4"/></g>
 <g transform="translate(${x(glow)} 92)" stroke="#ffd392"><path d="M0 -11L11 0L0 11L-11 0Z" fill="${sample === null ? '#171921' : '#ffcc7e'}" stroke-width="1.5"/><circle r="3" fill="#17232b"/></g>
 ${order?.toPort ? `<path d="M65 83H${x(glow - 0.8)}" stroke="#82f7ba" stroke-width="2.5"/>` : ''}
 ${order?.toGate ? `<path d="M795 83H${x(glow + 0.8)}" stroke="#82f7ba" stroke-width="2.5"/>` : ''}
 ${at !== null ? `<g transform="translate(${x(at)} 92)"><path d="M0 -32v60" stroke="#fff" stroke-dasharray="2.5 2.5"/><path d="M-8 -33H8L0 -20Z" fill="#f8ffff" stroke="#0b1824" stroke-width="1.6"/></g>` : ''}
 ${ticks}<text x="814" y="149" fill="#dcf8fa">${span.toFixed(2)}</text>
 </svg>`
}

function choices(m) {
  const q = m.offer
  if (m.order) {
    const active = step(m)
    return `<ol class="rs-steps">${['沿途留标', '折返航标', '两端测向', '回港交付'].map((v, i) => `<li class="${active === i ? 'now' : active > i ? 'done' : ''}"><i>${active > i ? icon('check', 14) : '0' + (i + 1)}</i>${v}</li>`).join('')}</ol>`
  }
  const rows = m.jobs.filter((j) => j.port === q.port && j.system === q.system)
  const choices = [...new Map(m.jobs.map((r) => [r.system * 64 + r.port, r])).values()]
  const selector =
    choices.length > 1
      ? `<label>委托站 <select aria-label="委托站" data-rs-port>${choices
          .map((r) => {
            const first = m.jobs.find((k) => k.port === r.port && k.system === r.system)
            return `<option value="${first.key}" ${q.system === r.system && q.port === r.port ? 'selected' : ''}>${stars[r.system].name} · ${stationName(r.system, r.port)}</option>`
          })
          .join('')}</select></label>`
      : ''
  return `<div class="rs-choices">${selector}<div>${rows.map((r) => pick(`${gateName(stars[r.system], r.gate).replace('星门 · ', '')}<small>${au(r.au)}</small>`, { job: r.key }, 'small ' + (q.key === r.key ? 'rs-current' : ''))).join('')}</div></div>`
}

function readouts(s, m) {
  const { offer: q, order, site, start, end, sample, at } = m
  const row = (label, i, d, value) => {
    const link = m.order && m.here && !m.complete
    const station = i === q.port
    const nearby = !site && !m.moving && (station ? m.home : m.remote)
    const docked = nearby && station && s.self.docked
    const hub = nearby && s.entities.find((e) => e.kind === (station ? 'station' : 'gate'))
    const reading = docked
      ? '已停靠'
      : nearby
        ? Number.isFinite(hub?.distance)
          ? flightDistance(hub.distance)
          : '—'
        : value
          ? au(value / KM_AU)
          : d == null
            ? '—'
            : d < 0.01
              ? flightDistance(d * KM_AU)
              : au(d)
    const legend = nearby
      ? docked
        ? '委托站'
        : station
          ? '距停靠信标'
          : '距门心'
      : value
        ? num(value) + ' km'
        : site
          ? '航标至' + label
          : at != null
            ? '当前沿程距离'
            : '抵达后读数'
    return `<div class="rs-reading ${value ? 'rs-found' : ''}">
   <span>${icon(i === q.port ? 'station' : 'gate', 16)} ${label}</span>
   <strong>${reading}</strong>
   <small>${legend}</small>
   ${link ? button('rsLook', value ? '已测量' : '定向测量', { aim: i }, 'small ' + (value ? '' : 'primary'), value ? '已记录' : '') : ''}
   </div>`
  }
  const d = sample ?? at
  const reserve = site
    ? Math.min(sample - 12, 24 - sample, q.au - sample - 12, 24 - (q.au - sample))
    : 0
  return `<div class="rs-readings">
 ${row('站端', q.port, d, order?.toPort)}
 <div class="rs-window"><span>${icon('relay', 16)} ${site ? '选址余量' : '可留标区间'}</span>
 <strong>${site ? au(reserve) : start.toFixed(2) + ' – ' + au(end)}</strong>
 <small>${site ? '至最近的选址边界' : '从委托站开始计量'}</small></div>
 ${row('门端', q.gate, d === null ? null : q.au - d, order?.toGate)}
 </div>`
}
function guide(s, m) {
  const {
    offer: q,
    order,
    receipt,
    home,
    remote,
    site,
    here,
    complete,
    local,
    moving,
    along,
    full,
    marker,
    clear,
  } = m
  const stopped = moving ? '请等候抵达' : ''
  const book = (mode, label, primary = true, why = '') =>
    button(
      'rsOrder',
      label,
      { mode, job: q.key, ref: order?.ref ?? s.brief.career.serial + 1 },
      primary ? 'primary' : '',
      why,
    )
  const fly = (way, label, dock = false) =>
    button(
      'rsFly',
      label,
      { way, dock: Number(dock), job: q.key },
      'primary',
      stopped || (way !== orbitOf(s) && needsCharge(s, way) ? '电容恢复中' : ''),
    )
  const origin = go(
    'map',
    icon('map') + ' 规划至委托站',
    { tab: 'planner', item: q.system, arrival: q.port },
    'primary',
  )
  const invalid = '预留一个航标名额，当前已满 32 个。'
  if (receipt)
    return [
      '测绘局已归档',
      `${money(q.au)} 已入账，声望 +1。私人航标保留，可在 Shift+B 管理。`,
      pick('查看下一单', { filed: null, job: null }, 'primary'),
    ]
  if (!local)
    return [
      order ? '返回任务星系' : `最近的委托站 · ${m.hops} 跳`,
      '先到委托站所在航区再接单。星门之间的星际距离不计入测量。',
      origin,
    ]
  if (!order) {
    if (!home)
      return [
        '前往委托站',
        '需到达上述空间站的本地航区，停靠或在站外均可接单。',
        fly(q.port, '前往空间站', true),
      ]
    if (full) return ['航标已满', invalid, go('map', '管理航标', { tab: 'bookmarks' })]
    if (site)
      return [
        '已有合适的私人航标',
        '可沿用现有坐标，略过沿途留标。已归档的航段不会重复发放报酬。',
        book('book', '接单并沿用航标', true, stopped),
      ]
    return [
      '在信号盲区选一处中继点',
      '两端各按 12 AU 覆盖。留标后折返，用 24 AU 阵列分别测量两端。每条航段结算一次。',
      book('book', '接单并预约留标', true, stopped) + book('manual', '手动留标', false, stopped),
    ]
  }
  if (complete) {
    if (home && s.self.docked)
      return [
        '双向数据齐备',
        '在委托站交付即可领取报酬。该航段将保留在个人记录中。',
        book('file', '交付并领款'),
      ]
    return [
      '测量完成 · 回港',
      '须在原委托站停靠，其他空间站无法接收这项委托。',
      fly(q.port, '回港停靠', true),
    ]
  }
  if (site) {
    if (here)
      return [
        '请测量站端和门端',
        '在上方分别点两次「定向测量」。也可按 Shift+D，锁定航点并用 12° 以内的波束测向。',
        button('rsLook', '测向下一端', { aim: order.toPort ? q.gate : q.port }, 'primary'),
      ]
    const destination = button(
      'rsReturn',
      '折返私人航标',
      { job: q.key },
      'primary',
      stopped || (marker < 0 ? '等待航标同步' : ''),
    )
    return [
      moving ? '中继点已标记' : '请折返深空航标',
      '抵达后返回私人航标，保持在同一位置测量。' + (remote ? '不需要穿过星门。' : ''),
      destination,
    ]
  }
  if (full) return ['航标已满', invalid, go('map', '管理航标', { tab: 'bookmarks' })]
  if (along) {
    const verb = order.auto ? '自动留标已预约' : clear ? '现在可以留标' : '等待进入斜纹区'
    return [
      verb,
      `站距 ${au(m.at)}，门距 ${au(q.au - m.at)}。${order.auto ? '飞至航段中部时由导航仪记录船位。' : '请在斜纹区内记录实际船位，也可以按 Shift+B。'}`,
      button('rsMark', '记录当前船位', { job: q.key }, 'primary', clear ? '' : '尚未进入选址范围'),
    ]
  }
  const reserve = order.auto ? '' : book('reserve', '改用预约', false, stopped)
  const launch = home ? fly(q.gate, '飞到门前') : fly(q.port, remote ? '沿原路返航' : '回到委托站')
  return [
    order.auto ? '已预约 · 直飞站门航段' : '手动留标 · 请留意航程',
    order.auto
      ? '直飞途中将在中部自动保存一个私人航标。门前停船，留在本星系。'
      : '飞行时在本页记录船位，或按 Shift+B 留标。信号盲区只有中间的斜纹段符合条件。',
    launch + reserve,
  ]
}

function ledger(s, v, paid) {
  const page = Math.min(Math.max(v.ledgerPage || 0, 0), Math.max(0, Math.ceil(paid.length / 8) - 1))
  const pages = Math.ceil(paid.length / 8)
  const local = s.scene.sector.id
  const sorted = [...paid].sort(
    (a, b) => Number(b >> 12 === local) - Number(a >> 12 === local) || a - b,
  )
  return `<section class="rs-records">
 <header><b>${icon('tasks', 18)} 已归档航段　${num(paid.length)}</b>${pick('返回委托', { ledger: false }, 'small primary')}</header>
 <p>已领取报酬。按星系列出，当前星系在前。长度从空间站停靠信标量到本地星门中心。</p>
 ${sorted
   .slice(page * 8, page * 8 + 8)
   .map((key) => {
     const id = key >> 12,
       q = jobsAt(id).find((a) => a.key === key),
       a = stars[id]
     if (!q) return ''
     return `<div><div><b>${a.name}　·　${stationName(id, q.port)}</b>
  <small>${bodyCode(a.ways[q.port])}　→　${gateName(a, q.gate)}　·　${gateSite(a, q.gate)}</small></div>
  <div>${au(q.au)}<small>${money(q.au)}</small></div>${go('map', local === id ? '星系图' : '航线', local === id ? { tab: 'orbits', way: q.gate } : { tab: 'planner', item: id, arrival: q.port }, 'small')}</div>`
   })
   .join('')}
 ${pages > 1 ? `<footer>${pick('上一页', { ledgerPage: page - 1 }, 'small', !page ? '已是首页' : '')} ${page + 1} / ${pages} ${pick('下一页', { ledgerPage: page + 1 }, 'small', page + 1 >= pages ? '已是末页' : '')}</footer>` : ''}
 </section>`
}
export function render(s, v) {
  const paid = s.brief.career.relays || []
  if (v.ledger && paid.length) return ledger(s, v, paid)
  const m = relayState(s, v)
  if (!m) return paid.length ? ledger(s, v, paid) : empty('暂无站门委托')
  const { offer: q, order, receipt, moving } = m
  const { system: id, port, gate } = q
  const star = stars[id]
  const agent = s.catalog.agents[2]
  const [headline, hint, actions] = guide(s, m)
  const section = receipt ? '已交付' : order ? '执行中' : '测绘局委托'
  const cancel =
    order && !receipt
      ? button(
          'rsOrder',
          '撤销委托',
          { mode: 'cancel', ref: order.ref, job: q.key },
          'small text',
          moving ? '抵达后可撤销' : '',
        )
      : ''
  return `<section class="rs-desk" data-job="${q.key}" data-stage="${step(m)}" data-state="${section}">
 <div class="rs-meta">
    ${portrait(agent.portrait, agent.name)}
    <div><b>${agent.name}　${agent.role}</b><small>${section}　·　${paid.length ? pick('已归档 ' + num(paid.length) + ' 条', { ledger: true, ledgerPage: 0 }, 'text small rs-archive') : '已归档 0 条'}</small></div>
    <div class="rs-pay"><b>${money(q.au)}</b><small>声望 +1</small></div>${cancel}
 </div>
 ${choices(m)}
 <div class="rs-instrument" style="--rs-photo:url('/media/${environment(id).sky}.webp')">
   <div class="rs-heading">
    <div><small>${star.name}　${bodyCode(star.ways[port])}　/　委托站</small><b>${stationName(id, port)}</b></div>
    <strong>${au(q.au)}<small>${num(Math.round(q.au * KM_AU))} km</small></strong>
    <div><small>${star.name}　${gateSite(star, gate)}　/　本地门</small><b>${gateName(star, gate)}</b></div>
   </div>
   ${strip(m)}
   <div class="rs-legend"><span>端点覆盖</span><span>选址区间</span><span>${m.site ? '私人航标' : '建议点'}</span>${m.at !== null ? '<span>船位</span>' : ''}</div>
 </div>
 ${readouts(s, m)}
 <div class="rs-controls"><div><b>${headline}</b><p>${hint}</p></div><div>${actions}</div></div>
 <footer class="rs-more">
 ${go('map', icon('map', 14) + (m.local ? ' 查看星系' : ' 查看航线'), m.local ? { tab: 'orbits', way: gate } : { tab: 'planner', item: id, arrival: port }, 'small text')}
 ${m.marker >= 0 ? go('map', icon('location', 14) + ' ' + esc(s.brief.career.markers[m.marker].name), { tab: 'bookmarks', pin: m.marker }, 'small text') : ''}
 <small>选址委托独立结算，不占主线任务</small>
 </footer>
 </section>`
}
export function input(el, { update }, type) {
  if (type === 'change' && el.matches('[data-rs-port]')) update({ job: +el.value })
}
export function action(op, d, { s, v, send, close, route, toast, confirm }) {
  const m = relayState(s, v)
  if (!m || m.receipt || (d.job != null && +d.job !== m.offer.key)) return toast('请核对选中的委托')
  const { offer: q, order } = m
  if (op === 'rsOrder') {
    const dispatch = () =>
      send('relaySurvey', {
        mode: d.mode,
        origin: q.system + 1,
        item: q.port,
        value: q.gate,
        ref: +d.ref,
      })
    if (d.mode === 'cancel')
      return confirm(
        '撤销中继选址',
        '当前测向记录将被放弃，私人航标仍会保留。',
        dispatch,
        '撤销委托',
      )
    if (d.mode === 'file' && order && +d.ref === order.ref) v.filed = { ...order, key: q.key }
    return dispatch()
  }
  if (op === 'rsFly' && m.local && [q.port, q.gate].includes(+d.way)) {
    return travelTo(s, send, route, toast, +d.way, !!+d.dock)
  }
  if (!order) return
  if (op === 'rsReturn' && m.marker >= 0 && m.local && !m.moving) {
    const pin = pinLocation(s, m.marker)
    if (!pin) return toast('请重新选择航标')
    route.start([], true, pin)
    return
  }
  if (op === 'rsMark' && m.clear && !order.site) {
    const { from, to } = m.flight
    return send('bookmark', {
      mode: 'pass',
      origin: q.system + 1,
      item: from,
      value: to,
      note: '中继 · ' + stars[q.system].name,
    })
  }
  if (op === 'rsLook' && m.here && [q.port, q.gate].includes(+d.aim)) {
    close()
    return s.longwave.show(+d.aim)
  }
}
