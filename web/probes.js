import { capacity, chamber, fitsCharge, probeDescription } from './gunstock.js'
import { item } from './chartkit.js'
import { at, phase, remaining, sec } from './shipdevices.js'
import { centerRange } from './spatial.js'

// A firing order includes the actual magazine and the current fit. Replacing
// the launcher, unloading it or firing the last probe invalidates the strip.
export function launchState(s) {
  const m = s.self
  const fit = s.brief?.career?.equipment
  const hull = m?.class || 0
  if (!m || !fit || m.docked || !s.scene || !s.products || s.brief.batteries?.hull !== hull) return
  const rack = fit.instruments?.[hull]
  const slot = rack?.indexOf(8129) ?? -1
  if (slot < 0 || slot > 7) return
  const device = item(s, rack[slot])
  if (device?.role !== 'sphereBay') return
  const v = chamber(s, slot)
  const pack = item(s, v?.id)
  const round = v?.units && fitsCharge(device, pack) ? pack : null
  const units = round ? v.units : 0
  const key = [
    m.id || s.id,
    hull,
    s.scene.sector.id,
    s.scene.sector.orbit || 0,
    fit.order,
    slot,
    round?.id || 0,
    units,
  ].join('/')
  return { slot, device, round, units, key }
}
const text = (el, value) => {
  if (el.textContent !== value) el.textContent = value
}
function warning(root, s) {
  const m = s.self
  let soon,
    source,
    within = false,
    distance = 0
  if (!m || m.docked || !s.me || m.action === 'cross' || m.action === 'slip') {
    root.hidden = true
    return
  }
  // A pulse takes its one sample at detonation. Being inside now is not a hit.
  for (const f of s.scene?.fields || []) {
    if (f.kind !== 'stasisWave' || !f.left) continue
    const entity = s.entities.find((e) => e.id === f.ship)
    if (!entity) continue
    const gap = centerRange(s.me, entity) * 1000 - f.radius
    const inside = gap <= 1e-6
    if (gap > 10000 || (soon && ((within && !inside) || (within === inside && soon.left <= f.left))))
      continue
    soon = f
    source = entity
    within = inside
    distance = gap
  }
  root.hidden = !soon
  if (!soon) return
  root.dataset.source = soon.ship
  root.dataset.inside = within ? 'yes' : 'no'
  const clearance = (Math.abs(distance) / 1000).toFixed(2) + ' km'
  text(root.querySelector('b'), within ? '减速波范围内' : '减速波预警')
  text(root.querySelector('small'), (within ? '驶出还需 ' : '距边缘 ') + clearance)
  text(root.querySelector('output'), sec(soon.left))
  root.style.setProperty('--charge', (soon.charge || 0) + '%')
  root.title =
    source.name + ' · ' + probeDescription(item(s, source.variant)) + ' 命中以引爆时的位置为准。'
}
export function probeStrip(root, alert, s) {
  warning(alert, s)
  const bay = launchState(s)
  root.hidden = !bay
  if (!bay) return
  const { slot, key, device, units, round } = bay
  const live = at(s, slot)
  const button = root.querySelector('[data-act=probeShot]')
  const image = button.querySelector('img')
  const art = '/art/mill/' + (round || device).art + '.webp'
  if (image.getAttribute('src') !== art) image.src = art
  const code = 'F' + (slot + 1)
  const total = capacity(device, round)
  const barred = s.scene.sector.security > 0
  const progress = live ? Math.max(0, Math.min(1, 1 - remaining(live) / Math.max(1, live.length))) : 0
  root.dataset.binding = key
  root.dataset.phase = live ? 'busy' : !round ? 'empty' : barred ? 'barred' : round.role
  root.style.setProperty('--ready', (100 * progress).toFixed(1) + '%')
  const info = round
    ? { dragSeed: '牵滞', pinSeed: '精密', webSeed: '减速' }[round.role] +
      ' ' +
      round.stats.radiusM / 1000 +
      ' km'
    : '等待装填'
  const status = live
    ? phase(live) + ' ' + sec(remaining(live))
    : !round
      ? '打开弹仓'
      : barred
        ? '本区禁用'
        : '敌我生效'
  text(button.querySelector('b'), info)
  text(button.querySelector('small'), status)
  text(button.querySelector('kbd'), code)
  text(button.querySelector('output'), total ? units + ' / ' + total : '—')
  button.disabled = !!live || (!!round && barred)
  button.setAttribute('aria-keyshortcuts', code)
  const tip = round
    ? '发射 ' + round.name + ' · ' + probeDescription(round) + ' 固定在原地，本舰与友军也会受影响。'
    : '从随舰货舱装填探针。'
  button.title = tip + ' [' + code + ']'
  button.setAttribute('aria-label', info + ' · ' + status + ' · ' + tip)
  const bars = button.querySelector('i')
  bars.hidden = !total
  while (bars.childElementCount > total) bars.lastElementChild.remove()
  while (bars.childElementCount < total) bars.append(document.createElement('span'))
  for (let i = 0; i < total; i++) bars.children[i].toggleAttribute('data-loaded', i < units)
}

// All three rows share one linear scale. The graph describes payloads
// relative to the firing point, independently of the camera or target.
export function probePlot(s, device, gun) {
  const rows = s.products.articles.filter((q) => fitsCharge(device, q))
  if (!rows.length) return ''
  const max = Math.max(...rows.map((q) => q.stats.radiusM))
  const series = rows
    .map((q) => {
      const r = q.stats.radiusM
      const live = gun?.id === q.id && gun.units > 0
      const web = q.role === 'webSeed'
      const duration = q.stats.durationMS / 1000
      const detail = web
        ? q.stats.delayMS / 1000 + ' 秒后 · ' + q.stats.velocity + '% × ' + duration + ' s'
        : '即时 · ' + duration + ' s'
      const name = web ? '减速' : q.role === 'pinSeed' ? '精密' : '牵滞'
      return `<div data-probe="${q.role}" ${live ? 'aria-current="true"' : ''}>
   <strong>${name}</strong><i><span style="width:${(100 * r) / max}%"></span></i>
   <b>${r / 1000} km</b><small>${detail}</small>
  </div>`
    })
    .join('')
  return `<section class="probe-plot" aria-label="探针作用半径">
 <header><span>作用半径</span><small>${gun?.units ? '亮点为已装填探针' : '中心为发射点'}</small></header>
 ${series}
 </section>`
}
