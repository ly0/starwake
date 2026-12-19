// Two real fields viewed through one wide-angle lens. Their shared camera
// is independent of the zoomed-in parallax scale above the plates.
import { angles, lens, radians } from './parallax.js'
import { lightYears } from './neighbours.js'
const w = 412,
  h = 190
const angle = 52 * radians
const button = (role, label) => `<button type="button" data-opt="${role}" title="${label}">
 <span><b></b><small></small></span>
 <canvas width="${w}" height="${h}"></canvas>
 <span><em></em><strong></strong></span></button>`
export const platePair = `<div class="ob-plates" hidden>
 ${button('here', '返回当前观测点的原视场')}
 ${button('there', '从参照航点观测。预览不会移动飞船。')}
</div>`

export function fieldPlates(root) {
  const panels = Array.from(root.children, (b) => ({
    b,
    ctx: b.querySelector('canvas').getContext('2d'),
    label: b.querySelector('b'),
    status: b.querySelector('em'),
    pose: b.querySelector('small'),
    range: b.querySelector('strong'),
  }))
  const show = (i, source, target, name, view, paint) => {
    const { b, ctx, label, pose, status, range } = panels[i]
    const shadow = target.dark
    const color = i ? '#f9c881' : '#7fe7db'
    label.textContent = (i ? '参照　' : '当前　') + name
    pose.textContent = '52°'
    status.textContent = shadow ? '遮挡 · ' + shadow.name : target.shadow ? '部分遮挡' : '视线通畅'
    status.classList.toggle('covered', !!target.shadow)
    range.textContent = lightYears(target.distance, 6)
    b.dataset.way = source.way
    b.dataset.visibility = shadow ? 'hidden' : target.shadow ? 'partial' : 'clear'
    ctx.save()
    paint(source, view, ctx)
    // Match the measured ray and tint on the instrument. An occulted
    // direction has a broken reticle and receives no catalogue point.
    const p = view.project(target.n)
    ctx.translate(p.x, p.y)
    ctx.shadowBlur = 4
    ctx.shadowColor = '#000d'
    ctx.lineWidth = 1.95
    ctx.strokeStyle = color
    ctx.setLineDash(shadow ? [4, 3] : [])
    ctx.beginPath()
    ctx.arc(0, 0, 10, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    for (const s of [-1, 1]) {
      ctx.moveTo(0, 14 * s)
      ctx.lineTo(0, 23 * s)
      ctx.moveTo(14 * s, 0)
      ctx.lineTo(23 * s, 0)
    }
    ctx.stroke()
    ctx.restore()
  }
  let prev, angleKey, base, serial
  return (active, view, field, q, compare, name, other) => {
    // Keep the measurement unobstructed in a narrow or shallow eyepiece.
    root.hidden = !active || !compare || view.width < 620 || view.height < 475
    if (root.hidden) return null
    const arrow = compare.suns.get(q.remote)
    if (!arrow) {
      root.hidden = true
      return null
    }
    const { yaw, pitch } = angles(q.n.map((x, k) => x + arrow.n[k]))
    const aim = lens(yaw, pitch, angle, w, h)
    return (revision, paint) => {
      if (serial === revision && prev === field && base === compare && angleKey === q.key) return
      serial = revision
      prev = field
      base = compare
      angleKey = q.key
      show(0, field, q, name, aim, paint)
      show(1, compare, arrow, other, aim, paint)
    }
  }
}
