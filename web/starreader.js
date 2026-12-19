import { icon } from './icons.js'
import { stars } from './galaxy.js'
import { KM_AU, separation } from './astrometry.js'
import { angle, heading, radians } from './parallax.js'
import { lightTime } from './lightclock.js'
import { lightYears, baselineReadout } from './neighbours.js'
import { angularShift } from './sensors.js'
import { pixelSpan } from './relaylens.js'

const degrees = (a) => (a > 0 ? '+' : '') + (a / radians).toFixed(3) + '°'
const row = (label, value, type) =>
  `<div><dt>${label}</dt><dd data-solar="${type}">${value}</dd></div>`
const number = (x) =>
  x.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })
// Work in the plane spanned by the two rays. Up is their bisector.
// The line lengths are equal by construction. Only the enclosed angle
// is drawn to scale, even for nearly antipodal directions.
function rayDial(q, atGate) {
  const gateColor = atGate ? '#7fe7db' : '#f9c881'
  const sunColor = atGate ? '#f9c881' : '#7fe7db'
  const s = Math.sin(q.gap / 2),
    c = Math.cos(q.gap / 2)
  const ends = (r, d) => [36 + d * r * s, 38 - r * c].map((v) => v.toFixed(3))
  const a = ends(30, -1),
    b = ends(30, 1)
  const arc = `M36 38 L${ends(15, -1)} A15 15 0 0 1 ${ends(15, 1)} Z`
  return `<svg aria-hidden="true" class="ob-ray-dial" width="72" height="48" viewBox="0 0 72 48">
  <path d="M6 38 A30 30 0 0 1 66 38 M36 4V43 M3 38H69" fill="none" stroke="#88aecc65" stroke-dasharray="1 3" />
  <path d="${arc}" fill="#e3ac5826" stroke="#ffcf8370" stroke-width=".85" />
  <path d="M36 38 L${a}" stroke="${gateColor}" stroke-dasharray="${q.gate.shadow?.full ? '2 2' : 'none'}" />
  <path d="M36 38 L${b}" stroke="${sunColor}" stroke-dasharray="${q.dark ? '2 2' : 'none'}" />
  <path transform="translate(${a})" d="M0 -3.4L3.4 0 0 3.4 -3.4 0Z" fill="#132534" stroke="${gateColor}" stroke-width="1.5" />
  <circle cx="${b[0]}" cy="${b[1]}" r="2.9" fill="${sunColor}" />
  <circle cx="36" cy="38" r="2.5" fill="#bfcee7" /></svg>`
}

const receiverButton = `<button type="button" class="ob-to-far" data-opt="far" title="看对侧星系的主星、接收门和空间站 [G]">${icon('optical', 15)}<b>观测接收端</b><kbd>G</kbd></button>`
export function starLink(q, atGate = false) {
  if (!q.gate)
    return `<p class="ob-link">${q.direct ? '已在通往此星系的星门航区内。' : '没有直达星门。可从星图查看中转路线。'}</p>`
  const other = atGate ? q : q.gate
  const range = atGate
    ? row('至对侧主星', lightYears(q.distance, 6), 'remote')
    : row('至本地门址', separation(q.gate.distance / KM_AU), 'door')
  const target = atGate ? '主星' : '门址'
  return `<section class="ob-link">
  <button data-object="${other.key}" title="切换目标 · ${other.name}">${icon(atGate ? 'siphon' : 'gate', 14)}${other.name}${icon('right', 11)}</button>
  <div class="ob-rays" title="两条视线的实际夹角。菱形是本地门址，圆点是对侧主星。青色为当前目标。线长不代表距离。">
    ${rayDial(q, atGate)}
    <dl>${range}${row('三维夹角', angle(q.gap), 'gap')}</dl>
  </div>
  <p>${target}${other.shadow?.full ? ' · 遮挡' : '　'}　方位 ${heading(other.yaw)}　仰角 ${degrees(other.pitch)}</p>
  </section>${atGate ? receiverButton : ''}`
}
export const openHorizon = (q) =>
  q?.spectral === 5
    ? `<button type="button" class="ob-black-hole" data-opt="horizon" title="从当前观测点重建吸积盘和光路">${icon('lensHole', 16)}<span>黑洞观测</span>${icon('right', 14)}</button>`
    : ''
