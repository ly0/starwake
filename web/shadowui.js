import { stars, bodyCode } from './galaxy.js'
import { angle } from './parallax.js'
import { escapeHTML as esc, icon } from './icons.js'
import { leg, separation, KM_AU } from './astrometry.js'
import { observerLink, sunPercent } from './daybook.js'
import { footprints } from './penumbra.js'
import { bestSites, targetSpot, kindOf, codeOf, shadowAt } from './shadowguide.js'

export function shadowLaunch(id, way) {
  const e = footprints(id, way)[0]
  if (!e) return ''
  return `<button type="button" class="doorway-tour watch-shadow" data-shadow-id="${id}" data-sphere="${way}" title="切到能看到${codeOf(e)}的观测点">${icon('optical', 14)}看${kindOf(e)}</button>　`
}
export function groundCard(field, q) {
  if (q.type !== 'moon' && q.type !== 'planet') return ''
  const e = footprints(field.id, q.way)[0]
  if (!e) return ''
  const caster = field.byKey.get('b' + e.by),
    spot = targetSpot(field, q),
    a = stars[e.id]
  const range = separation(Math.hypot(...e.caster) / KM_AU)
  const text = spot
    ? `<b>${spot.central ? '影心' : '标记点'}日面 ${esc(sunPercent(spot.fraction))}</b>`
    : '请切换观测点'
  const tip = spot
    ? '标记点上方的日面可见比例。移动指针测量其他位置。'
    : '此处未找到日照受遮的可见地表，可从其他航标观测。'
  return `<section class="shadow-card" aria-label="天体投影">
    <header><span>${icon('siphon', 15)}${kindOf(e)}</span><strong title="${tip}">${text}</strong></header>
    <div>投影源 <button data-object="${caster.key}" title="转向投影源">${bodyCode(a.ways[e.by])} ${icon('right', 11)}</button> <span>中心距 ${range}</span></div>
    ${spot ? `<button type="button" data-aim-shadow title="将镜头移至标记点">${icon('focus', 14)}聚焦投影 <small>主星视直径 ${angle(spot.alpha * 2)}</small></button>` : ''}
    <div class="sun-sites"><p>${observerLink(field)} <span>距当前航标</span></p>${bestSites(e)
      .map((s) => {
        const same = s.way === field.way
        const name = s.name.replace(a.name + ' · ', '').replace(a.name + ' ', '')
        const dist = same ? '本处' : separation(leg(e.id, field.way, s.way).au)
        const color = s.type === '星门' ? '#8fdec7' : s.type === '航标' ? '#92bade' : '#f6cf8e'
        return `<button type="button" data-from-shadow="${s.way}" title="从${esc(s.name)}观测${codeOf(e)}" aria-pressed="${same}" style="--day:${color}"><span>${s.type}</span><b>${esc(name)}</b><em>${dist}</em></button>`
      })
      .join('')}</div>
   </section>`
}
export function surfaceMeter(field, q, camera, cursor) {
  if ((q.type !== 'moon' && q.type !== 'planet') || !footprints(field.id, q.way).length) return ''
  const hovered = cursor && shadowAt(field, q, camera.unproject(cursor.x, cursor.y))
  const hit = hovered || shadowAt(field, q, camera.f)
  const where = hovered ? '指针' : '中心'
  const text = hit
    ? hit.cosine > 0
      ? `${where} · 日面 ${esc(sunPercent(hit.fraction))}`
      : where + ' · 夜面'
    : '天体投影'
  return `<span class="sun-meter" style="--day:#e1b889" ${hit ? `data-illum="${hit.fraction}"` : ''}>${text}</span>`
}
export function traceShadow(ctx, field, q, camera) {
  const p = targetSpot(field, q)
  if (!p) return
  const pt = camera.project(p.ray)
  if (!pt || pt.x < 5 || pt.y < 5 || pt.y > camera.height - 5 || pt.x > camera.width - 5) return
  const { x, y } = pt
  ctx.save()
  ctx.strokeStyle = '#f6bc7b'
  ctx.shadowColor = '#0c111e'
  ctx.shadowBlur = 4
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.5 * i
    ctx.moveTo(x + 9 * Math.cos(a - 0.31), y + 9 * Math.sin(a - 0.31))
    ctx.arc(x, y, 9, a - 0.31, a + 0.31)
  }
  ctx.stroke()
  ctx.restore()
}
