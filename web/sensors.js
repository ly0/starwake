import { angle } from './parallax.js'
import { residual } from './shipview.js'
import { span, kilometre } from './bodylinks.js'

export function signedLength(km) {
  const tensOfMetres = Math.round(Math.abs(km) * 100)
  if (!tensOfMetres) return '0 m'
  const prefix = km < 0 ? '−' : '+'
  if (tensOfMetres < 100) return prefix + tensOfMetres * 10 + ' m'
  return (
    prefix +
    (tensOfMetres / 100).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) +
    ' km'
  )
}

export const angularShift = (radians) => (radians === 0 ? '0″' : angle(radians))
export function exactRange(km) {
  return km.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' km'
}

export function globeComparison(position, key, beacon) {
  const detail = residual(position, key)
  if (!detail) return ''
  const { target, base, difference } = detail
  const row = (
    mode,
    label,
    q,
    selected,
  ) => `<div class="bm-ray ${selected ? 'bm-view' : ''}" data-line="${mode}">
  <span>${label}</span>
  <b title="${exactRange(q.distance)}">${span(q.distance)}</b>
  <b title="${exactRange(q.distance - q.radius)}">${span(q.distance - q.radius)}</b>
  <b>${angle(2 * q.half)}</b></div>`
  return `<div class="bm-ray bm-label"><span>视点</span><span>至球心</span><span>至表面</span><span>视直径</span></div>
  ${row('ship', '本舰', target, !beacon)}
  ${row('beacon', '航标', base, beacon)}
  <div class="bm-shift"><span title="本舰距减航标距">距离差　<b>${signedLength(difference)}</b></span>
  <span title="天体半径">半径　<b>${kilometre(target.radius)}</b></span></div>`
}
