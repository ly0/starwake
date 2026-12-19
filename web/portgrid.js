import { escapeHTML as esc, icon } from './icons.js'
import { button, pick } from './controls.js'
import { grade } from './ui.js'
import {
  stars,
  gateDest,
  gateType,
  gateSite,
  starNumber,
  stationName,
  passages,
  edgeLength,
  bodyCode,
  groups,
  regions,
} from './galaxy.js'
import { environment } from './regions.js'
import { installation } from './installation.js'
import { portDesign } from './dockplans.js'
import { underway, KM_AU } from './astrometry.js'
import { gridSelection, portDistances, sharedScale } from './portdistances.js'

const pretty = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const kmText = (km) => pretty.format(km) + ' km'
const outpost = (a, n) => stationName(a.id, n).split(' · ').at(-1)
const harbour = (a, n) => bodyCode(a.ways[n]) + ' ' + outpost(a, n)
const peer = (a, g) => stars[gateDest(a, g)]
const gate = (a, n) => peer(a, n).name + '门'
const path = (a, p) =>
  p.from === p.gate
    ? gate(a, p.gate) + ' → ' + harbour(a, p.port)
    : harbour(a, p.port) + ' → ' + gate(a, p.gate)
const heading = (a, n, here) => `${n === here ? icon('location', 14) : ''}${peer(a, n).name}`
const modes = { au: '距离 AU', time: '用时 s', cost: '电容' }
function field(m, d, p, ri, ci, art) {
  const selected = p === d.active,
    compare = p === d.reference
  const nearest = (d.inbound ? d.column.get(p.gate) : d.row.get(p.port)) === p
  const caption =
    path(m.a, p) +
    '　' +
    kmText(p.km) +
    '　' +
    p.time.toFixed(1) +
    ' s　电容 ' +
    p.cost +
    (nearest ? '　最近' : '')
  const val =
    d.metric === 'cost' ? p.cost : d.metric === 'time' ? p.time.toFixed(1) : p.au.toFixed(2)
  const json = esc(JSON.stringify(gridSelection(m.a, p, d.inbound)))
  // Extra digits in wide cells disambiguate the two equal-looking AU
  // readings common at planet/moon pairs served by a single deep gate.
  const more =
    d.gates.length <= 5
      ? `<small class="pg-km">${kmText(p.km)}</small>
    <small class="pg-time">${p.au.toFixed(5)} AU　·　${p.time.toFixed(1)} s　·　电容 ${p.cost}</small>`
      : ''
  const models = art
    ? `<i class="pg-shapes" aria-hidden="true">
    <i style="--plan:url('media/plan/port${art.id}.webp')"></i><i style="--plan:url('media/plan/gate${gateType(m.a, peer(m.a, p.gate))}.webp')"></i></i>`
    : ''
  return `<td class="${selected ? 'pg-active' : compare ? 'pg-compare' : p.from === d.active.from || p.to === d.active.to ? 'pg-axis' : ''}">
    <button type="button" data-do="pick" data-changes="${json}" aria-pressed="${selected}" data-row="${ri}" data-col="${ci}" data-pair="${p.port}-${p.gate}" title="${esc(caption)}" aria-label="${esc(caption)}" tabindex="${selected ? 0 : -1}">
      ${nearest ? '<i class="pg-near"></i>' : ''}<span>${val}</span>${more}${models}${selected || compare ? `<b>${selected ? 'A' : 'B'}</b>` : ''}
      <i class="pg-extent" style="width:${(100 * p.km) / d.long.km}%"></i>
    </button></td>`
}
function matrix(s, m, d) {
  const { a, here, cruise } = m,
    active = d.active
  const local = cruise ? -1 : here
  const columns = d.gates
    .map((g) => {
      const target = peer(a, g)
      const text =
        gate(a, g) +
        ' · ' +
        gateSite(a, g) +
        '　' +
        passages[gateType(a, target)] +
        ' ' +
        edgeLength(a, target).toFixed(3) +
        ' ly'
      return `<th scope="col" title="${esc(text)}" class="${active.gate === g ? 'pg-axis' : ''}"><span>${heading(a, g, local)}</span><small>${gateSite(a, g)}</small></th>`
    })
    .join('')
  const body = d.ports
    .map((p, i) => {
      const art =
        d.gates.length <= 3 ? { id: portDesign(a, p, installation(a, p, s.catalog).variant) } : null
      const cells = d.gates
        .map((_, j) => field(m, d, d.pairs[i * d.gates.length + j], i, j, art))
        .join('')
      const marker = p === local ? icon('location', 14) : ''
      return `<tr><th scope="row" class="${active.port === p ? 'pg-axis' : ''}"><span>${marker}${outpost(a, p)}</span><small>${bodyCode(a.ways[p])}${p === local ? '　所在航区' : ''}</small></th>${cells}</tr>`
    })
    .join('')
  return `<div class="pg-scroll"><table style="--cols:${d.gates.length}" aria-label="${a.name}站门${modes[d.metric]}，方向键换航段">
    <thead><tr><th><span>${d.inbound ? '星门 → 空间站' : '空间站 → 星门'}</span><small>${modes[d.metric]}</small></th>${columns}</tr></thead>
    <tbody>${body}</tbody></table></div>`
}

