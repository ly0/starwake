import { icon, dist, escapeHTML as esc, num } from './icons.js'
import { seconds, price, loc, bar, good, portrait, modelImage, roman } from './ui.js'
import {
  go,
  actions,
  section,
  inset,
  button,
  cmd,
  fly,
  notice,
  cols,
  listItem,
  row,
} from './controls.js'

const done = (c) => c.phase === 'safe' || c.phase === 'lost'
const merchant = (s, c) => s.entities.find((e) => e.id === c.id)
const phase = { ready: '集结', travel: '航行', defend: '拦截', safe: '补给送达', lost: '航班中断' }
export const threats = (s, c) =>
  s.entities
    .filter(
      (e) =>
        e.kind === 'pirate' && (e.target === c.id || c.arrival?.raiders?.some((r) => e.id === r.id)),
    )
    .sort((a, b) => a.distance - b.distance)
function status(c) {
  switch (c.phase) {
    case 'ready':
      return '集结 ' + Math.ceil(c.ready / 5) + 's'
    case 'defend':
      return '第 ' + c.wave + ' 波 · ' + c.threats + ' 艘'
    case 'travel':
      return '航行 ' + Math.floor(c.progress / 10) + '%'
    default:
      return phase[c.phase] || ''
  }
}
function shieldReason(s, c, e) {
  if (s.self.docked || !e) return '离港后靠近运输舰'
  if (e.distance > 8) return '距离超过 8 km'
  if (s.self.duty?.link) return '护盾传输冷却中 · ' + Math.ceil(s.self.duty.link / 5) + 's'
  if (e.shield >= c.capacity) return '运输舰护盾完好'
  if (s.self.energy < 20) return '需要 20 电容'
  return ''
}
function intercept(s, c) {
  const available = threats(s, c)
  return available.find((e) => e.id === s.selected) || available[0]
}
export function directive(s, op, { select, send, toast, route, open }) {
  if (op === 'convoy') return open('tasks', { tab: 'convoy' })
  const c = s.scene?.convoy
  if (!c || done(c)) return toast('当前星系暂无正在运行的护航任务')
  if (s.self.docked) return toast('请先离港')
  if (op === 'intercept') {
    const e = intercept(s, c)
    if (!e) return toast('暂时没有拦截目标')
    select(e.id)
    if ((s.self.fire || s.self.sensors?.fire) !== e.id) send('cycle', { target: e.id })
    return
  }
  if (op === 'escort') {
    route.cancel()
    select(c.id)
    return send('convoy', { mode: 'join', target: c.id })
  }
  if (op === 'shieldConvoy') {
    const why = shieldReason(s, c, merchant(s, c))
    if (why) return toast(why)
    return send('convoy', { mode: 'shield', target: c.id })
  }
}
const health = (e, c) =>
  `<div class="crossing-bars">${bar(e.shield || 0, c.capacity)}${bar(e.hp, e.maxHp, 'hull')}</div>`
