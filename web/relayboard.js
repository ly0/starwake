import {
  act,
  esc,
  field,
  form,
  go,
  icon,
  input,
  learn,
  note,
  num,
  option,
  pads,
  qty,
  quote,
  remaining,
  stars,
  tab,
  title,
} from './chartkit.js'
import { byRelay, graceTicks } from './arrivals.js'
import { regions, groups } from './galaxy.js'

const capacity = 1250000
const rates = [0, 2, 6, 9, 15]
const star = (id) => esc(stars[id]?.name || '未校准')
const light = (d) => d.toFixed(3) + ' 光年'
const energy = (n) => (n / 1000).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' TJ'
const legName = (q) => (q?.zone ? '第' + q.zone + '区' : '无定价')
const planner = (id, name) =>
  go('map', name, { tab: 'planner', destination: id, theme: 'bridges' }, 'small')
const yardTab = (k, label, style = 'small') => tab('postTab', label, { k }, style)
const course = (r) => (r.to >= 0 ? star(r.to) : '等待校准')
const home = (q) => (q.home < 0 ? (q.lost ? '失去首都' : '尚未定都') : star(q.home))
const vessel = (s, q) => esc(s.catalog.hulls[q.ship]?.name || '太空舱')

export function chooseRelay(v, y) {
  const list = y.headings || [],
    value = +field(v, 'relayBearing', 0)
  const chosen = list.find((u) => u.star + 1 === value)
  const hint = (d) =>
    d.to === y.system ? ' · 已反向对准' + (d.ready ? ' · 在线' : '') : d.gate ? ' · 已建他向跃桥' : ''
  const choices = [
    [0, list.length ? '请选择航线终点' : '本地没有符合条件的目标'],
    ...list.map((d) => [d.star + 1, stars[d.star].name + '　' + light(d.light) + hint(d)]),
  ]
  return `<div class="rb-choose">${form('跃桥朝向 · 5 光年内', option(v, 'relayBearing', choices, 0, '跃桥朝向'))}
 ${chosen ? pads(planner(chosen.star, '查看终点'), '<span>' + esc(hint(chosen) || '终点尚无跃桥') + '</span>') : ''}
 ${note('定向后需解锚重建才可改向。两地须各自启用物流网并对准彼此。')}</div>`
}

function courseDiagram(s, r) {
  const q = r.outbound,
    b = r.inbound,
    off = !!r.problem
  const bar = (mark, id, z) =>
    `<div><small>${mark}　${esc(z?.tag || '')}</small><strong>${star(id)}</strong><span>${z?.user ? '首都　' + home(z) : z ? '外部联盟' : '等待对侧'}</span></div>`
  const bridge = `<svg viewBox="0 0 220 57" role="img" aria-label="上行为去程，下行为回程"><g fill="none" stroke="currentColor">
 <path d="M20 25 Q110 -10 200 25 M194 17l6 8-10 3"/><path d="M200 32 Q110 67 20 32 M30 29l-10 3 6 8" stroke="${b?.denied ? '#f0a673' : '#8ea6bc'}"/>
 <g stroke-width="2"><path d="M11 16L7 19V38L11 41 M15 18V39 M209 16L213 19V38L209 41 M205 18V39"/></g></g>
 <text x="110" y="33" font-size="13" fill="#dae9ef" text-anchor="middle">${r.to < 0 ? '未选终点' : light(r.length)}</text></svg>`
  return `<div class="rb-course" data-off="${off}">${bar('出发', q.from, q)}${bridge}${bar('终点', r.to, b)}</div>`
}
function meter(q, label, now) {
  if (!q?.user)
    return `<div class="rb-meter muted"><span>${label}</span><strong>${q ? '仅所属联盟可查' : '对端未接通'}</strong></div>`
  // Preview only. The server settles once under the transfer lock.
  const sam = Math.sqrt(q.energy / capacity)
  const amount = Math.min(
    capacity,
    capacity * (1 - (1 - sam) * Math.exp(-Math.max(0, now - q.at) / 4500)) ** 2,
  )
  const fraction = amount / capacity,
    after = Math.max(0, amount - q.cost) / capacity
  const ready =
    q.wait > now
      ? '还需 ' + remaining(q.wait - now)
      : !q.base
        ? '舰型禁行'
        : q.cost
          ? '连续 ' + num(Math.floor(amount / q.cost)) + ' 艘'
          : q.zone
            ? '通行不耗电'
            : '等待定向'
  const slope = (10000 * (Math.sqrt(fraction) - fraction)) / 5
  return `<div class="rb-meter">
 <div><span>${label}</span><b>${energy(amount)} <small>/ 1,250</small></b></div>
 <div class="rb-track" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="1250" aria-valuenow="${(amount / 1000).toFixed(1)}"><i style="width:${after * 100}%"></i><em style="width:${(fraction - after) * 100}%"></em></div>
 <div><small>+${slope.toFixed(1)} TJ/h</small><span>${ready}</span></div></div>`
}
function tariff(q, label) {
  if (!q) return ''
  const price = q.zone && q.base
  const range = q.home < 0 ? '全区最高档' : light(q.light)
  return `<div class="rb-leg"><span>${label}</span><span>${q.user && q.zone ? legName(q) + ' · ' + range : '—'}</span><b>${price ? energy(q.base) + ' × ' + q.multiplier : '—'}</b><strong>${price ? energy(q.cost) : '不可通行'}</strong></div>`
}

