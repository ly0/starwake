import { dots, num, esc, item } from './chartkit.js'
import { fitsCharge, chamber } from './gunstock.js'

export const tube = (a) => a?.branch === 'bombBay'
export const payload = (a) => a?.branch === 'bombRound'
export const guard = (a) => a?.role === 'defenseBay' || a?.role === 'defender'
const bands = { bombEM: '电磁', bombHeat: '热能', bombKinetic: '动能', bombBlast: '爆炸' }
const matches = ['bombEM', 'bombBlast', 'bombHeat', 'bombKinetic']
const sec = (ms) => dots(ms / 1000, 2) + ' s'
export const metres = (n) => (n < 1000 ? num(n) + ' m' : dots(n / 1000, 2) + ' km')
export const primary = (a) => bands[a?.role]
export const hue = (id) =>
  ['#83dbff', '#ff9760', '#98b9ff', '#f5ca87', '#d9aaff', '#63e6c6', '#fa9dcc', '#aeffb6'][id - 8313] ||
  ['#8dedea','#8ae7ff','#a7c6ff','#ffc687','#ff8f62','#efb777','#ff9662'][id-8324] ||
  '#bfd6df'
export const chargePower = (b) =>
  ['emDamage', 'kineticDamage', 'explosiveDamage', 'thermalDamage'].reduce(
    (x, k) => x + (b?.flight?.flags?.[k] || 0),
    0,
  )
export function payloadYield(b, h, skills) {
  if (!payload(b)) return 0
  return Math.round(
    chargePower(b) * (primary(b) && b.role === matches[h - 36] ? 1 + 0.05 * (skills?.[286] || 0) : 1),
  )
}
export function dropTip(a) {
  if (!a) return ''
  if (tube(a))
    return guard(a)
      ? '驱逐舰专用。不需要锁定，从射程内的炸弹随机选一枚拦截。空扫也会耗电并进入重启。'
      : '潜袭舰专用。舰首朝向决定弹道，航速至少 1 m/s。只在零安或虫洞航区投放，舰队成员与发射舰也会受波及。'
  if (!payload(a)) return ''
  const t = a.stats
  const special = {
    bombLock: '破锁强度 ' + t.jam + '，成功时清除当前锁定，不阻止重新锁定。',
    bombDrain: '最多移除 ' + num(t.neutralGJ) + ' GJ 电容。',
    bombFocus:
      '需在舰体边界 ' +
      metres(t.radiusM) +
      ' 内起爆。以 ' +
      num(t.explosionRadius) +
      ' m 信号半径计算，最多移除 ' +
      num(t.neutralGJ) +
      ' GJ。',
    defender: '只追击飞行中的炸弹。防卫导弹每级增加 10% 速度，5 秒内未追上即失效。',
  }[a.role]
  if (guard(a)) return special
  return (
    sec(t.durationMS) +
    ' 后在舰首前方 30 km 引爆，半径 ' +
    metres(t.radiusM) +
    '。' +
    (special || primary(a) + ' ' + num(chargePower(a)) + ' HP，弹体装甲同属性抗性 99.8%。')
  )
}
export function tubeInfo(a) {
  if (!tube(a)) return []
  return [
    '高槽限装 1 件',
    '无需武器挂点',
    '装弹 ' + sec(a.flight.flags.reloadTime),
    '基础重启 ' + sec(a.flight.flags.moduleReactivationDelay),
    ...(guard(a)
      ? ['指挥驱逐舰重启减半', '每次成功发射消耗 1 枚']
      : ['信号半径 +' + a.stats.signatureM + ' m', '投放每级缩短 10% 重启', '零安及虫洞航区']),
  ]
}
export function dropStat(a, k, n) {
  if (tube(a) && k === 'signatureM') return '+' + n + ' m'
  if (!payload(a)) return ''
  if (k === 'radiusM' || k === 'explosionRadius' || k === 'signature') return num(n) + ' m'
  if (k === 'durationMS') return sec(n)
  if (k === 'velocity') return num(n) + ' m/s'
  if (k === 'armor' || k === 'hp') return num(n) + ' HP'
  if (k === 'neutralGJ') return num(n) + ' GJ'
  if (k === 'jam') return dots(n, 1)
  return ''
}
export function dropData(s) {
  const m = s?.self,
    h = m?.class,
    fit = s.brief?.career?.equipment
  if (!m || m.docked || !fit || !s.products || !s.scene || s.brief?.batteries?.hull !== h) return null
  const rack = fit.instruments?.[h]
  const slot = rack?.findIndex((id, i) => i < 8 && id > 0 && tube(item(s, id))) ?? -1
  if (slot < 0) return null
  const a = item(s, rack[slot]),
    mag = chamber(s, slot),
    ammo = item(s, mag?.id),
    b = mag?.units && fitsCharge(a, ammo) ? ammo : null
  const run = m.systems?.runs?.find((r) => r.slot === slot)
  const key = [
    m.id || s.id,
    h,
    s.scene.sector.id,
    s.scene.sector.orbit || 0,
    slot,
    fit.order,
    a.id,
    mag?.id || 0,
    mag?.units || 0,
  ].join('/')
  return { slot, a, b, run, key, units: b ? mag.units : 0 }
}