export function flightCard(s) {
  const c = s.scene.convoy
  if (!c || s.self.docked) return ''
  const a = s.self.duty
  if (done(c))
    return a
      ? `<button data-act="convoy">${icon('flag', 16)}${c.name} · ${status(c)} <b>${a.paid ? '+' + price(a.paid) : '航次详情'}</b></button>`
      : ''
  const e = merchant(s, c)
  if (!e) return ''
  const danger = c.phase === 'defend',
    watch = s.self.action === 'escort'
  const reason = shieldReason(s, c, e)
  const support = a?.link > 0 ? Math.ceil(a.link / 5) + 's' : e.distance > 8 ? '限8km' : '补盾'
  if (!a) {
    return `<button data-act="convoy">${icon('trader', 15)} ${c.name}　${status(c)} <time>加入护航 · O</time></button>`
  }
  return `<div class="convoy-hud ${danger ? 'interdicted' : ''}">
 <button class="convoy-log" data-act="convoy" title="查看航线和贡献 [O]">
 ${modelImage(10)}<span><b>${esc(e.name)}　${dist(e.distance)}</b><small>${status(c)} · 贡献 ${a.points}</small></span>
 ${health(e, c)}</button>
 <div class="escort-ops">
 <button data-act="escort" title="跟随运输舰" ${watch ? 'disabled' : ''}>${icon('orbit', 14)} ${watch ? '跟随中' : '跟随'}</button>
 <button data-act="intercept" title="对拦截者开火，保持编队 [Z]" ${!danger ? 'disabled' : ''}>${icon('attack', 14)} 拦截 Z</button>
 <button data-act="shieldConvoy" title="${reason || '消耗 20 电容，补充 36 护盾 [C]'}" ${reason ? 'disabled' : ''}>${icon('shield', 14)} ${support} C</button>
 </div></div>`
}
const turnPoint = ({ via: [x, y, z] }) => ({ x, y, z })
function chart(s, c, plan) {
  const route = c?.path || s.catalog.convoyPath
  const nodes = route.flatMap((q) => (q.via ? [turnPoint(q), q] : [q]))
  const first = route[0],
    end = route.at(-1)
  const angle = Math.atan2(end.y - first.y, end.x - first.x),
    cs = Math.cos(angle),
    sn = Math.sin(angle)
  const project = ({ x, y, z = 0 }) =>
    c?.arrival
      ? [
          12 * ((x - first.x) * cs + (y - first.y) * sn),
          10 * ((x - first.x) * sn - (y - first.y) * cs) - 5 * (z - (first.z || 0)),
        ]
      : [17 * x - 6 * y, -7.92 * y - x - 6 * z]
  const frame = nodes.map(project)
  const extents = [0, 1].map((i) => {
    const values = frame.map((point) => point[i])
    return [Math.min(...values), Math.max(...values)]
  })
  const [[left, right], [top, bottom]] = extents
  const scale = Math.min(1.15, 494 / (right - left), 182 / (bottom - top))
  const xy = (e) => {
    const [x, y] = project(e)
    return [
      Math.round(320 + (x - (left + right) * 0.5) * scale),
      Math.round(136 + (y - (top + bottom) * 0.5) * scale),
    ]
  }
  const pos = (e) => xy(e).join(',')
  const t = c ? merchant(s, c) : null
  const here = t || route[c?.leg || 0]
  const leg = c?.leg || 0
  const line = nodes.map(pos).join(' ')
  const passed = route.slice(0, leg + 1).flatMap((q) => (q.via ? [turnPoint(q), q] : [q]))
  if (c?.turned && route[leg + 1]?.via) passed.push(turnPoint(route[leg + 1]))
  const path = passed.map(pos).concat(pos(here)).join(' ')
  const bends = route
    .filter((q) => q.via)
    .map((q) => {
      const [x, y] = xy(turnPoint(q))
      return `<circle cx="${x}" cy="${y}" r="3.5" fill="#0b202a" stroke="#efbe83" stroke-width="1.4"><title>绕行点 · 高度 ${q.via[2].toFixed(2)} km</title></circle>`
    })
    .join('')
  const token = (e, r, stroke, fill) =>
    `<g transform="translate(${pos(e)})"><circle r="${r + 5}" stroke="${stroke}" opacity=".38"/><circle r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/></g>`
  const beacon = (e, k) => {
    const [x, y] = xy(e)
    const color = leg >= k ? '#abf6e2' : '#91a5b4'
    const label = k === 0 && !c?.arrival ? s.entities.find((e) => e.kind === 'station')?.name : e.name
    const locY = c?.arrival ? (k % 2 === 0 ? 28 : -22) : [24, 26, -20, -21, -20][k]
    return `<g transform="translate(${x} ${y})">
   <rect x="-4" y="-4" width="8" height="8" transform="rotate(45)" fill="#0a1721" stroke="${color}" stroke-width="1.6"/>
   <text x="0" y="${locY}" fill="${color}" stroke="none" text-anchor="middle">${esc(label)}</text></g>`
  }
  const live =
    c && !done(c)
      ? `${threats(s, c)
          .map((e) => token(e, 3, '#f8715b', '#b33527'))
          .join(
            '',
          )}${token(here, 6, '#ffd69f', '#eba247')}${!s.self.docked ? token(s.me, 3, '#b8f4ff', '#75c6f5') : ''}`
      : ''
  return `<div class="crossing-map"><div class="crossing-label">
   <small>${loc(s.scene.sector.id)}　/　护航 ${roman[plan + 1]}</small>
   <h3>${c?.arrival ? esc(c.arrival.title) + ' · 接应入港' : s.catalog.convoys[plan].name}</h3></div>
   ${c ? `<div class="countdown"><small>${done(c) ? '下次申请' : '剩余时限'}</small><b>${seconds(c.time / 5)}</b></div>` : ''}
   <svg viewBox="0 0 640 273" role="img" aria-label="航路与运输舰位置">
   <defs><pattern id="mapGrid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M0 34V0H34" fill="none" stroke="#b2e5ff29" stroke-width="1"/></pattern></defs>
   <rect width="640" height="273" fill="url(#mapGrid)"/>
   <g fill="none"><circle cx="318" cy="128" r="166" stroke="#a1e1f136"/><circle cx="318" cy="128" r="106" stroke="#a1e1f122"/>
   <polyline points="${line}" stroke="#8bbedf9c" stroke-width="1.7" stroke-dasharray="5 5"/>
   ${c ? `<polyline points="${path}" stroke="#56d6c1" stroke-width="2.6"/>` : ''}
   ${bends}${route
     .slice(0, c?.arrival ? 6 : 5)
     .map(beacon)
     .join('')}${live}
   </g></svg>
   <small class="map-key">${t ? '● 运输舰　' : ' '}${t && !s.self.docked ? '<i>● 本舰</i>' : ''} ${c?.threats ? '<em>● 拦截者</em>' : ''}</small>
   <b class="map-state">${c ? status(c) : '预定航线'}</b>
   </div>`
}

