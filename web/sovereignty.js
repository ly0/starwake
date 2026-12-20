import { button, go, empty } from './controls.js'
import { escapeHTML as esc, num, icon } from './icons.js'
import { stars, regions, groups } from './galaxy.js'
import { timer } from './ui.js'

const hour = (n) => String(n).padStart(2, '0') + ':00'
const stamp = (n, withSeconds = false) =>
  new Date(n * 1000)
    .toISOString()
    .slice(5, withSeconds ? 19 : 16)
    .replace('T', ' ')
const fixed = (n) => (n / 10).toFixed(1)
const ranges = (q) => {
  const half = Math.round(324000 / q.factor)
  return [q.mid - half, q.mid + half]
}
const levels = ['0', 'I', 'II', 'III', 'IV', 'V']
function shiftEditor(row, book) {
  const local = !!row
  const n = local ? row.override : book.prime
  const uid = local ? 'h' + row.hub : 'prime'
  const label = local ? '本地中点' : '联盟默认中点'
  const hours = Array.from({ length: 24 }, (_, i) => {
    const value = i + Number(local)
    return `<option value="${value}" ${n === value ? 'selected' : ''}>${hour(i)} UTC</option>`
  }).join('')
  return `<form data-key="${uid}-${n}" data-form="pactWatch" class="sov-shift" data-site="${row?.realm ?? -1}"><label>${label}<select aria-label="${label}" name="hour">${local ? '<option value="0" ' + (!n ? 'selected' : '') + '>继承 ' + hour(book.prime) + '</option>' : ''}${hours}</select></label><button class="btn small">应用</button></form>`
}
function calendar(row, now, start) {
  const [l, r] = ranges(row.clock)
  const width = 36 * 3600
  const at = (t) => Math.max(0, Math.min(100, (100 * (t - start)) / width)).toFixed(4) + '%'
  const active = now >= l && now < r
  const bar = (q, upcoming) => {
    if (!q) return ''
    const [a, b] = ranges(q)
    if (a >= start + width || b <= start) return ''
    return `<i class="sov-arc ${upcoming ? 'later' : ''}" style="left:${at(a)};right:calc(100% - ${at(b)})"></i><i class="sov-center" style="left:${at(q.mid)}"></i>`
  }
  return `<span class="sov-state ${active ? 'live' : ''}">${active ? '开放中' : '保护中'}</span>
 <span class="sov-bands" title="${stamp(l, true)} – ${stamp(r, true)} UTC">${bar(row.clock, false)}${bar(row.next, true)}<i class="sov-now" style="left:${at(now)}"></i></span>`
}
function sight(row, now, current, start) {
  const key = 'sov-line' + (current ? ' selected' : '')
  return button(
    'pactSector',
    `<span class="sov-name">${row.capital ? icon('flag', 14) : ''}<strong>${esc(row.name)}</strong><small>${esc(row.owner)}</small></span>
 <b>${fixed(row.factor)}<small>×</small></b>
 ${calendar(row, now, start)}`,
    { id: row.realm },
    key,
  )
}
function metric(what, rank, points, marks, unit, bonus, trail) {
  const frac = Math.min(
    1,
    Math.max(0, rank === 5 ? 1 : (points - marks[rank]) / (marks[rank + 1] - marks[rank])),
  )
  const desc =
    rank === 5
      ? '已达最高等级'
      : '距 ' +
        levels[rank + 1] +
        ' 级还差 ' +
        num(
          unit === '艘'
            ? Math.ceil(marks[rank + 1] - points)
            : Math.ceil((marks[rank + 1] - points) * 10 - 1e-7) / 10,
        ) +
        ' ' +
        unit
  const bars = Array.from(
    { length: 5 },
    (_, i) => `<i style="--filled:${(i < rank ? 100 : i === rank ? frac * 100 : 0).toFixed(2)}%"></i>`,
  ).join('')
  return `<div class="sov-meter"><div><b>${what}　${levels[rank]}</b><em>+${fixed(bonus[rank])}</em></div>
 <div class="sov-ticks">${bars}</div>
 <span>${desc}</span><small>${trail}</small></div>`
}
function locked(q, now, caption) {
  const [l, r] = ranges(q)
  return `<div class="sov-period"><small>${caption} · ${fixed(q.factor)}×</small><strong>${stamp(l, true)} – ${stamp(r, true)}</strong><span>${l > now ? '距开放 ' + timer(l, '开放中') : '剩余 ' + timer(r, '已结束')}</span></div>`
}
function sortKey(row) {
  const star = stars[row.realm]
  return [row.name,regions[star?.region]?.name,groups[star?.group]?.name,row.owner].filter(Boolean).join(' ').toLowerCase()
}
function orbitList(row,now) {
 const star=stars[row.realm]
 const system=esc([regions[star?.region]?.name,groups[star?.group]?.name].filter(Boolean).join('　·　'))
 const waiting=row.until>now
 return `<div class="ow-jurisdiction"><span>${system}</span>${row.orbitals?`<b>${waiting?'可处理 '+(row.pending||0)+' 座　'+timer(row.until,'处置期已过'):'处置期已过'}</b>`:''}
 ${go('industry',row.orbitals?'吊港处置':'辖区中枢',{tab:'estates',focusPost:row.hub,yardTab:row.orbitals?'orbitals':'home'},'small')}</div>`
}
function readout(row, book, a) {
  const now = a.clock
  const raw =
    10 +
    (row.capital ? 20 : 0) +
    book.calendar[row.strategic] +
    book.bonus[row.military] +
    book.bonus[row.industry]
  const ready =
    book.cooldown > now ? '冷却至 ' + stamp(book.cooldown) + ' UTC' : book.effective ? '已有排期' : ''
  const order =
    a.executive && !row.capital && !book.effective
      ? button('pactAct', '定为首都', { id: row.realm, mode: 'capital' }, 'small', ready)
      : ''
  return `<section class="sov-report" data-realm="${row.realm}">
 <div class="sov-rail"><div><strong>${esc(row.name)}</strong><small>${row.capital ? '首都 +2.0　' : ''}基础 1.0　总计 ${fixed(raw)}×${raw > 60 ? '，按 6.0× 结算' : ''}</small></div>
 <div>${go('map', '查看星图', { tab: 'planner', destination: row.realm, theme: 'sovereignty' }, 'small')}${order}</div></div>
 ${orbitList(row,now)}
 <div class="sov-metrics">
 ${metric('战略', row.strategic, (now - row.since) / 86400, book.strategic, '天', book.calendar, '自 ' + stamp(row.since) + ' 连续控制')}
 ${metric('军事', row.military, row.fleet, book.fleet, '艘', book.bonus, '有效 ' + num(Math.floor(row.fleet * 10) / 10) + '　累计 ' + num(row.kills) + ' 艘')}
 ${metric('工业', row.industry, row.ore, book.ore, 'm³', book.bonus, '有效 ' + num(Math.floor(row.ore * 10) / 10) + '　累计 ' + num(row.litres / 1000) + ' m³')}
 </div>
 <div class="sov-foot"><div class="sov-shifts">
 ${locked(row.clock, now, '已锁定')}
 ${row.next ? locked(row.next, now, '下一轮') : '<small>下一轮将在 ' + stamp(row.clock.mid) + ' UTC 按届时的防御倍率锁定。</small>'}
 </div>
 <div class="sov-settings">${a.executive ? shiftEditor(row, book) : '<span>防御中点 ' + hour(row.override ? row.override - 1 : book.prime) + ' UTC</span>'}
 <small>${row.delayed ? '新时段已排期，保留已锁定窗口。' : row.override ? '本星系独立设定。' : '继承联盟默认时段。'}${row.factor > 40 ? '外盟禁止新建中型建筑。' : '可申请中型建筑。'}外盟额外锚定 ${row.strategic} 天。</small></div></div>
 </section>`
}
function levelsTable(book) {
  const set = (label, row) =>
    '<tr><th>' + label + '</th>' + row.map((n) => '<td>' + n + '</td>').join('') + '</tr>'
  return `<details class="sov-rules" data-key="watch-rules"><summary>等级门槛、衰减与防御窗口</summary>
 <div><table>${set('等级', levels)}${set('战略 · 天', book.strategic)}${set('战略加成', book.calendar.map(fixed))}${set('军事 · 艘', book.fleet)}${set('工业 · m³', book.ore.map(num))}${set('军工各自加成', book.bonus.map(fixed))}</table></div>
 <p>军事与工业有效值每小时保留 99%，按秒衰减，最高积存到 V 级门槛的两倍。战斗按敌舰击毁数累计，采矿按入舱体积累计。废矿和回收物不计入。</p>
 <p>全天使用 UTC。防御窗口长度为 18 小时除以锁定倍率。中点到达时锁定下一轮时长，调整中点会保留下一轮。窗口跨日按实际日期显示。</p>
 <p>主动迁都需 7 天，完成后冷却 30 天。失都后须等待 30 天，等待期内所有跃桥按第五区计费。仅有一处辖区且没有排期时，等待期结束自动定都。首都加成 2.0，最终防御倍率上限 6.0。</p></details>`
}

