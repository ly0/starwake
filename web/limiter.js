import { dots, num, esc, note, pads, item } from './chartkit.js'

// The confirmation and flight readout use an installed slot's server quote.
// Uninstalled comparisons read the published hull, lens and generator data.
export const generator = (a) => a?.role === 'movingField'
export const script = (a) => a?.branch === 'focusScript'
export const coil = (a) => a?.role === 'massCoil'
const source = ['港务采购', '巡逻遭遇', '隐蔽据点', '多层战区', '远征终点']
export const fieldOrigin = (a) => source[a.stats?.fieldOrigin] || '港务采购'
export const fieldLabel = (id) => (id === 8306 ? '聚焦干扰' : id === 8307 ? '聚焦扰断' : '随舰拦截场')
const rankText = (i) => ['未学习', 'I', 'II', 'III', 'IV', 'V'][i] || '未学习'
export function fieldTip(a, u) {
  if (coil(a))
    return '每台降低整舰质量 80%，航速上限降低 95%。运行中不能跃迁或启用微曲。整舰过洞质量在穿越时结算。'
  if (script(a))
    return a.role === 'focusBrake'
      ? '锁定单舰，作用距离缩短 20%。阻止跃迁、微曲、微跳和微跳力场，普通加力推进仍可用。'
      : '锁定单舰，作用距离延长 50%。阻止跃迁与跳跃引擎，无法切断微曲和微跳。'
  if (!generator(a)) return ''
  if (u?.focus?.charge)
    return fieldLabel(u.focus.charge) + '。稳定器无法抵消，旗舰受制时不能过星门。此模式不产生范围场。'
  return '未装脚本时，在零安和虫洞航区产生随舰移动的球形拦截场。本舰及友军同样受影响，装入脚本可聚焦于单舰。'
}
export function fieldInfo(a) {
  if (coil(a)) return ['高槽 · 重型拦截巡洋舰', '可叠加', '加力推力增益 −90%', '极化计时独立']
  if (script(a)) return ['不消耗 · 每槽一枚', '周期 −80%', '能耗 −60%', '无信号半径惩罚']
  return ['高槽 · 重型拦截巡洋舰', '每级作用距离 +5%', '运行中不能接受远程支援', '超载周期 −33.3%']
}
const distance = (m) => dots(m / 1000, 3) + ' km'
const seconds = (ms) => dots(ms / 1000, 3) + ' s'
export function fieldChoice(a, id, rank = 0, lens) {
  const scale = a.flight.flags.rangePerRank
  const radius = a.stats.radiusM * (1 + 0.01 * scale * rank)
  return Math.round(radius * (1 + 0.01 * ((id && lens?.flight?.flags?.warpScrambleRangeBonus) || 0)))
}
function massChart(s, a, u) {
  const state = s.self?.systems?.runs || []
  const run = state.filter((x) => x.id === a.id && x.left && !x.cold).length
  const drive = s.brief?.stats?.drive
  const kg = drive?.mass
  const ratio = 1 + a.flight.flags.massBonusPercentage / 100
  return `<section class="lf-plot lf-mass" aria-label="穿越质量预估">
 <header>零点腔 <small>运行 ${run} 台</small></header>
 ${[0, 1, 2, 3, 4, 5, 6]
   .slice(0, 1 + Math.min(6, Math.max(3, run + 1)))
   .map(
     (i) => `<div class="lf-range${run === i ? ' selected' : ''}">
 <span>${i ? i + ' 台' : '关闭'}</span><b>${kg ? num(Math.max(1, Math.round(kg * ratio ** i))) + ' kg' : dots(100 * ratio ** i, 4) + '%'}</b><small>${dots(100 * ratio ** i, 4)}%</small></div>`,
   )
   .join('')}
 <footer>${s.self?.waves?.transitMass ? '当前穿越质量 ' + num(s.self.waves.transitMass) + ' kg<br>' : ''}以当前装配的静止质量估算。推进器工作时的附加质量以穿越结算为准。${u?.block ? ' ' + esc(u.block) : ''}</footer></section>`
}
export function fieldChart(s, a, u, ranks) {
  if (coil(a)) return massChart(s, a, u)
  const v = u?.focus,
    id = v?.charge || 0,
    rank = v?.rank ?? ranks?.[283] ?? 0
  const pick = fieldChoice(a, id, rank, item(s, id))
  const rows = [0, 8306, 8307]
    .map((k) => {
      const range = k === id && v ? v.radius : fieldChoice(a, k, rank, item(s, k))
      const flags = item(s, k)?.flight?.flags
      const ms = a.stats.cycleMS * (1 + (flags?.durationBonus || 0) / 100)
      const cap = a.stats.drawGJ * (1 + (flags?.capNeedBonus || 0) / 100)
      return `<div class="lf-range ${k === id ? 'selected' : ''}" data-lens="${k}" style="--lf-width:${(range / fieldChoice(a, 8306, rank, item(s, 8306))) * 100}%">
    <span>${k ? fieldLabel(k) : '范围'}</span><b>${distance(range)}</b><small>${seconds(ms)} · ${dots(cap, 1)} GJ</small></div>`
    })
    .join('')
  const target = id && s.entities?.find((e) => e.id === s.selected)
  const range = target ? Math.round(1000 * target.distance) : NaN
  const covered = range <= pick
  const status = Number.isFinite(range)
    ? `<p class="${covered ? 'ok' : 'far'}">${esc(target.name)} · ${covered ? '余量 ' : '差 '}${distance(Math.abs(pick - range))}</p>`
    : ''
  return `<section class="lf-plot${id === 8307 ? ' lf-brake' : ''}" data-active="${id}" aria-label="拦截范围与脚本对比">
  <header>${v ? fieldLabel(id) : '作用距离对照'}<small>重拦 ${rankText(rank)}</small></header>
  ${rows}${status}
  <footer>${id ? '聚焦须持续锁定。无法用稳定器抵消。' : '球形半径从本舰中心量起，信号半径 +' + a.stats.signaturePct + '%。'}<br>运行期间不能接受外部维修和供电。</footer>
 </section>`
}
export function fieldActions(s, a, u, aim, why, step) {
  const q = u?.focus
  if (!q) return note('正在同步发生器')
  return `${aim.html}${note(esc(q.charge ? fieldTip(item(s, q.charge)) : fieldTip(a, u)))}
 ${pads(step(1, '启动一轮', 'primary'), step(2, '连续运行', ''))}
 <div class="lf-heat"><small>热损伤 ${q.wear}% · 超载 ${seconds(q.hot)}</small>
 ${q.allowed ? pads(step(1, '超载一轮', 'small', true), step(2, '连续超载', 'small', true)) : note('超载需要热力学 I')}</div>
 ${note(esc(why), 'ct-gold')}`
}
export function fieldConfirm(a, u, heated) {
  if (coil(a)) return '减质器会大幅降低航速。穿洞后仍受极化限制。'
  const q = u?.focus
  if (!q) return ''
  return (
    fieldLabel(q.charge) +
    ' · ' +
    distance(q.radius) +
    ' · ' +
    seconds(heated ? q.hot : q.cycle) +
    '。' +
    (q.charge ? '聚焦持续要求锁定与交战许可。' : '球面会随本舰移动，友军与本舰也会受到牵滞。') +
    '运行期间拒绝远程维修和供电。' +
    (heated ? '超载可能烧毁本槽及相邻设备。' : '')
  )
}
