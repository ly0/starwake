import {
  esc,
  num,
  dots,
  cubic,
  when,
  stat,
  pair,
  title,
  meter,
  pct,
  note,
  pads,
  empty,
  tab,
  jump,
  modify,
  chooser,
  quote,
  air,
  learn,
  item,
  loadOf,
  rowItems,
  field,
  number,
  form,
  qty,
  option,
  useWing,
} from './chartkit.js'
import { deckBoard, memberBar, recoveryText, tubeLabel, vectorCaption } from './flightcontrol.js'
import { plate, preflight, badge } from './batchcard.js'
const workBlocked = (b) =>
  b.docked ? '' : b.service ? b.service.blocked || '' : '请停靠空间站或接近整备设施至 2,500 m'
const missions = {
  harvest: ['mine', '派去采集'],
  tender: ['assist', '派去维修'],
  scrap: ['salvage', '派去打捞'],
}
const actions = {
  circle: '环绕母舰',
  hold: '原地待命',
  vector: '定点飞行',
  scramble: '放飞就绪中队',
  recall: '返回机舱',
  attack: '攻击',
  engage: '交战',
  mine: '采集',
  salvage: '打捞',
  assist: '维修',
  burst: '机动',
  relay: '副武器',
  link: '接回',
  launch: '放飞',
  work: '任务',
}
const assignment = (a) => missions[a.branch] || ['engage', '派出交战']
const numbers = Array.from({ length: 9 }, (_, i) => [i, i ? '编队 ' + String(i).padStart(2, '0') : '未编组'])
const available = (u, s) => !u.vessel && !u.moor && !(u.rest > s.now())
const describe = (u, s) =>
  u.vessel
    ? recoveryText(u) || (u.order === 'circle' && u.tube ? '平台绕飞' : actions[u.order]) || '外勤'
    : u.moor
      ? '失联 ' + when(s, u.moor.until, '已过期')
      : u.rest > s.now()
        ? '整备 ' + when(s, u.rest)
        : '在舱'