function ruler(a, p, isA, scale) {
  const percent = (100 * p.au) / scale.max
  return `<div class="pg-base ${isA ? 'pg-first' : 'pg-second'}">
    <div><b>${isA ? 'A' : 'B'}</b><strong>${path(a, p)}</strong><span>${p.au.toFixed(2)} AU</span><small>${kmText(p.km)}</small></div>
    <div class="pg-track"><i style="width:${percent}%" data-au="${p.au}"></i></div>
  </div>`
}
function profiles(a, d) {
  const { active: x, reference: y, pinned } = d
  const scale = sharedScale(x, y)
  const ticks = Array.from(
    { length: scale.count + 1 },
    (_, i) => `<i style="left:${(100 * i) / scale.count}%"><span>${i * scale.step}</span></i>`,
  ).join('')
  const delta = x.km - y.km
  const tiny = Math.abs(delta) < 0.01 * KM_AU
  const hint =
    x === y
      ? '点选另一航段开始对比'
      : `A 比 B ${delta < 0 ? '短' : '长'} ${!tiny ? (Math.abs(delta) / KM_AU).toFixed(2) + ' AU' : kmText(Math.abs(delta))}`
  const swap = pick(
    icon('sort', 14) + '交换',
    { ...gridSelection(a, y, d.inbound), holdPort: x.port, holdGate: x.gate },
    'small text pg-swap',
    x === y ? '请选另一航段' : '',
  )
  const pin = pinned
    ? pick(icon('lock', 14) + '取消固定', { holdPort: null, holdGate: null }, 'small pg-unpin')
    : pick(
        icon('lock', 14) + '固定 A 作对照',
        { ...gridSelection(a, x, d.inbound), holdPort: x.port, holdGate: x.gate },
        'small pg-pin',
      )
  return `<section class="pg-lines">
   <header><b>等比航程</b><span>${pinned ? 'B 已固定' : '同门对照'}</span><span class="grow"></span>${swap}${pin}</header>
   <div class="pg-axis-range"><div class="pg-ticks">${ticks}</div>${ruler(a, x, true, scale)}${ruler(a, y, false, scale)}</div>
   <div class="pg-diff" aria-live="polite"><strong>${hint}</strong><span>${x === y ? '' : (tiny ? '' : kmText(Math.abs(delta)) + '　·　') + (x.time === y.time ? '用时相同' : '相差 ' + Math.abs(x.time - y.time).toFixed(1) + ' s')}</span></div></section>`
}

function destination(s, m, d) {
  const { a, here, present, id } = m,
    p = d.active
  const start = p.from === here && present && !m.cruise
  const target = peer(a, p.gate),
    tier = gateType(a, target)
  const distant = edgeLength(a, target).toFixed(3) + ' ly'
  const trace = {
    pairGrid: false,
    system: id,
    anchor: p.from,
    way: p.to,
    sheet: d.inbound ? 'ports' : 'gates',
    exit: d.inbound ? null : target.id,
  }
  const chart = pick(icon('ruler', 14) + '轨道测距', trace, 'pg-chart small')
  const why = underway(s) ? '航行中' : s.self.energy < p.cost ? '需电容 ' + p.cost : ''
  const args = { home: id, from: p.from, way: p.to }
  // Flight commands are available solely for the actual local origin. The
  // gate's far end is deliberately absent from the travel packet.
  const local = s.scene.sector
  const known =
    stars[local.id]?.ways[local.orbit || 0]?.[5] || stars[local.id]?.gates.includes(local.orbit)
  const actions = start
    ? button(
        'setOrbit',
        icon('send', 14) + (d.inbound ? '到站外' : '到门前'),
        args,
        'small ' + (d.inbound ? '' : 'primary'),
        why,
      ) +
      (d.inbound
        ? button('mooring', icon('dock', 14) + '折航停靠', args, 'small primary', why)
        : '')
    : !known
      ? pick(
          icon('location', 14) + '查看起点',
          {
            ...trace,
            way: p.from,
            anchor: -1,
            sheet: d.inbound ? 'gates' : 'ports',
            exit: d.inbound ? target.id : null,
          },
          'small pg-start',
        )
      : pick(
          icon('location', 14) + '从当前位置看',
          {
            system: s.scene.sector.id,
            way: local.orbit || 0,
            sheet: stars[local.id].gates.includes(local.orbit) ? 'gates' : 'ports',
            exit: gateDest(stars[local.id], local.orbit || 0),
            anchor: -1,
            gridHome: null,
            holdPort: null,
            holdGate: null,
          },
          'small pg-here',
          m.cruise ? '抵达后可选' : '',
        )
  const site = gateSite(a, p.gate)
  const tag = !present
    ? '异地查阅'
    : m.cruise
      ? '航行中'
      : !start
        ? '起点不在本航区'
        : why || '本地折航'
  const image = d.inbound
    ? 'port' + portDesign(a, p.port, installation(a, p.port, s.catalog).variant)
    : 'gate' + tier
  return `<section class="pg-ops" style="--pg-sky:url('media/${environment(id).sky}.webp')">
    <img src="media/plan/${image}.webp" alt="">
    <div class="pg-info">
    <span><b>A</b>${path(a, p)}</span>
    <strong>${p.au.toFixed(2)} <em>AU</em><small>${kmText(p.km)}</small></strong>
    <div>${p.time.toFixed(1)} s　·　${p.cost === 0 ? '免耗电容' : '电容 ' + p.cost}　·　${tag}</div>
    <small class="pg-peer">${icon('gate', 14)} ${site}　过门至 ${target.name} ${grade(target.security)}　${passages[tier]} ${distant}</small>
    </div>
    <div class="pg-actions">${chart}${actions}</div>
  </section>`
}