function flat(s, plan, level) {
  const count = s.brief.career.history.convoys || 0
  const need = plan.need > count ? '需先成功护航 ' + plan.need + ' 次' : ''
  const sign = s.self.docked
    ? cmd(
        '申请启航',
        { op: 'convoy', mode: 'call', item: level, origin: s.scene.sector.id },
        'primary',
        need,
      )
    : fly('dock', '返港申请', null, 'primary', need)
  const person = s.catalog.agents[plan.agent]
  return `<div class="escort-story">
 ${portrait(person.portrait, person.name)}<div><b>${person.name} <small>${person.network}</small></b><p>${plan.brief}</p></div></div>
 ${notice(need || '本星系共享同一趟航班。申请后有 12 秒集结，护送运输舰到出港引航标接货，途中要清除三波拦截。', need ? 'amber' : '')}
 ${actions(go('scan', '识别运输舰', { tab: 'signals', item: 10 }), go('ship', '查看装配'), sign)}`
}
function underway(s, c) {
  const e = merchant(s, c),
    a = s.self.duty
  if (done(c)) {
    const msg = a?.paid
      ? '本次护航到账 ' + num(a.paid) + ' CR'
      : c.phase === 'safe'
        ? '补给已入库，当前飞行员未满足结算条件'
        : '未能送达。本次航班没有发放酬金。'
    return (
      section(phase[c.phase], a ? '贡献 ' + a.points : '') +
      notice(msg) +
      actions(
        go('wallet', '查看钱包'),
        go('market', '查看星港行情', { item: s.catalog.convoys[c.level - 1].goods }, 'primary'),
      )
    )
  }
  if (!e) return notice('正在接收运输舰信标')
  const point = (c.path || s.catalog.convoyPath)[c.phase === 'defend' ? c.leg : c.leg + 1]
  const support =
    a?.link > 0 ? '充能 ' + Math.ceil(a.link / 5) + 's' : e.distance > 8 ? '靠近至 8 km' : '传输护盾 · C'
  const threat = intercept(s, c)
  return `<div class="escort-live">
   ${modelImage(10)}
   <div><b>${e.name}　${dist(e.distance)}</b><small>${c.phase === 'defend' ? '拦截点' : point.via && !c.turned ? '绕行前往' : '下一航标'}　${esc(point.name)}</small></div>
   <div>${health(e, c)}<small>护盾 ${e.shield || 0}　舰体 ${e.hp}</small></div>
   <div><b>${a?.points || 0} 点</b><small>个人贡献</small></div></div>
   ${section('编队成员 ' + c.pilots + ' 人', s.self.action === 'escort' ? '已跟随运输舰' : '半径 14 km')}
   ${notice(c.arrival ? '伤害计 1 分，补盾计 2 分。抵港时至少 18 分，值守本港或在运输舰 14 km 内显形护航。请向值守员确认点防御范围，改装会扩大射界。' : '每造成 1 点有效伤害得 1 点贡献，每补回 1 点护盾得 2 点。抵港时需在 14 km 内保持飞行并积累至少 18 点。')}
   ${actions(
     ...(s.self.docked
       ? [button('sign', '离港并跟随', {}, 'primary')]
       : [
           button('sign', s.self.action === 'escort' ? '返回飞行' : '加入编队', {}, 'primary'),
           button('engage', '拦截 · Z', {}, 'warm', threat ? '' : '当前没有拦截者'),
           button('boost-link', support, {}, '', shieldReason(s, c, e)),
         ]),
   )}`
}

