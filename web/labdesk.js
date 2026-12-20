import { stars, regions } from './galaxy.js'
import { labRegion, isolated } from './reach.js'
import { go, dots, esc, learn, names, note, pads, tab, title } from './chartkit.js'

// A tactical projection uses current entities. There are no markers for
// removed crates, other pilots' destinations, or unrevealed contents.
export function labDesk(s, r, chosen) {
  const a = r.lab
  const base = s.entities.find((e) => e.kind === 'beacon' && e.variant === (a.relay ? 9411 : 9410))
  const dotsOnGrid = (r.vaults || []).flatMap((v) => {
    const e = s.entities.find((v2) => v2.id === v.id)
    return e ? [{ v, e }] : []
  })
  // Use a fixed scale so that a distant ship cannot collapse four controls
  // onto the same pixel. The outward bearing is retained at the edge.
  const k = 6.25
  const scale = Math.max(1, (Math.abs(s.me.x) * k) / 151, (s.me.y * k) / 98, (-s.me.y * k) / 67)
  const me = { x: s.me.x / scale, y: s.me.y / scale, z: s.me.z }
  const east = (e) => +(160 + e.x * k).toFixed(1)
  const north = (e) => +(109 - e.y * k).toFixed(1)
  const labelX = (e) => east(e) + Math.sign(e.x) * 24
  const location = (e, label = false) =>
    `left:${(label ? labelX(e) : east(e)) / 3.2}%;top:${north(e) / 1.84}%`
  const pins = dotsOnGrid
    .map(({ e, v }) => {
      const c = v.open ? '#96f3be' : v.busy ? '#ffd08b' : '#a1dceb'
      return `<g transform="translate(${east(e)} ${north(e)})">
      <line x2="${labelX(e) - east(e)}" stroke="${c}"/>
      <path d="M-3 0L0 -3L3 0L0 3Z" fill="${c}"/></g>`
    })
    .join('')
  const focus = dotsOnGrid.find((d) => d.v.id === chosen?.id)
  const aim = focus
    ? `<line x1="${east(me)}" y1="${north(me)}" x2="${east(focus.e)}" y2="${north(focus.e)}" stroke="#bce7e4" stroke-dasharray="3 4"/>`
    : ''
  const marks = dotsOnGrid
    .map(({ e, v }) => {
      const state = v.open ? 'open' : v.busy ? 'busy' : v.tries === 1 ? 'warn' : ''
      const tag = String(v.index + 1).padStart(2, '0')
      return `<span style="${location(e, true)}" title="${esc(v.name)}　${dots(v.gap, 2)} km">${tab('focus', tag, { id: v.id }, 'small ' + state + (v.id === chosen?.id ? ' active' : ''))}</span>`
    })
    .join('')
  const plate = base
    ? `<span class="lab-main" style="${location(base)}" title="跟随厂区镜头">${tab('pilot', `<img alt="${esc(base.name)}" src="/art/soundings/${base.variant}.webp">`, { id: base.id, kind: 'focusTarget' }, 'small')}</span>`
    : ''
  const ring = 5 * k
  const sight = `<div class="lab-sight">
  <svg viewBox="0 0 320 184" aria-hidden="true">
  <g stroke="#47839a" stroke-width=".7" opacity=".6" fill="none">
    <path d="M0 109H320 M160 0V184"/>
    <circle cx="160" cy="109" r="${ring}"/>
    <circle cx="160" cy="109" r="${ring * 2}"/>
    ${base ? dotsOnGrid.map(({ e }) => `<line x1="${east(base)}" y1="${north(base)}" x2="${east(e)}" y2="${north(e)}"/>`).join('') : ''}
  </g>
  ${aim}${pins}
  <path transform="translate(${east(me)} ${north(me)})" d="M0 -6 L5 4 L0 2 L-5 4Z" stroke="#063f53" fill="#eafaff"/>
  <g fill="#8ab6c5" font-size="10"><text x="10" y="16">本舰 ▲ ${scale > 1 ? '图外' : ''}</text><text x="10" y="175">环距 ${dots(Math.round(ring / k))} km</text>
   <text x="309" y="175" text-anchor="end">水平投影</text></g>
  </svg>${plate}${marks}</div>`
  const current = focus ? `${dots((focus.e.z || 0) - (me.z || 0), 2)} km` : '—'
  const sheets = a.line.map((id, i) => learn(id, ['合成', '标准', '精制', '强效'][i], 'small')).join('')
  return `<section class="ct-laboratory" data-band="${a.mist}">
   ${title('厂区定位', `已取走 ${a.taken}　损毁 ${a.lost}　剩余 ${dotsOnGrid.length}`)}
   ${sight}
   <div class="lab-key"><span>◆ 密封</span><span>占用</span><span>已解封</span><span>高差 ${current}</span></div>
   ${!r.open ? note('先解除两波警戒，再锁定舱体。' + (r.linkKm ? '' : '本舰缺少档案或双频分析仪。'), 'alert') : ''}
   ${!r.decode ? title('本区可能出产', learn(a.mist, names(s, a.mist), 'small text')) + pads(sheets) : ''}
   </section>`
}

// Only use the permanent gate graph. This projection never queries or
// infers the activity of a remote system. A shorter trip can be riskier.
let origin = -1,
  districts
export function labHops(home, mist) {
  const index = mist - 8465
  if (index < 0 || index > 7 || !stars[home]) return []
  if (home !== origin) {
    const distance = new Int32Array(stars.length).fill(-1)
    const open = [home]
    distance[home] = 0
    const choices = new Map()
    for (const id of open) {
      const star = stars[id]
      for (const next of star.links) {
        if (distance[next] >= 0) continue
        distance[next] = distance[id] + 1
        open.push(next)
      }
      if (!labRegion(star)) continue
      const key = 2 * star.region + Number(labRegion(star, true))
      if (!choices.has(key)) choices.set(key, { id, jumps: distance[id] })
    }
    origin = home
    districts = [...choices.values()]
  }
  return districts.filter(({ id }) => stars[id].region % 8 === index)
}
export function labDestinations(s, a) {
  const mist = a.stats?.labGas
  if (!mist) return ''
  const star = s.scene?.sector
  if (!star || isolated(star.orbit)) return note('离开渊海或深渊后，可在星图查看产地和所需跳数。')
  const options = labHops(star.id, mist)
  const rows = options
    .map(({ id, jumps }) => {
      const district = stars[id]
      const low = district.security > 0
      const target = go('map', esc(district.name) + '　↗', { tab: 'planner', item: id }, 'small text')
      return `<div class="lab-run" data-run="${id}">
    <span class="${low ? 'ct-gold' : 'ct-bad'}">${low ? '低安' : '零安'} ${district.security.toFixed(1)}</span><span>${esc(regions[district.region].name)}</span>
    ${target}<span>${jumps > 0 ? jumps + ' 跳' : '本地'}</span></div>`
    })
    .join('')
  return `<section class="lab-regions" data-lineage="${mist}">${title('配方勘探', names(s, mist))}${rows}
  ${note('各星域按常规星门取最近的候选星系。当地信号随时间变化，途中可能经过危险区域。')}</section>`
}