export function portGrid(s, m, v) {
  const { a, id } = m
  const d = portDistances(m, v, s.drives, s.self.class ?? 0)
  const { active, inbound } = d
  const select = (reverse, label) =>
    pick(
      label,
      gridSelection(a, active, reverse),
      'small pg-direction ' + (inbound === reverse ? 'active' : ''),
    )
  const modesBar = Object.entries(modes)
    .map(([name, val]) =>
      pick(val, { gridMetric: name }, 'small pg-value ' + (d.metric === name ? 'active' : '')),
    )
    .join('')
  const tableHead = `<div class="pg-menu">
    <div class="pg-controls">${select(false, '出港')}${select(true, '进港')}</div>
    <div class="pg-controls">${modesBar}</div>
    <div class="pg-note"><i class="pg-near"></i>${inbound ? '每座门最近的站' : '每座站最近的门'}<span></span>横线按航区中心距等比</div>
    <span class="grow"></span>
    <div class="pg-limits">${d.pairs.length} 条航段　${d.short.au.toFixed(2)} – ${d.long.au.toFixed(2)} AU</div>
  </div>`
  const crumb = `<div class="chart-crumb pg-title">${pick(icon('left', 14) + '轨道图', { pairGrid: false }, 'small text pg-back')}
    <b>${a.name}</b>${grade(a.security)}<strong>站门航程</strong>
    <span>${d.ports.length} 站　${d.gates.length} 门</span>
    <span class="grow"></span>
    <span class="pg-region">${regions[a.region].name}　/　${groups[a.group].name}　/　${starNumber(id)}</span></div>`
  return `<div class="port-board" data-key="pg-${id}" data-grid="${id}">
    ${crumb}${tableHead}${matrix(s, m, d)}
    <div class="pg-summary">${profiles(a, d)}${destination(s, m, d)}</div>
  </div>`
}

export function mountGrid(root) {
  // Keep sticky labels in view on narrow layouts. Scrolling this div is
  // preferable to scrollIntoView, which also moves the outer workstation.
  const reveal = (b) => {
    if (!b || !root.isConnected) return
    const frame = root.querySelector('.pg-scroll')
    const head = root.querySelector('thead th').getBoundingClientRect()
    const area = frame.getBoundingClientRect(),
      r = b.getBoundingClientRect()
    const left = area.left + head.width,
      top = area.top + head.height
    frame.scrollLeft +=
      Math.min(0, r.left - left) + Math.max(0, r.right - (area.left + frame.clientWidth))
    frame.scrollTop +=
      Math.min(0, r.top - top) + Math.max(0, r.bottom - (area.top + frame.clientHeight))
  }
  root.onkeydown = (e) => {
    const b = e.target.closest('[data-pair]')
    if (!b || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    let i = +b.dataset.row,
      j = +b.dataset.col
    if (e.key === 'ArrowRight') j++
    else if (e.key === 'ArrowLeft') j--
    else if (e.key === 'ArrowUp') i--
    else if (e.key === 'ArrowDown') i++
    else if (e.key === 'Home') j = 0
    else if (e.key === 'End') j = root.querySelectorAll('thead th').length - 2
    else return
    e.preventDefault()
    e.stopPropagation()
    const next = root.querySelector(`[data-row="${i}"][data-col="${j}"]`)
    if (!next) return
    next.focus({ preventScroll: true })
    next.click()
    reveal(next)
  }
  const current = root.querySelector('[data-pair][aria-pressed="true"]')
  if (!root._gridSize) {
    root._gridSize = new ResizeObserver(() =>
      reveal(root.querySelector('[data-pair][aria-pressed="true"]')),
    )
    root._gridSize.observe(root.querySelector('.pg-scroll'))
  }
  if (root._visiblePair !== current) {
    root._visiblePair = current
    reveal(current)
  }
}
