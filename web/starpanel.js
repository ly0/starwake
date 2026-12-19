import { environment } from './regions.js'
import {
  stars,
  regions,
  groups,
  passages,
  plateColor,
  KM_LY,
  starKinds,
  gateSite,
  portList,
} from './galaxy.js'
import { atlasName } from './atlasfocus.js'
import { nearestSite } from './atlasprofile.js'
import { separation, solarRange, KM_AU, leg } from './astrometry.js'
import { formatLength } from './lightyear.js'
import { icon, escapeHTML as esc } from './icons.js'

const ly = (v) => v.toFixed(4) + ' 光年'
const select = (name, word, tip) =>
  `<button type="button" data-span-mode="${name}" title="${tip}">${word}</button>`
const op = (name, word, tip) =>
  `<button type="button" data-span-op="${name}" title="${tip}" aria-label="${tip}">${word}</button>`
export function overlay() {
  return `<header><div class="span-title"><small></small><strong></strong></div><div class="span-modes">
   ${select('stars', '星路', '查看起点、终点和所有经过的主星')}
   ${select('group', '星座', '查看当前主星的星座和最远两颗成员星')}
   ${select('fold', '折航', '查看本段两座航标的实际位置 · 回车')}
   </div></header>
   <div class="span-value"><b></b><span></span><em hidden></em></div>
   <footer>
   ${op('prev', icon('left', 16), '上一星系 · ←')}
   <button type="button" data-span-op="frame" title="居中查看所选星系"><strong></strong><span></span></button>
   ${op('next', icon('right', 16), '下一星系 · →')}
   ${op('top', '俯视', '切回正上方俯视')}
   ${op('side', '正侧', '从正侧面看完整直距')}
   ${op('back', '返回', '退出测距图 · Esc')}
   </footer>`
}
function selectWay(r, kind, lock) {
  const a = stars[r.id],
    from = kind === 'origin',
    i = from ? r.entry : r.exit
  const label = (from ? '从 ' : '到 ') + a.name
  const ids = a.ways.map((_, n) => n)
  if (!ids.includes(i)) ids.push(i)
  const box = lock
    ? `<b>${atlasName(a, i)}</b>`
    : `<select data-span-location="${kind}" title="${label}" aria-label="${label}">${ids.map((n) => `<option value="${n}" ${i === n ? 'selected' : ''}>${atlasName(a, n)}</option>`).join('')}</select>`
  return `<label><span>${label}</span>${box}</label>`
}
const endName = (r) => atlasName(stars[r.id], r.entry)
const finishName = (r) => atlasName(stars[r.id], r.exit)
const precise = (v) => v.toFixed(6) + ' 光年'
function door(name, id, way) {
  const star = stars[id],
    port = nearestSite(star, way, portList(id))
  return `<div class="span-local"><strong>${name}　${star.name}　${gateSite(star, way)}</strong><div><span>距主星</span><b>${separation(solarRange(star, way))}</b></div>
 ${port == null ? '' : `<div><span>距 ${atlasName(star, port)}</span><b>${separation(leg(id, way, port).au)}</b></div>`}
 </div>`
}
function linkDetails(r) {
  const { axis } = r
  if (!axis) return ''
  const diff = ((axis.ly - r.ly) * KM_LY) / KM_AU
  return `<details class="span-passage" data-span-link="${r.n}">
 <summary class="span-edge" style="--bridge:${plateColor[r.tier]}" title="展开查看两座门心与最近港的距离">${icon('gate', 14)}<span>${passages[r.tier]}　${stars[r.next].name}</span><b>${ly(r.ly)}</b>${icon('down', 11)}</summary>
 <section>
 <div class="span-local"><div><span>两颗主星</span><b>${precise(r.ly)}</b></div><div><span>两座门心</span><b>${precise(axis.ly)}</b></div>
 <div><span>门心间距${diff < 0 ? '较短' : '较长'}</span><b>${formatLength(Math.abs(diff) * KM_AU)}</b></div></div>
 ${door('出发门', r.id, r.exit)}${door('接收门', r.next, axis.back)}
 </section></details>`
}
function waypoint(r) {
  const a = stars[r.id],
    region = regions[a.region].name,
    g = groups[a.group].name
  const via = linkDetails(r)
  const item = r.entry === r.exit ? endName(r) : endName(r) + ' → ' + finishName(r)
  return `<li><button type="button" data-span-star="${r.n}" title="${region} / ${g}　${item}"><i>${String(r.n + 1).padStart(2, '0')}</i><span><strong>${a.name}</strong><b>${separation(r.span)}</b><small>${item}</small></span>${icon('right', 14)}</button>${via}</li>`
}
export function guide(course, spec) {
  const locked = !!spec.member
  const origin = spec.member
    ? '舰队　/　' + esc(spec.name) + (spec.inFlight ? ' · 预计抵达' : ' · 所在航区')
    : spec.path
      ? '当前规划'
      : '最少过门'
  const note = spec.member
    ? '按编组公开航标估计。队友换航区后重新计算。'
    : spec.path
      ? '门序来自当前规划。改变两端只影响本图。'
      : '优先选择过门次数少的路线。改变两端只影响本图。'
  return `<div class="span-sum" style="--field-photo:url('/media/${environment(course.rows[0].id).sky}.webp')">
 <div class="span-head">${icon('ruler', 15)}<strong>${origin}</strong><span>测距</span></div>
 <div class="span-stat"><span>主星直距</span><b>${precise(course.direct)}</b></div>
 <div class="span-stat"><span>沿线主星 · ${course.count} 跳</span><b>${precise(course.alongStars)}</b></div>
 <div class="span-stat"><span>门心间距合计</span><b>${precise(course.alongGates)}</b></div>
 <div class="span-stat"><span>星系内 · ${course.folds} 次折航</span><b>${course.folds ? separation(course.au) : '0 AU'}</b></div></div>
 <div class="span-ports">${selectWay(course.rows[0], 'origin', locked)}${selectWay(course.rows.at(-1), 'arrival', locked)}
 <small>${note}</small></div>
 <div class="span-hint"></div>
 <div class="span-head"><strong>逐段查看</strong><span>${course.regions.length} 星域　${course.groups.length} 星座</span></div>
 <ol>${course.rows.map(waypoint).join('')}</ol>
 <p>金线逐跳连接主星。展开星门一行看门心间距和两侧最近港。星系内另计折航距离。</p>`
}

