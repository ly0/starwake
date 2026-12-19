import { environment } from './regions.js'
import {
  wayAt,
  portAt,
  stars,
  regions,
  groups,
  gateDest,
  gateSite,
  bodyCode,
  systemCount,
  gradeTint,
  portList,
  passages,
  gateType,
  orbitalCode,
  stationName,
  surveyChart,
} from './galaxy.js'
import {
  bearingName,
  orbitOf,
  orbitalAltitude,
  leg,
  solarRange,
  separation,
  KM_AU,
} from './astrometry.js'
import { linkAxis } from './gateaxis.js'
import { stopAt } from './destination.js'
import { icon, escapeHTML as esc } from './icons.js'
import { travelSelection, accessTo, travelKey, decodeTravel, seals, travelEpoch } from './traveldata.js'
import { reviewButton, reviewAction, logReview, drawReview } from './logreview.js'
import { mountTravelPlate } from './travelplate.js'
import { vehicleSpec } from './capspec.js'
import { visitsLink, portHistory, visitAction, showVisit } from './portbook.js'
import { waypointGlyph } from './transect.js'

const km = (n) => Math.round(n).toLocaleString('en-US') + ' km'
const ly = (n) => n.toFixed(6) + ' ly'
const total = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
const clock = (ms) =>
  new Date(ms).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
const compact = (row) => (row.ly ? row.ly.toFixed(4) + ' ly' : separation(row.au))
const label = (s, a, i) =>
  gateDest(a, i) != null
    ? stars[gateDest(a, i)].name + '门'
    : wayAt(a, i)[5]
      ? stationName(a.id, i).split(' · ').at(-1)
      : s.brief?.citadels?.find(x=>x.port===portAt(a.id,i))?.name || bearingName(s, i, a.id)
function caption(s, row) {
  const { a, i, b, j } = decodeTravel(row)
  return (a === b ? [label(s, a, i), label(s, b, j)] : [a.name, b.name]).map(esc).join(' → ')
}

function header(book, home, s) {
  const metric = (glyph, title, small, n, unit) =>
    `<div>${icon(glyph, 23)}<span><small>${title}　${small}</small><strong>${n}</strong> <em>${unit}</em></span></div>`
  const au = book?.au || 0
  return `<header class="tl-summary" style="--field-photo:url('/media/${environment(home).sky}.webp')">
 <div class="tl-title">${icon('infoBook', 28)}<span>个人航迹簿<small>${book ? '始于 ' + new Date(book.started).toLocaleDateString('zh-CN') : '首次抵达后开始记录'}</small></span></div>
 ${metric('slip', '折航', (book?.folds || 0) + ' 段', au > 0 && au < 0.01 ? au.toFixed(6) : total(au), 'AU')}
 ${metric('gate', '过门', (book?.jumps || 0) + ' 跳', total(book?.ly || 0), 'ly')}
 ${metric('planet', '到访星系', '', book?.seen.length || 0, '/ ' + systemCount)}
 <section class="tl-flips">${visitsLink(s)}${reviewButton(book)}<button data-do="tTrail" title="星图足迹" aria-label="星图足迹">${icon('map', 17)}<span>星图足迹</span></button></section>
 </header>`
}
function logPane(s, book, state) {
  const items = book?.legs || []
  const best = (
    row,
    key,
  ) => `<button data-do="tRecord" data-record="${key}" aria-pressed="${state.record === key}" ${row ? '' : 'disabled'}>
 <small>${key === 'au' ? '最远折航' : '最远过门'}</small>${row ? compact(row) : '—'}</button>`
  return `<aside class="tl-log"><section class="tl-records">${best(book?.longFold, 'au')}${best(book?.longJump, 'ly')}</section>
 <header><b>最近航段</b><small>${items.length} / 18</small></header>
 <div class="tl-rows">${
   items
     .map((r, idx) => {
       const text = caption(s, r)
       return `<button data-do="tLeg" data-log-key="${travelKey(r)}" aria-pressed="${state.row === r && !state.first && !state.record}">
 <div>${icon(r.ly ? 'gate' : 'slip', 17)}<span>${r.ly ? '过门' : '折航'}</span><time>${clock(r.at)}</time></div>
 <b title="${text}">${text}</b>
 <div><strong>${compact(r)}</strong><small>${idx === 0 ? '最新' : esc(stars[r.from % systemCount].name)}</small></div>
 </button>`
     })
     .join('') ||
   `<div class="tl-start">${icon('ship', 29)}<b>尚无抵达记录</b><p>选择一条首次航行建议，在轨道图上核实起点和终点，再启航。</p><p>完成折航后，这里会留下航标距离。穿过星门后，会新增一笔星际里程。</p></div>`
 }</div>
 <footer>只记录完成的航段。预览、取消与救援不计里程。</footer></aside>`
}

