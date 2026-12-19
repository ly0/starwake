import {shelterAt,seaChart,outerDigits} from './reach.js'
import {
  stars,wayAt,portAt,
  regions,
  groups,
  gateDest,
  gateType,
  starTints,
  stationName,
  orbitalCode,
  bodyCode,
  pigments,
} from './galaxy.js'
import { KM_AU, separation } from './astrometry.js'
import { delta, dot, unit, waypoint, distance, celestialPaths, cross } from './orbitalframe.js'
import { grade } from './ui.js'
import { icon, gateSymbol } from './icons.js'
import { button, go } from './controls.js'

// A profile through the Sun and both endpoints. The projection axis follows
// the full 3D transfer, not a horizontal chord of a top-down map. The star
// is always above the baseline. All rows can share one scale, even though
// their views have independent orientations.
export function transferFrame(a, from, to) {
  const start = waypoint(wayAt(a,from)),
    end = waypoint(wayAt(a,to))
  const leg = delta(end, start),
    km = distance(leg)
  const right = km ? unit(leg) : unit(start)
  // The triple product also keeps a near-radial leg perpendicular
  // when the Sun is many millions of kilometres beyond both endpoints.
  const starward = cross(right, cross(start, right))
  const down =
    distance(starward) > 1e-5
      ? unit(starward)
      : unit(cross(right, Math.abs(right[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]))
  const vector = (p) => [dot(p, right), dot(p, down)]
  return { km, vector, point: (p) => vector(delta(p, start)) }
}

const fixed = (n) => +n.toFixed(4)
const nice = (n) => {
  const ten = 10 ** Math.floor(Math.log10(n))
  return ten * (n >= ten * 5 ? 5 : n >= ten * 2 ? 2 : 1)
}
const projectionCache = new Map()
export function transferSheet(a, from, to) {
  if (from === to) return ''
  return sheet(a, from, to, distance(delta(waypoint(wayAt(a,to)), waypoint(wayAt(a,from)))))
}

function sheet(a, from, to, span) {
  const key = [a.id, from, to, span].join('/')
  if (projectionCache.has(key)) return projectionCache.get(key)
  const frame = transferFrame(a, from, to)
  const k = 520 / span,
    left = 300 - (frame.km * k) / 2,
    right = 600 - left,
    y = 47
  const project = (p) => {
    const [u, v] = frame.point(p)
    return [fixed(left + u * k), fixed(y + v * k)]
  }
  const [cx, cy] = project([0, 0, 0])
  const outline = []
  const deep=!!shelterAt(a.id,to), chart=deep?seaChart(6694):a
  const e = chart?celestialPaths(chart):{paths:[]}
  const dots = []
  for (const [i, p] of e.paths.entries()) {
    if (p.radius * k < 0.65) continue
    const [x, z] = project(p.center)
    const [u, v] = frame.vector(p.a),
      [t, r] = frame.vector(p.b)
    const axis = [u * k, v * k, t * k, r * k, x, z].map(fixed)
    outline.push(
      `<circle r="1" vector-effect="non-scaling-stroke" transform="matrix(${axis.join(' ')})"/>`,
    )
    const [px, py] = project(e.bodies[i])
    if (px < 0 || py < 0 || px > 600 || py > 88) continue
    const w = chart.ways[i + 5]
    dots.push(
      `<circle cx="${px}" cy="${py}" r="${i < chart.planets ? 2.2 : 1.2}" fill="${pigments[w[4]] || '#91a7bc'}"><title>${deep?'沉舟海':a.name} ${deep?outerDigits[w[2]]+(w[3]?'-'+w[3]:''):bodyCode(w)}</title></circle>`,
    )
  }
  const star =
    cy > -20 && cx > -20 && cx < 620
      ? `<g transform="translate(${cx} ${cy})" fill="${deep?'#8cceff':starTints[a.star]}"><circle r="18" opacity=".09"/><circle r="9" opacity=".22"/><circle r="3.7"/><path d="M-36 0h72" stroke="currentColor" opacity=".43"/></g>`
      : ''
  const km = span / KM_AU < 0.07
  const mark = nice((span / (km ? 1 : KM_AU)) * 0.22),
    width = mark * (km ? 1 : KM_AU) * k
  const dx = width / 5
  const ticks = []
  for (let i = 0; i < Math.ceil(600 / dx); i++)
    ticks.push(`M${fixed(20 + dx * i)} 85v-${i % 5 === 0 ? 8 : 3}`)
  const ink = `<svg class="freight-segment" viewBox="0 0 600 88" aria-label="${deep?'沉舟海':a.name} · ${separation(frame.km / KM_AU)}">
        <g stroke="#609cba" stroke-opacity=".37" fill="none" stroke-width=".8">${outline.join('')}</g>
        ${star}${dots.join('')}
        <path stroke="#c6dfef" opacity=".32" d="M0 ${y}h600" stroke-dasharray="1 5"/>
        <g stroke="#87d9ff" fill="none">
            <path data-ruler d="M${fixed(left)} ${y} H${fixed(right)}" stroke-width="2"/>
            <path d="M${fixed(left)} ${y} H${fixed(right)}" stroke-width="8" stroke-opacity=".15"/>
            <circle cx="${fixed(left)}" cy="${y}" r="5" fill="#092639" stroke-width="2"/>
        </g>
        <path d="M${fixed(right)} ${y}l-6 -6 6 -6 6 6z" transform="translate(0 6)" fill="#ffd895" stroke="#ffdd9e" />
        <path stroke="#8bb4cf" opacity=".5" d="${ticks.join('')}"/>
        <path stroke="#cfeeff" d="M20 82h${fixed(width)}"/>
        <text x="20" y="73" font-size="11" fill="#abc6db">${mark.toLocaleString('en-US')}${km ? ' km' : ' AU'}</text>
      </svg>`
  if (projectionCache.size >= 48) projectionCache.delete(projectionCache.keys().next().value)
  projectionCache.set(key, ink)
  return ink
}

function endMark(star, i) {
  const gate = gateDest(star, i)
  const w = wayAt(star,i)
  const dock=shelterAt(star.id,i)
  if(dock)return icon('station',16)+dock.name+' · '+dock.code
  if (gate != null)
    return (
      icon(gateSymbol(gateType(star, stars[gate])), 18) +
      stars[gate].name +
      '门 · ' +
      orbitalCode(star, i)
    )
  if (w[5])
    return icon('station', 16) + stationName(star.id, i).split(' · ').at(-1) + ' · ' + bodyCode(w)
  return icon('orbit', 16) + orbitalCode(star, i)
}
export function flightSheets(trip, expanded) {
  const parts = trip.report.legs.concat(trip.report.landing)
  const max = Math.max(...parts.map((x) => x.au * KM_AU), 1)
  return parts
    .map((p, n) => {
      const end = n === parts.length - 1,
        id = end ? p.id : p.from,
        target = end ? p.way : p.gate
      const a = stars[id]
      const deep=!!shelterAt(id,target)
      const opts = deep?{item:portAt(id,target),berth:true}:{
        tab: 'orbits',
        system: id,
        way: target,
        anchor: p.origin,
        sheet: end ? 'ports' : 'gates',
      }
      const caption = `<span class="freq-titles">
       <span><small>${String(n + 1).padStart(2, '0')}</small> ${grade(deep?-1:a.security)} <b>${deep?'沉舟海':a.name}</b></span>
       <small>${deep?'C12　/　深空港':regions[a.region].name+'　/　'+groups[a.group].name}</small>
       <span>${separation(p.au)}　${p.time.toFixed(1)} 秒 ${icon('right', 13)}</span></span>`
      const legend = `<span class="freq-marks"><span>${endMark(a, p.origin)}</span><span>${endMark(a, target)}</span></span>`
      return go(
        'map',
        caption + sheet(a, p.origin, target, expanded && p.au ? p.au * KM_AU : max) + legend,
        opts,
        'freq-card',
      )
    })
    .join('')
}

export function freightChart(trip, v, scope) {
  return `<section class="freight-deck">
    <div class="freight-helm">
        <span>${icon('orbit', 17)} ${scope}</span>
        <span class="grow"></span>
        ${button('merchantScale', v.expanded ? '各段放大' : '统一比例', {}, 'text current small')}
        ${button('merchantSheets', '返回报价', {}, 'small')}
        ${button('merchantDetail', '交易详情', {}, 'small freq-summary')}
    </div><div class="freight-charts">${flightSheets(trip, v.expanded)}</div>
    <div class="freq-fine"><small>● 起点　<span>◆ 终点</span>　横线表示航点间直距 · 选择一段查看轨道</small></div>
    </section>`
}
