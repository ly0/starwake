import {shipSensor} from './receiverbands.js'
import { previewDrive } from './fitmotion.js'
import { fitReadiness, accessGoals } from './fitcourses.js'
import { icon, escapeHTML as esc } from './icons.js'
import { labelOf, idOf } from './fitdata.js'
import { timer, seconds } from './ui.js'
import { fmt, attributeNames } from './fitphysics.js'
import { choice, iconBtn } from './fitmedia.js'

const tint = (delta, benefit) => (Math.sign(delta) === benefit ? 'gain' : 'loss')
function data(key, n, last, unit = '', scale = 1, d = 2) {
  const different = last != null && fmt(n, d) !== fmt(last, d)
  const diff = different ? n - last : 0
  return `<div class="ft-fact" title="${esc(key)}${different ? ' · 当前舰船 ' + fmt(last, d) + ' ' + unit : ''}"><span>${key}</span>
 ${different ? `<em class="${tint(diff, scale)}">${diff > 0 ? '+' : ''}${fmt(diff, d)}</em>` : ''}
 <strong>${fmt(n, d)}<small> ${unit}</small></strong></div>`
}
function meter(key, n, den, ink) {
  return `<div class="ft-meter"><span>${key}</span><div><i style="background:${ink};width:${Math.min(100, (n / den) * 100)}%"></i></div><b>${fmt(n, 1)}%</b></div>`
}
function cycleClock(n) {
  const stable = n.depleted == null,
    limit = stable ? n.stable : Math.min(99, (n.depleted / 360) * 100)
  const msg = stable
    ? '6 分钟模拟内最低电量 ' + n.stable + '%'
    : '预计第 ' + fmt(n.depleted) + ' 秒有装备因电容不足无法启动'
  const time = n.depleted
  const label = stable
    ? '稳定 ' + n.stable + '%'
    : time < 60
      ? fmt(time) + ' s'
      : Math.floor(time / 60) + 'm ' + Math.floor(time % 60) + 's'
  return `<div class="ft-cap ${stable ? '' : 'short'}" title="${msg} · ${fmt(n.capacity||100)} GJ · 不计外部干扰及弹药补充">
 <svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><circle cx="32" cy="32" r="26" stroke="#314353" stroke-width="9" stroke-dasharray="4 2.28" />
 <circle cx="32" cy="32" r="26" stroke="currentColor" transform="rotate(-90 32 32)" stroke-width="9" pathLength="100" stroke-dasharray="${limit} 100" opacity=".83"/>
 <circle cx="32" cy="32" r="26" stroke="#071522" stroke-width="10" stroke-dasharray=".9 5.38"/>
 <path d="M34 16 21 35h9l-1 13 14-20h-9z" stroke="#f7ca87" fill="#ffd67e44" stroke-linejoin="round"/></svg>
 <span><b>${fmt(n.capacity||100)} GJ</b><em>回充 ${fmt(n.duration, 1)} s</em></span>
 <span><b class="${stable ? 'gain' : 'loss'}">${label}</b><em>${stable ? '模拟 6 分钟' : '首次断供'}</em></span></div>`
}
export function figures(s, v, w) {
  const { plan, fig: n, baseline: b, original: own } = w
  const { cap: c, drive: d, receiver: m } = n
  const sensor=shipSensor(s,plan.hull)
  function block(id, glyph, name, right, body, tip = '') {
    const hidden = !!v.fold[id]
    return `<section class="ft-stat" data-key="${id}"><button type="button" data-do="ftFold" data-name="${id}" title="${esc(tip || name)}" aria-expanded="${!hidden}">
  ${icon(glyph, 16)}<b>${name}</b><em>${right}</em>${icon(hidden ? 'right' : 'down', 13)}</button>
  <div class="ft-data" ${hidden ? 'hidden' : ''}>${body}</div></section>`
  }
  const need = own.issues.length > 0
  const career = s.brief.career
  const { job, blocked } = need && s.features?.studyPlans ? fitReadiness(s, plan) : {}
  const prior =
    need && !s.features?.studyPlans && accessGoals(s, plan).find((g) => career.ranks[g.skill] < g.rank)
  const modeName = v.allSkills === 'queue' ? '队列完成后' : v.allSkills ? '全部 V' : '我的技能'
  const previewHelp =
    '模拟切换　我的技能 → ' + (career.study?.length ? '队列完成后 → ' : '') + '全部 V。装配仍按实际技能核验。'
  const pending = job
    ? `<div class="ft-schedule">${icon('study', 14)} <span>${career.books?.paused ? '训练暂停 · 剩余 ' + seconds(job.end - career.books.paused) : '所需技能已排队　' + timer(job.end, '同步中')}</span></div>${choice('ftStudy', '查看队列', `data-index="${job.skill}"`)}`
    : blocked
      ? `<div class="ft-blocker">全部 V 仍无法装配 · ${esc(blocked)}。请先调整装备。</div>`
      : need && s.features?.studyPlans
        ? choice('ftMissing', '规划所需技能', 'title="同时核算装备要求、CPU 和能量栅格"')
        : prior
          ? choice('ftStudy', '查看所需技能', `data-index="${prior.skill}"`)
          : ''
  const errors = Array.from(new Set(own.issues.map((x) => x.text)))
    .map((text) => `<div class="ft-err">${icon('info', 13)}<span>${esc(text)}</span></div>`)
    .join('')
  const dps = n.spreads
    .map(
      (lot) =>
        `<div class="ft-fact ft-load"><span title="${esc(lot.name)}">${esc(lot.name)}${lot.device ? '' : ' ×'+lot.count}</span><em>${fmt(lot.range)} km</em><strong>${fmt(lot.dps)} <small>DPS</small></strong></div>`,
    )
    .join('')
  const cycleHelp = n.cycles
    .map(
      (x) =>
        `<div class="ft-fact ft-load"><span>${esc(x.name || s.catalog.hardware[idOf(plan.slots[x.i])].name)}</span><strong>${fmt(x.draw*(c.capacity||100)/100)} GJ <small>/ ${fmt(x.time)} s</small></strong></div>`,
    )
    .join('')
  const penalties = n.penalties.flatMap((rows, i) =>
    rows.map(
      (p) =>
        `<div class="ft-fact"><span>${labelOf(i)} · ${attributeNames[p.key] || p.key}</span><strong>× ${fmt(p.effective, 3)}</strong></div>`,
    ),
  )
  const used = plan.slots[27] ? 15 : 0
  return `<aside class="ft-figures" data-key="figures">
 <div class="ft-stat-title"><strong>舰船属性</strong><span class="grow"></span>
 ${choice('ftRanks', modeName, `title="${previewHelp}"`, !!v.allSkills)}
 ${iconBtn('ftFoldAll', v.fold.cap ? '展开属性' : '收起属性', v.fold.cap ? 'down' : 'up')}</div>
 <div class="ft-resolve" data-key="ft-resolve">
 <div class="ft-needs" ${need ? '' : 'hidden'}>${errors}${pending}</div>
 ${block(
   'cap',
   'energy',
   '电容器',
   `<span class="${c.margin < 0 ? 'loss' : 'gain'}">${c.margin >= 0 ? '+' : ''}${fmt(c.margin)} GJ/s</span>`,
   cycleClock(c) +
     data('峰值回充', c.peak, b.cap.peak, 'GJ/s') +
     data('平均消耗', c.drain, b.cap.drain, 'GJ/s', -1) +
     (cycleHelp
       ? `<button type="button" data-do="ftDraw" class="ft-expand">${icon(v.draw ? 'down' : 'right', 12)} 计入的主动装备 · ${n.cycles.length}</button><div ${v.draw ? '' : 'hidden'}>${cycleHelp}</div>`
       : ''),
   '满电开始，模拟当前激活组合的连续循环，首个未能支付的循环计为断供。',
 )}
 ${block(
   'power',
   'attack',
   '火力',
   fmt(n.dps) + ' DPS',
   data('齐射伤害', n.volley, b.volley, 'HP') + data('默认组射程', n.range, b.range, 'km') + dps,
   '含已装填的主炮和发射器，按实际技能计算。未扣目标抗性、移动与换弹，递增武器按首轮计。',
 )}
 ${block(
   'defense',
   'shield',
   '防御',
   fmt(n.ehp) + ' EHP',
   data('护盾容量', n.shield, b.shield, 'HP') +
     meter('护盾抗性', n.shieldResistance, 100, '#69cbef') +
     data('装甲容量', n.armor, b.armor, 'HP') +
     meter('装甲抗性', n.hullResistance, 100, '#d8dde5') +
     data('结构容量', n.frame, b.frame, 'HP') +
     meter('结构抗性', n.frameResistance, 100, '#ff9469') +
     (n.repRate || b.repRate ? data('装甲维修', n.repRate, b.repRate, 'HP/s') : '') +
     (n.shieldRate || b.shieldRate ? data('护盾增量', n.shieldRate, b.shieldRate, 'HP/s') : ''),
   'EHP 按护盾、装甲和结构各自的抗性折算。装甲维修器只修复装甲。',
 )}
 ${block(
   'motion',
   'boost',
   '导航',
   fmt(n.activeBoost ? n.peak : n.cruise) + ' m/s',
   data('巡航速度', n.cruise, b.cruise, 'm/s') +
     (n.ab || n.mwd ? data('推进器开启', n.peak, b.peak, 'm/s') : '') +
     data('惯性系数', d.inertia, b.drive.inertia, '', -1, 3) +
     data('舰船质量', d.mass / 1000, b.drive.mass / 1000, 't', -1, 1) +
     (n.ab || n.mwd ? data('推进中质量', d.hotMass / 1000, b.drive.hotMass / 1000, 't', -1, 1) : '') +
     data('对齐时间', n.align, b.align, 's', -1) +
     (s.brief.stats?.drive ? previewDrive(s.brief.stats.drive, d, !!n.activeBoost, true) : ''),
   '对齐时间按静止至 75% 巡航速度计算。装甲板增加舰船质量，推进器仅在运行中增加质量。包装货物占货舱体积。',
 )}
 ${block(
   'target',
   'target',
   '锁定与感应',
   fmt(m.range) + ' km',
   data('锁定距离', m.range, b.receiver.range, 'km') +
     data('扫描分辨率', m.resolution, b.receiver.resolution, 'mm') +
     data('信号半径', m.signature, b.receiver.signature, 'm', -1) +
     (sensor?.base ? data(sensor.name+'感应强度 · 船体', sensor.base, null) : '') +
     data('锁定目标数', 4, 4) +
     data('分析倍率', n.scan, b.scan, '×') +
     (n.stability||n.stabilizer ? data('基础核心稳定', n.stability, null, '点') : '') +
     (n.stabilizer ? data('稳芯生效时',n.stability+2,null,'点')+data('稳芯有效期',n.stabilizer.steps/5,null,'s')+data('稳芯冷却',n.stabilizer.cool/5,null,'s',-1)+data('单次耗电',n.stabilizer.draw,null,'GJ',-1) : '') +
     (n.screen ? data('反拦截有效期', n.screen.steps/5, null, 's')+data('冷却', n.screen.cool/5, null, 's',-1)+data('单次耗电', n.screen.draw, null, 'GJ',-1) : ''),
 )}
 ${block(
   'work',
   'mine',
   '工业与支援',
   n.extraction ? fmt(n.extraction) + ' m³/s' : '',
   data('采矿产量', n.extraction, b.extraction, 'm³/s') +
     data('货舱容量', n.hold, b.hold, 'm³') +
     data('无人机带宽', used, null, '/ ' + n.band + ' Mbit/s') +
     data('打捞加成', n.salvage, b.salvage) +
     data('远程回充', plan.slots.some((x) => [13, 44].includes(x)) ? n.link : 0, null, 'HP'),
 )}
 ${penalties.length ? block('penalty', 'tune', '叠加惩罚', penalties.length + ' 项', penalties.join(''), '从绝对值最大的效果开始，按属性分开递减') : ''}
 <div class="ft-help">${v.sim ? '彩色差值与当前舰船比较。点击装备可依次模拟停用、启用、激活及超载。' : '火力与电容按连续工作估计，展开「计入的主动装备」查看计算明细。'}</div>
 </div>
 </aside>`
}
