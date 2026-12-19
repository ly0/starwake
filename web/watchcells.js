import { icon } from './icons.js'
import { writeReading } from './ui.js'
import { warrant } from './mandate.js'

export function paintShading(n, plan, s, e, w) {
  const style = plan?.shading
  if (!w && style && style !== 'none') w = warrant(s, e)
  let tone
  if (w && style === 'identity') tone = w.tone
  if (w && style === 'permit' && !w.blocked)
    tone = w.risk ? '#88b6ed' : w.right && !w.hostile ? '#63e7f8' : '#83ebba'
  if (w?.pressure && style === 'incoming')
    tone = ['active', 'inbound'].includes(w.pressure) ? '#ff786b' : '#ffcf73'
  if (n._shading === tone) return
  n._shading = tone
  if (tone) {
    n.dataset.shading = 'true'
    n.style.setProperty('--row-light', tone)
  } else {
    delete n.dataset.shading
    n.style.removeProperty('--row-light')
  }
}
import { fieldInfo, measurement, formatMeasurement } from './watchplan.js'
// The default single speed column stays available alongside personal grids.
// Cells are reused each scene tick. Sorting, drag-resizing and switching
// plans do not discard the current row unless its structure changes.
export function paintReadings(cells, plan, s, e) {
  if (!cells.childElementCount) {
    for (const key of plan.fields) {
      const cell = document.createElement('span')
      cell.dataset.reading = key
      cell.title = fieldInfo[key].title
      cells.append(cell)
    }
  }
  for (let i = 0; i < plan.fields.length; i++) {
    const key = plan.fields[i]
    const raw = measurement(key, s, e)
    const cell = cells.children[i]
    const value = formatMeasurement(key, raw)
    if (writeReading(cell, value)) {
      if (key === 'family' || key === 'model' || key === 'length') {
        const meta = fieldInfo[key]
        cell.title = meta.label + ' · ' + value + (meta.unit && value !== '—' ? ' ' + meta.unit : '')
      }
    }
    const tone =
      value === '—'
        ? 'none'
        : key === 'radial' && Math.abs(raw) >= 0.5
          ? raw < 0
            ? 'near'
            : 'away'
          : key === 'speedChange' && Math.abs(raw) >= 0.5
            ? raw < 0
              ? 'brake'
              : 'burn'
            : key === 'integrity' && raw < 50
              ? 'low'
              : ''
    const legal =
      key === 'permit'
        ? { 允许: 'cleared', 双边: 'shared', 保护: 'civil', 受限: 'none' }[value]
        : key === 'attention'
          ? { 攻击: 'low', 在途: 'low', 锁定: 'notice', 追踪: 'notice' }[value]
          : key === 'pursuit' && value !== '—'
            ? 'civil'
            : null
    const next = legal || tone
    if (cell.className !== next) cell.className = next
  }
}
export function fieldHeaders(plan) {
  const button = (key) => {
    const movable = plan.fields.includes(key)
    const f = fieldInfo[key],
      active = key === plan.sort
    const note = active ? (plan.ascending ? '升序' : '降序') : '点击排序'
    const unit = f.unit && key !== 'distance' ? `<span class="watch-unit">${f.unit}</span>` : ''
    return `<button data-order="${key}" type="button" ${movable?'draggable="true"':''} aria-label="${f.label} ${f.unit} · ${note}" aria-pressed="${active}" title="${f.title} · ${note}${movable?' · 拖动调整列序':''}"><span>${f.short}${unit}</span>${active ? icon(plan.ascending ? 'up' : 'down', 11) : ''}</button>`
  }
  return `<span>类</span>${button('name')}${button('distance')}<div class="readings">${plan.fields.map(button).join('')}</div>`
}
export function changeOrder(plan, key) {
  if (!['name', 'distance', ...plan.fields].includes(key)) return
  plan.ascending =
    key === plan.sort
      ? !plan.ascending
      : !['stock', 'length', 'integrity', 'shield', 'driveSpeed', 'speed'].includes(key)
  plan.sort = key
}
