// The ruler measures surface clearance, exactly as reported by the service.
// It does not imply a heading or an unobstructed approach.
import { esc, num, dots, cubic, meter, item, tab, pair, title, jump, note } from './chartkit.js'
import { vehicleSpec } from './capspec.js'
import { shipImg } from './ui.js'
import { fleetData } from './shipdevices.js'
import { millDistance, materials } from './pressorders.js'
import { labelOf } from './fitdata.js'

function ruler(range, limit) {
  const max = Math.ceil((Math.max(range, limit) * 1.05) / 10000) * 10000
  const ship = 10 + (264 * range) / max,
    edge = 10 + (264 * limit) / max
  const gap = limit - range
  const lines = Array.from({ length: 41 }, (_, i) => {
    const x = (i * 6.6 + 10).toFixed(1)
    return 'M' + x + ' 22v' + (i % 10 === 0 ? 10 : i % 2 === 0 ? 6 : 3)
  }).join('')
  return `<div class="pr-scale ${gap < 0 ? 'far' : ''}">
    <div><span>距舰体外缘</span><b>${millDistance(range)}</b></div>
    <svg viewBox="0 0 284 48" role="img" aria-label="当前位置 ${millDistance(range)}，平台半径 ${millDistance(limit)}">
      <rect x="10" y="16" width="264" height="5" fill="#274058"/>
      <rect x="10" y="16" width="${edge - 10}" height="5" fill="#64d2df" opacity=".68"/>
      <path d="${lines}" fill="none" stroke="#6f9bad" stroke-width=".9"/>
      <path d="M${edge} 8v21" stroke="#a5f5ff" stroke-width="1.4"/>
      <path d="M${ship - 5} 4h10l-5 8z" fill="currentColor"/>
      <path d="M${ship} 14v9" stroke="currentColor" stroke-width="2"/>
      <text y="45" x="10">0</text>
      <text y="45" x="142" text-anchor="middle">${dots(max / 2000)}</text>
      <text y="45" x="274" text-anchor="end">${dots(max / 1000)} km</text>
    </svg>
    <div><span>半径 ${millDistance(limit)}</span><strong>${gap < 0 ? '超出 ' : gap ? '余量 ' : '边界内'}${gap ? millDistance(Math.abs(gap)) : ''}</strong></div>
  </div>`
}

export function receiver(s, d) {
  if (s.self.docked) {
    return d.refinery
      ? `<div class="pr-local">${title('本地提炼服务', '可用')}
         ${pair('压缩费用', '0 CR') + pair('气云解压回收率', d.gas + '%')}
         ${note('矿石、虹析岩与冰体都能在此压缩。气云和未压缩的月矿必须交给舰载压缩机。')}
         ${jump('stead', '查看提炼服务', { yardTab: 'mill' }, 'small')}</div>`
      : note('当前泊位没有开放提炼服务。可离港使用舰载平台。')
  }
  const platforms = new Map()
  for (const o of fleetData(s)?.options || []) {
    const a = item(s, o.unit)
    if (!o.near || !o.limit || !o.key || a?.branch !== 'millHead') continue
    if (!platforms.has(o.pilot)) platforms.set(o.pilot, [])
    platforms.get(o.pilot).push(o)
  }
  const parts = Array.from(platforms.values())
    .sort((a, b) => a[0].range - b[0].range)
    .map((group) => {
      const o = group[0],
        h = vehicleSpec(s.catalog, o.hull)
      const table = group
        .map((g) => {
          const a = item(s, g.unit)
          return `<div class="pr-service">
        <span>${materials[a.role]}<small>${labelOf(g.slot || 0)}</small></span>
        <b class="${g.range > g.limit ? 'ct-gold' : ''}">${millDistance(g.limit)}</b>
        <span>${g.seconds} s</span>
      </div>`
        })
        .join('')
      const radius = Math.min(...group.map((g) => g.limit))
      return `<section class="pr-source" data-key="provider-${esc(o.pilot)}">
       <div class="pr-vessel">${shipImg(o.hull)}<div><strong>${esc(h.name)}</strong><small>${esc(h.code)}　/　${esc(o.name)}</small></div></div>
       ${ruler(o.range, radius)}
       <div class="pr-service pr-label"><span>压缩机</span><span>服务半径</span><span>本轮</span></div>
       ${table}
       <div class="ct-pads">${tab('focus', s.selected === o.pilot ? '已选中' : '选中平台', { id: o.pilot }, 'small')}</div>
    </section>`
    })
  if (!parts.length) return ''
  return parts.join('') + note('压缩在本舰完成，队友不接收原料。')
}

export function bayGauge(s) {
  const bay = s.self.oreBay
  if (!bay?.capacity) return ''
  const used = bay.litres || 0,
    limit = bay.capacity * 1000
  return `<div class="pr-gauge">
    ${pair('矿物舱 · ' + dots((100 * used) / limit, 1) + '%', cubic(used) + ' / ' + num(bay.capacity) + ' m³')}
    ${meter((100 * used) / limit)}
    <div>${jump('holds', '打开矿物舱', { holdSlot: 3 }, 'small')}<span>剩余 ${cubic(limit - used)}</span></div>
  </div>`
}