function recovery(s, v, r) {
  const q = r.outbound
  const pick = Math.max(1, Math.min(5000, Math.floor(+field(v, 'relayQty', 1) || 1)))
  const fieldQ = form('同型舰数', qty(v, 'relayQty', 1, 5000, 1, '同型舰数'))
  const hours = 6.25
  const point = (m) =>
    80 - 70 * (1 - (1 - Math.sqrt(q.energy / capacity)) * Math.exp((-5 * m) / hours)) ** 2
  const points = Array.from({ length: 101 }, (_, i) =>
    [i * 4, point((hours * i) / 100).toFixed(3)].join(','),
  ).join(' ')
  const total = q.cost * pick,
    ready = total <= q.energy
  const eta = ready
    ? 0
    : total < capacity
      ? Math.ceil(
          -4500 * Math.log((1 - Math.sqrt(total / capacity)) / (1 - Math.sqrt(q.energy / capacity))),
        )
      : Infinity
  const outcome = !q.base
    ? '舰型禁行'
    : ready
      ? '储量充足'
      : Number.isFinite(eta)
        ? '约 ' + remaining(eta) + ' 后够用'
        : '超过单次储量，需分批出发'
  return `<div class="rb-forecast"><div><strong>${vessel(s, q)} · 连续通行预算</strong>${fieldQ}<p>${energy(total)}　${outcome}</p><small>从本次读数起算。其他舰船会共享储量。</small></div>
 <div><svg viewBox="0 0 400 86" preserveAspectRatio="none" aria-label="以本端当前储量预测未来六小时十五分钟的电量">
 <path d="M0 10H400M0 45H400M0 80H400 M80 10V80 M160 10V80 M240 10V80 M320 10V80" stroke="#30505c" stroke-dasharray="2 3"/>
 <polygon points="0,80 ${points} 400,80" fill="#468a9233"/><polyline points="${points}" fill="none" stroke="#75d8d0" stroke-width="2"/>
 <path d="M0 ${80 - 70 * Math.min(1, total / capacity)}H400" stroke="#dba176" stroke-dasharray="4 3"/></svg>
 <small>当前储量　·　橙线为需求　·　+6 时 15 分</small></div></div>`
}

