import { icon, escapeHTML as esc } from './icons.js'
import { stars } from './galaxy.js'
import { placeName } from './lightyear.js'
import { separation } from './astrometry.js'
import { chargeLedger } from './drivepower.js'

const waitText = (frames) => (frames ? (frames / 5).toFixed(1) + ' s' : '无需等待')
function fragment(forecast, showing) {
  const { total, peak, waiting, rows } = forecast
  const summary = `<summary>${icon('energy', 14)}航线电容 <small>单段最高 ${peak} 点</small></summary>`
  const cards = rows
    .map((row) => {
      const { id, from, to, cost, i, au } = row
      const origin = esc(placeName(id, from)),
        destination = esc(placeName(id, to))
      return `<button type="button" data-nav="preview" data-id="${i}" data-max="${cost > 0 && cost === peak}" data-cost="${cost}" title="${origin} → ${destination}，点此在轨道图中测距">
   <span><b>${esc(stars[id].name)}</b>${separation(au)}<i>${cost ? '−' + cost : '免费'}</i></span>
   <span>${origin} ${icon('right', 13)} ${destination}</span>
   <span class="dc-reserve">预计余量 ${row.current} → ${row.landed}<small>${waitText(row.hold)}</small></span>
  </button>`
    })
    .join('')
  return `<details class="dc-schedule" ${showing ? 'open' : ''}>${summary}
  <section>
  <p>${rows.length} 段折航 · 合计 ${total} 点　${waiting ? '充能约 ' + waitText(waiting) : '无需等待'}</p>
  ${cards}
  <p>按当前电量、标准校准和自动导航估算。折航途中会回充，过门免耗。上方航时另加等待时间。</p>
  </section>
 </details>`
}
export function routeEnergy(ship, selected, showing) {
  const model = chargeLedger(ship, selected)
  return model?.rows.length ? fragment(model, showing) : ''
}
export function refreshEnergy(node, ship, selected) {
  if (!node?.open) return
  const model = chargeLedger(ship, selected)
  if (!model?.rows.length) return
  const body = document.createElement('template')
  body.innerHTML = fragment(model, true)
  const updates = body.content.querySelectorAll('p,.dc-reserve')
  node.querySelectorAll('p,.dc-reserve').forEach((v, n) => {
    if (updates[n] && v.innerHTML !== updates[n].innerHTML) v.innerHTML = updates[n].innerHTML
  })
}
