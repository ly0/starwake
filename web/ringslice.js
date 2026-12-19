// A meridian through the viewer and the rotation axis of the planet.
// Equal units on both axes. When the viewer lies outside this drawing
// the chevron shows only a direction, never an invented local position.
import { planeAt, ringScreen } from './ringray.js'
import { ringDepth, ringInner, ringOuter } from './annuli.js'
import { KM_AU, separation } from './astrometry.js'
import { stars, portList, stationName, gateDest, bodyCode } from './galaxy.js'
import { escapeHTML as esc, icon } from './icons.js'
import { sunPercent } from './daybook.js'

const distance = (v) => (v < 1000 ? v.toFixed(v < 10 ? 2 : 1) + ' km' : separation(v / KM_AU))
const degree = (v) => ((v * 180) / Math.PI).toFixed(2) + '°'
const fix = (v) => Number(v.toFixed(2))
const arcs = new Map()
function profile(p) {
  const mirror = p.seed
  if (arcs.has(mirror)) return arcs.get(mirror)
  const part = (ringOuter - ringInner) / 116
  let g = ''
  for (let i = 0; i < 116; i++) {
    const r = ringInner + (i + 0.5) * part
    const d = ringDepth(p.seed, p.dust, r)
    if (d < 0.003) continue
    const height = 0.022 + 0.079 * (1 - Math.exp(-d))
    g += `<path opacity="${fix(0.18 + 0.76 * (1 - Math.exp(-2.4 * d)))}" d="M${r.toFixed(4)} -${height.toFixed(4)}v${(height + 0.02).toFixed(4)}"/>`
  }
  arcs.set(mirror, g)
  return g
}
function section(p) {
  const radius = p.body.radius
  const rad = p.radial / radius,
    height = p.height / radius
  const local = Math.hypot(rad, height) <= 7
  const max = Math.max(2.42, local ? rad + 0.35 : 2.7)
  const up = Math.max(1.13, local ? height + 0.42 : 1.29)
  const down = Math.max(1.13, local ? -height + 0.42 : 1.29)
  const wide = max + 2.42,
    high = up + down
  const scale = Math.min(246 / wide, 111 / high)
  const px = (260 - wide * scale) / 2 + 2.42 * scale,
    py = (124 - high * scale) / 2 + up * scale
  const center = fix(px),
    base = fix(py)
  const inner = fix(px - ringInner * scale),
    outer = fix(px - ringOuter * scale)
  const pos = fix(px + scale * Math.min(ringOuter, Math.max(ringInner, rad)))
  const x = fix(px + rad * scale),
    y = fix(py - height * scale)
  const tip = local
    ? `<path d="M${pos} ${base}L${x} ${y}" stroke="#f9d7a3" stroke-dasharray="3 2" stroke-width="1.2"/>
     <circle cx="${pos}" cy="${base}" r="2.2" fill="#ffe1b1" stroke="#18242a"/>
     <circle cx="${x}" cy="${y}" r="7" stroke="#8dfde9" stroke-opacity=".42"/>
     <circle cx="${x}" cy="${y}" r="3" fill="#82ffed" stroke="#194e5a"/>`
    : `<g transform="translate(${center},${base}) rotate(${fix((-p.elevation * 180) / Math.PI)})">
     <path d="M${fix(scale * 0.5)} 0H${fix(scale * 1.05)}" stroke="#79ecd9" stroke-dasharray="2 2"/>
     <path d="M${fix(scale * 1.05)} -4l6 4 -6 4" stroke="#83ffec" stroke-width="2"/></g>`
  const title = local ? '观测点与环带的最短距离' : '箭头指向图外的观测点'
  const edge = fix(scale * ringOuter)
  return `<svg role="img" aria-label="${title}" viewBox="0 0 260 124" class="aperture-plane" fill="none"><title>${title}。纵横同尺度，环带厚度表示光学深度。</title>
   <g stroke="#aecce6" opacity=".23">
    <path stroke-dasharray="2 4" d="M${center} 5V119M6 ${base}H254"/>
    <path d="M${outer} ${base - 5}v10M${inner} ${base - 5}v10M${center + edge} ${base - 5}v10"/>
    <circle cx="${center}" cy="${base}" r="${fix(scale * 0.78)}" stroke-dasharray="1 3"/>
   </g>
   <g transform="translate(${center} ${base}) scale(${scale})">
    <circle r="1" fill="${p.body.tint}" fill-opacity=".12" stroke="${p.body.tint}" stroke-width="${1 / scale}" stroke-opacity=".84"/>
    <path d="M0 -1C.7 -.8 .7 .8 0 1M0 -1C-.7 -.8 -.7 .8 0 1M-.86 -.5H.86M-.86 .5H.86M-1 0H1" stroke="${p.body.tint}" stroke-width="${0.7 / scale}" opacity=".27"/>
    <g stroke="#f8dfbe" stroke-width=".009">${profile(p)}<g transform="scale(-1 1)">${profile(p)}</g></g>
   </g>${tip}</svg>`
}

