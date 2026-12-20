// Numbers on a live deck come from its private, server-issued specification.
// Never write effective stats into the shared market catalogue.
import { item, esc, num, dots, stars } from './chartkit.js'
import {
  projectedMissile,
  activePanels,
  lockLimit,
  plantInstalled,
  panelPreview,
} from './stationpower.js'

export const isProcessor = (a) => a?.group === 'rig' && a.id >= 5454 && a.id <= 5487
export const adjustmentNames = {
  missileSpeedPct: '导弹飞行速度',
  blastSpeedPct: '导弹爆炸速度',
  bombSpeedPct: '炸弹飞行速度',
  bombRadiusPct: '炸弹爆炸半径',
  drainReachPct: '中和最佳射程',
  drainFallPct: '中和失准距离',
  drainCostPct: '中和耗电',
  signalReachPct: '电子战最佳射程',
  signalFallPct: '电子战失准距离',
  signalCostPct: '电子战耗电',
  flakReachPct: '点防御射程',
  flakCostPct: '点防御耗电',
  lockReachPct: '锁定距离',
  resolutionPct: '扫描分辨率',
  lockExtra: '锁定通道',
  jumpExtra: '额外命中',
  retainExtra: '跳弧保留率',
}
const examples = [
  [],
  [5393, 5398],
  [5393, 5398],
  [5376, 5377],
  [5376, 5377],
  [5350, 5351, 5352, 5360],
  [5350, 5351, 5352, 5360],
  [],
  [],
  [5393, 5398],
  [5376, 5377],
  [5350, 5351, 5352, 5360],
  [5395, 5396],
  [5385, 5386],
  [],
  [5393, 5398, 5395],
  [5350, 5351, 5352, 5360, 5376, 5377],
  [5399, 5385, 5386],
]
const channels = [
  '',
  '反舰与反旗舰导弹',
  '反舰与反旗舰导弹',
  '电容中和器',
  '电容中和器',
  '定向干扰、标记、抑制和武器扰断',
  '定向干扰、标记、抑制和武器扰断',
  '建筑传感器',
  '建筑传感器',
  '反舰与反旗舰导弹',
  '电容中和器',
  '定向干扰、标记、抑制和武器扰断',
  '制导炸弹',
  '点防御炮',
  '建筑传感器',
  '反舰导弹、反旗舰导弹及制导炸弹',
  '定向电子战和电容中和器',
  '天弧、建筑传感器和点防御炮',
]

const attr = (s, k, g) => {
  const value = s[k] * (k === 'jumpExtra' || k === 'lockExtra' ? 1 : k === 'retainExtra' ? 100 * g : g)
  return (
    (value > 0 ? '+' : '') +
    dots(value, 2) +
    (k === 'retainExtra' ? ' 个百分点' : k.endsWith('Pct') ? '%' : '')
  )
}
const fields = (s) => Object.keys(adjustmentNames).filter((k) => s[k])
export function rigTip(a) {
  const d = a.stats.domain
  const effect = fields(a.stats)
    .map((k) => adjustmentNames[k] + ' ' + attr(a.stats, k, 1))
    .join('，')
  const clause =
    d === 7 ? '锁定通道不受安等影响。' : '低安、零安和虫洞的百分比加成乘以 ' + a.stats.rim + '。'
  const scope = [5, 6, 11, 16].includes(d)
    ? '不作用于网、跃迁扰断器及涟波投射器。'
    : [12, 15].includes(d)
      ? '爆炸半径用于计算承伤，波及范围不变。'
      : d === 10
        ? '两个等级的射程加成均为 30%。'
        : ''
  return {
    kit: examples[d],
    headline: '驻防改装 · 校准 ' + a.stats.cal,
    hint: channels[d] + '。' + effect + '。' + clause + scope + '同系列最多安装一件，拆除即损毁。',
  }
}
export function rigTags(a) {
  if (!isProcessor(a)) return ''
  const d = a.stats.domain
  return [
    '火控改装 驻防改装 驻港火控 防护协调改装',
    'D' + String(d).padStart(2, '0'),
    channels[d],
    fields(a.stats)
      .map((k) => adjustmentNames[k])
      .join(' '),
    ['', '', 'M medium', 'L large', 'XL'][a.stats.size],
    [
      '',
      'missile precision',
      'missile projection',
      'neut projection',
      'neut economy',
      'EW projection',
      'EW economy',
      'multiplex',
      'enhanced targeting',
      'missile flight',
      'neut feedback',
      'EW command',
      'bomb aimer',
      'point defense',
      'acquisition',
      'missile fire control',
      'EW emissions neutralizer',
      'arc doomsday 天弧',
    ][d],
  ].join(' ')
}

