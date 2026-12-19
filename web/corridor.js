// One edge of the gate graph, expanded into two local flights and an
// interstellar baseline. The local endpoints are independently selectable.
// No planner preferences or pilot commands are modified by this module.
import {
  stars,
  portList,
  gateSite,
  gateType,
  plateColor,
  passages,
  gateWay,
  stationName,
  gradeTint,
  groups,
} from './galaxy.js'
import { courseReport } from './graph.js'
import { leg, separation } from './astrometry.js'
import { gateReceipt } from './gatebook.js'
import { gateSymbol, icon, escapeHTML as esc } from './icons.js'

export function corridor(a, b, origin = 0, dock = 0, hull = 0) {
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    !stars[a] ||
    !stars[b] ||
    a === b ||
    !stars[a].links.includes(b) ||
    !stars[b].links.includes(a)
  )
    return null
  const A = stars[a],
    B = stars[b],
    exit = gateWay(a, b),
    entry = gateWay(b, a)
  if (
    !Number.isInteger(origin) ||
    !Number.isInteger(dock) ||
    !A.ways[origin]?.[5] ||
    !B.ways[dock]?.[5]
  )
    return null
  const report = courseReport(a, origin, [b], hull, dock)
  const tier = gateType(A, B)
  const receipt = gateReceipt({ source: a, exit, dest: b, entry, tier, ly: report.length })
  const ends = [A, B].map((star, i) => {
    const id = star.id,
      gate = i ? entry : exit,
      port = i ? dock : origin
    const options = portList(id)
      .map((way) => ({ way, name: stationName(id, way), ...leg(id, way, gate, hull) }))
      .sort((p, q) => p.au - q.au)
    const selected = options.find((q) => q.way === port)
    return {
      id,
      gate,
      port,
      site: gateSite(star, gate),
      options,
      selected,
      nearest: receipt.endpoints[i].way,
    }
  })
  return {
    a,
    b,
    origin,
    dock,
    hull,
    report,
    tier,
    stars: report.length,
    lightYears: receipt.gap,
    ends,
  }
}

export function orderEnds(i, j, home, selected, path) {
  let a = home
  for (const b of path) {
    if ((a === i && b === j) || (a === j && b === i)) return [a, b]
    a = b
  }
  if (home === j || (home !== i && selected === j)) return [j, i]
  return [i, j]
}

// For faint distant paths select the region instead. Visible routes and
// the paired gates under inspection remain addressable at all levels.
export function pickLane(list, x, y, allowance = 5) {
  let closest,
    score = Infinity
  for (const line of list) {
    const { p, q } = line
    if (
      x < Math.min(p[0], q[0]) - allowance ||
      x > Math.max(p[0], q[0]) + allowance ||
      y < Math.min(p[1], q[1]) - allowance ||
      y > Math.max(p[1], q[1]) + allowance
    )
      continue
    const u = q[0] - p[0],
      v = q[1] - p[1],
      r = u * u + v * v
    if (r < 18 * 18) continue
    const t = ((x - p[0]) * u + (y - p[1]) * v) / r
    if (t <= 0 || t >= 1 || Math.min(t, 1 - t) * Math.sqrt(r) < 7) continue
    const d = Math.hypot(p[0] + t * u - x, p[1] + t * v - y)
    if (d > allowance) continue
    const cost = d - (line.lit ? 1.28 : 0)
    if (cost >= score) continue
    closest = line
    score = cost
  }
  return closest
}
export function laneCaption(a, b) {
  const edge = corridor(a, b)
  if (!edge) return ''
  const { tier, lightYears, ends } = edge
  return `<b style="color:${plateColor[tier]}">${stars[a].name}　⇄　${stars[b].name}</b><small>${passages[tier]} · 门址间 ${lightYears.toFixed(4)} 光年</small><small>${ends[0].site}　⇄　${ends[1].site}</small><small>点航道比较两端站门距离</small>`
}

