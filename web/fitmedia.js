// The catalogue stores independent gameplay ids. Sized variants share
// one workshop casting, with the size and calibration always in text.
import { icon, escapeHTML as esc } from './icons.js'
import { slots, mountName, idOf, off, partNo, rackOf, labelOf } from './fitdata.js'
import { fmt, spend, missing, timeNumber, loadNumber, attributeNames } from './fitphysics.js'

export const rackTints = ['#b2dceb', '#97c5ff', '#d7b999', '#b0acd4', '#8bd6c0']
export const slotGlyphs = ['attack', 'shield', 'hull', 'tune', 'drone']
export const activeVerbs = {
  emitter: '交战',
  mine: '采矿',
  boost: '加速',
  repair: '维修',
  shield: '护盾回充',
  flare: '强化',
  barrier: '屏障',
  link: '护盾传输',
}
export const groupable = (g) => g.active === 'emitter' && !!g.mount
export function cast(id) {
  const i = id >= 125 ? [50, 54, 49][id - 125] : id > 56 && id < 77 ? 47 + ((id - 47) % 10) : id
  const drive = [3, 5, 17, 18, 19, 20].includes(i)
  const kind = partNo(i)
  const file = drive ? 'drive/' + i : kind >= 0 ? 'resonance/' + kind : 'modules/' + i
  return {
    model: drive ? i : kind >= 0 ? 100 + kind : 200 + i,
    whole: 'media/' + file + (drive ? '-whole' : '') + '.webp',
    open: 'media/' + file + '-open.webp',
  }
}
export function tile(id) {
  return `<img class="fit-pic" src="${cast(id).whole}" alt="" draggable="false">`
}
export function specimen(id, v) {
  const { model, whole, open } = cast(id)
  return `<div class="fit-specimen" data-persist data-key="component-${model}" data-model="-1" data-equipment="${model}" data-explode="${+!!v.explode}" data-whole="${whole}" data-open="${open}"><img alt="" draggable="false" src="${v.explode ? open : whole}"></div>`
}
export function mountIcon(r, n = 18) {
  const p = [
    'M12 2L3 19h18L12 2Zm0 6v7m-3-2 3 3 3-3',
    'M12 2 2 12l10 10 10-10L12 2Zm0 6-4 4 4 4 4-4-4-4Z',
    'M3 5h18l-9 17L3 5Zm9 11V9m-3 3 3-3 3 3',
    'M9 2h6v4l3 2 3-1 2 6-4 1-1 3 1 3-5 2-2-3-3-1-3 2-4-5 3-2V9L2 7l4-4 3 3Zm3 6a4 4 0 1 0 .1 8A4 4 0 0 0 12 8Z',
  ][r]
  return p
    ? `<svg class="fit-mark" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.56" stroke-linejoin="round" aria-hidden="true"><path d="${p}"/></svg>`
    : icon('drone', n)
}
export function iconBtn(op, label, glyph, attrs = '', blocked = '', cls = '') {
  return `<button type="button" data-do="${op}" class="ft-icon ${cls}" aria-label="${esc(label)}" title="${esc(blocked || label)}" ${attrs} ${blocked ? 'disabled' : ''}>${icon(glyph, 16)}</button>`
}
export function choice(op, label, attrs = '', on = false, disabled = '', cls = '') {
  return `<button type="button" data-do="${op}" class="ft-choose ${cls}${on ? ' chosen' : ''}" ${attrs} ${disabled ? 'disabled title="' + esc(disabled) + '"' : ''}>${label}</button>`
}
export function feed(s, v, i) {
  const b = s.self.rack || {},
    j = i === 27 ? 8 : i
  const a = b.side?.[v.hull]?.[j] || 0
  const main = v.primary === i + 1
  return { rounds: main ? b.loaded?.[v.hull] || 0 : a & 255, ticks: main ? b.loading?.[v.hull] || 0 : a >> 8 }
}
export function teammates(s, v, i) {
  const groups = s.self.rack?.groups?.[v.hull]
  if (i < 0 || i > 7 || !groups?.[i]) return [i]
  return groups.flatMap((tag, j) => (tag === groups[i] ? [j] : []))
}
// Every mount has its own magazine. The next volley waits for all
// members, even when the primary channel itself is full.
export function groupLoad(s, v, group) {
  const feeds = group.map((i) => feed(s, v, i))
  return {
    loaded: Math.min(...feeds.map((x) => x.rounds)),
    loading: Math.max(...feeds.map((x) => x.ticks)),
    empty: group.filter((_, i) => !feeds[i].rounds),
  }
}
export function liveMode(s, v, i) {
  const n = v.slots[i]
  if (!n || off(n)) return 0
  const g = s.catalog.hardware[n],
    m = s.self,
    b = m.rack?.switches || {}
  if (i < 24 && b.hot & (1 << i)) return 3
  if (!g.active || m.docked) return 1
  const firing = m.sensors?.runs?.[i === 27 ? 8 : i]
  const active = {
    emitter: firing,
    mine: m.action === 'mine',
    boost: m.boost && b.drive === n,
    shield: b.shield,
    repair: b.repair,
    flare: m.flare,
    barrier: m.barrier,
    link: m.sensors?.link || m.cd?.[2],
  }[g.active]
  return active ? 2 : 1
}
export function resources(g, r) {
  if (g.position === 4) return '15 m³ · 15 Mbit/s'
  if (g.position === 3) return '校准值 ' + g.calibration
  const a = spend(g, r)
  return `${fmt(a.cpu)} tf · ${fmt(a.pg)} MW`
}
const effectMeta = {
  hold: ['货舱', ' m³'],
  speed: ['巡航速度', ' m/s'],
  shield: ['护盾', ' HP'],
  armor: ['装甲', ' HP'],
  strength: ['伤害', '%'],
  damage: ['基础伤害', ''],
  range: ['有效射程', ' km'],
  mine: ['采矿产量', ' m³'],
  scan: ['分析倍率', ''],
  regen: ['回充增强', ''],
  energy: ['峰值回充', ' GJ/s'],
  repair: ['单次维修', ' HP'],
  link: ['护盾传输', ' HP'],
  defense: ['护盾与装甲抗性', '%'],
  signature: ['信号半径', '%'],
  shieldResist: ['护盾抗性', '%'],
  hullResist: ['装甲抗性', '%'],
  salvage: ['打捞产出', ''],
  lockRange: ['锁定距离', '%'],
  resolution: ['扫描分辨率', '%'],
  hullPct: ['装甲量', '%'],
  shieldPct: ['护盾量', '%'],
  holdPct: ['货舱容量', '%'],
  velocity: ['巡航速度', '%'],
  agility: ['惯性系数', '%'],
  grid: ['能量栅格', '%'],
  flatGrid: ['能量栅格', ' MW'],
  cpu: ['CPU', '%'],
  pulseShield: ['护盾回充', ' HP'],
  plating: ['质量', '%'],
}
export function benefits(s, id, r) {
  const g = s.catalog.hardware[id],
    old = s.catalog.modules[id],
    a = g.effect || {},
    result = []
  function stat(key, raw, mult = 1) {
    if (!raw || !effectMeta[key]) return
    let b = raw * mult * (key === 'agility' ? -1 : 1)
    if (g.position === 3 && (key === 'signature' ? b > 0 : key !== 'agility' && b < 0)) b *= 1 - 0.1 * r[17]
    const [name, unit] = effectMeta[key]
    result.push(name + ' ' + (b > 0 ? '+' : '') + fmt(b) + unit)
  }
  for (const [k, n] of Object.entries(old?.effects || {})) stat(k, n)
  for (const [k, n] of Object.entries(old?.drive || {})) stat(k, n, 100)
  for (const [k, n] of Object.entries(a)) stat(k, n)
  if (g.mass) result.push('装配质量 +' + fmt(g.mass / 1000) + ' t')
  if (g.burn) result.push('加力倍率 ×' + fmt(g.burn / 100))
  if (g.active === 'boost')
    result.push(id === 19 ? '高推力 · 与加力燃烧器互斥' : '低耗能 · 与微型跃迁推进器互斥')
  if (a.defense) result.push('结构抗性 +' + fmt(3*a.defense) + '%')
  if (g.active === 'repair') result.push('启动时扣除电容，周期结束时修复装甲。无法修复结构。')
  if (g.active === 'shield') result.push('启动时立即补充护盾')
  if (g.active === 'flare') result.push('伤害 +55% · 8 s')
  if (g.active === 'barrier') result.push('承受伤害 −50% · 8 s')
  if (g.active === 'link') result.push('支援范围 16 km')
  return result
}
export function description(s, plan, id, r, i = -1, stats = null) {
  const g = s.catalog.hardware[id],
    k = partNo(id),
    w = s.catalog.emitters[k],
    lines = []
  const req = missing(s, g, r)
  lines.push(
    (i < 0 ? slots[g.position] : labelOf(i)) +
      ' · ' +
      g.category +
      (g.mount ? ' · ' + mountName[g.mount] : ''),
  )
  lines.push(resources(g, r) + (g.limit ? ' · 上限 ' + g.limit + ' 件' : ''))
  if (g.active) lines.push('每轮 ' + loadNumber(g, plan, s) + ' GJ / ' + fmt(timeNumber(g, 1)) + ' s')
  if (w) lines.push(w.detail)
  const effects = benefits(s, id, r)
  if (effects.length) lines.push(effects.join('　'))
  if (g.position === 3) lines.push('拆卸时摧毁。模拟操作不会损失改装件。')
  if (g.hulls) lines.push('适配 ' + g.hulls.map((i) => s.catalog.hulls[i].name).join('、'))
  if (g.volume) lines.push('包装体积 ' + g.volume + ' m³')
  if (g.corp) lines.push(s.catalog.workshops[g.corp - 1].name + ' · ' + g.lp + ' LP + ' + fmt(g.cost) + ' CR')
  if (g.requires && !req)
    lines.push(
      '技能满足 · ' +
        s.catalog.skills[g.requires[0]].name +
        ' ' +
        ['', 'I', 'II', 'III', 'IV', 'V'][g.requires[1]],
    )
  if (req) lines.push('尚缺 ' + req)
  for (const penalty of stats?.penalties?.[i] || [])
    lines.push(attributeNames[penalty.key] + '叠加后保留 ' + fmt(penalty.effective * 100, 1) + '% 加成')
  return lines
}
export function markOf(s, v, i) {
  const id = idOf(v.slots[i])
  return id ? s.catalog.hardware[id].name : slots[rackOf(i)]
}

