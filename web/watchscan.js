import {
  act,
  dots,
  esc,
  grade,
  icon,
  jump,
  learn,
  modify,
  names,
  note,
  pads,
  pair,
  stars,
  tab,
  title,
  when,
} from './chartkit.js'
import { seaName } from './reach.js'

const hour = (h) => String(h).padStart(2, '0') + ':00'
const utc = (t) => new Date(t * 1000).toISOString().slice(0, 19).replace('T', ' ') + ' UTC'
const keyOf = (record, records) =>
  record.ref + '-' + record.at + '-' + (records.length - records.indexOf(record))
const meters = (km) => (km < 1 ? dots(km * 1000, 0) + ' m' : dots(km, 2) + ' km')
function dial(current, change) {
  const blocks = Array.from(
    { length: 24 },
    (_, i) =>
      `<i class="${i === current ? 'set' : i === change?.hour ? 'next' : ''}">${i % 6 === 0 ? '<small>' + hour(i).slice(0, 2) + '</small>' : ''}</i>`,
  ).join('')
  return `<div class="wi-hours">
 <div><small>防守时段　UTC</small><strong>${hour(current)}</strong></div>
 ${change ? `<span aria-hidden="true">⟶</span><div class="wi-next"><small>已排期　UTC</small><strong>${hour(change.hour)}</strong></div>` : ''}
 <div class="wi-day" aria-hidden="true">${blocks}</div></div>`
}
export function clockPanel(s, x, proposed, cancel) {
  const change = x.hourChange
  const same = proposed === (change?.hour ?? x.timer)
  const delay = change ? when(s, change.due, '待完全修复') : '无改时申请'
  return `<section class="ct-card wi-clock">
 ${title('防守排期', change ? delay : '首次部署时指定')}
 ${dial(x.timer, change)}
 ${change ? pair('预计生效', utc(change.due), 'ct-gold') : ''}
 ${note(
   same
     ? '改时需等 30 天。届时如有战损，完全修复后生效。已确定的战斗与试剂仓开放时间保持不变。'
     : proposed === x.timer
       ? '保存将撤销原排期，沿用当前防守时段。'
       : '保存后将申请改为 ' +
         hour(proposed) +
         ' UTC' +
         (change ? '，替换上次申请，重新等待 30 天。' : '，等待 30 天。'),
   same ? '' : 'caution',
 )}
 ${change ? pads(cancel) : ''}</section>`
}

