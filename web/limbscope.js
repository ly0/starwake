// A line to a remote beacon and the limb of a body between the two sites.
// All rays use the same axes. The second observer is overlaid in its own
// true direction, never translated to line the two target marks up.
import { angle, offset, radians } from './parallax.js'
import { exactRange, signedLength, angularShift } from './sensors.js'
import { residual } from './shipview.js'

const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a) => {
  const d = Math.hypot(...a)
  return a.map((x) => x / d)
}
const limb = (q, b) => {
  if (!b || !q || b === q || b.distance >= q.distance) return null
  const a = offset(q.n, b.n)
  if (a >= Math.PI / 2) return null
  return { disc: b, delta: a - b.half, clearance: Math.sin(a) * b.distance - b.radius }
}
// Lock on to the same foreground body as the observer moves. On a new
// target, prefer the nearest actual obstruction to a near miss.
export function foreground(field, target, keep) {
  if (target.radius) return null
  if (keep) return limb(target, field.byKey.get(keep))
  if (target.shadow?.center) return limb(target, target.shadow.disc)
  let best = null
  for (const b of field.discs) {
    const q = limb(target, b)
    if (!q || q.delta > Math.min(12 * radians, 3 * b.half)) continue
    if (!best || Math.abs(q.delta) < Math.abs(best.delta)) best = q
  }
  return best
}
export function sharedForeground(field, target, fix, key) {
  // A small distant planet can graze the same ray. Prefer the body
  // that eclipses this beacon for at least one of the observers.
  // An optical field can be decorated with neighbouring stars. Its wrapper
  // then differs from both of the original fields, even at the same eye.
  const choice =
    key ||
    target.shadow?.disc?.key ||
    fix?.reference.byKey.get(target.key)?.shadow?.disc?.key ||
    fix?.eye.byKey.get(target.key)?.shadow?.disc?.key
  return foreground(field, target, choice)
}
export function limbView(target, edge, other) {
  // Keep the angular scale constant while tracking across the limb.
  const width = Math.max(Math.abs(edge.delta), Math.abs(other?.delta || 0))
  const cone = Math.min(
    2.5,
    Math.max(width * 3.25, Math.min(edge.disc.half * 0.029, 1.6 * radians), 0.00002),
  )
  return { yaw: target.yaw, pitch: target.pitch, cone }
}

export function comparison(fix, key, edge, live) {
  const detail = residual(fix, key)
  if (!detail) return null
  const { base, target } = detail
  const other = live ? base : target
  const f = live ? fix.reference : fix.eye
  return {
    ...detail,
    live,
    other,
    edge,
    alternate: edge && limb(other, f.byKey.get(edge.disc.key)),
  }
}

const signedAngle = (n) => (n < 0 ? '−' : n > 0 ? '+' : '') + angularShift(n)
const metric = (label, value, key, title) =>
  `<div title="${title}"><dt>${label}</dt><dd data-reading="${key}">${value}</dd></div>`