// Engraved rims are fixed-size, so long names and touch layouts don't
// distort the interior instrument pictograms.
function badge(k, done) {
  const edge = Array.from(
    { length: 18 },
    (_, i) => `<path d="M22 2v${i % 3 === 0 ? 3 : 1.5}" transform="rotate(${i * 20} 22 22)"/>`,
  ).join('')
  return `<span class="tl-badge"><svg aria-hidden="true" viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="1">${edge}<circle cx="22" cy="22" r="15"/>${done ? '<path d="M15 35l7 5 7-5M15 9l7-5 7 5"/>' : ''}</svg>${icon(seals[k][2], 18)}</span>`
}

function firstPanel(book, state) {
  const n = book?.first.filter(Boolean).length || 0
  return `<aside class="tl-seals"><header><b>首次航行</b><strong>${n} <small>/ 7</small></strong></header>
 <div class="tl-firsts">${seals
   .map(([name, hint], k) => {
     const row = book?.first[k]
     return `<button data-do="tFirst" data-k="${k}" aria-pressed="${!!state.first && state.k === k}" title="${hint}" class="${row ? 'earned' : ''}">
  ${badge(k, row)}<span><b>${name}</b><small>${row ? clock(row.at) : ['两站间，含一座月港', '空间站 ↔ 高轨门', '空间站 ↔ 深空门', '同一行星两座星门', '同星座过门', '同星域跨星座', '跨星域过门'][k]}</small></span>${icon(row ? 'check' : 'right', 15)}
  </button>`
   })
   .join('')}</div>
 <footer>点击已完成的项目回看首次航段。其余项目会给出附近的航行建议。</footer>
 </aside>`
}