function gridReport(s, row, prior) {
  const parts = row.upgrades || [],
    last = prior?.upgrades || []
  // One installation can appear several times in the same hub.
  // Compare each copy with the same occurrence in the previous report.
  const numbered = (parts) => {
    const seen = new Map()
    return parts.map(({ item, on }, i) => {
      const n = 1 + (seen.get(item) || 0)
      seen.set(item, n)
      return { key: item + '-' + n, item, on, rank: i + 1 }
    })
  }
  const before = numbered(last),
    now = numbered(parts)
  const shift = (part) => {
    if (!prior) return ''
    const old = before.find((p) => p.key === part.key)
    if (!old) return '新增'
    return [
      old.rank !== part.rank ? '原 #' + old.rank : '',
      old.on !== part.on ? (old.on ? '转离线' : '转在线') : '',
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const missing = before.filter((o) => !now.some((p) => o.key === p.key))
  return `<div class="wi-roll">
  ${title('供能顺序', parts.filter((x) => x.on).length + ' / ' + parts.length + ' 在线')}
  ${now.map((o) => `<div class="wi-item"><em>#${o.rank}</em><b>${names(s, o.item)}</b><small>${shift(o)}</small><span class="${o.on ? 'ct-good' : 'wi-mute'}">${o.on ? '在线' : '离线'}</span></div>`).join('') || note('观测时中枢没有安装升级。')}
  ${missing.map((o) => pair('已移除', names(s, o.item), 'ct-gold')).join('')}
 </div>`
}

function report(s, v, q, records) {
  if (!records.length)
    return `<section class="ct-card wi-report wi-intro">
 ${title('侦察档案', '0 / 8')}
 <div class="wi-mesh" aria-hidden="true">${icon('scan', 38)}</div>
 <h3>等待第一次观测</h3>
 <p>锁定同一现场的建筑，进入中槽分析仪范围。沿相连节点探索，击破核心即可保存报告。</p>
 ${pair('辖区中枢', '升级 · 供能顺序 · 在线状态')}
 ${pair('城塞、工业设施与航路设施', '防守时段 · 改时排期')}
 ${note('侦察结果只有本人可见。每份报告记录完成时的情况，之后的变化需要再次观测。')}</section>`
  const row = records.find((o) => keyOf(o, records) === v.intelRecord) || records[0]
  const prior = records
    .slice(1 + records.indexOf(row))
    .find((o) => o.ref === row.ref && o.item === row.item)
  const star = row.realm < 4096 ? stars[row.realm]?.name : seaName(row.realm)
  const pending = row.change
  const canWarp = !s.self.docked && row.realm === q.realm && row.way !== q.site
  const namestring = esc(row.name)
  const details =
    row.item === 5129
      ? gridReport(s, row, prior)
      : dial(row.hour, pending) +
        (pending ? pair('预计生效', utc(pending.due), 'ct-gold') : pair('观测时排期', '无')) +
        (prior
          ? pair(
              '上次观测',
              hour(prior.hour) + (prior.change ? ' → ' + hour(prior.change.hour) : '') + ' UTC',
            )
          : '')
  return `<section class="ct-card wi-report">
 ${title('侦察档案', records.length + ' / 8　·　仅本人')}
 <article class="wi-observed">
 <small>${esc(star || '深空')}　/　${names(s, row.item)}</small>
 <h3>${namestring}</h3><time>${utc(row.at)}</time>
 </article>
 ${details}
 ${note('记录来自' + names(s, row.tool) + (prior ? '，对比 ' + utc(prior.at) + ' 的报告。' : '。') + '建筑改动不会更新此记录。')}
 ${canWarp ? pads(act('跃迁至记录地点', 'yard', { ref: row.ref, rangeKm: 0 }, 'small')) : ''}
 <div class="wi-archive">${records.map((o, i) => modify(`<span>${i === 0 ? '最新' : String(i + 1).padStart(2, '0')}</span><b>${esc(o.name)}</b><time>${utc(o.at).slice(5, 19)}</time>`, { intelRecord: keyOf(o, records) }, 'wi-row' + (o === row ? ' selected' : ''))).join('')}</div>
 </section>`
}

function apparatus(s, q, x, t) {
  const out = x && x.range * 1000 > t.reach
  const why =
    t.reason ||
    (!x
      ? '请选择现场建筑'
      : x.reason ||
        (!x.locked
          ? '请先锁定建筑'
          : out
            ? '超出作用范围'
            : q.room?.decode
              ? '请先结束容器解析'
              : s.self.energy < t.draw
                ? '电容不足'
                : ''))
  return `<section class="wi-module">
 <div>${icon('scan', 19)}<b>${names(s, t.item)}</b><span>中槽 ${t.slot - 7}</span></div>
 <div class="wi-spec"><span class="${out ? 'ct-gold' : ''}">${meters(t.reach / 1000)}</span><span>${t.draw} GJ</span><span>强度 ${t.strength}</span><span>完整性 ${t.health}</span><span>${t.tools} 工具槽</span></div>
 <div>${act('启动分析仪', 'surveyPost', { target: x?.id, ref: x?.ref, slot: t.slot, value: t.item, runId: q.recon.revision }, 'small primary', why)}<small>${esc(why || '就绪')}</small></div>
 </section>`
}

export function watchDesk(s, v, q, puzzle) {
  const { sites = [], tools = [], active, board, records = [] } = q.recon || {}
  const wanted = active?.ref || v.intelID
  const x =
    sites.find((u) => u.ref === wanted) ||
    (!wanted ? sites.find((u) => u.id === s.selected) || sites[0] : null)
  const contact = s.self.sensors?.tracks?.find((t) => t.id === x?.id)
  const status = contact?.left
    ? '锁定中 ' + (contact.left / 5).toFixed(1) + ' s'
    : contact?.waiting
      ? '锁定排队中'
      : contact || x?.locked
        ? '已锁定'
        : ''
  const hud = (kind, label, why = '') => tab('siteAction', label, { id: x.id, kind }, 'small', why)
  const consoleTop = `<section class="ct-card wi-target">
 ${title('现场目标', sites.length + ' 座')}
 ${sites.length > 1 || (!x && sites.length) ? pads(...sites.map((o) => modify(esc(o.name), { intelID: o.ref }, 'small' + (o === x ? ' selected' : ''), active ? '解析中' : ''))) : ''}
 ${
   x
     ? `<div class="wi-contact">
 ${icon('habitat', 30)}
 <div><strong>${esc(x.name)}</strong><small>${names(s, x.item)}</small></div>
 <div><b>${meters(x.range)}</b><small>难度 ${grade[x.level]}</small></div></div>
 ${pads(hud('lock', status || '锁定建筑', status), hud('approach', '接近'), hud('stop', '停船'), tab('pilot', '查看', { id: x.id, kind: 'focusTarget' }, 'small'))}
 ${x.reason ? note(esc(x.reason), 'caution') : ''}`
     : note(
         s.self.docked
           ? '离港后跃迁至建筑现场。可用的分析仪和历史报告可在港内查阅。'
           : wanted
             ? '指定建筑已不在现场。请核对星系、航区和设施状态。'
             : '现场没有可侦察的建筑。请在远港设施中选择目的地。',
       ) + pads(jump('stead', '远港设施', { focusPost: wanted || 0 }, 'small'))
 }
 </section>`
  if (active && board) {
    const tool = tools.find((t) => t.slot === active.slot)
    const safe = tool && x ? Math.max(0, Math.round(tool.reach - x.range * 1000)) : 0
    return `<div class="wi-desk wi-working">
  <div>${puzzle(s, v, { id: active.ref, object: active.target, watch: active, decode: board })}</div>
  <div>${consoleTop}
  <section class="ct-card wi-link">
  ${title('信号接通', '中槽 ' + (active.slot - 7))}
  ${pair('分析仪', names(s, active.tool))}
  ${pair('射程余量', dots(safe, 0) + ' m', safe < 500 ? 'ct-gold' : 'ct-good')}
  ${note('维持锁定并留在作用范围内。离场或丢锁会使本次解析中断。')}
  ${note(x?.item === 5129 ? '抵达核心后记录各升级的供能顺序和开关状态。' : '抵达核心后记录防守时段和待生效的更改。')}
  </section></div></div>`
  }
  const fit = modify('勘探装配', { signalPane: 'gear', product: 7069 }, 'small')
  return `<div class="wi-desk">
 <div>${consoleTop}<section class="ct-card wi-instruments">
 ${title('中槽分析仪', tools.length ? '已装配 ' + tools.length + ' 台' : '未装配')}
 ${tools.map((t) => apparatus(s, q, x, t)).join('') || note('装配数据、遗迹或混合分析仪即可侦察。请在港内核对中槽、技能和供能。')}
 ${pads(fit, learn(7069, '数据分析仪', 'small'), learn(7068, '遗迹分析仪', 'small'))}
 </section></div>
 ${report(s, v, q, records)}
 </div>`
}
