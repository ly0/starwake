import { groundPoint, groundTracks, surfaceHit, surfaceArc, groundArc } from './groundtrack.js'
import { separation, KM_AU } from './astrometry.js'
import { waypoint, delta, distance } from './orbitalframe.js'
import { surveyChart } from './galaxy.js'
import { escapeHTML as esc, icon } from './icons.js'

const glyph = { gate: 'gate', port: 'station', lift: 'orbit' }
const tone = { gate: '#83e7cf', port: '#ffce86', lift: '#93c8ff' }
const short = (s) =>
  s.kind === 'lift'
    ? '天梯'
    : s.kind === 'gate'
      ? s.name.split(' · ').at(-1) + '门'
      : s.name
          .split(' · ')
          .at(-1)
          .replace(/空间站$/, '')
const compact = (km) => Math.round(km).toLocaleString('en-US') + ' km'
const km = (d) => (d >= 1000000 ? separation(d / KM_AU) : compact(d))
const status = (p) => (p.behind ? '背面' : p.occluder ? p.occluder.name + '遮挡' : '可见')
const cycle = (field, p) =>
  field.light.spectral === 5 ? '无恒星直射' : p.incidence > 0 ? '昼面' : '夜面'
export function subpoints(field, q) {
  if (q.type !== 'planet' && q.type !== 'moon') return []
  return groundTracks(field.id, q.way, field.historical)
    .map((s) => groundPoint(field, q, s))
    .filter(Boolean)
}
export function landPanel(field, q, focus, wide) {
  const points = subpoints(field, q)
  if (!points.length) return ''
  const menus = points
    .map((p) => {
      const { site: s } = p
      return `<button type="button" data-subpoint="${s.way}" aria-label="${esc(s.name)}星下点" aria-pressed="${focus?.site === s}" style="--beacon:${tone[s.kind]}" title="${esc(s.name)}　${status(p)}　轨道高度 ${compact(s.height)}">${icon(glyph[s.kind], 13)}<span>${esc(short(s))}</span></button>`
    })
    .join('')
  const quick = `<div class="gt-select"><span title="航标与天体中心连线在参考球面上的交点。巨行星以云顶半径计。按 N 依次选择。">星下点<kbd>N</kbd></span>${menus}</div>`
  if (!focus) return `<section class="gt" aria-label="星下点">${quick}</section>`
  const p = focus,
    s = p.site
  const a = surveyChart(field.id, field.historical)
  const row = points
    .filter((o) => o.site !== s)
    .map((o) => {
      const arc = surfaceArc(s, o.site.normal)
      const travel = distance(delta(waypoint(a.ways[s.way]), waypoint(a.ways[o.site.way])))
      return `<div class="gt-pair" data-arc="${arc}" data-direct="${travel}"><span>至 ${esc(short(o.site))}</span><span title="两星下点间的最短球面弧长">${s.giant ? '云顶' : '地表'}弧长<b>${compact(arc)}</b></span><span title="两处轨道航标之间的空间直线距离">航标直距<b>${compact(travel)}</b></span></div>`
    })
    .join('')
  const same = s.way === field.way && p.visible
  const see = same
    ? ''
    : `<button type="button" data-from-subpoint="${s.way}" title="仅切换镜头至${esc(s.name)}，飞船留在原地">从${esc(short(s))}看 ${icon('right', 11)}</button>`
  const range = compact(s.height)
  const point = km(p.range)
  return `<section class="gt gt-open" aria-label="星下点" data-subfocus="${s.way}" data-subvisible="${p.visible}" style="--beacon:${tone[s.kind]}">
    ${quick}
    <div class="gt-row"><span>${esc(s.name)}</span><b>${cycle(field, p)} · ${esc(status(p))}</b></div>
    <div class="gt-row" title="航标到星下点的径向距离"><span>轨道高度</span><b data-subheight="${s.height}">${range}</b></div>
    <div class="gt-row" title="从观测点到星下点的空间直距，遮挡时仍可按坐标计算"><span>观测点至${s.giant ? '云顶' : '地表'}标记</span><b data-subrange="${p.range}">${point}</b></div>
    ${row}
    <div class="gt-tools">${see}${p.visible ? `<button type="button" data-sub-wide="${wide}" title="${wide ? '放大当前星下点' : '显示天体全貌和可见弧段'}">${icon(wide ? 'focus' : 'planet', 12)}${wide ? '聚焦' : '全盘'}</button>` : ''}<button type="button" data-opt="fit" title="清除星下点，重新取景 [R]">复位</button></div>
  </section>`
}