function endpoint(s, a, i, origin, jump, prior) {
  const live = a
  a = surveyChart(a.id, prior)
  // Only charted gates and the central hub can have historical sites.
  // Deep-space points are reconstructed on each lookup. Object identity
  // there is not a relocation and there is no indexed gate to look up.
  const old = a.ways[i] !== live.ways[i]
  const w = wayAt(a, i),
    body = orbitalAltitude(a, i)
  const site =
    gateDest(a, i) != null
      ? gateSite(a, i)
      : w[2]
        ? bodyCode(w) + (w[3] ? ' 卫星' : ' 行星')
        : orbitalCode(a, i)
  const name = label(s, a, i)
  const line1 = jump ? a.name + ' · ' + name : esc(name)
  const left = body
    ? site + (old ? ' · 当时高度 ' : ' · 高度 ') + km(body.altitude)
    : site + ' · 距主星 ' + separation(solarRange(a, i))
  const detail = old
    ? (i ? '现址 ' + gateSite(live, i) + ' · ' : '现址高度 ') + km(orbitalAltitude(live, i).altitude)
    : jump
      ? groups[a.group].name + ' / ' + regions[a.region].name
      : a.name + ' · 距主星 ' + separation(solarRange(a, i))
  return `<button data-do="tEnd" data-side="${origin ? 'from' : 'to'}" title="在轨道图查看${old ? '现址' : ''} ${line1}">
 <span>${icon(waypointGlyph(a, i), 16)}${origin ? '起点' : '终点'} <i style="color:${gradeTint(a.security)}">${a.security.toFixed(1)}</i></span>
 <b>${line1}</b><small>${left}</small>${body || jump || old ? `<small>${detail}</small>` : ''}
 </button>`
}
function nearest(a, i) {
  const gates = !!wayAt(a, i)[5]
  const sites = gates ? a.gates : portList(a.id)
  const au = Math.min(...sites.map((n) => leg(a.id, i, n).au))
  return '终点至最近' + (gates ? '星门 ' : '空间站 ') + separation(au)
}
function metrics(state) {
  const row = state.row,
    { a, i, b, j } = decodeTravel(row)
  const prior = travelEpoch(row)
  const current = prior && !row.ly ? leg(a.id, i, j).au : 0
  const comparison = prior
    ? row.ly
      ? '现门心距 ' + ly(linkAxis(a.id, i).ly)
      : '现址 ' + km(current * KM_AU)
    : nearest(b, j)
  return `<div class="tl-metrics">${row.ly ? `<span>主星间距 <b>${ly(row.ly)}</b></span><span>${prior ? '原门心距' : '门心间距'} <b>${ly(linkAxis(a.id, i, prior).ly)}</b></span>` : `<span>${prior ? '原址航程' : '航标间距'} <b>${row.au.toFixed(6)} AU</b></span><span>${km(row.au * KM_AU)}</span>`}</div>
 <div class="tl-remark">${icon('ruler', 15)}${comparison}<span>${prior ? '航程簿保留实飞距离' : row.ly ? '过门按主星间距累计' : '折航按航标间距累计'}</span></div>`
}

function reading(row) {
  const c = row.charge
  if (row.ly || c?.v !== 1) return ''
  const { spent, reserve, arrival } = c
  const hint = `进入折航前电容 ${spent + reserve} 点，扣费后 ${reserve} 点，抵达时 ${arrival} 点`
  return `<span class="tl-draw" title="${esc(hint)}">电容 · <b>${spent ? '实扣 ' + Number(spent) : '返港免耗'}</b>　扣后 ${Number(reserve)}　抵达 <b>${Number(arrival)}</b></span>`
}