export function releasePlot(s, a, u, ranks, hull) {
  const b = item(s, u?.gun?.id),
    t = u?.release
  const def = guard(a),
    loaded = !!b && payload(b) && !!t?.speed
  const speed = loaded ? t.speed : def ? 10000 * (1 + (ranks?.[285] || 0) * 0.1) : 2500
  const delay = loaded ? t.fuse : def ? 5000 : 12000
  const radius = loaded ? t.radius : def ? 0 : 15000
  const damage = loaded ? Math.round(chargePower(b) * (1 + t.bonus / 100)) : 0
  const colour = hue(loaded ? b.id : def ? 8320 : 8313)
  const distance = metres(loaded ? t.metres : Math.round((speed * delay) / 1000))
  const title = def ? '防卫扫描' : loaded ? '投放航线' : '参考弹道 · 伤害炸弹'
  const note = def
    ? '不分敌我 · 命中前可被其他导弹抢先拦截'
    : loaded
      ? primary(b)
        ? primary(b) + '基础伤害 ' + num(damage) + ' HP · 本舰 +' + t.bonus + '%'
        : dropTip(b).split('。').slice(1).join('。')
      : matches[hull - 36]
        ? '本舰擅长' + bands[matches[hull - 36]] + '炸弹。隐秘行动每级 +5%。'
        : '潜袭舰可用 · 舰首方向发射'
  return `<section class="bt-profile" style="--tube:${colour}" data-release="${loaded ? b.id : 0}">
 <header><span>${title}</span><b>${def && loaded ? '范围内 ' + t.count + ' 枚炸弹' : distance + '　' + sec(delay)}</b></header>
 <svg viewBox="0 0 300 50" aria-hidden="true" fill="none" stroke="currentColor">
 <path d="M15 24.5H282 M15 16V33 M100 20V29 M185 20V29 M270 16V33" opacity=".32"/>
 <path d="M8 18L25 24.5 8 31 11 24.5Z" fill="currentColor"/>
 ${
   def
     ? '<path d="M29 24Q100 -13 250 20" stroke-dasharray="4 3"/><circle cx="253" cy="21" r="9"/><path d="M252 3V39 M235 21H271"/>'
     : '<path d="M30 24.5H194" stroke-dasharray="5 3"/><circle cx="205" cy="24.5" r="3" fill="currentColor"/><ellipse cx="205" cy="24.5" rx="' +
       (radius > 1 ? 67 : 9) +
       '" ry="20" fill="currentColor" fill-opacity=".09"/>'
 }
 </svg>
 <div><span>${num(Math.round(speed))} m/s</span><b>${def ? '搜索 ' + distance : '半径 ' + metres(radius)}</b></div>
 <small>${esc(note)}</small></section>`
}
