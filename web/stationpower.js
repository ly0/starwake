// Engineering readouts are projections of the same station fit used by
// the quote and gunnery services. No browser-side stacking or rounding of
// individual sources. A projected shot remains local to its preview.
import { item, esc, dots, num } from './chartkit.js'

const groups = [
  [
    [5371, 5370],
    '算力调配板',
    'CPU 协处理器 co-processor',
    '提高可用 CPU。多块依次相乘，整套装配最后取整。',
    [5383, 5384],
  ],
  [
    [5373, 5372],
    '长距索引阵列',
    '信号放大器 signal amplifier',
    '锁定通道直接相加。扫描分辨率与锁定距离分别计算衰减，最大锁距 490 km。',
    [5471, 5472, 5485],
  ],
  [
    [5375, 5374],
    '电容列阵',
    '电容电池 capacitor battery',
    '增加电容上限。增加的储能空间靠回充补满，拆下会截去超过新上限的余量。',
    [5381, 5376, 5385],
  ],
  [
    [5382, 5381],
    '回充导轨',
    '电容回充 capacitor power relay',
    '缩短回充时间。多件依次相乘，电量在四分之一时回充最快。',
    [5374, 5376, 5385],
  ],
  [
    [5384, 5383],
    '主栅重分配器',
    '能量栅格 power grid reactor control',
    '提高可用电网。多件依次相乘，整套装配最后取整。',
    [5371, 5370],
  ],
  [
    [5388, 5387],
    '复合装甲',
    '装甲强度 layered armor plating',
    '按比例提高装甲上限。多层装甲加成递减，换装保留受损比例。',
    [5332, 5333, 5334],
  ],
  [
    [5391, 5389],
    '导弹弹道控制器',
    '驻防调谐板 弹道控制系统 ballistic control',
    '提高反舰与反旗舰导弹伤害，缩短发射周期。相同属性的加成递减。制导炸弹独立结算。',
    [5393, 5397, 5390],
  ],
  [
    [5392, 5390],
    '导弹制导增强器',
    '驻防调谐板 制导 missile guidance',
    '同时改变反舰与反旗舰导弹的飞速、航时、爆炸速度和爆炸半径。与对应改装件按属性分别衰减，制导炸弹沿用独立参数。',
    [5393, 5397, 5469],
  ],
]
const byId = new Map(groups.flatMap((g) => g[0].map((n) => [n, g])))
export const panelTip = (a) => {
  const data = byId.get(a?.id)
  if (!data) return null
  const [ids, name, aliases, hint, kit] = data
  const slot = a.slot === 2 ? '建筑中槽' : '建筑低槽'
  return {
    hint,
    kit,
    next: ids.find((i) => i !== a.id),
    headline: slot + ' · ' + name,
    tags: '建筑工程 驻港火控 ' + slot + ' ' + aliases + ' ' + name,
  }
}

const traits = {
  cpuFactor: ['CPU 输出', 1],
  grid: ['电网输出', 1],
  cell: ['电容上限', 2],
  cellTime: ['回充时间', 1],
  extra: ['锁定通道', 3],
  target: ['锁定距离'],
  lock: ['扫描分辨率'],
  bulk: ['装甲上限'],
  amp: ['导弹伤害', 1],
  speed: ['发射周期', 1],
  flightSpeedPct: ['飞行速度'],
  flightTimePct: ['最长航时'],
  applicationPct: ['爆炸速度'],
  cloudPct: ['爆炸半径'],
}
const pct = (v) => (v > 0 ? '+' : '') + dots(v, 2) + '%'
export function panelUnit(a, k) {
  if (!byId.has(a.id) || !Object.hasOwn(traits, k)) return null
  const [label, type] = traits[k],
    v = a.stats[k]
  return [
    label,
    type === 3 ? '+' + v : type === 2 ? '+' + num(v) + ' GJ' : pct(type === 1 ? (v - 1) * 100 : v),
  ]
}
const values = (a) =>
  Object.keys(a.stats).flatMap((k) => {
    const pair = panelUnit(a, k)
    return pair ? [pair] : []
  })
export function panelPreview(a) {
  const info = panelTip(a)
  if (!info) return ''
  return `<section class="optic-preview" data-engineering="${a.id}"><header><b>${info.headline}</b><span>${a.stats.tech === 2 ? 'II' : 'I'} 级</span></header>
 <dl>${values(a)
   .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
   .join('')}</dl><small>${info.hint}</small></section>`
}

const number = (v, s = '') => dots(v, 3) + (s ? ' ' + s : '')
const channels = (f) => {
  const t = f.trim,
    b = f.optics?.boost
  return {
    velocity: t?.velocity ?? 1 + (b?.missileSpeedPct || 0) * 0.01,
    duration: t?.duration ?? 1,
    expansion: t?.expansion ?? 1 + (b?.blastSpeedPct || 0) * 0.01,
    cloud: t?.cloud ?? 1,
  }
}