const factor = (spec, k) => 1 + (spec?.optics?.boost?.[k] || 0) * 0.01
export function roundFigures(a, spec) {
  if (!a || (!spec?.optics && !spec?.trim)) return a?.stats
  const s = a.stats
  if (s.family === 1548)
    return {
      ...s,
      velocity: s.velocity * factor(spec, 'bombSpeedPct'),
      explosionRadius: s.explosionRadius * factor(spec, 'bombRadiusPct'),
    }
  if (s.family === 1547 || s.family === 1546) return projectedMissile(s, spec)
  return s
}
export function projectionFigures(a, spec) {
  const s = a.stats
  if (!spec?.optics) return s
  const family =
    a.role === 'drain'
      ? 'drain'
      : (a.id >= 5350 && a.id <= 5355) || (a.id >= 5360 && a.id <= 5362)
        ? 'signal'
        : ''
  return family
    ? {
        ...s,
        reach: s.reach * factor(spec, family + 'ReachPct'),
        lossM: s.lossM * factor(spec, family + 'FallPct'),
      }
    : s
}

function plate(a, g) {
  const s = a.stats
  return `<section class="optic-board" data-optic="${a.id}"><header>
 <img width="54" height="54" alt="" src="/art/mill/${a.art}.webp">
 <div><strong>${esc(a.name.slice(a.name.indexOf(' ') + 1))}</strong><small>${esc(a.maker)}　·　校准 ${num(s.cal)}${g > 1 ? '　·　× ' + dots(g) : ''}</small></div></header>
 <dl>${fields(s)
   .map((k) => `<div><dt>${adjustmentNames[k]}</dt><dd>${attr(s, k, g)}</dd></div>`)
   .join('')}</dl></section>`
}
const activePlates = (s, spec) =>
  spec?.optics?.items
    .map((id, i) => {
      const a = item(s, id)
      return a ? plate(a, spec.optics.factors[i]) : ''
    })
    .join('') || ''
const totals = (v) =>
  `<div class="optic-totals"><span>锁定距离<b>${dots(v.distance / 1000)} km</b></span><span>分辨率<b>${num(v.resolution)} mm</b></span><span>通道<b>${num(v.locks)}</b></span></div>`
export function processorDeck(s, v) {
  const n = (v.spec.optics?.items?.length || 0) + (v.spec.trim?.panels?.length || 0)
  if (!n) return ''
  return `<aside class="optic-console"><header><b>驻防改装 · ${n}</b>
 <button type="button" data-bp="optics">返回机架</button></header>
 ${totals(v.spec)}${activePanels(s, v.spec)}${activePlates(s, v.spec)}
 ${v.spec.optics ? '<p>改装件已计入当地安等。相同属性逐项衰减，汇总以顶部读数为准。</p>' : ''}</aside>`
}
export function fittedBoard(s, y) {
  const v = y.stats?.fire
  if (!v) return ''
  return `<section class="ct-card optic-mounted"><h3>驻防火控 <small>${v.optics?.items.length || 0} 件改装</small></h3>
 ${totals(v)}${lockLimit(v)}${plantInstalled(y)}${activePlates(s, v)}</section>`
}
export function processorIssue(s, y, a) {
  if (!isProcessor(a)) return ''
  const u = y.stats
  const duplicate = y.settings.parts?.find((part) => {
    const current = item(s, part.item)
    return isProcessor(current) && current.stats.domain === a.stats.domain
  })
  if (duplicate) return '已装同系列改装 · ' + item(s, duplicate.item).name
  if (u.used[5] >= u.slots[5]) return '改装槽位已满'
  const lack = u.calibration + a.stats.cal - u.budget
  return lack > 0 ? '还缺 ' + num(lack) + ' 校准点' : ''
}
export function fittingPreview(y, a) {
  const modulePanel = panelPreview(a)
  if (modulePanel) return modulePanel
  if (!isProcessor(a)) return ''
  const u = y.stats,
    security = stars[y.system]?.security ?? -1
  const zone = y.system >= 4096 ? '虫洞' : security >= 0.5 ? '高安' : security > 0 ? '低安' : '零安'
  const g = a.stats[security >= 0.5 ? 'law' : security > 0 ? 'rim' : 'dark'] || 1
  const after = u.calibration + a.stats.cal
  const changes = fields(a.stats).map(
    (k) =>
      `<div><dt>${adjustmentNames[k]}</dt><dd>${g > 1 && k !== 'lockExtra' && k !== 'jumpExtra' ? `<s>${attr(a.stats, k, 1)}</s> ` : ''}${attr(a.stats, k, g)}</dd></div>`,
  )
  return `<section class="optic-preview"><header><b>${zone} · 装配预览</b><span class="${after > u.budget ? 'ct-gold' : ''}">校准 ${num(u.calibration)} → ${num(after)} / ${num(u.budget)}</span></header>
 <dl>${changes.join('')}</dl><small>适用 · ${esc(channels[a.stats.domain])}</small></section>`
}