function rail(label, load, allow, units = '', extra = '') {
  return `<div><small>${label}${extra}</small><b>${num(load)} <em>/ ${num(allow)} ${units}</em></b>${meter(pct(load, allow), load > allow ? 'ct-bad' : '')}</div>`
}
function resources(s, q) {
  const a = q.allow,
    u = q.load
  return `<div class="ct-rails">
  ${rail('无人机舱', u.room + a.reserve, a.room, 'm³')}
  ${rail('控制带宽', u.band + a.reserve, a.band, 'Mbit/s')}
  ${rail('同时操控', u.air, a.control, '架')}
  ${a.utility ? rail('采集机舱', u.utility, a.utility, 'm³') : ''}
  ${a.capital ? rail('舰载机舱', u.capital, a.capital, 'm³') + rail('舰载发射管', u.tubes, a.tubes) : ''}
  ${a.tubes && a.classes ? ['轻型舰载机', '支援舰载机', '重型舰载机'].map((type, j) => (a.classes[j] ? rail(type, u.classes?.[j] || 0, a.classes[j], '队') : '')).join('') : ''}
  ${u.structure || a.posts[0] ? rail('城防运载架', u.structure, a.structure, 'm³') : ''}
  ${a.posts[0] ? ['建筑发射管', '轻型中队', '支援中队', '重型中队'].map((t, i) => rail(t, u.posts[i], a.posts[i])).join('') : ''}
 </div>`
}
function roster(s, v, b, q, current) {
  const units = q.crew || []
  const flight = units.filter((x) => x.vessel).length
  const readout = (val, max, cl) => `<span title="${val} / ${max}">${meter(pct(val, max), cl)}</span>`
  const active = units.filter((x) =>
    v.roster === 'flight'
      ? x.vessel
      : v.roster === 'lost'
        ? x.moor
        : v.roster === 'bay'
          ? !x.vessel && !x.moor
          : true,
  )
  active.sort((a, b) => (a.wing || 0) - (b.wing || 0) || a.serial - b.serial)
  return `<div class="ct-card ct-listbay">
  ${title('机体名册', num(units.length) + ' 架 / 队')}
  ${chooser(v.roster || 'all', { all: '全部', flight: '已放飞 ' + flight, bay: '在舱', lost: '失联' }, 'roster')}
  <div class="ct-sorties" data-key="air-list-${v.roster || 'all'}">
   ${
     active
       .map(
         (
           u,
         ) => `<button data-do="ct" data-cmd="set" data-key="sortie-${u.serial}" data-meta='{"serial":${u.serial},"newCraft":false}' aria-pressed="${current?.serial === u.serial}">
    ${plate(item(s, u.model))}<div><b>${esc(u.label)}${u.count > 1 ? ' × ' + u.count : ''}</b><small>${tubeLabel(u, item(s, u.model)) || numbers[u.wing || 0][1]}　·　#${u.serial}</small></div>
    <div><small class="${u.vessel ? 'ct-good' : u.moor ? 'ct-bad' : ''}">${describe(u, s)}</small>${readout(u.shield, u.maxShield, 'ct-ice')}${readout(u.body, u.max, 'ct-good')}</div></button>`,
       )
       .join('') ||
     empty(
       units.length ? '没有符合条件的机体' : '机库暂无机体',
       'drone',
       units.length ? '' : '在空间站从仓库或随舰货舱装入机体。',
     )
   }
  </div>
  ${pads(modify('装入机体', { newCraft: true }, !current ? 'selected' : '', workBlocked(b)), air('全体召回', 'recall', {}, 'primary', flight ? '' : '当前没有出动的机体'))}
  ${q.allow.reserve ? note('现有装配中的无人机组预留 ' + q.allow.reserve + ' m³ 和 ' + q.allow.reserve + ' Mbit/s。', 'caution') : ''}
 </div>`
}
function inbound(s, v, b, q) {
  const stash = [...new Set([...rowItems(b.stock), ...rowItems(b.cargo)].map(([id]) => id))]
    .map((i) => item(s, i))
    .filter((a) => a?.group === 'drone')
  const choose = +field(v, 'model', v.product)
  const a =
    stash.find((a) => a.id === choose) ||
    stash[0] ||
    (item(s, choose)?.group === 'drone' ? item(s, choose) : item(s, 6606))
  const local = loadOf(b.stock, a.id),
    hold = loadOf(b.cargo, a.id)
  const max = a.stats.count || 50,
    n = number(v, 'airCount', 1, 1, max),
    r = { count: n, slot: +field(v, 'newWing', 0) }
  return `<div class="ct-card">
  ${title('调入机舱', b.docked ? '港内整备' : b.service ? '现场整备' : '需要整备设施')}
  ${
    stash.length
      ? form(
          '可用机体',
          option(
            v,
            'model',
            stash.map((x) => [x.id, x.name + '　× ' + num(loadOf(b.stock, x.id) + loadOf(b.cargo, x.id))]),
            a.id,
            '机体型号',
          ),
        )
      : note('库存中没有机体，可以在市场采购。新手船可尝试小型巡弋或采集无人机。')
  }
  ${badge(s, a, true)}
  ${preflight(s, b, a)}
  <div class="ct-stats">${stat('本站仓库', num(local))}${stat('随舰货舱', num(hold))}${stat('占用容积', cubic(n * a.volume))}${stat(a.stats.count ? '单队上限' : '预计带宽', a.stats.count ? a.stats.count + ' 架' : n * a.stats.bw + ' Mbit/s')}</div>
  ${pads(form('数量', qty(v, 'airCount', 1, max)), form('编队', option(v, 'newWing', numbers, 0, '初始编队')), quote('从本站调入', 'bayIn', r, a.id, 'primary', !b.docked ? '请先停靠' : local < n ? '本站库存不足' : ''), quote('从货舱调入', 'bayIn', { ...r, mode: 'cargo' }, a.id, '', workBlocked(b) || (hold < n ? '货舱库存不足' : '')))}
  ${note('编队用于同时下令。同一队只接受同类机体。舰载机一次装入为一支中队，受发射管限制。')}
  ${pads(learn(a.id, '查看市场'), learn(6606, '巡弋无人机'), learn(6591, '采矿无人机'), jump('course', '操控技能', { course: 12 }))}
 </div>`
}
const timeLeft = (ticks) => (ticks > 0 ? dots(ticks / 5, 1) + ' 秒' : '就绪')
function routeOfWing(u, a, cmd, away) {
  const t = a.stats
  const label = t.stride ? '航向短跳' : t.evade ? '紧急规避' : '突进'
  const point = t.stride
    ? '沿当前中队至目标方向短跳 ' + dots(t.stride / 1000) + ' km。目标过近时中队可能越过它，确认执行？'
    : ''
  return air(
    label + (u.burst ? ' · ' + timeLeft(u.burst) : ''),
    'burst',
    cmd,
    '',
    away || (u.burst ? '尚未冷却' : ''),
    point,
  )
}
function flightRange(s, u, a) {
  const f = u.curve
  if (!f) return ''
  const tag = {
    snare: '减速',
    paint: '信号标记',
    mute: '感应抑制',
    dim: '追踪干扰',
    jam: '信号压制',
    displace: '跃迁扰动',
    drain: '电容干扰',
  }[f.kind]
  const dist = (x) => dots(x, 2) + ' km'
  const special = a.stats.holdMs ? '短时牵制' : a.stats.ringMs ? '单点共振' : '聚能脉冲'
  const live = ['mine', 'assist', 'salvage', 'engage'].includes(u.order)
  const primary = a.stats.strength || a.stats.burstBase || 0
  return `<div class="ct-flight-band">
   ${pair(primary ? '最佳距离 / 接战上限' : '作业范围', dist(f.optimal) + (primary ? '　/　' + dist(f.limit) : ''))}
   ${f.falloff ? pair('衰减距离', dist(f.falloff)) : ''}
   ${tag ? pair(tag + ' · ' + dist(f.effect), timeLeft(u.working)) : ''}
   ${u.driveLeft ? pair(a.stats.stride ? '短跳预热' : '机动剩余', timeLeft(u.driveLeft), 'ct-good') : ''}
   ${live ? pair('距目标 ' + dist(u.linkGap || 0), u.linkGap > f.limit ? '接近中' : primary ? '当前效能 ' + (u.apply || 0) + '%' : '执行中', u.linkGap > f.limit ? 'ct-gold' : 'ct-good') : ''}
   ${live && primary ? meter(u.apply || 0, 'ct-ice') : ''}
   ${f.special && u.vessel ? pads(air(special + ' · ' + dist(f.special) + (u.relay > s.now() ? ' / ' + when(s, u.relay) : ''), 'relay', { slot: u.serial, target: u.target }, 'small', u.cueReason || '')) : ''}
   ${f.special && u.vessel && u.cueReason ? note(esc(u.cueReason)) : ''}
   </div>`
}
function flightInfo(u, a, s) {
  const space = u.stock
    ? pair(
        '副武器余弹',
        u.stock - (u.spent || 0) + ' / ' + u.stock + ' 轮',
        u.stock === u.spent ? 'ct-gold' : 'ct-ice',
      )
    : ''
  const rest = Math.max(1, Math.ceil((a.stats.refit * u.count) / 1000), (u.spent || 0) * (u.rearm || 0))
  return `<div class="ct-flight-members">
    ${pair(tubeLabel(u, a) || '中队编制', u.count + ' / ' + a.stats.count + ' 架')}
    ${memberBar(u, a)}
    ${space}
    ${u.rest > s.now() ? pair('整备剩余', when(s, u.rest), 'ct-gold') : u.vessel ? pair('回收后整备', rest + ' 秒') : ''}
    ${u.driveCycle ? pair('机动冷却周期', u.driveCycle + ' 秒') : ''}
  </div>`
}
function objective(s, v, b, u, a, units) {
  const [mission, order] = assignment(a)
  const all = v.give === 'group' && u.wing
  const recipients = all ? units.filter((x) => x.wing === u.wing) : [u]
  const ready = recipients.filter((x) => available(x, s)),
    lost = recipients.filter((x) => x.moor).length,
    flight = recipients.filter((x) => x.vessel).length
  const cmd = all ? { ref: u.wing } : { slot: u.serial }
  const inPort = b.docked ? '请先离港' : ''
  const inTransit = recipients.some((x) => x.returnStage === 'slip')
  const away = inPort || (!flight ? '请先放飞机体' : inTransit ? '中队正在跃迁返航' : '')
  const regroup = recipients.some((x) => x.rest > s.now())
  const seen = s.entities.filter((e) => e.id !== s.id && !['dust', 'effect'].includes(e.kind))
  seen.sort((a, b) => Number(s.pinned(b.id)) - Number(s.pinned(a.id)) || a.distance - b.distance)
  const list = seen.slice(0, 140)
  const e = s.target()
  if (e && !list.includes(e)) list.unshift(e)
  const lock = e && s.pinned(e.id),
    pending = e && s.acquiring(e.id)
  return `<div class="ct-card">
 ${title('飞行指令', u.wing ? chooser(all ? 'group' : 'solo', { solo: '单机', group: numbers[u.wing][1] + ' · ' + recipientsCount(u, units) }, 'give') : '单机调度')}
 ${pads(air('放飞' + (all ? ' × ' + ready.length : ''), 'launch', cmd, 'primary', inPort || (regroup ? '中队尚在整备' : !ready.length ? '没有待命机体' : ready.find((x) => x.ready)?.ready || '')), air('环绕', 'circle', cmd, '', away), air('待命', 'hold', cmd, '', away), a.branch === 'fighter' ? routeOfWing(u, a, cmd, away) : '', air('召回', 'recall', cmd, '', away), lost ? air('接回失联机体', 'link', cmd, '', inPort) : '')}
 ${
   b.docked
     ? note('离港后放飞，等待目标锁定完成再下令。')
     : `
 <div class="ct-aim">
  <select data-key="wingAim" data-ct="wingAim" aria-label="无人机目标"><option value="">选择视野中的实体</option>${list.map((x) => `<option value="${esc(x.id)}" ${e?.id === x.id ? 'selected' : ''}>${s.pinned(x.id) ? '◆ ' : ''}${esc(x.name)}　${dots(x.distance, 2)} km</option>`).join('')}</select>
  ${pads(tab('acquire', lock ? '已锁定' : pending ? '锁定中…' : '锁定目标', { id: e?.id }, '', !e ? '选择目标' : lock || pending ? '正在追踪目标' : ''), tab('dispatch', order, { mission, cmd, target: e?.id }, 'primary', away || (!lock ? '请先锁定目标' : '')))}</div>`
 }
 ${u.vessel ? pads(tab('pilot', '跟随镜头', { id: u.vessel, kind: 'focusTarget' }, 'small'), s.features?.squadVector && u.flightId && !all && !u.returnStage && !s.tactical ? tab('plotFlight', '中队定点 [Q]', { id: u.vessel }, 'small') : '') : ''}
 ${u.destination ? pair('中队航点', vectorCaption(u) + ' · ' + u.destination.map((v) => dots(v, 2)).join(' / ') + ' km', 'ct-ice') : ''}
 ${u.target ? pair('正在执行', esc(s.entities.find((e) => e.id === u.target)?.name || u.target)) : ''}
 ${u.vessel ? pair(a.stats.bay === 1 ? '距发射建筑外缘' : '距母舰外缘', dots(u.gap, 2) + ' km') + (u.tube ? pair('武器循环', timeLeft(u.cycle)) : pair('载货 / 循环', num(u.units || 0) + '　/　' + timeLeft(u.cycle))) : ''}
 ${u.returnStage ? pair('返航进度', recoveryText(u) + (u.returnTicks ? ' · 跃迁剩余 ' + timeLeft(u.returnTicks) : ''), u.returnStage === 'blocked' ? 'ct-gold' : 'ct-ice') : ''}
 ${u.blocked ? note(esc(u.blocked), 'caution') : ''}
 ${a.branch === 'fighter' ? flightInfo(u, a, s) : ''}
 ${flightRange(s, u, a)}
 ${u.moor ? note((a.branch === 'fighter' ? '请在有效期内回到失联航区接回中队。坐标 ' : '请返回失联时的航区，在有效期内进入控制距离。坐标 ') + u.moor.point.map((x) => dots(x, 1)).join(' / ') + ' km。', 'caution') : ''}
 </div>`
}
const recipientsCount = (u, units) => units.filter((x) => x.wing === u.wing).length

