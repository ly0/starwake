// A preview of chart geometry alone. It does not query the target grid or
// move the main camera. Keep one renderer for the life of the dialog.
import { angle, lens } from './parallax.js'
import { annotations } from './graticule.js'
import { optics } from './telescope.js'
import { drawSite } from './relaylens.js'
import { sightline } from './baseline.js'
import { traceLimb } from './limbscope.js'
import { signedLength } from './sensors.js'
import { icon, escapeHTML as esc } from './icons.js'
import { separation, KM_AU } from './astrometry.js'
import { lightYears } from './neighbours.js'
import { arrivalPose, arrivalSurvey, nearestClear } from './arrivalview.js'

const codeName = { hidden: '遮挡', clear: '通畅', partial: '部分遮挡' }
const family = {
  port: '空间站',
  gate: '星门',
  star: '本地主星',
  stellar: '邻星',
  planet: '行星',
  moon: '卫星',
}
const say = (el, text) => {
  if (el.textContent !== text) el.textContent = text
}
const range = (q) => (q.remote != null ? lightYears(q.distance, 6) : separation(q.distance / KM_AU))
const runLabel = (r) => (r.first === r.last ? r.first : r.first + '–' + r.last) + ' km'
const label = (q) => q.name + (q.type === 'gate' || q.type === 'port' ? '信标' : '')
function options(targets) {
  const list = new Map()
  for (const row of targets) {
    const { q, key, variable, source, destination } = row
    const group = variable ? '随落点变化' : family[q.type]
    if (!list.has(group)) list.set(group, [])
    const extra = source ? ' · 出发地' : destination ? ' · 对侧' : ''
    list.get(group).push(`<option value="${key}">${esc(q.name + extra)}</option>`)
  }
  return [...list]
    .sort(([a], [b]) => Number(b === '随落点变化') - Number(a === '随落点变化'))
    .map(([name, rows]) => `<optgroup label="${name}">${rows.join('')}</optgroup>`)
    .join('')
}
const button = (mode, name, title) =>
  `<button type="button" data-sky-mode="${mode}" title="${title}">${name}</button>`
const content = `<div class="fp-aim">
 <label>${icon('optical', 16)}<span>抵达后看向</span><select aria-label="抵达后看向"></select></label>
 <button data-fp-origin title="预览航标位置。不会更改落点距离" aria-pressed="false">航标</button>
</div>
<div class="fp-screen">
 <canvas class="fp-lens"></canvas><canvas class="fp-graticule"></canvas>
 <i></i><em></em><small></small>
</div>
<div class="fp-exposure">
 ${button('sky', '天区', '从落点看目标所在天区')}
 ${button('rim', '边缘', '固定角度尺看前景天体边缘，金色虚线为原航标视野')}
 ${button('detail', '放大', '按真实角度放大星表模型')}
 <span></span>
</div>
<div class="fp-contrast"><span></span><strong></strong><small></small></div>
<div class="fp-bars" aria-label="各距离下的视线"></div>
<div class="fp-windows"><div></div><button type="button" data-fp-clear></button></div>`

function makeBands(panel, row, plan) {
  const bars = panel.querySelector('.fp-bars')
  bars.innerHTML = row.runs
    .map((r) => {
      const n = r.last - r.first + 1
      const ticks = Array.from(
        { length: n },
        (_, i) =>
          `<i data-stop="${r.first + i}" title="${r.first + i} km · ${codeName[r.code]}"></i>`,
      ).join('')
      return `<div data-sky-code="${r.code}" style="flex:${n}">${ticks}</div>`
    })
    .join('')
  bars.title = `从左到右 ${plan.min} 至 ${plan.max} km。每格一个可选落点。`
  panel.querySelector('.fp-windows div').innerHTML = row.runs
    .map((r) => `<span data-sky-code="${r.code}">${runLabel(r)} ${codeName[r.code]}</span>`)
    .join('')
}