export function defenseBoard(a, v) {
  const b = a.defense
  if (!b) return empty('正在调取防御纪要')
  const rows = b.rows || []
  const terms=String(v.query||'').trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches=terms.length? rows.filter(row=>terms.every(t=>sortKey(row).includes(t))):rows
  const chosen = matches.find((r) => r.realm === v.sovRealm) || matches[0]
  const find = (id) => esc(rows.find((r) => r.realm === id)?.name || '未指定')
  const head = `<div class="sov-command">
 <div>${icon('flag', 18)}<div><small>联盟首都 · ${rows.length} 处辖区</small>
 <strong>${b.vacant > a.clock ? '失都 · 跃桥第五区' : find(b.seat)}</strong>${b.vacant > a.clock ? '<small>重新定都最早 ' + stamp(b.vacant) + ' UTC</small>' : ''}</div></div>
 ${b.effective ? `<div class="sov-pending"><span>迁往 ${find(b.destination)}<small>${timer(b.effective, '等待交接')}</small></span>${a.executive ? button('pactAct', '撤销', { mode: 'rescind', id: b.destination }, 'small red') : ''}</div>` : b.cooldown > a.clock ? '<span>迁都冷却 ' + timer(b.cooldown) + '</span>' : ''}
 ${go('guild','星座战役',{tab:'campaign',warSite:chosen?.hub},'small')}
 ${a.executive ? shiftEditor(null, b) : '<small>默认中点 ' + hour(b.prime) + ' UTC</small>'}
 </div>`
  const start = (Math.floor(a.clock / 21600) - 1) * 21600
  const ticks = Array.from({ length: 7 }, (_, i) => {
    const t = start + 21600 * i
    return '<span>' + String((t / 3600) % 24).padStart(2, '0') + '</span>'
  }).join('')
  const search=rows.length?`<form class="ow-find" data-form="pactSearch">
 <input autocomplete="off" name="q" aria-label="搜索主权辖区" placeholder="星域、星座、星系或军团标识" maxlength="30" value="${esc(v.query||'')}">
 <button class="btn small">查找</button>${button('pactJump','重置',{kind:9},'small text')}<small>${matches.length} / ${rows.length} 处</small></form>`:''
  return `<section class="sov-desk">${head}${search}${
    chosen
      ? `<div class="sov-scale"><span>星系 / 军团</span><span>倍率</span><span>受攻窗口</span><span class="sov-axis">${ticks}</span></div>
 <div class="sov-list">${matches.map((r) => sight(r, a.clock, r === chosen, start)).join('')}</div>
 <div class="sov-guide"><span>${stamp(a.clock, true)} UTC</span><span>白线 当前时间　金线 中点　浅色 下一轮</span></div>
 ${readout(chosen, b, a)}`
      : rows.length ? empty('没有匹配的辖区','可用星域、星座、星系名称或军团标识搜索。',button('pactJump','查看全部',{kind:9},'small')) : empty(
          '暂无主权辖区',
          '请在本联盟控制的零安星系完成辖区中枢锚定。',
          go('industry', '打开远港设施', {tab:'estates'}, 'small'),
        )
  }
 ${levelsTable(b)}</section>`
}
export function seatOrder(a, mode, id, run) {
  const b = a.defense
  const row = b?.rows?.find((r) => r.realm === id)
  if (!row || !a.executive) return
  if (mode === 'capital')
    run(
      '确认迁都',
      '指定「' +
        row.name +
        '」为联盟首都。最早于 ' +
        stamp(Math.max(a.clock + 7 * 86400, b.vacant || 0), true) +
        ' UTC 生效，获得 +2.0 防御加成。届时跃桥各区重新划定，迁都冷却 30 天。生效前可撤销。',
      { item: row.hub },
    )
  if (mode === 'rescind' && b.destination === id)
    run('撤销迁都', '撤回迁往「' + row.name + '」的计划。' + (b.seat < 0 ? '撤销不会缩短失都等待期。' : '维持当前首都。'))
}
export function changeWatch(ctx, issue, f, a) {
  if (!a.executive || !a.defense) return
  const site = +ctx.submitted.dataset.site,
    slot = +f.get('hour')
  const local = site >= 0
  const row = a.defense.rows?.find((r) => r.realm === site)
  if (local && !row) return
  if (slot === (local ? row.override : a.defense.prime)) return ctx.toast('时段未变更')
  const label = local ? row.name : '联盟默认'
  const change = local && !slot ? '继承联盟默认时段' : '中点设为 ' + hour(slot - Number(local)) + ' UTC'
  issue(
    ctx,
    local ? 'localPrime' : 'prime',
    '调整防御时段',
    label + ' · ' + change + '。已锁定的窗口维持原定时长，新中点在下一轮后采用。',
    { slot, value: Math.max(0, site), item: row?.hub || 0 },
  )
}