export function render(s, v) {
  const c = s.scene.convoy
  const plans = s.catalog.convoys
  if (!plans) return notice('正在同步航班数据')
  const i = (c?.level || 0) - 1
  const index = c ? i : v.item >= 0 && v.item < plans.length ? v.item : 0
  const plan = plans[index],
    n = s.brief.career.history.convoys || 0
  const choices = plans
    .map((p, k) => {
      const desc =
        '难度 ' +
        roman[k + 1] +
        '　' +
        (k === i ? phase[c.phase] : c ? '等待返航' : n >= p.need ? '可申请' : '护航 ' + p.need + ' 次')
      if (c && k !== i)
        return button('locked', row(good(p.goods), p.name, desc), {}, 'shelf-item', '等待当前航班结束')
      return listItem(good(p.goods), p.name, desc, k === index, { item: k })
    })
    .join('')
  const side =
    section('护航计划', n + ' 次完成') +
    `<div class="shelf-track">${choices}</div>
 <div class="crossing-poster">${modelImage(10)}<small>CV–43　/　泊潮</small><strong>${plan.call}</strong></div>`
  const payout = c ? underway(s, c) : flat(s, plan, index + 1)
  const main =
    chart(s, c, index) +
    inset(`<div class="crossing-goods">
   ${good(plan.goods)}<div><b>${s.catalog.goods[plan.goods].name} × ${num(plan.amount)}</b><small>本港补给</small></div>
   <div><b>${price((c?.arrival?.reward || plan.reward) / 2)}</b><small>个人酬金</small></div>
   <div><b>${price((c?.arrival?.reward || plan.reward) / 2)}</b><small>按贡献分配</small></div></div>${payout}`)
  return cols(side, main, 'convoys')
}
export function action(op, _d, { s, send, select, act, close, route }) {
  const c = s.scene.convoy
  if (!c || done(c)) return
  if (op === 'sign') {
    close()
    if (s.self.action === 'escort') return
    route.cancel()
    if (s.self.docked) send('undock')
    select(c.id)
    send('convoy', { mode: 'join', target: c.id })
  } else if (op === 'engage') {
    close()
    act('intercept')
  } else if (op === 'boost-link') act('shieldConvoy')
}
