import { regions, groups, stars } from './galaxy.js'
import {
  icon,
  esc,
  num,
  go,
  names,
  learn,
  pair,
  pads,
  field,
  number,
  qty,
  input,
  option,
  modify,
  tab,
  act,
  quote,
  empty,
  remaining,
  meter,
  pct,
} from './chartkit.js'
import { warning, minuteUTC } from './silo.js'

// Compute jump counts in one pass per origin. Gate routing remains in the
// planner, where the player can apply ship and security restrictions.
let origin = -1,
  distances
function jumps(from) {
  if (origin === from && distances) return distances
  origin = from
  distances = new Int16Array(stars.length).fill(-1)
  if (!stars[from]) return distances
  distances[from] = 0
  const paths = [from]
  for (const here of paths)
    for (const next of stars[here].links) {
      if (distances[next] >= 0) continue
      distances[next] = distances[here] + 1
      paths.push(next)
    }
  return distances
}
function plan(star, text = '查看星图') {
  return go('map', text, { tab: 'planner', destination: star, theme: 'raids' }, 'small')
}
function bayLine(s, v, d, y, why) {
  const x = y.settings,
    b = y.silo,
    f = y.flux
  if (!b || !f || !x) return ''
  const can = b.authorized
  const stock = (short, known, amount, max) => {
    const label = known ? num(amount || 0) + ' / ' + num(max) : '未披露'
    return `<div class="rs-stock">${pair(short, label)}${known ? meter(pct(amount || 0, max)) : '<hr>'}</div>`
  }
  const n = x.secured || 0
  const take = number(v, 'securedUnits', 1, 1, Math.max(n, 1))
  const key = b.material
  return `<section class="rs-holds">
 <header><b>${names(s, key)}</b><span>${num(f.output)} 件 / 小时　各仓 50%</span></header>
 ${stock('安全仓', can, n, f.safe)}
 ${can ? pads(qty(v, 'securedUnits', 1, n || 1, 1, '安全仓提取量'), quote('提取安全仓', 'yardGather', { ticket: d.id, mode: 'secured', count: take }, key, 'primary small', why || (!n ? '安全仓暂无产出' : '')), learn(key, '行情')) : `<small>领取需要军团管理权或试剂仓许可。</small>`}
 ${can && why ? (d.here && !s.self?.docked ? `<small>距吊港本体 ${d.distance.toFixed(2)} km，提货需进入 5 km 范围</small>${pads(act('接近吊港本体', 'yard', { ref: d.id }, 'small'))}` : `<small>${esc(why)}</small>`) : ''}
 ${stock('余量仓', can && (d.admin || d.here), x.surplus, f.free)}
 <small>仅限开放时到场接入。已积存的余量会保留到下一轮。</small>
 </section>`
}
export function reagentCard(s, v, d, y, why) {
  if (!y.silo) return ''
  const b = y.silo
  return (
    bayLine(s, v, d, y, why) +
    pads(
      tab('postTab', '试剂仓排期', { k: 'schedules' }, 'small'),
      b.open ? minuteUTC(b.open) + ' UTC' : '尚未公开',
    )
  )
}
const badge = (b, now) => {
  const [key, name] = warning(b, now)
  return `<span class="rs-tone" data-level="${key}">${name}</span>`
}
const routeNote = (a) => (a < 0 ? '无航路' : a === 0 ? '本星系' : a + ' 跳')
function nextAction(s, row) {
  if (!row || !stars[row.star]) return ''
  if (row.star !== s.scene.sector.id) return plan(row.star, '规划航线')
  if (s.self.docked) return tab('castoff', '离港', {}, 'small')
  const e = s.entities.find((u) => u.silo?.port === row.port)
  if (!e) return act('跃迁至吊港', 'yard', { ref: row.port }, 'small primary')
  return (
    tab('siloSelect', '选中试剂仓', { port: row.port }, 'small') +
    tab(
      'siloSelect',
      s.self.reagent?.port === row.port ? '断开…' : e.distance > 30 ? '接近试剂仓' : '接入…',
      { port: row.port, order: true },
      'small primary',
    )
  )
}
function destination(row) {
  const a = stars[row.star]
  return [regions[a?.region]?.name, groups[a?.group]?.name, a?.name].filter(Boolean)
}
function learnRules() {
  return `<div class="rs-brief">
 <b>到场作业</b>
 <ol>
 <li>选择独立试剂仓，攻击至局部护盾低于 10%。使用巡洋级或更大的合资格作战舰，或合资格运输舰。</li>
 <li>保持在 30 km 内。普通舰接入 10 分钟，警报在开始、2、5 分钟扩至本地、一跳、两跳。持有试剂仓许可只需 5 分钟，立即通报两跳内。</li>
 <li>限速 1,000 m/s，不能跃迁、跳跃、隐形、离舰或停靠。中断后再约束 120 秒。</li>
 <li>完成后，从公共货柜 2.5 km 内分批回收。货柜 2 小时后消散。</li>
 </ol></div>`
}
function horizon(b, now) {
  if (!b?.open || now >= b.close) return '<p>尚未公开下次排期。管理员或在场驾驶员可提前查看。</p>'
  const live = now >= b.open
  const seconds = b.beam?.end || (live ? b.close : b.open)
  const tag = b.beam ? '完成接入' : live ? '距封存' : '距开放'
  const width = b.beam
    ? pct(now - b.beam.start, b.beam.end - b.beam.start)
    : live
      ? pct(now - b.open, b.close - b.open)
      : pct(now - b.open + 7200, 7200)
  return `<div class="rs-open"><span>${badge(b, now)}　${tag}</span><b>${remaining(seconds - now)}</b></div>
 ${meter(width)}
 ${pair('UTC', minuteUTC(b.open) + ' – ' + minuteUTC(b.close, false))}
 ${live ? pair('局部护盾', num(b.shield) + ' / 30,000　' + Math.floor(b.shield / 3) / 100 + '%') : ''}`
}
const match = (s, b, terms) => {
  const data = [...destination(b), b.owner, b.name, b.planet, names(s, b.material)]
    .join(' ')
    .toLocaleLowerCase()
  return terms.every((t) => data.includes(t))
}
export function schedulePanel(s, v, b, y, d, why) {
  const here = y.silo
  const own = v.siloBook === 'own'
  const all = y[own ? 'schedules' : 'raids'] || []
  const terms = String(field(v, 'siloFind', ''))
    .trim()
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  const so = field(v, 'siloSort', 'time')
  const now = s.now(),
    hops = jumps(y.system)
  const near = (r) => (hops[r.star] < 0 ? Infinity : hops[r.star])
  const rows = all
    .filter(
      (r) =>
        r.close > now &&
        match(s, r, terms) &&
        (!v.siloNow || now >= r.open) &&
        (!v.siloType || r.material === v.siloType),
    )
    .sort((a, b) => (so === 'near' && near(a) - near(b)) || a.open - b.open || a.port - b.port)
  const chosen =
    rows.find((r) => r.port === v.siloPost) || rows.find((r) => d && r.port === d.id) || rows[0]
  const local = here && {
    ...here,
    star: d.realm,
    port: d.id,
    planet: d.planet,
    name: d.title,
    owner: d.tag,
  }
  const focus =
    local && (!v.siloPost || v.siloPost === d.id) && !terms.length && !v.siloNow && !v.siloType
      ? local
      : chosen
  const onSite = focus && here && focus.port === d.id
  const pageN = 18,
    total = Math.ceil(rows.length / pageN),
    page = Math.max(0, Math.min(v.siloIndex || 0, total - 1))
  const set = (label, args, enabled) =>
    modify(label, { siloIndex: 0, siloPost: 0, ...args }, 'small' + (enabled ? ' selected' : ''))
  const model = focus ? stars[focus.star] : null
  const list = rows
    .slice(page * pageN, (page + 1) * pageN)
    .map((row) => {
      const next = now >= row.open ? row.close : row.open
      const a = stars[row.star]
      const [level] = warning(row, now)
      return `<div class="rs-row" data-level="${level}" data-port="${row.port}" aria-current="${focus?.port === row.port}">
 <button type="button" data-do="ct" data-cmd="siloOpen" data-meta="${esc(JSON.stringify({ port: row.port, star: row.star }))}" aria-label="${esc(row.name + '　' + (a?.name || ''))}">
 <span><b>${esc(a?.name || '远域')}　${row.planet}</b><small>${routeNote(hops[row.star])}　${esc(row.owner || '—')}</small></span>
 <span><b>${esc(row.name)}</b><small>${names(s, row.material)} · ${row.duration / 60} 分钟</small></span>
 <span>${badge(row, now)}<small>${row.open > now ? '开' : '止'} ${minuteUTC(next, own)}</small></span>
 </button>
 </div>`
    })
    .join('')
  const more =
    total > 1
      ? pads(
          modify('上一页', { siloIndex: page - 1 }, 'small', page ? '' : '已到首页'),
          page + 1 + ' / ' + total,
          modify('下一页', { siloIndex: page + 1 }, 'small', page + 1 < total ? '' : '已到末页'),
        )
      : ''
  const tabs = pads(
    set('公开预告', { siloBook: 'public' }, !own),
    set('管理排期', { siloBook: 'own' }, own),
    set('开放中', { siloNow: !v.siloNow }, v.siloNow),
    ...[7083, 7084].map((num) =>
      set(names(s, num), { siloType: v.siloType === num ? 0 : num }, v.siloType === num),
    ),
  )
  const stock = onSite ? bayLine(s, v, d, y, why) : ''
  return `<div class="rs-board" data-silo-list="${own ? 'own' : 'public'}"><div class="rs-sheet">
 <header><b>${icon('silo', 19)}　轨道试剂仓 <small>${rows.length} 处</small></b>${plan(focus?.star ?? y.system, '星图预警')}${tab('refresh', icon('scan', 15) + ' 同步', {}, 'small')}</header>
 ${tabs}
 <div class="rs-filter">${input(v, 'siloFind', '', '星域、星座、星系、军团或设施')}${option(v, 'siloSort', { time: '按时刻', near: '按跳数' }, 'time', '排期排序')}</div>
 <p>${own ? '管理范围内的下一次窗口。调整防护时区只影响之后的抽取。' : '提前 2 小时公开，开放 2 小时。时间使用 UTC，跳数按最短星门路线。'}</p>
 <div class="rs-grid">${list || empty(terms.length || v.siloType || v.siloNow ? '没有符合条件的排期' : own ? '没有可管理的试剂仓' : '最近两小时内暂无公开作业', 'silo')}</div>
 ${more}</div>
 <aside>${
   focus
     ? `<div class="rs-detail" data-silo-port="${focus.port}">
 <div class="rs-image"><img src="media/tracks/9181.webp" alt=""><div><small>${esc(destination(focus).join(' / '))}　${focus.planet} 号</small><strong>${esc(focus.name)}</strong><span>${names(s, focus.material)}　·　${focus.authorized ? '已授权' : '普通接入'} ${focus.duration / 60} 分钟</span></div></div>
 ${horizon(focus, now)}
 ${pads(nextAction(s, focus), model && focus.star !== s.scene.sector.id ? '' : plan(focus.star))}
 ${stock}
 ${onSite && d.admin ? pads(tab('postTab', '防护与访问', { k: 'policy' }, 'small'), tab('postTab', '设施总览', { k: 'home' }, 'small')) : ''}
 </div>`
     : ''
 }${learnRules()}</aside></div>`
}