function jump(s, r) {
  const q = r.outbound,
    b = r.inbound
  const reason = r.problem || q.denied || r.halt || (!b ? '对侧跃桥不可用' : '')
  if (!b) return note(esc(reason), 'caution')
  const back = b.denied ? '返程受限 · ' + b.denied : '返程预计 ' + energy(b.cost)
  const args = {
    ref: q.id,
    runId: r.paired,
    value: q.ship,
    price: q.cost,
    slot: q.home + 1,
    lane: b.home + 1,
    trade: b.cost,
    target: b.denied || '',
  }
  const warn =
    '驾驶「' +
    (s.catalog.hulls[q.ship]?.name || '太空舱') +
    '」从' +
    stars[q.from].name +
    '前往' +
    stars[r.to].name +
    '。出发端消耗 ' +
    energy(q.cost) +
    '。' +
    back +
    '。抵达后隐匿 60 秒，主动航行会结束保护。'
  return `<div class="rb-pass">${act('通过跃桥', 'bridge', args, 'primary', reason, warn)}<div>${note(esc(reason), 'caution')}${note(esc(back), b.denied ? 'caution' : '')}</div></div>`
}
const status = (r) => r.problem || r.outbound.denied || '航线可用'
function legRange(r) {
  const q = r.outbound
  return `<div class="rb-zones">${rates.map((rate, i) => `<div class="${i + 1 === q.zone ? 'rb-active' : ''}"><small>${i === 4 ? '> 20' : i * 5 + ' – ' + (i + 1) * 5} 光年</small><b>${q.base ? energy(q.base * rate) : '—'} · ×${rate}</b></div>`).join('')}</div>`
}

export function relayDesk(s, v, y, d, reason) {
  const r = y.transit
  if (!r) return ''
  const q = r.outbound,
    b = r.inbound,
    now = s.now()
  const old = d.admin && !y.settings.drive?.bearing
  const admin = d.admin
    ? pads(
        yardTab('rack', '桥接服务'),
        yardTab('policy', '通行权限'),
        go('guild', '主权防御', { tab: 'alliance', council: 9, sovRealm: q.from }, 'small'),
      )
    : ''
  return `<section class="ct-card rb-compact" data-relay="${d.id}">
 ${title('中继跃桥', status(r))}${courseDiagram(s, r)}
 ${d.admin && r.grid ? note(esc(r.grid), 'caution') : ''}
 ${old ? (y.settings.bridge ? quote('断开旧连接', 'yardUnpair', { ticket: d.id }, 0, 'small', reason) : chooseRelay(v, y) + pads(quote('一次性校准', 'yardAim', { ticket: d.id, node: +field(v, 'relayBearing', 0) }, 0, 'small', reason || (!+field(v, 'relayBearing', 0) ? '请选择终点' : '')))) : ''}
 ${meter(q, '本端电容', now)}
 ${q.user ? tariff(q, '去程') + tariff(b, '回程') : ''}
 ${jump(s, r)}
 ${pads(yardTab('relays', '跃桥航线与预算'), planner(d.realm, '星图'))}${admin}</section>`
}