function focus(s, state, home, way) {
  const row = state.row
  if (!row) return '<article class="tl-focus">没有符合条件的航段</article>'
  const { a, i, b, j } = decodeTravel(row)
  const category = state.record
    ? row.ly
      ? '最远过门'
      : '最远折航'
    : state.k >= 0
      ? seals[state.k][0]
      : '星系内折航'
  const operation = row.ly ? passages[gateType(a, b)] + '过门' : a.name + ' · 折航'
  const prior = travelEpoch(row)
  const code = prior
    ? prior === 'port'
      ? '中心港原址'
      : prior === 'feeder'
        ? '星门原址'
        : '港门原址'
    : state.preview
      ? '建议航段'
      : state.first
        ? '首次抵达'
        : '已抵达'
  const stamp = state.preview
    ? seals[state.k][1]
    : clock(row.at) + '　' + esc(vehicleSpec(s.catalog,row.hull)?.name || '')
  const launch = state.preview && accessTo(home, way, row)
  const risk = launch?.risk
  const source = state.preview
    ? launch?.path.length
      ? `先飞往 ${a.name} · ${launch.path.length} 跳`
      : launch?.approach
        ? `至起点还需折航 ${separation(launch.approach)}`
        : '已在起点航区'
    : ''
  const start = launch && (launch.path.length || launch.approach)
  const description = caption(s, row)
  const action = (op, symbol, text) => `<button data-do="${op}">${icon(symbol, 16)}${text}</button>`
  return `<article class="tl-focus" data-mode="${state.preview ? 'preview' : 'flown'}" data-origin="${row.from}" data-arrival="${row.to}">
 <div class="tl-info"><div><small>${code}</small><span>${operation}</span></div><b>${category}</b>
 <p>${stamp}</p></div>
 <div data-key="${row.from}-${row.to}${prior || ''}" class="tl-plate" data-persist role="img" aria-label="${description}，${compact(row)}"></div>
 <div class="tl-ends">${endpoint(s, a, i, true, !!row.ly, prior)}${endpoint(s, b, j, false, !!row.ly, prior)}</div>
 ${metrics(state)}
 <div class="tl-bottom">
 <div>${state.preview ? source + (risk ? ` <em>途经低安 ${risk} 次</em>` : '') : reading(row) || (state.k >= 0 ? seals[state.k][1] : '查看本段的起点与终点')}</div>
 <div class="tl-actions">
 ${action('tInspect', row.ly ? 'gateArc' : 'ruler', row.ly ? '对照两端星门' : prior ? '现址测距' : '航段测距')}
 ${start ? action('tStart', 'location', '查看起点航线') : state.preview ? action('tTarget', 'map', row.ly ? '查看过门航线' : '查看折航目标') : action('tTarget', 'location', '定位终点')}
 </div></div></article>`
}
function stateFor(s, v) {
  const home = s.scene.sector.id,
    way = orbitOf(s),
    book = s.brief.career.travel
  return { home, way, book, state: travelSelection(book, v, home, way) }
}
export function travelLog(s, v) {
  if (v.portBook && s.features?.portbook) return portHistory(s, v)
  if (v.review) {
    const page = logReview(s, v)
    if (page) return page
  }
  const { home, way, book, state } = stateFor(s, v)
  return `<div class="travel-book">${header(book, home, s)}${focus(s, state, home, way)}${firstPanel(book, state)}${logPane(s, book, state)}</div>`
}
export function drawTravel(ctx) {
  const { s, v } = ctx
  if (v.portBook && s.features?.portbook) return showVisit(ctx)
  if (v.review && document.querySelector('.tr-map')) return drawReview(s, v)
  const { state } = stateFor(s, v)
  if (state.row) mountTravelPlate(document.querySelector('.tl-plate'), state.row)
}
export function travelAction(op, d, ctx) {
  if (op.startsWith("visit")) return visitAction(op, d, ctx)
  if (op.startsWith('tReview')) return reviewAction(op, d, ctx)
  const { s, v, open, update } = ctx
  const { state, way, home } = stateFor(s, v)
  const change = (patch) => {
    update({ pinFirst: -1, record: null, logKey: null, ...patch })
    const content = document.querySelector('#content')
    if (content && content.clientWidth <= 920) content.scrollTop = 0
    const focus = document.querySelector('.tl-focus')
    if (focus) focus.scrollTop = 0
  }
  if (op === 'tLeg') return change({ logKey: d.logKey })
  if (op === 'tFirst') return change({ pinFirst: +d.k })
  if (op === 'tRecord') return change({ record: d.record })
  if (op === 'tTrail')
    return open('map', { tab: 'planner', theme: 'footprints', scope: 'trail', showPath: false })
  if (!state.row) return
  const { a, i, b, j } = decodeTravel(state.row)
  const orbit = (star, n, anchor) => open('map', { tab: 'orbits', system: star.id, way: n, anchor })
  const target = (star, n) =>
    star.id === home
      ? orbit(star, n, way)
      : open('map', { tab: 'planner', item: star.id, arrival: stopAt(n) })
  if (op === 'tEnd') return d.side === 'from' ? orbit(a, i) : orbit(b, j)
  if (op === 'tInspect')
    return a === b
      ? orbit(a, j, i)
      : open('map', { tab: 'planner', pair: [a.id, b.id], item: b.id, theme: 'footprints' })
  if (op === 'tStart') return target(a, i)
  if (op === 'tTarget') return target(b, j)
}
