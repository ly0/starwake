import { dots, pair, option, field, pads, note, esc } from './chartkit.js'

const scales = ['所有尺寸', '微型', '小型', '中型', '大型']
const classes = ['所有品质', '标准 I', '紧凑型', '精制 II', '特制型', '舰队型', '改良型']
const bands = ['所有频段', '电磁', '热能', '动能', '爆炸', '全谱']
const colours = [0xb0e9ec, 0x69bfff, 0xff9374, 0xbeaaff, 0xffc45d, 0x80f0d1]
const origins = [
  '港务采购',
  '失守的灯塔',
  '拾荒者的走廊',
  '白夜禁航区',
  '夜航者的密令',
  '沉没的回廊或余烬船坞',
]
const data = (a) => a?.flight?.flags || {}
export const waves = (a) =>
  ['emDamage', 'thermalDamage', 'kineticDamage', 'explosiveDamage'].map((k) => data(a)[k] || 0)
const total = (a) => waves(a).reduce((t, n) => t + n, 0)
const band = (a) => (waves(a).filter((x) => x > 0).length > 1 ? 5 : waves(a).findIndex((x) => x > 0) + 1)
export const ring = (a) => a?.role === 'ringPulse'
export const pulseColour = (a, k = band(a)) => colours[k]
const tint = (a, k) => '#' + pulseColour(a, k).toString(16).padStart(6, '0')
const km = (x) => dots(x / 1000, 3) + ' km'
const sec = (x) => dots(x / 1000, 3) + ' s'
export const ringHotkey = (a) => bands[band(a)] + ' · ' + km(a.stats.radiusM) + ' · ' + dots(total(a),3) + ' HP'
export const ringDescription = (a) =>
  '无须锁定。自船体外缘向外波及 ' +
  km(a.stats.radiusM) +
  '，包括友舰、无人机、飞弹和拦截探针。不会击中发射舰。'
export const ringInfo = (a) => [
  classes[a.stats.pulseClass],
  '不占武器挂点',
  ...waves(a)
    .map((n, i) => (n ? bands[i + 1] + ' ' + dots(n,3) + ' HP' : ''))
    .filter(Boolean),
  '超载周期 ' + data(a).overloadSelfDurationBonus + '%',
  '高槽生热 ' + dots(100 * data(a).heatAbsorptionRate) + '%/s',
]
export function ringStat(a, k, n) {
  switch (k) {
    case 'cpu':
      return dots(n) + ' tf'
    case 'drawGJ':
      return dots(n) + ' GJ'
    case 'radiusM':
      return km(n)
    case 'pulseSize':
      return scales[n]
    case 'pulseClass':
      return classes[n]
    case 'pulseOrigin':
      return origins[n]
    case 'pulseGrade':
      return String(n)
    default:
      return ''
  }
}
export function ringFacts(a) {
  if (!ring(a)) return ''
  return (
    waves(a)
      .map((n, i) => (n ? pair(bands[i + 1] + '伤害', dots(n) + ' HP') : ''))
      .join('') +
    pair('单轮伤害', dots(total(a)) + ' HP') +
    pair('设施净距', km(Math.max(a.stats.radiusM, 5000))) +
    pair('超载周期修正', data(a).overloadSelfDurationBonus + '%')
  )
}
export function ringSource(a) {
  const n = a.stats.pulseOrigin
  const tips = [
    '可在普通空间站购入。',
    '前哨异常结束后检查补给。',
    '通过加速门，清空末室后检查补给。',
    '清空末室后检查补给。大型需要 6/10 或更高评级，中型至少 3/10。',
    '沿连续线索抵达最后一站，清空末室后检查补给。',
    '解开遗迹或防卫秘库的容器，回收老式微型设备。',
  ]
  return [
    origins[n] + ' · ' + scales[a.stats.pulseSize] + '震波器',
    tips[n] +
      (n ? '学区外产出，亦可向玩家收购。' : '') +
      '装在高槽，无须装弹。距离空间站、星门和加速门外缘至少 ' +
      km(Math.max(a.stats.radiusM, 5000)) +
      '。',
  ]
}

const filters = [
  ['ringSize', scales, '震波器尺寸', (a) => a.stats.pulseSize],
  ['ringBand', bands, '损伤类型', band],
  ['ringClass', classes, '设备品质', (a) => a.stats.pulseClass],
]
export function ringFilter(v) {
  return `<div class="rs-filters">${filters
    .map(([key, list, title]) =>
      option(
        v,
        key,
        list.map((name, i) => [i, name]),
        '0',
        title,
      ),
    )
    .join('')}</div>`
}
export function ringMatches(v, a) {
  return filters.every(([key, , , which]) => !Number(field(v, key, 0)) || +field(v, key, 0) === which(a))
}
export function ringCard(a) {
  return `<b style="--wave:${tint(a)}" class="rs-hp">${bands[band(a)]}</b> · ${km(a.stats.radiusM)} · ${total(a)}`
}