export function comparePanel(data) {
  if (!data) return ''
  const { travel, difference, turn, target, base, edge, alternate, live } = data
  const q = target.radius ? '至球心' : '至信标'
  return `<section class="ob-parallax">
 <h4><strong>视差</strong>距本地航标　<b data-reading="travel">${exactRange(travel)}</b></h4>
 <dl>
 ${metric((data.observer || '本舰') + q, exactRange(target.distance), 'ship', '当前本舰位置至目标')}
 ${metric('航标' + q, exactRange(base.distance), 'beacon', '本地航标至同一目标')}
 ${metric('距离差', signedLength(difference), 'change', '本舰距离减航标距离')}
 ${metric('方向差', angularShift(turn), 'shift', '两条视线在空间中的夹角')}</dl>
 ${
   edge && alternate
     ? `<div class="ob-fore">${edge.disc.name}　·　${edge.disc.kind}</div>
 <dl>
 ${metric((data.observer || '本舰') + '净距', signedLength((live ? edge : alternate).clearance), 'clear-ship', '目标信标视线与前景球面的净距，负值表示穿入球体')}
 ${metric('航标净距', signedLength((live ? alternate : edge).clearance), 'clear-beacon', '从本地航标看向同一目标，负值表示穿入球体')}
 ${metric('距边缘', signedAngle(edge.delta), 'gap', '当前视点到轮廓的角距。负值表示信标受挡')}
 </dl>`
     : ''
 }
 </section>`
}
export function limbLabel(edge, compare) {
  if (!edge) return ''
  const gap = Math.abs(edge.clearance)
  const label = edge.clearance < 0 ? '遮入' : '净空'
  const size = gap < 1 ? Math.round(gap * 100) * 10 + ' m' : exactRange(gap)
  const ghost = compare?.alternate && compare.travel > 0
  return (
    `<strong>${edge.disc.name}</strong><span>${label}　${size}　·　${angle(edge.delta)}</span>` +
    (ghost ? `<i>虚线　${compare.live ? '航标' : compare.observer || '本舰'}轮廓</i>` : '')
  )
}

// Calculate the part of a small circle inside the camera's diagonal cone.
// The haversine form is stable even for milliarcsecond fields.
export function arcPoints(view, disc) {
  const gamma = offset(view.f, disc.n),
    half = disc.half
  const radius = Math.atan2(0.5 * Math.hypot(view.width, view.height) + 2, view.focal)
  if (Math.abs(gamma - half) > radius) return []
  const h = Math.sin(half),
    c = Math.cos(half)
  const tangent = cross(disc.n, view.f)
  const sg = Math.hypot(...tangent)
  const hav = (x) => Math.sin(0.5 * x) ** 2
  const extent =
    sg < 1e-15
      ? Math.PI
      : 2 *
        Math.asin(Math.sqrt(Math.max(0, Math.min(1, (hav(radius) - hav(gamma - half)) / (sg * h)))))
  const up = sg < 1e-15 ? view.u : unit(tangent)
  const right = cross(up, disc.n)
  const points = []
  const count = Math.max(36, Math.ceil(64 * extent))
  for (let i = 0; i <= count; i++) {
    const t = extent * ((i * 2) / count - 1)
    const a = h * Math.cos(t),
      b = h * Math.sin(t)
    const n = disc.n.map((v, j) => c * v + a * right[j] + b * up[j])
    const p = view.project(n)
    if (p) points.push(p)
  }
  return points
}

function trace(ctx, view, b, ghost) {
  const points = arcPoints(view, b)
  if (!points.length) return
  ctx.beginPath()
  for (const p of points) ctx.lineTo(p.x, p.y)
  ctx.setLineDash(ghost ? [8, 6] : [])
  ctx.lineWidth = ghost ? 1.3 : 1.1
  ctx.strokeStyle = ghost ? '#ffcb83' : '#8ff7ffd9'
  ctx.shadowColor = '#010814'
  ctx.shadowBlur = 4
  ctx.stroke()
}
export function traceLimb(ctx, view, edge, data) {
  ctx.save()
  trace(ctx, view, edge.disc, false)
  if (data?.alternate && data.travel > 0) {
    trace(ctx, view, data.alternate.disc, true)
    // Secondary mark only when the two lines of sight resolve separately.
    const p = view.project(data.other.n),
      q = view.project((data.live ? data.target : data.base).n)
    if (
      p &&
      q &&
      Math.hypot(p.x - q.x, p.y - q.y) > 14 &&
      p.x > 5 &&
      p.y > 5 &&
      p.x < view.width - 5 &&
      p.y < view.height - 5
    ) {
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.arc(p.x, p.y, 7, 0, 2 * Math.PI)
      ctx.strokeStyle = '#ffcb83'
      ctx.stroke()
    }
  }
  ctx.restore()
}