function side(edge, i) {
  const { id, gate, site, options, port, nearest, selected } = edge.ends[i]
  const a = stars[id]
  const title = `${a.name} · ${groups[a.group].name} · ${site}`
  const ports = options
    .map((q) => {
      const role = q.way === 0 ? '中心港' : ''
      const near = nearest === q.way ? '最近' : ''
      const text = [q.name, separation(q.au), role, near].filter(Boolean).join('　')
      return `<option value="${q.way}" ${q.way === port ? 'selected' : ''}>${esc(text)}</option>`
    })
    .join('')
  const endpoint = (door) => {
    const label = door ? stars[edge.ends[1 - i].id].name + '门' : selected.name
    const text = door ? '门前' : '站外'
    const desc = esc(`从本舰规划至${a.name} · ${label}。停在${text}，不${door ? '过门' : '进站'}`)
    return `<button type="button" data-link="${door ? 'gate' : 'quay'}" data-side="${i}" title="${desc}" aria-label="${desc}">${icon(door ? 'gate' : 'station', 13)}<i>${text}</i></button>`
  }
  return `<div class="link-side" data-side="${i}" data-gate="${gate}">
  <button data-link="chart" data-side="${i}" class="link-header" title="${title} · 查看站门轨道">
   <b>${a.name}</b><em style="color:${gradeTint(a.security)}">${a.security.toFixed(1)}</em>
   <span><i>${i ? '接收门' : '出发门'} · </i>${site}</span>${icon('right', 12)}
  </button>
  <label class="link-select">${icon('station', 14)}
    <select aria-label="${i ? '抵达端' : '出发端'}空间站" data-place="${i}" title="${esc(selected.name)}">${ports}</select>
  </label>
  <div class="link-leg">
    ${endpoint(!!i)}
    <button type="button" data-link="chart" data-side="${i}" title="${esc(selected.name)} 至星门 · ${selected.au.toFixed(6)} AU · 查看三维距离">
      <span></span><strong>${separation(selected.au)}</strong>
      <small title="按当前舰型计算的单段折航时长">${selected.time.toFixed(1)} s</small><span></span>
    </button>
    ${endpoint(!i)}
  </div>
 </div>`
}
export function corridorSheet(q, canView) {
  const near = q.ends.every((e) => e.port === e.nearest),
    initial = q.origin === 0 && q.dock === 0
  return `<div class="link-title"><span>${icon(gateSymbol(q.tier), 15)}${passages[q.tier]}<i>航道</i></span><div>
  <button data-link="twins" title="并排查看两端行星轨道，站门航段用同一比例尺">${icon('orbit', 15)}<i>轨道</i>对照</button>
  <button data-link="main" aria-pressed="${initial}">中心港</button>
  <button data-link="near" aria-pressed="${near}">最近港</button>
 </div><button data-link="swap" title="交换出发与抵达端">⇄ 反向</button>
 <button data-link="close" title="收起航道" aria-label="收起航道">${icon('close', 14)}</button></div>
 <div class="link-view">
 ${side(q, 0)}
 <div class="link-arc">
  <div>门址间 · 光年</div>
  <strong>${q.lightYears.toFixed(6)}</strong>
  <svg viewBox="0 0 112 10" aria-hidden="true"><path d="M2 2v6m3-6v6m3-3h94m-6-3 6 3-6 3m11-6v6m3-6v6" fill="none" stroke="currentColor"/></svg>
  <small>主星间 ${q.stars.toFixed(6)}</small>
 </div>
 ${side(q, 1)}
 </div>
 <div class="link-planning"><span title="两段相加后四舍五入 · ${q.ends.map((e) => e.selected.au.toFixed(6)).join(' + ')} AU ≈ ${q.report.au.toFixed(6)} AU，不含星际距离、接近与停靠">两端折航 <b>${separation(q.report.au)}</b> · ${q.report.delay.toFixed(1)} s</span>
 ${canView ? `<button data-link="voyage">${icon('orbit', 14)}逐段巡览</button>` : ''}
 <button data-link="plan" title="从本舰规划至${esc(q.ends[1].selected.name)}，遵循当前选路规则">规划到港 ${icon('right', 13)}</button>
 </div>`
}
