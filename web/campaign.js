import { icon, escapeHTML as esc } from './icons.js'
import { stars, groups, gradeTint } from './galaxy.js'
import { orbitOf, underway, leg, separation } from './astrometry.js'
import { button, go, pick, empty } from './controls.js'
import { claimCourse, relayPlate } from './claimline.js'
import { isolated } from './reach.js'

const date = (at) => new Date(at * 1000).toISOString().slice(5, 19).replace('T', ' ')
const label = (i) => esc(stars[i]?.name || '未知星系')
const stage = (e) => e.link.war.phase
const strength = (e) => e.link.war.score
const atWar = (e) => ['battle', 'assault', 'overtime', 'hardened'].includes(stage(e))
const timeLeft = (at, t) => {
  const n = Math.max(0, Math.ceil(at - t))
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((x) => String(x).padStart(2, '0'))
    .join('∶')
}
const security = (id) =>
  `<span style="color:${gradeTint(stars[id].security)}">${stars[id].security.toFixed(1)}</span>`
const scoreColor = (x) => (x > 0 ? 'push' : x < 0 ? 'guard' : 'even')
const current = (s, r) => s.scene.sector.id === r.star && orbitOf(s) === r.way
const preset = (e) => ({
  star: e.link.war.home,
  way: e.way,
  id: e.link.war.site,
  key: e.key,
  link: e.link,
  hub: true,
})
export function signalAddress(s, n) {
  const id = s.scene.sector.id
  const path = leg(id, orbitOf(s), n.way, s.self.class, null, s.brief?.stats?.drive)
  const code = 'signal-' + n.ticket
  const info = {
    home: n.home,
    ticket: n.ticket,
    i: n.way,
    system: id,
    here: false,
    way: [],
    glyph: 'signalNode',
    symbol: 'signalNode',
    tone: '#ffd086',
    tag: esc(n.name),
    seconds: path.time,
    d: path.au,
    distance: separation(path.au),
    extra: '守方 ' + n.score + '%',
    route: '守方 ' + n.score + '% · ' + path.time.toFixed(1) + ' s',
    tooltip: '隶属 ' + stars[n.home].name + ' 辖区中枢 · 守方 ' + n.score + '%',
    node: n,
  }
  return {
    id: 'far-' + code,
    code,
    kind: 'signalNode',
    name: n.name,
    distance: path.au * 149597870.7,
    remote: info,
  }
}
export function orderSignal(s, send, toast, n, range = 0) {
  const k = s.scene?.nodes?.find((row) => row.ticket === n.ticket && row.way === n.way)
  if (!k) return toast('节点状态已变化，请重新选择', false)
  if (s.self.docked) return toast('请先离港', false)
  return send('transferOrbit', {
    mode: 'campaign',
    value: k.way,
    target: 'sig-' + k.ticket.toString(36),
    ref: k.ticket,
    origin: s.scene.sector.id + 1,
    item: orbitOf(s),
    rangeKm: range,
  })
}
function labelLayout(ids, home) {
  // Use the real gate graph. Project X/Y/Z onto a view that maximises
  // spacing among names. Reposition labels only, never stars or links.
  const points = ids.map((id) => stars[id])
  let grade = -Infinity,
    best
  for (let t = 0; t < 12; t++) {
    const u = (t * Math.PI) / 12
    const x = points.map((p) => p.x * Math.cos(u) - p.y * Math.sin(u))
    const y = points.map((p) => p.x * Math.sin(u) + p.y * Math.cos(u) - p.z * 0.28)
    const lo = Math.min(...x),
      bottom = Math.min(...y)
    const pos = points.map((p, i) => ({
      id: p.id,
      x: 23 + (238 * (x[i] - lo)) / Math.max(0.1, Math.max(...x) - lo),
      y: 18 + (129 * (y[i] - bottom)) / Math.max(0.1, Math.max(...y) - bottom),
    }))
    let score = 0
    for (const a of pos)
      for (const b of pos)
        if (a.id < b.id) score -= 1 / Math.max(1, Math.hypot(a.x - b.x, 1.6 * (a.y - b.y)) ** 2)
    if (score > grade) {
      best = pos
      grade = score
    }
  }
  const used = best.map((p) => [p.x - 8, p.y - 8, 16, 16])
  const order = best.slice().sort((a, b) => (a.id === home ? -1 : b.id === home ? 1 : a.id - b.id))
  for (const p of order) {
    const wide = stars[p.id].name.length * 10 + 2
    let low = Infinity
    for (const [x, y] of [
      [0, 18],
      [0, -11],
      [wide / 2 + 10, 4],
      [-wide / 2 - 10, 4],
      [0, 30],
      [0, -21],
    ]) {
      const l = Math.max(3, Math.min(284 - wide - 3, p.x + x - wide / 2))
      const b = Math.max(3, Math.min(160, p.y + y - 10))
      const overlap = used.reduce(
        (v, [px, py, w, h]) =>
          v +
          Math.max(0, Math.min(l + wide, px + w) - Math.max(l, px)) *
            Math.max(0, Math.min(b + 12, py + h) - Math.max(b, py)),
        0,
      )
      if (overlap < low) {
        p.l = l
        p.b = b
        low = overlap
      }
    }
    used.push([p.l, p.b, wide, 12])
  }
  return best
}
const views = new Map()
function signalMap(e, star, own) {
  const group = groups[e.group],
    home = e.link.war.home
  if (!views.has(home)) views.set(home, labelLayout(group.members, home))
  const p = views.get(home)
  const counts = new Map()
  for (const n of e.nodes || []) counts.set(n.star, (counts.get(n.star) || 0) + 1)
  const path = p
    .map((a) =>
      p
        .filter((b) => a.id < b.id && stars[a.id].links.includes(b.id))
        .map(
          (b) =>
            `<path d="M${a.x} ${a.y} L${b.x} ${b.y}" class="${[a.id, b.id].includes(star) ? 'active' : ''}"/>`,
        )
        .join(''),
    )
    .join('')
  const tags = p
    .map((a) => {
      const n = counts.get(a.id),
        system = a.id === home,
        mine = own === a.id
      const ink =
        a.id === star ? '#fff' : n ? '#ffce89' : system ? '#a0e3ff' : mine ? '#7dd6c4' : '#7695a9'
      return `<g fill="${ink}">
  ${mine ? `<circle cx="${a.x}" cy="${a.y}" r="10" fill="none" stroke="#86dbbd" stroke-dasharray="2 2"/>` : ''}
  ${system ? `<rect x="${a.x - 7}" y="${a.y - 7}" width="14" height="14" fill="none" stroke="#82c8ef" transform="rotate(45 ${a.x} ${a.y})"/>` : ''}
  <circle cx="${a.x}" cy="${a.y}" r="${n ? 7 : 3.2}" fill="#0d2230" stroke="currentColor" style="color:${ink}" stroke-width="1.4"/>
  ${n ? `<text x="${a.x}" y="${a.y + 3.4}" text-anchor="middle" font-weight="600">${n}</text>` : ''}
  <text x="${a.l + 1}" y="${a.b + 10}" class="wc-name">${label(a.id)}</text>
  </g>`
    })
    .join('')
  const points = p
    .filter((o) => counts.has(o.id))
    .map((o) => {
      const state = { warStar: o.id === star ? null : o.id }
      return `<button type="button" class="wc-hit" data-do="pick" data-changes="${esc(JSON.stringify(state))}" aria-pressed="${o.id === star}" style="left:${(o.x * 100) / 284}%;top:${(o.y * 100) / 175}%" title="${label(o.id)} · ${counts.get(o.id)} 处" aria-label="筛选${label(o.id)}的节点"></button>`
    })
    .join('')
  return `<div class="wc-chart"><header><span>${icon('orbit', 16)} ${esc(group.name)}星座</span>${go('map', '星图', { tab: 'planner', destination: star ?? home, theme: 'sovereignty' }, 'small text')}</header><div class="wc-constellation"><svg viewBox="0 0 284 175" aria-label="星座内部星门及指挥节点分布"><g class="wc-trace">${path}</g>${tags}</svg>${points}</div>
 <small>◇ 中枢　◌ 本舰　数字为节点数</small></div>`
}
function timeline(e, now) {
  const milestones = [
    ['开始受攻', e.start],
    ['节点上线', e.muster],
    ['最终归属', 0],
  ]
  return `<ol class="wc-line">${milestones.map(([text, at], i) => `<li class="${!at ? '' : at <= now ? 'on' : 'later'}"><span>${text}</span>${at ? date(at) : i === 2 ? '100% 或 0%' : '—'}</li>`).join('')}</ol>`
}
function travel(s, n, mode) {
  const home = s.scene.sector.id
  if (n.star !== home || isolated(orbitOf(s)))
    return go('map', '规划航线', { tab: 'planner', destination: n.star, theme: 'sovereignty' }, 'small')
  if (current(s, n)) {
    const live = s.entities.find((e) => e.id === n.key)
    const t = s.self.sensors?.tracks?.find((t) => t?.id === n.key)
    const why = s.self.docked ? '请先出港' : !live ? '等待现场确认' : ''
    return button('warAim', t ? '定位目标' : '锁定目标', { id: n.id, key: n.key }, 'small primary', why)
  }
  return button(
    'warHop',
    mode ? '折航至中枢' : '折航',
    { id: n.id, key: n.key },
    'small primary',
    s.self.docked ? '请先出港' : underway(s) ? '折航途中' : '',
  )
}
function chapter(s, e, v, now) {
  const n = e.nodes || [],
    q = e.link,
    w = q.war,
    home = w.home
  const link = (row) => (current(s, row) && s.entities.find((f) => f.id === row.key)?.chain) || row.link
  const isFront = w.phase === 'battle'
  const gate = {
    closed: '距离开窗',
    secure: '下次开放',
    hardened: '节点上线倒计时',
    overtime: '持续争夺',
    open: '接管时段',
    assault: '进行中',
  }[w.phase]
  const side = e.defending ? '本盟守方' : s.war.side ? '本盟进攻' : '未入联盟'
  const top = `<header class="wc-hero">
 <div><h3>${label(home)} ${security(home)}<small>[${esc(e.tag)}]　${side}</small></h3><span>${esc(e.title)}　防御 ×${(w.factor / 10).toFixed(1)}</span></div>
 ${isFront ? `<div class="wc-badges"><span>攻方 <b>${e.lost || 0}</b></span><span>守方 <b>${e.won || 0}</b></span></div>` : travel(s, preset(e), true)}
 </header>`
  if (!isFront)
    return (
      top +
      `<div class="wc-stage">
 <header><b>${esc(gate || q.status)}</b>${q.until ? `<strong>${timeLeft(q.until, now)}</strong>` : w.closing ? `<small>${w.phase === 'overtime' ? '已延时' : '关窗 ' + date(w.closing) + ' UTC'}</small>` : ''}</header>
 ${w.phase === 'hardened' ? `<p>强化期间无法直接接管中枢。${date(e.muster)} UTC 在${esc(groups[e.group].name)}星座投放首批 4 个节点。</p>` : relayPlate(s, link(preset(e)))}
 ${
   w.phase === 'open'
     ? `<p>进攻方须在窗口关闭前完成首轮校准并建立接管进度。当前倍率下，单方连续进攻需要 ${timeLeft(Math.ceil(w.unopposed / 5), 0)}。守方可拦截或接入同一目标。</p>`
     : w.phase === 'closed' || w.phase === 'secure'
       ? `<p>${date(q.until)} UTC 开放接管。现在可侦察航道、补给和集结护航舰队。</p>`
       : ['overtime', 'assault'].includes(w.phase)
         ? `<p>关窗后已开始的争夺会继续，直到守方清空进度或中枢进入强化。</p>`
         : ''
 }
 ${timeline(e, now)}</div>`
    )
  const star = n.some((p) => p.star === v.warStar) ? v.warStar : null
  const currentId = s.scene.sector.id
  const list = n
    .filter((p) => star == null || p.star === star)
    .sort(
      (a, b) =>
        Number(current(s, b)) - Number(current(s, a)) ||
        Number(b.star === currentId) - Number(a.star === currentId) ||
        a.star - b.star ||
        a.id - b.id,
    )
  const row = (p) => {
    const site = link(p)
    const k = site.war
    const local = current(s, p)
    const way = p.star === currentId && !isolated(orbitOf(s))
    const where = local
      ? '本航区'
      : way
        ? separation(leg(currentId, orbitOf(s), p.way, s.self.class).au)
        : '跨星系'
    const text =
      site.factions > 1
        ? '进度冻结'
        : k.guard
          ? '守方接入'
          : k.attack
            ? '攻方接入'
            : site.tuning
              ? '正在校准'
              : '自动回稳'
    const state = k.bias > 0 ? '攻' : k.bias < 0 ? '守' : '平'
    const sec =
      site.factions > 1
        ? 0
        : Math.ceil((k.attack ? k.unopposed : k.guard ? k.defensive : site.tuning ? 0 : k.recovery) / 5)
    const target = e.defending ? k.defensive : k.unopposed
    return `<article class="wc-node ${local ? 'here' : ''}" data-id="${p.id}" data-side="${scoreColor(k.bias)}">
  <div><b>${label(p.star)}</b><small>${p.code} · ${where}</small></div>
  <div><div class="wc-hold"><b>${state} ${(Math.abs(k.bias) / 100).toFixed(1)}%</b><small>${text}</small></div>
  <div class="wc-bend"><i style="width:${Math.abs(k.bias) / 200}%"></i></div>
  <small>${sec ? timeLeft(sec, 0) : '—'}　攻 ${k.attack || 0} / 守 ${k.guard || 0}</small></div>
  <div class="wc-eta"><span>${timeLeft(Math.ceil(target / 5), 0)}</span><small>${e.defending ? '防守' : '进攻'}所需</small></div>
  ${travel(s, p)}</article>`
  }
  return (
    top +
    `<div class="wc-counter">
 <div><span>攻方还差 ${Math.ceil(w.score / 7)} 处</span><strong>守方控制 <em>${w.score}%</em></strong><span>守方还差 ${Math.ceil((100 - w.score) / 7)} 处</span></div>
 <div class="wc-score"><i style="width:${w.score}%"></i></div>
 <div><small>0% 中枢解体</small><small>起点 60%　每处 ±7%</small><small>100% 守方胜出</small></div>
 </div>
 <div class="wc-switch">${pick('全部 ' + n.length, { warStar: null }, star == null ? 'small active' : 'small')}
 ${[...new Set(n.map((p) => p.star))]
   .sort((a, b) => a - b)
   .map((i) =>
     pick(
       label(i) + ' ' + n.filter((p) => p.star === i).length,
       { warStar: i },
       i === star ? 'small active' : 'small',
     ),
   )
   .join('')}</div>
 <div class="wc-tape" data-key="war-${w.site}">${list.map(row).join('')}</div>`
  )
}
function briefRules(s, e) {
  const role = e?.defending
    ? '守方使用接管链收复节点。外盟友军可护航，接入会给攻方加分。'
    : s.war.side
      ? '本盟接入算进攻。同一节点多链不叠速，攻守同时接入时冻结。'
      : '未入盟可查看、抵达及护航。接管链仅限正式联盟成员。'
  const a = claimCourse(s)
  return `<footer class="wc-foot"><span>${role} 读数不含首轮校准。</span>
 ${go('ship', a.sysSlot == null ? '装配接管链' : '接管链控制', a, 'small')}
 ${go('guild', '主权防御', { tab: 'alliance', council: 9, sovRealm: e?.link.war.home }, 'small')}</footer>`
}
function debrief(s, v, archive) {
  const list = archive.slice().reverse()
  const where = list.find((x) => x.site === v.reportID && x.end === v.reportEnd) || list[0]
  if (!where) return `<div class="wc-zero">暂无已结束的战役</div>`
  const retained = ['守住指挥网络', '中枢恢复控制'].includes(where.result)
  const began = where.from,
    last = where.end
  const elapsed = timeLeft(last, began)
  const score = Math.min(100, Math.max(0, 60 + 7 * ((where.won || 0) - (where.lost || 0))))
  const heading = retained ? '主权保留' : '主权解除'
  const row = (r) =>
    pick(
      `<strong>${label(r.star)}　<small>[${esc(r.tag)}]</small></strong><span>${date(r.end).slice(0, 11)}　${esc(r.result)}</span>`,
      { reportID: r.site, reportEnd: r.end },
      r === where ? 'active' : '',
    )
  return `<div class="wc-page wc-record"><aside><div class="wc-list" data-key="wc-reports">${list.map(row).join('')}</div></aside>
 <div class="wc-main">
 <header class="wc-hero"><div><h3>${label(where.star)} ${security(where.star)}<small>[${esc(where.tag)}]　原守方</small></h3>
 <span>${esc(groups[stars[where.star].group].name)}星座　·　防御 ×${(where.factor / 10).toFixed(1)}</span></div>
 ${go('map', '查看星系', { tab: 'planner', destination: where.star, theme: 'sovereignty' }, 'small')}</header>
 <div class="wc-stage"><header><strong>${esc(where.result)}</strong><b>${heading}</b></header>
 ${
   where.muster
     ? `<div class="wc-hold"><span>攻方 ${where.lost || 0} 处</span><b>守方控制 ${score}%</b><span>守方 ${where.won || 0} 处</span></div>
 <div class="wc-score"><i style="width:${score}%"></i></div>`
     : ''
 }
 <ol class="wc-moments">
 ${where.muster || where.result === '中枢恢复控制' ? `<li><span>中枢受攻</span><time>${date(began)} UTC</time></li>` : ''}
 ${where.muster ? `<li><span>节点投放</span><time>${date(where.muster)} UTC</time></li>` : ''}
 <li><span>${heading}</span><time>${date(last)} UTC</time></li>
 ${where.muster || where.result === '中枢恢复控制' ? `<li><span>历时</span><time>${elapsed}</time></li>` : ''}
 </ol>
 <p>${retained ? '防守联盟保留中枢。下一次可接管时间以最新防御窗口为准。' : '原中枢已解体。新主权需要重新锚定中枢并完成接管。'}</p></div>
 </div></div>`
}
export function campaignBoard(s, v) {
  if (!s.war) return empty('正在接收星座战报', '等待中枢回传')
  const currentId = s.scene.sector.id
  const list = (s.war.events || [])
    .slice()
    .sort(
      (a, b) =>
        Number(atWar(b)) - Number(atWar(a)) ||
        Number(b.defending) - Number(a.defending) ||
        a.link.war.home - b.link.war.home,
    )
  const choice =
    list.find((e) => e.link.war.site === v.warSite) ||
    list.find((e) => e.nodes?.some((n) => current(s, n))) ||
    list.find((e) => e.link.war.home === currentId) ||
    list[0]
  const now = Math.max(s.war.time, s.now())
  const archive = s.war.history || []
  const review = v.warLog || (!choice && archive.length)
  const head = `<header class="wc-top"><b>${icon('signalNode', 19)} 星座战役</b><span>争夺 ${list.filter(atWar).length}　中枢 ${list.length}</span><small>${date(s.war.time)} UTC</small>${archive.length && choice ? pick(review ? '返回战场' : '战报 ' + archive.length, { warLog: !review }, 'small wc-bulletin') : ''}${!review && choice ? pick(v.warMap ? '收起星座' : '展开星座', { warMap: !v.warMap }, 'small wc-expand') : ''}${button('reload', '刷新', {}, 'small text')}</header>`
  if (review)
    return `<section class="wc">${head}${debrief(s, v, archive)}<footer class="wc-foot"><span>最近 32 场战报　·　结果按结算时记录</span>${go('guild', '查看边境领地', { tab: 'frontier' }, 'small')}</footer></section>`
  const chip = (e) => {
    const q = e.link,
      w = q.war
    return pick(
      `<strong>${label(w.home)}　<small>[${esc(e.tag)}]</small></strong><span>${esc(q.status)}　${strength(e) ? '守 ' + strength(e) + '%' : q.until ? timeLeft(q.until, now) : ''}</span>`,
      { warSite: w.site, warStar: null },
      e === choice ? 'active' : '',
    )
  }
  if (!choice)
    return `<section class="wc">${head}<div class="wc-zero">${icon('signalNode', 50)}<h3>尚无联盟登记主权</h3><p>军团在无主零安星系锚定辖区中枢后，联盟成员须用接管链完成首次登记。</p>${go('guild', '查看边境领地', { tab: 'frontier' }, 'primary')}</div>${briefRules(s)}</section>`
  return `<section class="wc">${head}<div class="wc-page ${v.warMap ? 'expanded' : ''}"><aside>
 <div class="wc-list" data-key="war-list">${list.map(chip).join('')}</div>
 ${signalMap(choice, choice.nodes?.some((n) => n.star === v.warStar) ? v.warStar : null, currentId)}
 ${stage(choice) === 'battle' ? `<div class="wc-stamp">${date(choice.muster)} UTC 开战</div>` : ''}
 </aside><div class="wc-main">${chapter(s, choice, v, now)}</div></div>${briefRules(s, choice)}</section>`
}
export function campaignClick(op, d, { s, close, send, choose, toast, need }) {
  const row = (s.war?.events || [])
    .flatMap((e) => [preset(e), ...(e.nodes || [])])
    .find((n) => n.id === +d.id && n.key === d.key)
  const stale = () => {
    need()
    toast('节点或所在航区已变化，请重新选择', false)
  }
  if (!row || s.scene?.sector.id !== row.star || s.self.docked || isolated(orbitOf(s))) return stale()
  if (op === 'warAim') {
    if (!current(s, row) || !s.entities.some((e) => e.id === row.key)) return stale()
    const tracked = s.self.sensors?.tracks?.some((t) => t?.id === row.key)
    return choose(row.key, tracked ? 'focusTarget' : 'lock')
  }
  if (current(s, row) || underway(s)) return stale()
  if (!row.hub && !s.scene.nodes?.some((n) => n.ticket === row.id && n.way === row.way)) return stale()
  if (
    send('transferOrbit', {
      mode: 'campaign',
      origin: row.star + 1,
      item: orbitOf(s),
      value: row.way,
      ref: row.id,
      target: row.key,
    })
  )
    close()
}
