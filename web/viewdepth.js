// Orthographic map axes. The reference plane is the plane through A
// parallel to the screen. On the default map +Z points toward the eye.
import { stars, lyPerUnit } from './galaxy.js'

export function depthFrame(spin = 0, pitch = 0) {
  const c = Math.cos(spin),
    s = Math.sin(spin),
    t = Math.sin(pitch),
    u = Math.cos(pitch)
  return { x: s * t, y: c * t, z: u, c, s, t, u }
}

export function signedDepth(a, b, frame) {
  return ((b.x - a.x) * frame.x + (b.y - a.y) * frame.y + (b.z - a.z) * frame.z) * lyPerUnit
}

export function starGap(a, b, frame) {
  const x = (b.x - a.x) * lyPerUnit,
    y = (b.y - a.y) * lyPerUnit,
    z = (b.z - a.z) * lyPerUnit
  const across = x * frame.c - y * frame.s
  const north = (y * frame.c + x * frame.s) * frame.u - z * frame.t
  const depth = signedDepth(a, b, frame)
  return { across, north, depth, span: Math.hypot(across, north), distance: Math.hypot(x, y, z) }
}

// Rotate first in the galactic plane and then about the screen's
// horizontal axis. Both targets end up at the same optical depth.
// Of the four equivalent views, favour a short turn and a wide baseline.
export function sideAngles(a, b, spin, pitch, aspect = 1.5) {
  const x = b.x - a.x,
    y = b.y - a.y,
    z = b.z - a.z
  const base = Math.atan2(y, x)
  const plane = Math.hypot(x, y)
  if (!z && !plane) return null
  const diagonal = Math.atan2(1, Math.max(0.4, aspect))
  let best
  for (const angle of [diagonal, -diagonal, Math.PI - diagonal, diagonal - Math.PI]) {
    const ds = Math.atan2(Math.sin(angle - base - spin), Math.cos(angle - base - spin))
    const v = plane * Math.sin(angle)
    const tilt = Math.atan2(-z * (v < 0 ? -1 : 1), Math.abs(v))
    const cost = ds * ds + 1.49 * (pitch - tilt) ** 2
    if (!best || cost < best.cost) best = { spin: spin + ds, pitch: tilt, cost }
  }
  return best
}

const near = [
  '#d7effb',
  '#ffeece',
  '#ffdeb2',
  '#ffcb8e',
  '#ffb578',
  '#ff9f61',
  '#ff8652',
  '#ff7044',
]
const far = ['#d7effb', '#beeaff', '#a3e4ff', '#8cd6ff', '#76c0ff', '#62a6ff', '#618dff', '#6873ed']
export function depthTone(value, bound) {
  const i = Math.min(7, Math.round((7 * Math.abs(value)) / bound))
  return (value < 0 ? far : near)[i]
}
export const depthWord = (value) =>
  Math.abs(value) < 0.0005
    ? '纵深 0.000'
    : (value > 0 ? '前方 ' : '后方 ') + Math.abs(value).toFixed(3)
export function compassHTML(a, b, frame) {
  const pair = starGap(a, b, frame)
  return `<small>相对 ${a.name} · 光年</small><small>直距 ${pair.distance.toFixed(3)}　投影 ${pair.span.toFixed(3)}</small><small>${depthWord(pair.depth)}</small>`
}

// Side section of the line of sight. The dashed semicircle is one
// complete AB length. In a true-size view the two radii coincide.
export const sectionGauge = `<svg class="axial-cut" viewBox="0 0 69 76" role="img" aria-label="视线剖面，A 为原点。B 越靠上，离观察者越近。">
<title>视线剖面 · 上方靠近观察者。虚线半圆的半径等于主星直距，横边是投影，竖边是纵深。</title>
<path d="M16 6V70 M16 38H54" stroke="#517689" fill="none"/>
<path d="M16 9a29 29 0 0 1 0 58" fill="none" stroke="#89b3c6" stroke-dasharray="1 3"/>
<path data-components stroke-width="1.2" fill="#8ee5ed1c"/>
<path data-hypotenuse stroke="#eeffe9" fill="none" stroke-width="1.45"/>
<circle cx="16" cy="38" r="2.6" fill="#85ffcd"/><text x="3" y="41.8" fill="#97ffdd">A</text>
<g data-pointer><circle r="3" fill="#ffce77"/><text x="6" y="3.8" fill="#ffdea2">B</text></g>
</svg>`
function section(el, q) {
  if (!el?.clientWidth || !q.distance) return
  const x = (16 + (29 * q.span) / q.distance).toFixed(2),
    y = (38 - (29 * q.depth) / q.distance).toFixed(2)
  const key = x + ',' + y
  if (el.dataset.vector === key) return
  el.dataset.vector = key
  const fill = el.querySelector('[data-components]')
  fill.setAttribute('d', `M16 38H${x}V${y}`)
  fill.setAttribute('stroke', depthTone(q.depth, q.distance))
  el.querySelector('[data-hypotenuse]').setAttribute('d', `M16 38L${key}`)
  el.querySelector('[data-pointer]').setAttribute('transform', `translate(${key})`)
}

export function reportSpan(root, reference, endpoint, frame) {
  const el = root.querySelector('[data-axial]')
  if (!el) return
  const btn = root.querySelector('[data-nav=faceStars]')
  const q = starGap(stars[reference], stars[endpoint], frame)
  section(root.querySelector('.axial-cut'), q)
  const level = Math.abs(q.depth) < 1e-8
  const top = frame.u > 1 - 1e-14 && Math.abs(frame.s) < 1e-10 && frame.c > 0
  const text = `投影 ${q.span.toFixed(3)}　${depthWord(q.depth)}`
  if (el.textContent !== text) el.textContent = text
  const description = level && !top ? '俯视' : '正侧'
  if (btn.textContent !== description) {
    btn.textContent = description
    btn.title = level && !top ? '恢复俯视，保留测距两端' : '转到正侧，两颗主星离画面同样远'
  }
  const values = { span: q.span, depth: q.depth, length: q.distance }
  for (const [k, v] of Object.entries(values)) if (el.dataset[k] !== String(v)) el.dataset[k] = v
}

// A physical scale for the colour key. Compute it from the stars that
// are actually in the viewport so a group seen from far away remains
// measurable in its own reference plane once the pilot pins A.
export function depthExtent(focus, frame, visible) {
  let max = 0.1
  for (const id of visible) max = Math.max(max, Math.abs(signedDepth(focus, stars[id], frame)))
  const step = 10 ** (Math.floor(Math.log10(max)) - 1)
  return Math.ceil(max / step) * step
}
export function depthLegend(focus, frame, bound, width, hover) {
  const noun = width < 375 ? '' : focus.name
  const num = bound.toFixed(bound >= 10 ? 0 : bound >= 1 ? 1 : 2)
  const marker = hover?.kind === 'system' ? stars[hover.id] : null
  const cursor = marker
    ? `<b style="left:${(Math.max(0, Math.min(1, 0.5 + (0.5 * signedDepth(focus, marker, frame)) / bound)) * 100).toFixed(2)}%"></b>`
    : ''
  return `<span class="map-depth" data-depth-limit="${bound}" title="以 ${focus.name} 为零，颜色表示与参照星系相对的视线纵深。金色为航线。">${noun}<em>后</em><span>${cursor}</span><em>前</em>±${num} ly</span>`
}