export function projectedMissile(stats, fire) {
  const t = channels(fire)
  return {
    ...stats,
    velocity: stats.velocity * t.velocity,
    durationMS: Math.round(stats.durationMS * t.duration),
    expansion: stats.expansion * t.expansion,
    explosionRadius: stats.explosionRadius * t.cloud,
  }
}

export function lockLimit(f) {
  const t = f?.trim
  return t?.rawRange > f?.distance
    ? `<div class="pw-limit"><b>已达 ${number(t.limit * 0.001, 'km')} 上限</b><span>折算锁距 ${number(t.rawRange * 0.001, 'km')}</span></div>`
    : ''
}

function factors(f) {
  const { velocity, duration, expansion, cloud } = channels(f)
  return [
    ['导弹伤害', f.gain],
    ['发射周期', f.period, -1],
    ['飞行速度', velocity],
    ['最长航时', duration],
    ['理论航程', velocity * duration],
    ['爆炸速度', expansion],
    ['爆炸半径', cloud, -1],
  ]
}
export function activePanels(s, fire) {
  const ids = fire.trim?.panels || []
  const lines = factors(fire).filter(([, n]) => Math.abs(n - 1) > 1e-8)
  const hull = ids.length
    ? `<div class="pw-active"><strong>在线工程设备 · ${ids.length}</strong>${ids
        .map((id) => {
          const a = item(s, id)
          return !a
            ? ''
            : `<div class="pw-device" data-trim="${id}"><img alt="" width="37" height="37" src="/art/mill/${a.art}.webp"><div><b>${esc(a.name.slice(a.name.indexOf(' ') + 1))}</b><small>${values(
                a,
              )
                .map((r) => `<span>${r.join(' ')}</span>`)
                .join('　')}</small></div></div>`
        })
        .join('')}</div>`
    : ''
  return (
    lockLimit(fire) +
    (lines.length
      ? `<div class="pw-summary"><strong>导弹总修正</strong><dl>${lines.map(([label, n]) => `<div><dt>${label}</dt><dd>${pct(100 * (n - 1))}</dd></div>`).join('')}</dl>
 <small>含值守员技能与同属性衰减。炸弹单独结算。</small></div>`
      : '') +
    hull
  )
}

export function plantInstalled(y) {
  const d = y.stats?.plant
  if (!d) return ''
  return `<div class="pw-installed"><div>装甲上限<b>${num(d.armor)} HP</b></div><div>电容<b>${num(d.charge)} GJ</b></div><div>回充时间<b>${number(d.refillMS / 1000, 's')}</b></div><div>回充峰值<b>${number(d.peak, 'GJ/s')}</b></div></div>${d.carry ? `<div class="pw-limit">旧装配保留 ${num(d.carry)} tf，释放后失效。</div>` : ''}`
}

const measures = (p) => [
  ['CPU 余量', p.cap - p.cpu, 'tf'],
  ['电网余量', p.grid - p.mw, 'MW'],
  ['CPU 上限', p.cap, 'tf'],
  ['电网上限', p.grid, 'MW'],
  ['旧装配保留', p.carry || 0, 'tf'],
  ['装甲上限', p.armor, 'HP'],
  ['电容上限', p.charge, 'GJ'],
  ['回充时间', p.refillMS / 1000, 's', -1],
  ['回充峰值', p.peak, 'GJ/s'],
  ['锁定通道', p.fire.locks, ''],
  ['扫描分辨率', p.fire.resolution, 'mm'],
  ['有效锁距', p.fire.distance / 1000, 'km'],
  ...factors(p.fire).map(([key, n, b]) => [key, (n - 1) * 100, '%', b]),
]
export function plantSheet(change) {
  if (!change) return ''
  const { before, after } = change,
    old = measures(before)
  const rows = measures(after)
    .map(([key, val, unit, sign = 1], i) => {
      const prev = old[i][1]
      if (Math.abs(val - prev) < 1e-8) return ''
      const fmt = (n) => (unit === '%' ? pct(n) : number(n, unit))
      return `<tr><th scope="row">${key}</th><td>${fmt(prev)}</td><td class="${(val - prev) * sign > 0 ? 'pw-more' : 'pw-less'}">${fmt(val)}</td></tr>`
    })
    .join('')
  return `<section class="pw-review" aria-label="工程校核">
 ${
   rows
     ? `<table><thead><tr><th>工程校核</th><th>当前</th><th>变更后</th></tr></thead><tbody>${rows}</tbody></table>${lockLimit(after.fire)}`
     : '<div>本次操作不会改变在线设备的工程读数。</div>'
 }
 ${after.charge > before.charge ? '<small>扩容后保留原有电量，新增部分随时间回充。</small>' : after.charge < before.charge ? '<small>超过新上限的电量将损失。</small>' : ''}
 ${before.carry ? '<small>旧装配保留的 CPU 余量一经释放就会失效。</small>' : ''}
 ${rows.includes('%') ? '<small>导弹总修正已计入技能与同属性衰减。已发射弹药沿用原参数。</small>' : ''}
 </section>`
}