const set = (el, word) => {
  if (el.textContent !== word) el.textContent = word
}
export function pulsePanel(nav, pane, plot) {
  const { course, row, mode, extent, group } = plot
  const index = row.n,
    a = stars[row.id],
    g = groups[a.group],
    region = regions[a.region]
  const { from, to } = course
  for (const btn of nav.querySelectorAll('[data-span-mode]'))
    btn.setAttribute('aria-pressed', String(mode === btn.dataset.spanMode))
  const op = (i) => nav.querySelector('[data-span-op=' + i + ']')
  op('prev').disabled = !index
  op('next').disabled = index === course.count
  op('side').disabled = !plot.kv
  const frame = op('frame')
  set(frame.querySelector('strong'), index + 1 + ' / ' + course.rows.length + '　' + a.name)
  set(
    frame.querySelector('span'),
    row.entry !== row.exit ? endName(row) + ' → ' + finishName(row) : endName(row),
  )
  const title = nav.querySelector('.span-title')
  const head =
    mode === 'group'
      ? group.name
      : mode === 'fold'
        ? a.name
        : stars[from].name + ' → ' + stars[to].name
  set(title.querySelector('strong'), head)
  title.title = head
  set(
    title.querySelector('small'),
    mode === 'group'
      ? region.name + '　·　' + g.members.length + ' 星系'
      : mode === 'fold'
        ? g.name + '　/　折航'
        : course.groups.length + ' 星座　·　' + course.count + ' 跳',
  )
  const clear = nav.querySelector('.span-value em')
  clear.hidden = !plot.twins
  if (plot.twins) set(clear, '离地最近 ' + formatLength(plot.twins.clearance))
  const clue = pane.querySelector('.span-hint')
  let text, sub
  if (mode === 'group') {
    text = g.name + '　·　' + g.members.length + ' 星系'
    sub =
      stars[extent.a].name +
      ' 与 ' +
      stars[extent.b].name +
      ' 相隔 ' +
      ly(extent.ly) +
      (extent.hops
        ? '，最少 ' + extent.hops + ' 跳。再点一次恢复跨度。'
        : '，座内最远。点另一颗星量距。')
  } else if (plot.twins) {
    const t = plot.twins
    text = a.name + ' ' + t.code + '　·　高轨换门'
    sub =
      '两门距表面 ' +
      formatLength(t.start - t.radius) +
      ' 和 ' +
      formatLength(t.end - t.radius) +
      '。航线最近处离地 ' +
      formatLength(t.clearance) +
      '。'
  } else if (mode === 'fold') {
    text = a.name + '　·　' + g.name
    sub =
      row.entry === row.exit
        ? '两端位于同一航区，无需折航。'
        : endName(row) + ' → ' + finishName(row) + '　' + separation(row.span)
  } else {
    text = region.name + '　/　' + g.name
    sub =
      course.count === 1
        ? '一跳直达。展开下方星门一行，比较两座门心的间距。'
        : '沿线主星间距比直距多 ' +
          ly(Math.max(0, course.alongStars - course.direct)) +
          '。虚线只量直距。'
  }
  clue.innerHTML = `<strong>${text}</strong><span>${sub}</span>`
  for (const b of pane.querySelectorAll('[data-span-star]'))
    b.setAttribute('aria-pressed', String(+b.dataset.spanStar === index))
}
export function projectedReadout(nav, plot, measure) {
  const value = nav.querySelector('.span-value')
  const unit = plot.mode === 'fold' ? formatLength : (n) => ly(n / KM_LY)
  set(
    value.querySelector('b'),
    (plot.mode === 'group' && !plot.extent.hops
      ? '跨度 '
      : plot.mode === 'fold'
        ? '航标 '
        : '直距 ') + (plot.kv ? unit(plot.kv) : '同一航区'),
  )
  set(value.querySelector('span'), plot.kv ? '投影 ' + unit(measure.flat) : '无需折航')
  value.title = '视线方向相隔 ' + unit(measure.depth)
}
export function starTip(id) {
  const a = stars[id]
  return `<b>${a.name}　·　${starKinds[a.star]}</b><small>${regions[a.region].name}　/　${groups[a.group].name}</small><small>${a.gates.length} 座星门　·　${a.planets} 颗行星</small>`
}
