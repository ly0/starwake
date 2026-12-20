import { item, icon, num, esc, grade } from './chartkit.js'
import { metres } from './dropdata.js'

export const isArc = (r) => r?.mount === 5399
export const liveArc = (s, v) =>
  s.scene?.hazards?.find((h) => h.sender === v.host && h.shape === 'fortArc')
const charge = (ms) => (ms / 1000).toFixed(2) + ' s'
const percent = (f) => Number((100 * f).toFixed(1)) + '%'
const power = (v, r, i) => Math.round(r.volley * v.spec.arcRetain ** i)
export function arcList(v, r, ids, src) {
  return (ids || [])
    .map((id, i) => {
      const e = src.get(id),
        name = e?.name || id
      return `<li data-key="${esc(id)}" class="${e?.kind === 'player' ? 'pier-notice' : ''}">
      <span>${i === 0 ? '首击' : '第 ' + i + ' 跳'}　${esc(name)}</span><small>${num(power(v, r, i))} HP</small></li>`
    })
    .join('')
}
export function arcPanel(s, v, a, r, t, src) {
  const u = v.spec
  const wave = liveArc(s, v)
  const route = wave?.arc || (r.next ? null : t?.arc)
  const rig = item(s, u.arcRig)
  const info = wave
    ? '蓄能中 · ' + charge(wave.fuseMS)
    : r.next
      ? '冷却 · ' + Math.ceil(r.next / 1000) + ' s'
      : '单次放电'
  const step = 230 / u.arcCount
  const bands = Array.from({ length: u.arcCount }, (_, i) => {
    const x = i * step + 5,
      y = 32 - 29 * u.arcRetain ** i
    return `<g class="${i < (route?.length || 0) ? 'on' : ''}"><title>${i === 0 ? '首击' : '第 ' + i + ' 跳'}　${num(power(v, r, i))} HP</title>
      <rect x="${x}" y="${y}" width="${step - 4}" height="${32 - y}"/><path d="M${x} ${y}h${step - 4}"/></g>`
  }).join('')
  const row = (k, val) => `<div><span>${k}</span><b>${val}</b></div>`
  return `<div class="arc-face">
    <h3>天弧 · 旗舰投射<small>${info}</small></h3>
    <div class="bp-facts">${row('首击', num(r.volley) + ' HP') + row('蓄能', charge(a.stats.primeMS)) + row('每跳半径', metres(a.stats.jumpM)) + row('余能保留', percent(u.arcRetain)) + row('消耗', num(r.cost) + ' GJ') + row('周期', Math.round(r.delay / 1000) + ' s')}</div>
    <h3>${route?.length ? '预计击中 ' + route.length + ' 艘' : '逐跳伤害'}<small>最多 ${u.arcCount} 艘</small></h3>
    <svg viewBox="0 0 240 35" role="img" aria-label="首击与后续逐跳伤害">${bands}</svg>
    ${route?.length ? `<ol>${arcList(v, r, route, src)}</ol>` : '<p class="bp-explain">锁定旗舰后预判路径。每跳优先选择附近质量最大的合法旗舰，可能波及友舰。</p>'}
    <div class="bp-source">${icon('skills', 15)}建筑毁灭武器操控 ${grade[u.arcStudy]}　周期 −${2 * u.arcStudy}%</div>
    ${rig ? `<div class="bp-source">${icon('scan', 15)}${esc(rig.name)}</div>` : ''}
  </div>`
}
export function arcConfirm(s, v, r, t, src, control) {
  const a = item(s, r.mount)
  return `<h3 id="relief-title">天弧放电 · 友舰风险</h3>
    <p>首击 <b>${esc(src.get(t.id)?.name || t.id)}</b>。蓄能 ${charge(a.stats.primeMS)} 后，从上一艘舰再向 ${metres(a.stats.jumpM)} 内的旗舰跳弧，每次保留 ${percent(v.spec.arcRetain)} 伤害。</p>
    <p class="arc-label"><span>预判顺序 · <b data-arc-counter>${t.arc.length}</b> 艘</span><span>抗性前伤害</span></p><ul class="arc-order" data-watchlist aria-label="按当前队形预判的命中顺序与抗性前伤害">${arcList(v, r, t.arc, src)}</ul>
    <p>按当前队形和质量预估，放电时重新选取，最多 ${v.spec.arcCount} 艘。友军也可能被击中。</p>
    <p>确认即消耗 <b>${num(r.cost)} GJ</b>，冷却 <b>${r.delay / 1000} 秒</b>。停火或离席无法撤回。首舰跃迁、消失或重新受保护会中断放电，电容不返还。</p>
    <div>${control('cancel', '取消')}${control('authorize', '确认蓄能', '', 'bp-danger')}</div>`
}