export function ringPlot(a, unit) {
  const q = unit?.ring
  const range = a.stats.radiusM
  const gate = Math.max(5000, range)
  const cycle = q?.cycle || a.stats.cycleMS
  const lines = waves(a)
    .map(
      (n, i) =>
        `<span style="--wave:${tint(a, i + 1)}" class="${n ? 'live' : ''}"><i></i>${bands[i + 1]}<b>${n?dots(n,3):'—'}</b></span>`,
    )
    .join('')
  // Use one scale for every model, including when comparing a micro unit
  // with an officer-grade device. Leave a separate mark for the exclusion line.
  const ticks = Array.from(
    { length: 27 },
    (_, n) => `<path d="M${6 + 20 * n} 37v${n % 2 ? 4 : 8}" />`,
  ).join('')
  const scale=Math.min(.04,520/Math.max(1,range))
  const rail = 6 + range * scale
  const hit = 6 + gate * scale
  return `<section class="rs-chart" style="--wave:${tint(a)}">
  <header><div><small>作用半径</small><b>${km(range)}</b></div><div><small>单次合计</small><b>${dots(total(a),3)} HP</b></div><div><small>${q ? '当前' : '基础'}伤害率</small><b>${dots((total(a) * 1000) / cycle, 1)} HP/s</b></div></header>
  <svg viewBox="0 0 532 52" role="img" aria-label="外缘起算，${km(range)} 内全额命中，设施净距 ${km(gate)}">
    <path d="M6 0V41H526" stroke="#607d91" fill="none"/>
    <path d="M6 41V12H${rail}V41" fill="currentColor" fill-opacity=".17"/>
    <path d="M6 12H${rail}V41" stroke="currentColor" stroke-width="2.2" fill="none"/>
    <g stroke="#7c96a2">${ticks}</g>
    <path d="M${hit} 2V46" stroke="#f3bd7b" stroke-dasharray="4 3" stroke-width="2"/>
    <path d="M${hit} 8l-5 -8h10z" fill="#f3bd7b"/>
  </svg>
  <footer><span>舰体外缘</span><span>5 km</span><span>10 km</span><span>13 km</span></footer>
  <div class="rs-bands">${lines}</div>
  <small>站体、星门、加速门最小净距　<b>${km(gate)}</b></small></section>`
}

export const scopeCheck = (q) => (q ? [q.risk, q.drones, q.count, q.charges, q.hot, q.piece?.serial||0].join('/') : '')
export function ringCaution(a, q, hot) {
  const cost = hot ? '超载会损伤高槽设备，可能波及相邻槽位。' : ''
  return `${q ? '范围内可见 ' + q.count + ' 个目标，其中可能违法 ' + q.risk + ' 个，己方无人机 ' + q.drones + ' 架。' : ''}附近目标可能移动，隐形目标也会受伤。误伤可能招致执法追击。末轮结束后 60 秒内无法停靠或过门。${cost}`
}
export function ringActions(q, why, step) {
  if (!q) return note(esc(why || '正在读取高槽状态'))
  const hazard = q.gap < 0
  return `<div class="rs-orders">
 <div class="rs-contacts">
  <div>可见目标<b>${q.count}</b></div>
  <div class="${q.risk ? 'ct-bad' : ''}">违法风险<b>${q.risk}</b></div>
  <div class="${q.drones ? 'ct-gold' : ''}">自有无人机<b>${q.drones}</b></div>
  <div>探针<b>${q.charges}</b></div>
 </div>
 ${q.nearest ? pair(hazard ? '尚差净距' : '净距余量', km(Math.abs(q.gap)), hazard ? 'ct-bad' : '') + '<small>' + esc(q.nearest) + '</small>' : ''}
 ${note('范围内不分敌我，未显示隐形目标。', 'ct-gold')}
 ${why ? note(esc(why), 'ct-gold') : ''}
 ${pair('普通周期', sec(q.cycle))}
 ${pads(step(1, '释放震波', 'primary'), step(2, '连续释放', ''))}
 ${pair('超载周期', sec(q.fast), 'ct-gold')}
 ${q.hot ? pads(step(1, '超载一次', '', true), step(2, '连续超载', '', true)) : note('热力学 I 解锁超载。')}
 </div>`
}
export function ringMeter(q) {
  if (!q) return ''
  return `<section class="rs-thermal">
 ${pair('高槽热量', dots(q.heat * 100, 1) + '%')}
 <div><i style="width:${Math.min(100, q.heat * 100)}%"></i></div>
 ${pair('本槽热损伤', q.wear + '%', q.wear >= 80 ? 'ct-bad' : '')}
 ${pair('当前热量下自损概率', dots(q.chance * 100, 2) + '%')}
 <small>超载在周期末判定损伤，可能波及相邻高槽。停靠后可在舰船装配中维修。</small>
 </section>`
}