// On WebKit a modified mouse drag between buttons can be delivered as a
// plain press/release pair. Use that only if native dragstart never came.
// Recheck the fit and pointer on release so a redraw cannot redirect it.
export function shiftSlots(root, attribute, stamp, drop) {
  let down
  const item = (e) => e.target.closest('[' + attribute + ']')
  root.addEventListener('pointerdown', (e) => {
    down = null
    const b = item(e)
    if (e.button !== 0 || e.pointerType !== 'mouse' || !e.shiftKey || !b?.draggable) return
    const code = stamp()
    if (!code) return
    down = { i: Number(b.getAttribute(attribute)), id: e.pointerId, x: e.clientX, y: e.clientY, code }
  })
  const clear = () => {
    down = null
  }
  root.addEventListener('pointercancel', clear)
  root.addEventListener('dragstart', clear, true)
  root.addEventListener('pointerup', (e) => {
    const a = down
    clear()
    if (!a || a.id !== e.pointerId || !e.shiftKey || e.button !== 0 || e.pointerType !== 'mouse') return
    const b = item(e)
    if (!b || Math.hypot(e.clientX - a.x, e.clientY - a.y) < 5 || a.code !== stamp()) return
    const j = Number(b.getAttribute(attribute))
    if (a.i !== j) drop(a.i, j)
  })
}