export function groundReadout(field, q, camera, cursor, p) {
  const s = p.site
  const read = (text, meta = '') =>
    `<span class="sun-meter gt-meter" style="--day:${tone[s.kind]}" ${meta}>${esc(short(s))} · ${text}</span>`
  if (!p.visible) return read(esc(status(p)))
  const onMouse = cursor && surfaceHit(field, q, camera.unproject(cursor.x, cursor.y))
  const here = onMouse || surfaceHit(field, q, camera.f)
  if (!here) return read('星下点')
  const d = surfaceArc(s, here.normal)
  const value = d < 1 ? Math.round(d * 1000) + ' m' : d < 500 ? d.toFixed(1) + ' km' : compact(d)
  return read(`${onMouse ? '指针' : '中心'}弧长 ${value}`, `data-surface-arc="${d}"`)
}

const lines = new WeakMap()
function route(field, q, a, b) {
  if (!lines.has(field)) lines.set(field, new Map())
  const bank = lines.get(field),
    key = a.way + '-' + b.way
  if (!bank.has(key)) bank.set(key, groundArc(field, q, a, b))
  return bank.get(key)
}

export function traceHome(ctx, field, q, camera, focus, wide) {
  if (!focus?.visible) return
  const shown = wide ? subpoints(field, q) : [focus]
  ctx.save()
  ctx.shadowColor = 'rgba(0,5,14,.95)'
  ctx.shadowBlur = 4
  for (const p of shown) {
    if (p.site === focus.site) continue
    ctx.lineWidth = 1.35
    ctx.strokeStyle = '#f9da93e0'
    ctx.setLineDash([5, 4])
    ctx.beginPath()
    let reset = true
    for (const v of route(field, q, focus.site, p.site)) {
      const pt = v && camera.project(v)
      if (!pt || Math.abs(pt.x) > 4 * camera.width || Math.abs(pt.y) > 4 * camera.height)
        reset = true
      else {
        if (reset) ctx.moveTo(pt.x, pt.y)
        else ctx.lineTo(pt.x, pt.y)
        reset = false
      }
    }
    ctx.stroke()
    ctx.setLineDash([])
  }
  const labels = []
  for (const p of shown) {
    if (!p.visible) continue
    const pt = camera.project(p.ray)
    if (!pt) continue
    const { x, y } = pt
    if (x < 0 || x > camera.width || y < 0 || y > camera.height) continue
    const name = short(p.site)
    const current = p.site === focus.site
    ctx.strokeStyle = ctx.fillStyle = tone[p.site.kind]
    ctx.lineWidth = current ? 1.5 : 1
    const r = current ? 19 : 8
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5
      ctx.beginPath()
      ctx.arc(x, y, r, a + 0.37, a + 1.2)
      ctx.stroke()
    }
    ctx.font = '500 12px system-ui,sans-serif'
    const d = ctx.measureText(name).width + 7
    const dir = x < camera.width - 66 - d ? 1 : -1
    const dx = x + dir * 33
    let y2 = y > camera.height - 72 ? y - 32 : y + 32
    if (labels.some((l) => Math.abs(l.x - dx) < d + 10 && Math.abs(l.y - y2) < 18))
      y2 = y + (y2 > y ? -32 : 32)
    labels.push({ x: dx, y: y2 })
    ctx.textAlign = dir > 0 ? 'left' : 'right'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.moveTo(x + dir * (r * 0.72 + 3), y + Math.sign(y2 - y) * (r * 0.72 + 3))
    ctx.lineTo(dx, y2)
    ctx.lineTo(dx + dir * 11, y2)
    ctx.stroke()
    ctx.fillText(name, dx + dir * 16, y2)
  }
  ctx.restore()
}