export function starInfo(q, field, pair, ref, options) {
  const range = baselineReadout(pair)
  const a = stars[field.id]
  const title = q.dark ? '完全遮挡' : q.shadow ? '部分遮挡' : '视线通畅'
  const state = q.shadow
    ? `<div class="ob-occlusion">前景　<button data-object="${q.shadow.disc.key}">${q.shadow.disc.name}</button><p>虚线标记为星历方向。换个观测点可以重新检查视线。</p></div>`
    : ''
  const gateInfo = starLink(q)
  return `<div class="ob-id ob-stellar" style="--lit:${q.tint}">
   <span>${icon('siphon', 15)}${q.kind}　·　${q.grade}</span><h2>${q.name}</h2>
   <p>${q.region}　/　${q.group}</p>
   <div class="ob-status ${q.shadow ? 'eclipse' : ''}">${title}</div>
   ${openHorizon(q)}
   <h3 data-solar="distance">${lightYears(q.distance, 6)}</h3>
   <p>至主星中心　·　${number(q.distance / KM_AU)} AU</p>
 </div>
 ${state}${gateInfo}
 ${q.direct ? receiverButton : ''}
 <section class="ob-parallax ob-pair">
  <h4><strong>视差</strong>比较两个观测点</h4>
  <label>参照<select aria-label="视差参照航点"><option value="-1" ${ref < 0 ? 'selected' : ''}>${a.name}主星中心</option>${options}</select></label>
  <dl>
    ${row('视点相距', range.span, 'baseline')}
    ${row('至主星距离差', range.delta, 'difference')}
    ${row('方向差', angularShift(pair.turn), 'parallax')}
  </dl>
  <button data-opt="limb" title="查看两个观测点的主星方位 [L]">${icon('optical', 14)}<span>对比视线</span><kbd>L</kbd></button>
 </section>
 <dl>
   ${row('主星间距', lightYears(q.stellar, 6), 'stars')}
   ${row('真空光行时', lightTime(q.distance), 'light')}
   ${row('方位角', heading(q.yaw), 'bearing')}
   ${row('仰角', degrees(q.pitch), 'pitch')}
   ${row('视直径', angle(2 * q.half), 'diameter')}
   ${row(q.spectral === 5 ? '阴影半径' : '模型半径', q.radius.toLocaleString('en-US') + ' km', 'radius')}
 </dl>
 <p class="ob-extra">距离差为当前距离减去参照距离。参照选主星中心时，方位取星图上的几何方向，不判定遮挡。主星间距量到两颗主星的中心。图像根据星历和模型半径重建。${q.spectral === 4 ? '双星以一个等效光球呈现。' : q.spectral === 5 ? '吸积盘沿弯曲光线重建。' : ''}</p>`
}
export function solarStatus(dialog, q, view, labels, before, flight, alternate, skim, fallback) {
  const bar = dialog.querySelector('.ob-acquire')
  bar.hidden = !labels
  const button = bar.querySelector('button')
  const pixels = 2 * Math.tan(q.half) * view.focal
  const p = view.project(q.n)
  const out = !p || p.x < 0 || p.y < 0 || p.x > view.width || p.y > view.height
  const stage = q.dark
    ? 'blocked'
    : out
      ? 'out'
      : pixels < 1
        ? 'point'
        : fallback
          ? 'outline'
          : 'disc'
  const label = before ? '原取景' : q.dark ? '更换视点' : '放大主星'
  button.hidden = !before && q.dark && alternate == null
  button.dataset.opt = q.dark && !before ? 'elsewhere' : 'resolve'
  button.title = q.dark && !before ? '从视线通畅的航点预览' : label + ' [B]'
  button.querySelector('span').textContent = label
  bar.querySelector('small').textContent = q.dark
    ? '遮挡 · ' + q.dark.name
    : flight
      ? '调焦中'
      : out
        ? '目标在视场外'
        : pixels < 1
          ? '未分辨 · 星点'
          : fallback
            ? '轮廓'
            : q.spectral === 5
              ? '星表阴影'
              : '星表光球'
  bar.querySelector('b').textContent = q.dark ? '' : angle(2 * q.half) + '　' + pixelSpan(pixels)
  bar.classList.toggle('ob-closeup', before)
  bar.classList.toggle('ob-blind', !!q.dark)
  Object.assign(bar.dataset, {
    stage,
    focus: flight ? 'moving' : before ? 'close' : 'normal',
    pixels: String(pixels),
    angle: String(view.cone),
  })
  const item = dialog.querySelector('.ob-pair button')
  item.setAttribute('aria-pressed', String(!!skim))
  item.querySelector('span').textContent = skim ? '原取景' : '对比视线'
}

export function baselineCaption(pair, source) {
  const { span } = baselineReadout(pair)
  return `<strong>${angularShift(pair.turn)}</strong><span>基线　${span}</span><i>参照　${source}${pair.shadow ? ' · 遮挡' : ''}</i>`
}
// Plot the second observation as a direction, not an additional object.
// All construction strokes are on the same tangent plane as the image.
export function tracePair(ctx, view, q, pair) {
  const p = view.project(q.n),
    other = view.project(pair.base)
  if (!p || !other || other.x < 0 || other.x > view.width || other.y < 0 || other.y > view.height)
    return
  const x = other.x,
    y = other.y
  const dx = x - p.x,
    dy = y - p.y,
    span = Math.hypot(dx, dy)
  if (span < 3) return
  const radius = view.focal * Math.tan(pair.half)
  const warm = '#f3c481'
  ctx.save()
  ctx.shadowColor = '#010b19'
  ctx.shadowBlur = 4
  const ax = dx / span,
    ay = dy / span
  ctx.strokeStyle = '#e9c999be'
  ctx.setLineDash([4, 5])
  ctx.beginPath()
  if (span > 46) {
    ctx.moveTo(p.x + ax * 18, p.y + ay * 18)
    ctx.lineTo(x - ax * 15, y - ay * 15)
  }
  ctx.stroke()
  ctx.strokeStyle = warm
  if (radius > 5 && radius < 2 * view.width) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.setLineDash(pair.shadow ? [3, 3] : [])
  ctx.beginPath()
  ctx.arc(x, y, 10, 0, Math.PI * 2)
  for (const s of [-1, 1]) {
    ctx.moveTo(x + s * 6, y)
    ctx.lineTo(x + s * 17, y)
    ctx.moveTo(x, y + s * 6)
    ctx.lineTo(x, y + s * 17)
  }
  ctx.lineWidth = 1.3
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = warm
  ctx.textAlign = 'center'
  ctx.font = '500 12px "PingFang SC",sans-serif'
  if (span > 60)
    ctx.fillText(pair.shadow ? '参照 · 遮挡' : '参照方向', x, y + (y > view.height - 93 ? -29 : 34))
  if (span > 132) {
    const mx = 0.5 * (x + p.x) - ay * 19,
      my = 0.5 * (y + p.y) + ax * 19
    ctx.fillStyle = '#f5e5ca'
    ctx.fillText(angularShift(pair.turn), mx, my)
  }
  ctx.restore()
}