function pilotEffects(u, a) {
  const p = u.profile
  if (!p) return ''
  const hints = []
  const hp = (k) => '× ' + dots(k, 3)
  if (p.mend) hints.push(stat('单轮维修', num(p.mend) + ' HP', 'ct-good'))
  if (p.harvest) hints.push(stat('单次采集', num(p.harvest) + (a.role === 'ice' ? ' 块' : ' 单位'), 'ct-good'))
  if (p.silenced || p.volley)
    hints.push(stat('单轮火力', p.silenced ? '无法攻击' : num(p.volley) + ' HP', p.silenced ? 'ct-gold' : ''))
  if (p.force > 1) hints.push(stat('干扰强度', hp(p.force), 'ct-ice'))
  if (p.speed) hints.push(stat('最高航速', dots(p.speed, 1) + ' m/s'))
  if (p.shield === p.body && p.body !== 1) hints.push(stat('整体耐久', hp(p.body)))
  else if (p.shield !== 1) hints.push(stat('护盾耐久', hp(p.shield)))
  if (u.wear) hints.push(stat('微量损伤', dots(u.wear, 4) + ' HP', 'ct-gold'))
  if (!hints.length) return ''
  return `<div class="ct-stats ct-wing-stats">${hints.join('')}</div>
    <small>已计入当前技能与舰船效果。${p.mend ? '维修量取决于接收方的损伤与状态。' : p.volley ? '实际伤害还受射程、目标速度与抗性影响。' : ''}</small>`
}
function selected(s, v, b, q, u) {
  const a = item(s, u.model),
    node = u.serial
  const idle = available(u, s),
    rest = workBlocked(b) || (idle ? '' : '外勤与整备期间无法操作')
  const spare = loadOf(b.docked ? b.stock : b.cargo, u.model)
  const gap = Math.max(0, (a.stats.count || 1) - u.count),
    n = number(v, 'airFill', 1, 1, gap)
  const slot = +field(v, 'group' + node, u.wing || 0)
  return (
    objective(s, v, b, u, a, q.crew) +
    `<div class="ct-card">
  ${badge(s, a)}
  <div class="ct-stats">${stat('护盾', num(u.shield) + ' / ' + num(u.maxShield))}${stat('机体', num(u.body) + ' / ' + num(u.max))}${a.stats.count ? stat('中队', u.count + ' / ' + a.stats.count) : stat('带宽', a.stats.bw + ' Mbit/s')}${stat('状态', describe(u, s))}</div>
  ${pilotEffects(u, a)}
  ${preflight(s, b, a)}
  ${u.ready ? note(esc(u.ready), 'caution') : ''}
  ${pads(option(v, 'group' + node, numbers, u.wing || 0, '更改编队'), quote('更改编组', 'bayGroup', { node, slot }, a.id, '', slot === (u.wing || 0) ? '请选择其他编组' : ''), u.moor ? quote('放弃机体', 'bayCut', { node }, a.id) : quote('维修', 'bayRepair', { node }, a.id, '', !b.docked ? '请回站维修' : rest || (!u.damage && !u.wear && u.shield >= u.maxShield ? '完好' : '')) + quote(b.docked ? '移至仓库' : '移至货舱', 'bayOut', { node }, a.id, '', rest), learn(a.id))}
  ${gap ? pads(form('补入机体', qty(v, 'airFill', 1, gap)), quote('补充中队', 'bayFill', { node, count: n, mode: b.docked ? '' : 'cargo' }, a.id, '', rest || (spare < n ? '机体数量不足' : '')), note((b.docked ? '本站库存 ' : '货舱库存 ') + num(spare))) : ''}
 </div>`
  )
}
export function render(s, v, b) {
  const q = v.live || b.pages.wing
  const units = q?.crew || [],
    no = v.serial
  const u =
    v.newCraft || (!no && v.product && b.docked)
      ? null
      : units.find((x) => x.serial === no) ||
        units.find((x) => x.vessel && x.vessel === s.selected) ||
        units.find((x) => x.vessel) ||
        units[0]
  return `<div class="ct-top"><div><strong>无人机与舰载机</strong><small>无人机控制 ${q.allow.reach} km　·　回收 2.5 km</small></div>
 ${jump('stead', '驻港建筑')}${jump('market', '采购机体', { product: u?.model || 6606, fields: { category: 'drone' } })}
 ${b.docked ? tab('castoff', '离港', {}, 'primary') : tab('refresh', '同步名册')}</div>
 ${resources(s, q)}
 ${deckBoard(s, q, u)}
 ${!b.docked && s.features?.squadVector && units.some((x) => x.prepared) ? pads(air('放飞就绪中队 × ' + units.filter((x) => x.prepared).length, 'scramble', {}, 'primary')) : ''}
 ${b.service ? note(esc(b.service.title) + (b.service.blocked ? ' · ' + esc(b.service.blocked) : ' · 已接通现场整备，可与货舱调拨机体。')) : ''}
 <div class="ct-dual ct-wingdesk"><div>${roster(s, v, b, q, u)}
 ${q.allow.tubes || q.allow.posts[0] ? note('选中己方中队，按住 Q 点击空白处定距离，再上下调仰角并点击确认。舰载机不受无人机控制距离限制。距发射平台超过 300 km 时召回会尝试跃迁返航。') : ''}
 ${note('跃迁和换区前请先召回。超出收回半径的机体会失联两小时，丢失母舰会损失机舱中的机体。')}</div>
 <div>${u ? selected(s, v, b, q, u) : inbound(s, v, b, q)}</div></div>`
}
export function signed(c, m) {
  if (m.done === 'bayIn') {
    const units = m.pages.wing?.crew
    c.v.serial = units?.at(-1)?.serial
    c.v.roster = 'all'
    c.v.newCraft = false
  }
}
export function change(k, el, c, kind) {
  if (k === 'wingAim') {
    if (el.value) c.select(el.value)
    c.refresh()
    return true
  }
}
export function action(cmd, x, c) {
  const { s, v } = c
  if (cmd === 'plotFlight' && x.id && s.entities.some((e) => e.id === x.id && e.principal === s.id)) {
    c.choose(x.id)
    return s.flights?.point(x.id)
  }
  if (cmd === 'acquire' && s.selected === x.id) c.act('lock')
  if (cmd === 'dispatch' && s.selected === x.target && s.pinned(x.target)) {
    if (['mine', 'salvage'].includes(x.mission)) return useWing(c, 'work', { ...x.cmd, target: x.target })
    v.pendingAir = { ...x, at: performance.now() }
    useWing(c, 'query', { target: x.target, note: x.mission })
  }
}
export function receive(c, m) {
  const { s, v } = c
  if (m.type === 'workshop') {
    if (m.request.sequence === v.ctKey) v.live = null
    return
  }
  if (
    m.type !== 'wingStatus' ||
    m.ship !== s.self.class ||
    m.system !== s.scene.sector.id ||
    m.way !== (s.scene.sector.orbit || 0)
  )
    return
  v.live = m
  if (m.problem) v.problem = m.problem
  else if (m.done && m.done !== 'query') {
    v.problem = ''
    v.receipt = { time: performance.now(), text: (actions[m.done] || '调度') + '指令已接受' }
  }
  const x = v.pendingAir
  if (!x || m.done !== 'query' || x.target !== m.target || x.mission !== m.mission) return
  v.pendingAir = null
  if (performance.now() - x.at > 5000 || s.selected !== x.target || !s.pinned(x.target)) return
  if (m.risk === 'blocked') {
    v.problem = '该对象处于保护状态'
    return
  }
  const why = {
    suspect: '此指令将触发嫌疑标记，其他飞行员可以合法攻击你。',
    criminal: '此指令将触发犯罪标记，高安执法舰会追击你。',
  }[m.risk]
  if (m.risk && !why) {
    v.problem = '交战风险已改变'
    return
  }
  useWing(c, 'work', { ...x.cmd, target: x.target, work: { aim: m.risk || '' } }, why || '')
}
