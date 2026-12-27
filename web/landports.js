import { occupancy } from './landtitle.js'
import { district, padCode } from './landingnames.js'
import {
  esc, num, when, pair, title, note, pads, tab, jump, quote, item, names, loadOf, stars,
} from './chartkit.js'

export const openForWork = (q, b) =>
  !q.district || (q.district.opened > 0 && q.district.opened <= b.time)

// A primary body's survey chart is in radians. The industry chart's
// coordinates run east and south on a 10000 by 10000 rectangular map.
function point(d, i) {
  const [lat, lon] = d.areas[d.pads?.[i] ?? i].at
  return [Math.round(5000 + lon * 5000 / Math.PI), Math.round(5000 - lat * 10000 / Math.PI)]
}
export function locateStation(v, q, i) {
  const at = point(q.district, i)
  Object.assign(v, { districtSlot: i, globe: 'off', mapAnchor: at, mapZoom: 4 })
}
export function nearestSite(d, project, x, y) {
  let best = 22, site = -1
  for (const i of d.areas.keys()) {
    const [cx, cy] = project(point(d, i))
    const gap = Math.hypot(cx - x, cy - y)
    if (gap < best) {
      best = gap
      site = i
    }
  }
  return site
}
export function surveyDots({ ring, text, line, w, h }, d, v, project) {
  const drawn = []
  for (const i of d.areas.keys()) {
    const [x, y] = project(point(d, i))
    if (x < 0 || y < 0 || x >= w || y >= h) continue
    const station = d.stations[i]
    const color = !station ? '#c2d2df' : station.ready > v.board.time ? '#ffb764' : '#58f3cc'
    const active = i === (d.pads?.[v.districtSlot] ?? v.districtSlot)
    if (active) ring(x, y, 20, '#123848ad', color, 1)
    ring(x, y, 10, '#081626', color, 1.4)
    line(color, 1.6, x - 4, y + 4, x - 4, y - 4, x + 4, y - 4, x + 4, y + 4)
    if (station) line(color, 2, x - 4, y, x + 4, y)
    const flip = x > w - 104
    const left = flip ? x - 93 : x + 15
    let top = y < 38 ? y + 25 : y - 25
    for (const b of drawn)
      if (Math.abs(b.left - left) < 80 && Math.abs(b.top - top) < 17) top += 20
    top = Math.max(14, Math.min(top, h - 6))
    drawn.push({ left, top })
    const caption = padCode(i) + '  ' + district(d, i)
    text(caption, left, top, color, 'bold 12px system-ui', 'left')
  }
}

function stationTitle(d, i, b) {
  const base = d.stations[i]
  if (!base) return '待建'
  return base.ready <= b.time ? '通航' : '施工'
}
function degrees(value, positive, negative) {
  return (Math.abs(value) * 180 / Math.PI).toFixed(2) + '°' + (value < 0 ? negative : positive)
}
export function portList(s, v, b, q) {
  const d = q.district, slot = d.pads[v.districtSlot] || 0
  const cc = item(s, q.center)
  const atHome = q.sector === q.here
  const kind = q.sector < 4096 && stars[q.sector].security === 0 ? 6833 : 6834
  const label = kind === 6833 ? '轨道吊港' : '轨道海关'
  const amount = b.docked ? loadOf(b.stock, q.center)
    : loadOf(b.cargo, q.center) + (s.self.class === 5 ? loadOf(q.rack, q.center) : 0)
  const block = d.reason || (!atHome ? '需要到达该星系' : !amount ? '请备好指挥中心' : '')
  const selected = d.stations[slot]
  const stage = stationTitle(d, slot, b)
  const places = d.areas.map(({at, h}, i) => {
    const p = d.stations[i]
    const status = stationTitle(d, i, b)
    return `<button type="button" class="ct-landing-row" data-do="ct" data-cmd="landDistrict"
        data-meta='${JSON.stringify({slot: i})}' aria-pressed="${slot === i}" aria-label="${padCode(i)} ${district(d, i)} ${status}">
      <span>${padCode(i)}</span><span><b>${district(d, i)}</b>
      <small>${degrees(at[0], 'N', 'S')}　${degrees(at[1], 'E', 'W')}　${Math.round(h)} m</small></span>
      <em data-status="${status}">${p && p.ready > b.time ? when(s,p.ready,'核对中') : status}</em></button>`
  }).join('')
  const bus = d.orbit ? esc(d.label) : '尚未部署'
  return `<div class="ct-card ct-orbit-card">
    ${title('军团登陆站', openForWork(q,b) ? d.title.berthOK ? '地表已通航' : '公共港限行' : '仅可野外着陆')}
    ${occupancy(q)}
    ${pair(jump('stead', '管理' + label, {product: kind, planetRef: q.planet}, 'small text'), bus)}
    ${d.orbit ? pair('轨道控制',esc(d.operator || '中立托管') + (d.above ? ' · 在线' : ' · 未就绪')) : ''}
    ${note(esc(d.reason || ''), d.allowed ? '' : 'caution')}
  </div>
  <div class="ct-landing-grid">${places}</div>
  <div class="ct-card ct-site-order">
    ${title(padCode(slot) + '　' + district(d, slot), stage)}
    ${selected && d.title.annex ?
      pads(quote('增设登陆分站','buildLanding',{slot,mode:'annex',ticket:d.orbit},q.center,'primary',block)) +
      note('三个选址均已占用。消耗 1 座指挥中心，在这里共用跑道，独立生产。') : ''}
    ${selected ? pair('运营军团',esc(d.banners[slot])) +
      (stage === '通航' ? pads(tab('landTab', '军团产线', {k:'works',slot}, 'primary'), tab('landTab', q.colony ? '查看个人产线' : '建立个人殖民地', {k:'control'}, 'small'))
        : note('施工期间仍可在野外勘察。'))
      : pair(names(s, q.center), (b.docked ? '本站 ' : '随舰 ') + num(amount)) +
        pads(b.docked && atHome && cc && d.allowed
          ? quote('购买指挥中心','dealer',{count:1,price:cc.price},cc.id,amount?'':'primary') : '',
          quote('部署 ' + padCode(slot),'buildLanding',{slot,ticket:d.orbit || 0},q.center,'primary',block)) +
        note('消耗 1 座指挥中心，施工 ' + d.wait + ' 秒。行星轨道可直接投放，本星系空间站代运费 250 CR。')}
    ${d.stations.slice(3).map((a,j)=>d.pads[j+3] === slot ? pair('分站 #' + a.id,esc(d.banners[j+3])+' · '+stationTitle(d,j+3,b)) : '').join('')}
  </div>`
}