export function landingOptics(panel, plan, from, s, change, extra, previous) {
  const survey = arrivalSurvey(plan, from, extra)
  panel.innerHTML = content
  const el = (k) => panel.querySelector(k)
  const select = el('select')
  const screen = el('.fp-screen'),
    film = el('.fp-lens'),
    hud = el('.fp-graticule')
  const toggle = el('[data-fp-origin]'),
    clear = el('[data-fp-clear]')
  let row = survey.lookup.get(previous?.key) || survey.lookup.get('r' + extra) || survey.initial,
    km = 10,
    stage = 'sky',
    origin = false,
    frame = 0,
    renderer = null,
    outline = false,
    closed = false
  let data, active, body
  select.innerHTML = options(survey.targets)
  function redraw() {
    if (!closed && !frame && !panel.hidden) frame = requestAnimationFrame(paint)
  }
  function paint() {
    frame = 0
    if (closed || panel.hidden || !active) return
    const w = hud.clientWidth,
      h = hud.clientHeight
    if (w < 45 || h < 40) return
    const { target, field, edge } = active
    const dpr = s.saver ? 1 : Math.min(devicePixelRatio, 2)
    if (!renderer && !outline) {
      try {
        renderer = optics(film, redraw)
      } catch {
        outline = true
      }
    }
    const pose = arrivalPose(active, stage, body)
    const view = lens(pose.yaw, pose.pitch, pose.cone, w, h)
    renderer?.draw(field, view, dpr)
    let kind = ''
    const rim = stage === 'rim' || (stage === 'detail' && (body ? body.dark : target.shadow?.full))
    const ref = row.q
    const alt = origin ? data : survey.read(row.key, 0)
    const comparison = origin
      ? { live: false, base: ref, other: data.target, travel: km, alternate: data.edge }
      : { live: true, target, other: ref, travel: km, alternate: alt.edge }
    const ghost = alt.edge?.disc.key === edge?.disc.key ? comparison : null
    const pin =
      stage === 'sky' && target.gate && target.gap < (54 * Math.PI) / 180 ? target.gate : null
    // Label only the requested sight line. Other installations are
    // navigational bearings at AU distances, never local actors.
    const plate = { ...field, all: field.discs }
    annotations(hud, view, plate, target, pin, true, null, dpr, outline, (ctx) => {
      kind = drawSite(ctx, body, view, s.catalog, dpr, false, outline, redraw)
      if (rim && edge) traceLimb(ctx, view, edge, ghost)
      return kind === 'model' || kind === 'hull'
    })
    const focus = body && kind === 'model'
    const measuring = origin ? '航标视点' : '落点 ' + km + ' km'
    const note = outline
      ? '轮廓预览'
      : focus
        ? '星表重建'
        : rim && edge && ghost
          ? '虚线 · ' + (origin ? '落点' : '航标')
          : stage === 'detail' && target.remote != null
            ? '星表重建'
            : ''
    screen.dataset.rendered = kind || (outline ? 'outline' : 'sky')
    screen.dataset.fov = pose.cone
    say(el('.fp-screen i'), measuring)
    say(el('.fp-screen em'), note)
    say(el('.fp-screen small'), '视场 ' + angle(pose.cone))
  }
  function sync() {
    data = survey.read(row.key, km)
    active = origin ? survey.read(row.key, 0) : data
    const { field, target, edge } = active
    body = sightline(field, target, s.catalog)
    const code = active.code
    const name = code === 'hidden' ? '被遮挡' : code === 'partial' ? '部分遮挡' : '可见'
    const near = nearestClear(row, km)
    const canResolve = body ? !body.dark : code !== 'hidden'
    if (stage === 'rim' && (!edge || !row.cone)) stage = 'sky'
    if (stage === 'detail' && !canResolve) stage = edge && row.cone ? 'rim' : 'sky'
    Object.assign(panel.dataset, {
      target: row.key,
      km,
      mode: stage,
      view: origin ? 'anchor' : 'arrival',
      code,
      drop: data.code,
      mask: active.screen,
      distance: target.distance,
      clearance: edge?.clearance ?? '',
      body: body ? (body.dark ? 'hidden' : body.masks.length ? 'partial' : 'clear') : '',
    })
    toggle.setAttribute('aria-pressed', String(origin))
    for (const b of panel.querySelectorAll('[data-sky-mode]')) {
      const mode = b.dataset.skyMode
      b.setAttribute('aria-pressed', String(mode === stage))
      b.disabled = mode === 'rim' ? !edge || !row.cone : mode === 'detail' ? !canResolve : false
    }
    say(el('.fp-exposure span'), range(target))
    const status = el('.fp-contrast span')
    status.dataset.skyCode = code
    say(status, (body ? '信标' : '目标') + name)
    status.title = label(target)
    const detail = el('.fp-contrast strong')
    const site = !body
      ? ''
      : body.dark
        ? '结构遮挡'
        : body.masks.length
          ? '结构部分遮挡'
          : '结构可见'
    say(detail, edge ? edge.disc.name : target.shadow?.disc.name || site || target.kind)
    const sub = el('.fp-contrast small')
    say(
      sub,
      edge
        ? '净距 ' + signedLength(edge.clearance)
        : body
          ? body.m.design
          : '视直径 ' + angle(2 * target.half),
    )
    sub.title = edge ? '从当前视点到目标中心的射线到前景球面的距离，负值表示穿入天体。' : ''
    if (body && edge) {
      say(
        status,
        (body.dark === null && code === 'hidden') ||
          (body.dark && code === 'clear') ||
          (body.masks.length && !body.dark)
          ? '信标' + name + ' · ' + site
          : '信标' + name,
      )
      detail.title = site
    } else detail.title = ''
    const current = el('.fp-bars .at')
    current?.classList.remove('at')
    el('[data-stop="' + km + '"]').classList.add('at')
    clear.hidden = near == null || near === km
    clear.dataset.value = near ?? ''
    say(clear, clear.hidden ? '' : '选 ' + near + ' km')
    clear.title = '选取最近的通畅落点，不会立即启航'
    redraw()
  }

  function choose(key) {
    row = survey.lookup.get(key) || survey.initial
    select.value = row.key
    origin = false
    stage = previous?.key === row.key ? previous.stage : row.variable && row.cone ? 'rim' : 'sky'
    previous = null
    makeBands(panel, row, plan)
    sync()
  }
  function onClick(e) {
    const button = e.target.closest('button'),
      tick = e.target.closest('[data-stop]')
    if (tick) {
      origin = false
      change(+tick.dataset.stop)
      return
    }
    if (!button || button.disabled) return
    if (button === toggle) origin = !origin
    else if (button.dataset.skyMode) stage = button.dataset.skyMode
    else if (button === clear && button.dataset.value) {
      origin = false
      change(+button.dataset.value)
      return
    } else return
    sync()
  }
  panel.addEventListener('click', onClick)
  select.onchange = () => choose(select.value)
  const resize = new ResizeObserver(redraw)
  resize.observe(screen)
  choose(row.key)
  return {
    count: survey.changes.length,
    set(n) {
      km = n
      origin = false
      sync()
    },
    refresh: redraw,
    close() {
      closed = true
      if (frame) cancelAnimationFrame(frame)
      panel.removeEventListener('click', onClick)
      resize.disconnect()
      renderer?.close()
      panel.replaceChildren()
    },
    result() {
      return {
        key: row.key,
        keep: row.keep,
        code: data.code,
        screen: data.screen,
        range: data.target.distance,
        clearance: data.edge?.clearance,
        stage,
      }
    },
  }
}