function neighbours(field, q) {
  const system = stars[field.id]
  const marks = new Map(field.markers.map((m) => [m.way, m]))
  const list = [...portList(field.id), ...system.gates]
    .flatMap((i) => {
      const m = marks.get(i)
      if (!m || i === field.way) return []
      const w = system.ways[i]
      const gate = gateDest(system, i)
      const hosted = w[2] + 4 === q.way
      const name =
        gate != null
          ? stars[gate].name + '门'
          : stationName(field.id, i)
              .replace(system.name + ' · ', '')
              .replace(system.name + ' ', '')
              .replace(bodyCode(w) + ' · ', '')
      return [
        {
          key: i,
          gate: gate != null,
          hosted,
          name: esc(name),
          body: w[2] ? bodyCode(w) : '深空',
          range: m.distance,
        },
      ]
    })
    .sort((a, b) => Number(b.hosted) - Number(a.hosted) || a.range - b.range)
  const picks = new Set(list.filter((u) => u.hosted).slice(0, 3))
  for (const added of [
    list.find((u) => u.key === 0),
    list.find((u) => u.gate),
    list.find((u) => !u.gate),
  ]) {
    if (added && picks.size < 4) picks.add(added)
  }
  return [...picks]
    .map(
      (
        u,
      ) => `<button type="button" data-ring-site="${u.key}" title="切换到${u.name}的航标视点，继续看${q.name}。航线不变。">
    <span>${icon(u.gate ? 'gate' : 'station', 12)}${u.body}</span><b>${u.name}</b><em>${distance(u.range)}</em>${icon('right', 11)}</button>`,
    )
    .join('')
}

export function ringSection(field, q) {
  const p = planeAt(field, q)
  if (!p) return ''
  const shaft = ringScreen(field)
  const face = field.light.spectral === 5 ? '环面' : p.side === 'lit' ? '受光面' : '背光面'
  const local = q.distance <= 7 * q.radius
  const hit = shaft?.bands.find((f) => f.body === q)
  const marks = neighbours(field, q)
  const stat = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`
  return `<section class="ob-strata" aria-label="行星环剖面" data-plane-distance="${p.distance}">
     <header>${icon('orbit', 16)} <b>星环剖面</b><span>${face}　${degree(p.elevation)}</span></header>
     ${section(p)}
     <div class="plane-key">${local ? '● 视点　┄ 至环带最近点' : '↗ 视点在图外，仅标方向'}　·　等比剖面</div>
     ${stat('内缘半径', distance(p.near))}
     ${stat('外缘半径', distance(p.far))}
     ${stat('距环面垂高', distance(Math.abs(p.height)))}
     ${stat('距环带最近', distance(p.distance))}
     ${hit ? `<button type="button" class="ring-to-star" data-filter-body="sun"><span>${icon('siphon', 14)}主星</span><b>星环透过 ${esc(sunPercent(shaft.factor))}</b>${icon('right', 11)}</button>` : ''}
     ${marks ? `<p>更换视点　·　距当前视点</p>${marks}` : ''}
   </section>`
}