function details(s, v, r, d) {
  const q = r.outbound,
    b = r.inbound
  const here = q.from === s.scene.sector.id
  const chosen = q.id === d?.id
  const order = !here
    ? planner(q.from, '规划前往出发点')
    : s.self.docked
      ? tab('castoff', '离港', {}, 'small')
      : chosen && d.here
        ? tab('pilot', '选中跃桥', { id: d.ref, kind: 'focusTarget' }, 'small')
        : act('跃迁至出发端', 'yard', { ref: q.id }, 'small')
  const waiting = graceTicks(s) && byRelay(s)
  const admin = chosen && d.admin
  return `<section class="rb-detail" data-route="${q.id}">
 <header>${title('通行评估', status(r))}</header>
 ${courseDiagram(s, r)}
 ${
   q.user
     ? `<div class="rb-manifest"><b>${vessel(s, q)}</b>　${num(q.mass)} kg　·　${q.base ? '基准 ' + energy(q.base) : '无通行资格'}</div>
 ${q.lost ? note('失都等待期 · 还需 ' + remaining(q.lost - s.now()) + ' 才能重新定都。所有航线按第五区计算。', 'caution') : ''}
 <div class="rb-leg rb-label"><span>方向</span><span>终点距首都</span><span>计费</span><span>耗电</span></div>${tariff(q, '去程')}${tariff(b, '回程')}
 <div class="rb-energy">${meter(q, '本端电容', s.now())}${meter(b, '对端电容', s.now())}</div>`
     : ''
 }
 ${waiting ? note('抵达保护期间不能通行。移动或主动显形后，请等交接结束。') : ''}
 ${jump(s, r)}
 ${chosen && d.wounds?.some(Boolean) ? pads(yardTab('relief', '现场远修'), note(esc(d.phase), 'ct-gold')) : ''}
 ${pads(order, tab('relayInspect', '设施详情', { site: q.id }, 'small'), r.to >= 0 ? planner(r.to, '终点星图') : '', admin ? yardTab('rack', '桥接服务') : '')}
 ${q.user && q.zone ? legRange(r) + recovery(s, v, r) : ''}
 ${q.user ? `<footer>本端累计 ${num(r.passes || 0)} 艘${r.stamp ? '　·　最近一次 ' + energy(r.last || 0) : ''}　·　按出发端联盟首都到终点的实际距离计费</footer>` : ''}
 </section>`
}
function region(i) {
  const a = stars[i]
  return a ? [a.name, groups[a.group]?.name, regions[a.region]?.name].join(' ') : ''
}
export function relayBoard(s, v, b, y, d) {
  const list = y.routes || []
  const find = field(v, 'relaySearch', '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  const rows = list.filter((r) =>
    find.every((t) =>
      (region(r.outbound.from) + ' ' + region(r.to) + ' ' + (r.outbound.tag || '') + ' ' + status(r))
        .toLowerCase()
        .includes(t),
    ),
  )
  const selected =
    rows.find((r) => r.outbound.id === v.focusPost) ||
    rows.find((r) => r.outbound.from === y.system) ||
    rows[0]
  const left = rows
    .map((r) => {
      const q = r.outbound,
        fee = q.user && q.base && q.zone ? energy(q.cost) : ''
      return `<button type="button" data-do="ct" data-cmd="relayChoose" data-meta='{"site":${q.id}}' data-bridge="${q.id}" aria-pressed="${selected === r}"><div><b>${star(q.from)} → ${course(r)}</b><span>${fee}</span></div><div><span>${q.from === y.system ? '本地 · ' : ''}${esc(q.tag || '')}　${r.to >= 0 ? light(r.length) : ''}</span><small>${esc(status(r))}</small></div></button>`
    })
    .join('')
  const header = `<header><b>${icon('orbit', 17)}　跃桥航线 <small>${rows.length} / ${list.length} 处</small></b>${input(v, 'relaySearch', '', '搜索星系、星域、星座或联盟', 'maxlength="64"')}${planner(y.system, '跃桥星图')}${learn(5349, '查市场', 'small')}</header>`
  const guide = `<details class="rb-how"><summary>部署、通行与电容恢复</summary><p>选择可拥有主权的零安星系。部署时双方分别朝向彼此，间距最多 5 光年。每个星系限一座独立跃桥。锚定与解锚各需 45 分钟。</p><p>两端中枢启用物流网，跃桥分别注入燃料并启用内置桥接服务。启动消耗 2,160 块，此后每小时 30 块。只允许出发星系的主权联盟成员使用，各端的访问名单可以进一步限制。</p><p>距桥体 2,500 m 内通行，当前质量上限 14.8 亿 kg。作战旗舰、超级旗舰禁行。工业旗舰与货舰可用。电容在四分之一时恢复最快，峰值 500 TJ/h。换船、卸载或中断供能不会补满电容。</p></details>`
  return `<div class="rb-board">${header}${selected ? `<div class="rb-layout"><aside><div>出发端 → 终点 <span>本舰费用</span></div>${left}</aside>${details(s, v, selected, d)}</div>` : `<div class="rb-none"><strong>${list.length ? '没有符合搜索条件的航线' : '星图尚无已登记的独立跃桥'}</strong>${pads(tab('postTab', '部署中继跃桥', { k: 'deploy', product: 5349 }, 'primary'), learn(5127, '采购物流网', 'small'))}</div>`}${guide}</div>`
}
