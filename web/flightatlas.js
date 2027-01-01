import { traverseMenu, monumentAtlas } from './monumentmap.js'
import { atBuilding, nearbyBuilding, plotRoof, siteLabel } from './fieldnames.js'
import { plantAt, visibleProcess, worksBay, placard, tagHit } from './factorymark.js'
import { padCode } from './landingnames.js'
import { icon, escapeHTML as esc } from './icons.js'
import { hasCloudSea } from './cloudsea.js'
import { stormCentres, stormOrder, drawWeather } from './weatherplate.js'
import { roofAt } from './aerodrome.js'
import { projection } from './planisphere.js'
import { chartCache } from './chartcache.js'
import { coastFix, isWaterWorld, coastMark, rememberCoast, channelFix, stages } from './coastfix.js'
import { riverPoint, springBed } from './river.js'
import { springCenter } from './overfall.js'
import { reliefLegend } from './hypsometry.js'
import { overlooks, overlookAt } from './overlook.js'
import { anchored } from './mapframe.js'
import { interpolatePoint, headingDelta, offsetPoint, rangeBearing, entryFix } from './geodesy.js'
import {
  available,
  heading,
  label,
  badge,
  logged,
  position,
  range,
  fieldLocation,
  action,
  boardList,
} from './flightcards.js'

export function pageMap(plan, state, ground) {
  const btn = (id, name) => `<button data-air="proj-${id}">${name}</button>`
  const local = available(plan, 0)
  const shore = local && isWaterWorld(plan.chart)
  const stations = shore ? overlooks(plan.chart, state.at, ground) : []
  const views = stations.length
    ? '<div class="da-views" role="group" aria-label="观景航点">' +
      icon('focus', 16) +
      stations
        .map(
          ({ key, title }) =>
            `<button type="button" data-air="${key}" title="将${title}设为观景航点">${title}</button>`,
        )
        .join('') +
      '</div>'
    : ''
  const streams =
    shore && plan.chart.streams?.length
      ? stages
          .map(
            ([key, text, label]) =>
              `<button type="button" data-air="${key}" title="标记最近一条河的${label}">${text}</button>`,
          )
          .join('')
      : ''
  return `<main class="da-sheet da-atlas">
 <div class="da-sheet-head"><h2>${icon('planet', 22)}　${esc(plan.chart.name)}</h2>${action('hide', '收起', 'close', 'L')}</div>
 <div class="da-split">
  <section class="da-plates">
   <div class="da-tape"><div>${btn('globe', '星球')}${btn('flat', '全域')}${local ? btn('local', '近地') + btn('relief', '立体') : hasCloudSea(plan.chart) ? btn('storm', '气旋') : ''}</div>
   <section>${local ? action('portview', plan.chart.ports ? '勘察区' : '港区', 'station') : ''}${action('locate', '本舰', 'locate')}${action('aim', '目标', 'focus')}${action('less', '缩小', 'minus')}${action('plus', '放大', 'plus')}</section></div>
   <div class="da-map"><canvas aria-label="可旋转的星球地图"></canvas><span></span>
   ${local ? '<div class="da-works-map" hidden><button type="button" hidden data-air="liftview" title="查看 A-01 太空电梯基座">电梯基座</button><button type="button" data-air="plantview">定位厂区</button><select aria-label="设施航点" title="选取地面设施并设为航点" hidden></select><button type="button" data-air="factory" hidden>近看厂区</button></div>' : ''}
   ${shore ? '<div class="da-sights"><button type="button" data-air="shore" title="在本舰附近寻找水岸，设为自定航点">' + icon('location', 15) + '近岸水域</button>' + streams + views + '<output aria-live="polite"></output></div>' : ''}</div>
   <div class="da-caption">${local ? '拖动旋转或平移　·　滚轮缩放　·　点选地表设航点' : '点选信号切换导航目标'}</div>
  </section>
  <aside>${traverseMenu}<div class="da-fixhead">导航目标 <small>大圆距离</small></div>
  <div class="da-waylist">${boardList(plan, state)}</div>
  <div class="da-auto">${action('next', '下一目标', 'right', 'N')}${action('plot', '引导飞行', 'send', 'R', 'da-accent')}</div></aside>
 </div></main>`
}

// Only trace the wetted, contiguous part of the headstream. The flight
// profile includes dry guard samples upstream, and the pool below the
// cliff is reached in free fall, not by a river crossing the ridge.
export function springCourse(c) {
  const bed = springBed(c)
  if (!bed || !c.liquid) return null
  const path = []
  const end = bed.route.nodes.length - 1
  for (let i = end; i >= 0; i -= 3) {
    const p = riverPoint(bed, c.R, i)
    const surface = c.surface(p)
    if (!surface.wet || surface.water <= 0) break
    path.push(p)
  }
  if (path.length < 2) return null
  const s = c.spring
  const reach = s.speed * Math.sqrt((2 * s.rise) / c.chart.gravity)
  const mid = springCenter(0)
  const lead = s.lip - reach
  const [a, b] = s.axis
  return {
    path: path.reverse(),
    impact: offsetPoint(
      c.chart.sites[s.site].at,
      s.mouth[0] + a * lead + b * mid,
      s.mouth[1] + b * lead - a * mid,
      c.R,
    ),
  }
}

function drawFall(ctx, proj, fall) {
  if (!fall) return
  const [x, y] = proj.place(fall.path.at(-1))
  const [u, v] = proj.place(fall.impact)
  const len = Math.hypot(x - u, y - v)
  if (
    len < 5 ||
    !Number.isFinite(len) ||
    x < -len ||
    x > proj.width + len ||
    y < -len ||
    y > proj.height + len
  )
    return
  ctx.save()
  ctx.strokeStyle = '#c2f9fb'
  ctx.fillStyle = '#7de5ec50'
  ctx.shadowColor = '#062c45'
  ctx.shadowBlur = 3
  ctx.lineWidth = 1.7
  // A break across the stream at the lip, a dashed line through the
  // air, and an open circle at the plunge pool.
  const a = ((v - y) / len) * 3.6,
    b = ((x - u) / len) * 3.6
  ctx.beginPath()
  ctx.moveTo(x + a, y + b)
  ctx.lineTo(x - a, y - b)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(u, v)
  ctx.setLineDash([2, 3])
  ctx.stroke()
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.arc(u, v, Math.min(5, 0.23 * len), 0, 2 * Math.PI)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

const { sin, cos, PI, hypot, min, max } = Math
const bound = (n, l, h) => max(l, min(h, n))
// The close height raster resolves the banks. Retain flow direction
// and a thin centreline when a bend is smaller than a chart pixel.
function flowLines(ctx, proj, lines) {
  if (!lines.length || proj.metres > 78) return
  ctx.save()
  ctx.lineJoin = ctx.lineCap = 'round'
  const width = Math.max(1.08, Math.min(2.15, 19 / proj.metres))
  for (const line of lines) {
    const points = line.map(proj.place)
    const visible = points.some(
      ([x, y]) => x >= -20 && x < proj.width + 20 && y >= -20 && y < proj.height + 20,
    )
    if (!visible) continue
    ctx.beginPath()
    for (const p of points) ctx.lineTo(p[0], p[1])
    ctx.strokeStyle = 'rgba(4,34,46,.61)'
    ctx.lineWidth = width + 1.5
    ctx.stroke()
    ctx.strokeStyle = 'rgba(95,205,232,.87)'
    ctx.lineWidth = width
    ctx.stroke()
    let gap = 48
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        [x, y] = points[i]
      const span = Math.hypot(x - a, y - b)
      gap += span
      if (gap < 77 || span < 0.12) continue
      gap = 0
      const f = (x - a) / span,
        g = (y - b) / span
      ctx.beginPath()
      ctx.moveTo(x - 4 * f + 3.4 * g, y - 4 * g - 3.4 * f)
      ctx.lineTo(x + f, y + g)
      ctx.lineTo(x - 4 * f - 3.4 * g, y - 4 * g + 3.4 * f)
      ctx.strokeStyle = '#d1fbff'
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
  }
  ctx.restore()
}
function paintGrid(ctx, place, proj, w, h, mode, chart, sampling) {
  const { axis, radiusPX, metres } = proj
  ctx.lineWidth = 0.78
  ctx.strokeStyle = 'rgba(179,225,244,.22)'
  if (mode === 'local') {
    const step =
      [25, 50, 100, 250, 500, 1000, 2000, 5000, 10000, 25000].find((v) => v >= metres * 49) || 50000
    const d = step / metres
    ctx.beginPath()
    for (let x = (w / 2) % d; x < w; x += d) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
    }
    for (let y = (h / 2) % d; y < h; y += d) {
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
    }
    ctx.stroke()
    ctx.fillStyle = '#d8f1ff'
    ctx.fillRect(16, h - 17, d, 1)
    ctx.fillRect(16, h - 22, 1, 6)
    ctx.fillRect(16 + d, h - 22, 1, 6)
    ctx.font = '11px system-ui'
    ctx.fillText(range(step), 16, h - 28)
    const start = 34 + d
    reliefLegend(ctx, chart.terrain, start, h - 20, sampling, w - start - 396)
    return
  }
  if (mode === 'globe') {
    const halo = ctx.createRadialGradient(w / 2, h / 2, radiusPX, w / 2, h / 2, radiusPX + 21)
    halo.addColorStop(0, 'rgba(124,204,255,.34)')
    halo.addColorStop(0.21, 'rgba(66,153,213,.143)')
    halo.addColorStop(1, 'rgba(56,129,213,0)')
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, radiusPX + 21, 0, PI * 2)
    ctx.arc(w / 2, h / 2, radiusPX, 0, PI * 2, true)
    ctx.fillStyle = halo
    ctx.fill()
    ctx.strokeStyle = 'rgba(168,224,255,.42)'
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, radiusPX, 0, PI * 2)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(201,225,227,.17)'
  } else ctx.strokeRect(w / 2 - axis, h / 2 + (proj.latitude * axis) / PI - axis / 2, 2 * axis, axis)
  const times = (n, unit) => {
    for (let i = -n; i <= n; i++) unit(i)
  }
  ctx.beginPath()
  for (let i = -5; i <= 5; i++) {
    let last = false
    times(90, (k) => {
      const p = place([(i * PI) / 12, (k * PI) / 90])
      if (p) last && Math.abs(last[0] - p[0]) < axis ? ctx.lineTo(...p) : ctx.moveTo(...p)
      last = p
    })
  }
  for (let i = -12; i < 12; i++) {
    let last
    times(45, (k) => {
      const p = place([(k * PI) / 90, (i * PI) / 12])
      if (p) last ? ctx.lineTo(...p) : ctx.moveTo(...p)
      last = p
    })
  }
  ctx.stroke()
  const day = place(chart.sun)
  if (day) {
    ctx.beginPath()
    ctx.arc(...day, 4.5, 0, PI * 2)
    ctx.strokeStyle = '#ffd195'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(...day, 1.6, 0, PI * 2)
    ctx.fillStyle = '#ffc974'
    ctx.fill()
  }
}

export function planetMap(root, plan, crust, initial, select, pointAt, shared) {
  const q = (sel) => root.querySelector(sel)
  const canvas = q('.da-map canvas'),
    ctx = canvas.getContext('2d')
  const cursor = q('.da-map span')
  const winds = hasCloudSea(plan.chart) ? stormCentres(plan.chart) : null
  const caption = q('.da-caption')
  let selected, sequence
  const shore = q('[data-air=shore]')
  const views = shore ? overlooks(plan.chart, initial.at, crust) : []
  const buttons = [...root.querySelectorAll('.da-sights button')]
  const lines =
    crust.channels
      ?.filter(Boolean)
      .map((bed) => bed.route.nodes.map((_, i) => riverPoint(bed, crust.R, i))) || []
  const fall = springCourse(crust)
  if (fall) lines.push(fall.path)
  const status = q('.da-sights output')
  let coastal = false,
    failed = false
  const maps = shared || chartCache(crust)
  let state = initial,
    grab,
    scale = 1,
    mode = initial.height < 9000 && crust.solid ? 'local' : 'globe'
  let center = state.at.slice(),
    proj,
    width = 0,
    height = 0,
    power,
    live = 0,
    abandoned = false,
    prior = '',
    cursorPos
  const hits = [], factories = [], structures=[]
  let manifest
  const visits = monumentAtlas(
    q('.da-visit'),
    plan.chart,
    (at) => {
      inspected = undefined
      focusHere(at, 0.63)
      cursorPos = null
      rerender()
    },
    pointAt,
  )
  const panel = q('.da-works-map')
  const picker = panel?.querySelector('select')
  const mast = panel?.querySelector('[data-air=liftview]')
  const terminal = () => mode === 'relief' && plan.chart.ports?.built & 1 && plan.chart.terminal
  function focusSite(site) {
    if (!site) return
    inspected = undefined
    focusHere(site.at, 35, 169)
    cursorPos = null
    if (!state.legs) pointAt(site.at)
    rerender()
  }
  if (picker)
    picker.onchange = () => {
      const at = picker.value
      picker.value = ''
      if (at !== '') focusSite(manifest?.[Number(at)])
    }
  let inspected
  const plants = () => (plan.chart.sites || []).map((_, k) => k).filter((k) => plantAt(plan.chart, k))
  const worksPoint = (pad) => offsetPoint(plan.chart.sites[pad].at, worksBay.east, worksBay.north, crust.R)
  function locatePlant(pad) {
    if (!plantAt(plan.chart, pad)) return
    inspected = pad
    focusHere(worksPoint(pad), 35, 185)
    cursorPos = null
    rerender()
  }
  const observer = new ResizeObserver(() => {
    if (canvas.clientWidth && canvas.clientHeight) rerender()
  })
  observer.observe(canvas)
  const rerender = () => {
    if (!live && !abandoned) live = requestAnimationFrame(draw)
  }
  const detach = maps.open(rerender)
  function projectionNow() {
    return projection(
      mode === 'relief' ? 'local' : mode,
      canvas.clientWidth,
      canvas.clientHeight,
      center,
      crust.R,
      scale,
    )
  }
  // Shift in the visible tangent plane. Keeping the focal altitude makes
  // the terrain under the two fingers (or wheel) stay under the gesture.
  function slide(view, from, to, ratio) {
    const x = (to[0] - view.width / 2) * ratio + view.width / 2 - from[0]
    const y = (to[1] - view.height / 2) * ratio + view.height / 2 - from[1]
    center = view.shift(x, y)
    const ground = crust.surface(center)
    lift = view.target[1] - (ground.wet ? ground.water : ground.h)
  }
  function zoom(k, cursor) {
    const anchor = mode !== 'relief' && cursor && projectionNow().pick(...cursor)
    scale = bound(
      scale * k,
      mode === 'globe' ? 0.7 : mode === 'flat' ? 1 : 0.18,
      mode === 'globe'
        ? winds
          ? crust.R / 132000
          : 3.7
        : mode === 'flat'
          ? 2.25
          : mode === 'relief'
            ? 320
            : 48,
    )
    if (anchor) center = anchored(projectionNow(), anchor, ...cursor)
    if (mode === 'relief' && proj?.shift && cursor)
      slide(proj, cursor, cursor, projectionNow().metres / proj.metres)
    rerender()
  }
  const normalHint = caption.textContent
  const raised = q('[data-air=proj-relief]')
  let surface,
    starting = false,
    yaw = 0.59,
    elevation = 0.715,
    lift = 0
  function flatten() {
    if (abandoned) return
    surface?.dispose()
    surface = undefined
    if (raised) raised.disabled = true
    if (mode !== 'relief') return
    setMode('local')
    caption.textContent = '立体显示不可用，已回到近地地图'
    update(state)
  }
  function prepareSurface() {
    if (!surface && !starting) {
      starting = true
      import('./reliefstage.js')
        .then(({ reliefStage }) => {
          starting = false
          if (abandoned || mode !== 'relief') return
          surface = reliefStage(crust, rerender, flatten)
          rerender()
        })
        .catch(flatten)
    }
  }
  function frameSite(at, zoom) {
    yaw = 0.59
    elevation = 0.715
    lift = 0
    scale = zoom
    const close = (p) => p && rangeBearing(at, p, crust.R).range < 1
    const m = plan.chart.monuments?.find((p) => close(p.at))
    if (m) {
      const top = Math.max(0, ...m.parts.map((part) => part.center[1] + part.size[1] * 0.5))
      const { az, range: distance } = rangeBearing(m.at, m.entry.at, crust.R)
      const floor = crust.surface(m.at),
        gate = crust.surface(m.entry.at)
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
      // Fit the approach and roof together. A distant gate can be down a
      // slope or at sea level, not necessarily on the district's datum.
      const slant = bound(0.62 + 0.14 * (aspect - 1.3), 0.39, 0.93)
      yaw = PI - az + slant
      elevation = 0.543
      const focal = m.datum + top * 0.342
      lift = focal - (floor.wet ? floor.water : floor.h)
      const below =
        cos(slant) * distance * sin(elevation) + (focal - (gate.wet ? gate.water : gate.h)) * cos(elevation)
      const lower = panel && !panel.hidden ? 0.367 : 0.415
      const span = Math.max(
        5420,
        top * 1.73,
        below / lower,
        (sin(slant) * distance) / 0.455 / Math.max(0.01, aspect),
      )
      scale = 9400 / Math.max(5250, span * Math.min(1, aspect))
    } else if (plants().some((i) => close(worksPoint(i)))) {
      yaw = worksBay.angle - 0.21
      elevation = 0.64
      lift = 6
      scale = canvas.clientWidth < 420 ? 146 : 185
    } else if (plan.chart.sites.some((p) => close(p.at))) {
      yaw = -0.2
      elevation = 0.79
      lift = 8
      scale = 41
    } else if (atBuilding(plan.chart, at)) {
      lift = 5
      scale = 169
    }
  }
  function focusHere(at, zoom, detail) {
    if (mode === 'relief') frameSite(at, detail || zoom)
    else {
      setMode('local')
      scale = zoom
    }
    center = at.slice()
    rerender()
  }
  function setMode(kind) {
    if (kind === 'relief' && (!raised || raised.disabled)) return
    if (kind === 'relief' && mode === kind) return
    grab = null
    proj = undefined
    cursorPos = null
    rerender()
    const last = mode
    mode = kind
    if (kind === 'relief') {
      if (last !== 'local' && last !== 'relief') center = state.at.slice()
      frameSite(center, last === 'local' ? scale : 1)
      prepareSurface()
      caption.textContent = matchMedia('(pointer:coarse)').matches
        ? '单指旋转　·　双指缩放或平移　·　轻触地面设航点'
        : '拖动旋转俯仰　·　右键拖动平移　·　滚轮缩放　·　点地面设航点'
      prior = ''
      return
    }
    caption.textContent = normalHint
    if (last === 'relief') {
      surface?.dispose()
      surface = undefined
      delete canvas.dataset.relief
      if (kind === 'local') {
        scale = bound(scale, 0.18, 48)
        prior = ''
        return
      }
    }
    center = (kind === 'local' && state.focus && state.target !== 3 ? entryFix(state) : state.at).slice()
    scale = 1
    prior = ''
    rerender()
  }
  function command(key) {
    if (key === 'locateGate' || key === 'markGate') return visits.command(key)
    if (key === 'liftview' && terminal()) {
      const tower = terminal()
      const crown = tower.parts.find((p) => p.kind === 'crown')
      if (!crown) return
      const [east, up, south] = crown.center
      const a = tower.bearing
      center = offsetPoint(
        plan.chart.sites[0].at,
        cos(a) * east - sin(a) * south,
        -sin(a) * east - cos(a) * south,
        crust.R,
      )
      const q = crust.surface(center)
      lift = tower.datum + up * 0.68 - (q.wet ? q.water : q.h)
      yaw = 0.67 - a
      elevation = 0.555
      scale = 0.954
      cursorPos = null
      return rerender()
    }
    if (key === 'plantview') {
      const sites = plants()
      if (!sites.length) return
      const i = sites.indexOf(inspected)
      return locatePlant(
        i >= 0
          ? sites[(i + 1) % sites.length]
          : sites.includes(state.target)
            ? state.target
            : sites.reduce((a, b) =>
                rangeBearing(state.at, worksPoint(a), crust.R).range <=
                rangeBearing(state.at, worksPoint(b), crust.R).range
                  ? a
                  : b,
              ),
      )
    }
    // Fit the six roofs, the asphalt loop and the two rows of controls.
    // Looking at a port never retargets the ship or cancels a flight.
    if (key === 'portview' && crust.solid && plan.chart.sites?.length) {
      const sites = plan.chart.sites
      const nearest = sites.reduce((a, b) =>
        rangeBearing(state.at, b.at, crust.R).range < rangeBearing(state.at, a.at, crust.R).range ? b : a,
      )
      const port = sites[state.target] || nearest
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      const top = q('.da-sights')?.offsetHeight || 0
      const margin = Math.max(44, top + 21)
      const usable = Math.max(0.39 * h, h - 2 * margin)
      focusHere(
        port.at,
        bound((9400 / Math.max(1, Math.min(w, h))) * Math.min(w / 271, usable / 243), 1, 34),
        41,
      )
      cursorPos = null
      return
    }
    if (shore && !state.legs && buttons.some((b) => b.dataset.air === key)) {
      const fix =
        key === 'shore'
          ? coastFix(crust, state.at)
          : views.find((v) => v.key === key) || channelFix(crust, state.at, key)
      if (!fix) {
        failed = true
        status.textContent = key === 'shore' ? '未找到近岸水域' : '未找到合适河段'
        return
      }
      if (pointAt(fix.at) === false) return
      failed = false
      rememberCoast(plan.chart, fix)
      focusHere(
        fix.at,
        fix.subject ? fix.scale || 5.8 : fix.key ? 4.3 : bound(3500 / Math.max(200, fix.range), 0.28, 5),
      )
      rerender()
      status.textContent = '正在设定航点'
      return
    }
    if (key === 'proj-storm' && winds) {
      if (!sequence) sequence = stormOrder(winds, state.focus.at, crust.R)
      const next = sequence.shift()
      sequence.push(next)
      selected = next
      mode = 'globe'
      center = next.at.slice()
      scale = crust.R / (2.27 * next.span)
      cursorPos = null
      rerender()
      return
    }
    if (key === 'aim' || key === 'locate' || key.startsWith('proj-')) {
      selected = sequence = undefined
    }
    if (key.startsWith('proj-')) setMode(key.slice(5))
    if (key === 'aim' || key === 'locate') {
      center = (key === 'aim' ? state.focus.at : state.at).slice()
      lift = 0
      rerender()
    }
    if (key === 'plus' || key === 'less') zoom(key === 'plus' ? 1.34 : 0.75)
  }
  function update(s) {
    state = s
    visits.update(s)
    const suggested = s.target === 20 ? coastMark(plan.chart, s.mark) : null
    coastal = !!suggested
    if (shore) {
      for (const b of buttons) {
        b.disabled = !!s.legs
        b.setAttribute('aria-pressed', String(coastal && b.dataset.air === (suggested.key || 'shore')))
      }
      if (!failed) {
        const note = suggested?.subject
          ? s.auto
            ? '飞往' + suggested.label
            : s.distance < 20
              ? 'B 镜头 · T 对准' + suggested.subject
              : 'R 引导 · 抵达后依次按 B、T'
          : coastal
            ? (suggested.key ? '顺流 ' + heading(suggested.az) + ' · ' : '') +
              '水深约 ' +
              range(suggested.depth) +
              (s.auto ? ' · 引导中' : s.distance < 16 ? ' · 已抵达' : ' · R 引导')
            : ''
        if (status.textContent !== note) status.textContent = note
      }
    }
    if (panel) {
      const sites = plants()
      if(manifest!==plan.chart.buildings) {
        manifest=plan.chart.buildings
        picker.hidden=!manifest?.length
        picker.innerHTML=manifest?.length
          ? '<option value="">设施航点 · '+manifest.length+'</option>'+
            manifest.map((a,i)=>'<option value="'+i+'">'+esc(siteLabel(a))+'</option>').join('')
          : ''
      }
      const liftOn=!!terminal()
      if(mast.hidden===liftOn)mast.hidden=!liftOn
      const any=!!(sites.length||manifest?.length||liftOn)
      if(panel.hidden===any) panel.hidden=!any
      const zoom=panel.querySelector('[data-air=plantview]')
      if(zoom.hidden===!!sites.length)zoom.hidden=!sites.length
      if (any) {
        const near = s.surface?.site
        const label = sites.length > 1 && sites.includes(inspected) ? '下一厂区' : '定位厂区'
        if (zoom.textContent !== label) zoom.textContent = label
        const title = sites.map(k=>padCode(k)+' 厂区 · '+visibleProcess(plantAt(plan.chart,k))).join('、')
        if (zoom.title !== title) zoom.title = title
        const go = panel.querySelector('[data-air=factory]')
        const show = s.phase === 'ground' && sites.includes(near) && s.crew?.length === 4 &&
          (!sites.includes(inspected) || inspected === near)
        const close=!show && nearbyBuilding(plan.chart,s)
        const titleText=close?'近看设施':'近看厂区'
        if(go.textContent!==titleText)go.textContent=titleText
        const allow=!!(show||close)
        if (go.hidden === allow) go.hidden = !allow
      }
    }
    const current = [
      s.target,
      plan.chart.ports?.mills?.join(','),
      plan.chart.ports?.surfaceVersion, manifest?.length,
      s.log?.seen,
      s.log?.visits,
      s.log?.ports,
      mode,
      !!s.auto,
      coastal,
      s.target === 20 ? s.mark : '',
    ].join(':')
    if (current !== prior) {
      const list = q('.da-waylist')
      const oldTop = list.scrollTop
      list.innerHTML = boardList(plan, s)
      list.scrollTop = oldTop
      if (prior.split(':')[0] !== String(s.target)) {
        const chosen = list.querySelector('[aria-current=true]')
        chosen?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        if (prior !== '') {
          if (winds) selected = sequence = undefined
          center = s.focus.at.slice()
          if(mode==='relief')frameSite(center,scale)
        }
      }
      for (const x of root.querySelectorAll('[data-air^=proj-]'))
        x.setAttribute('aria-current', String(x.dataset.air === 'proj-' + mode))
      prior = current
    } else {
      for (const b of root.querySelectorAll('[data-fix]')) {
        const k = Number(b.dataset.fix),
          at = fieldLocation(plan, s, k)
        const d = at ? range(rangeBearing(s.at, at, crust.R).range) : '待追踪'
        const factory = k<3 && plantAt(plan.chart,k)
        const info = badge(k) + '　' + (factory ? '厂区 · '+visibleProcess(factory)+'　' : '') + d
        const tag = b.querySelector('small')
        if (tag.textContent !== info) tag.textContent = info
      }
    }
    q('[data-air=next]').disabled = !!s.legs
    const plot = q('[data-air=plot]')
    plot.disabled = !!s.legs
    const title = s.legs ? '航段执行中' : s.auto ? '解除引导' : '引导飞行'
    if (plot.getAttribute('aria-label') !== title) {
      plot.querySelector('span').textContent = title
      plot.setAttribute('aria-label', title)
      plot.title = title + (s.legs ? '' : '　R')
    }
    rerender()
  }
  function draw() {
    live = 0
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || abandoned) return
    const d = min(devicePixelRatio, 2)
    if (w !== width || h !== height || d !== power) {
      width = w
      height = h
      power = d
      canvas.width = w * d
      canvas.height = h * d
    }
    proj = projectionNow()
    center = proj.point
    const model = mode === 'relief'
    ctx.setTransform(d, 0, 0, d, 0, 0)
    if (model) {
      try {
        proj = surface?.draw(ctx, proj, d, yaw, elevation, lift)
      } catch (error) {
        console.warn('立体地图', error)
        flatten()
        return
      }
      const status = proj ? 'ready' : 'loading'
      if (status !== canvas.dataset.relief) canvas.dataset.relief = status
      if (!proj) {
        cursor.textContent = '正在测绘地形…'
        return
      }
    } else {
      delete canvas.dataset.relief
      ctx.clearRect(0, 0, w, h)
      maps.draw(ctx, proj, d, !!grab)
      paintGrid(ctx, proj.place, proj, w, h, mode, plan.chart, maps.sampling?.())
    }
    const place = proj.place
    if (winds) {
      const name = selected ? 'storm' : mode
      for (const el of root.querySelectorAll('[data-air^=proj-]')) {
        const on = el.dataset.air === 'proj-' + name
        if (el.getAttribute('aria-current') !== String(on)) el.setAttribute('aria-current', String(on))
      }
      const text = selected
        ? '气旋 ' +
          String(selected.id).padStart(2, '0') +
          '　·　距目标 ' +
          range(selected.range) +
          '　·　再次点击切换'
        : '拖动旋转　·　滚轮缩放　·　气旋查看目标附近的风暴'
      if (caption.textContent !== text) caption.textContent = text
      if (mode === 'globe') drawWeather(ctx, proj, winds, selected)
    }
    if (mode === 'local') {
      flowLines(ctx, proj, lines)
      drawFall(ctx, proj, fall)
      if(manifest && proj.metres<=1.44) for (const plot of manifest) plotRoof(ctx,proj,plot,crust.R)
    }
    hits.length = 0
    const s = state
    const track = s.recall ? plan.chart.home : entryFix(s)
    ctx.strokeStyle = '#fece78'
    ctx.lineWidth = 1.7
    ctx.setLineDash([5, 5])
    ctx.beginPath()
    let prev
    for (let i = 0; i <= 96; i++) {
      const p = place(interpolatePoint(s.at, track, i / 96))
      if (p) {
        if (prev && Math.abs(p[0] - prev[0]) < w * 0.48) ctx.lineTo(...p)
        else ctx.moveTo(...p)
      }
      prev = p
    }
    ctx.stroke()
    ctx.setLineDash([])
    ctx.textBaseline = 'middle'
    const viewpoint = s.target === 20 && !s.recall && overlookAt(plan.chart, s.mark, crust)
    // Show which way the camera will be facing. The thin sight line is
    // never a continuation of the amber path the pilot will fly.
    let lens
    if (viewpoint && (mode === 'local' || model)) {
      const p = place(viewpoint.at),
        q = place(viewpoint.focus.at)
      if (p && q && Math.hypot(q[0] - p[0], q[1] - p[1]) > 18) {
        const angle = Math.atan2(q[1] - p[1], q[0] - p[0])
        const span = Math.hypot(q[0] - p[0], q[1] - p[1])
        const long = Math.min(87, span * 0.78)
        const cone = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], long)
        cone.addColorStop(0, 'rgba(123,232,222,.5)')
        cone.addColorStop(1, 'rgba(123,232,222,.025)')
        ctx.save()
        ctx.fillStyle = cone
        ctx.beginPath()
        ctx.moveTo(...p)
        ctx.arc(p[0], p[1], long, angle - 0.41, angle + 0.41)
        ctx.closePath()
        ctx.fill()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = '#96dfd6'
        ctx.setLineDash([2, 4])
        ctx.beginPath()
        ctx.moveTo(...p)
        ctx.lineTo(...q)
        ctx.stroke()
        ctx.restore()
        lens = q
      }
    }
    const busy = []
    const mark = (p, k, title, tint, active, rotation) => {
      if (!p || p[0] < -9 || p[0] > w + 9 || p[1] < -9 || p[1] > h + 9) return
      const [x, y] = p
      if (k >= 0) hits.push({ x, y, k })
      ctx.save()
      ctx.translate(x, y)
      ctx.lineWidth = active ? 2 : 1.4
      ctx.strokeStyle = tint
      ctx.fillStyle = '#051018'
      ctx.shadowBlur = 4
      ctx.shadowColor = '#080e12'
      if (active) {
        ctx.beginPath()
        ctx.arc(0, 0, 11.5, 0, 2 * PI)
        ctx.stroke()
      }
      ctx.beginPath()
      if (rotation != null) {
        ctx.save()
        ctx.rotate(rotation)
        ctx.moveTo(0, -10)
        ctx.lineTo(6, 6)
        ctx.lineTo(0, 3)
        ctx.lineTo(-6, 6)
        ctx.closePath()
        ctx.restore()
        ctx.fillStyle = tint
      } else if (k >= 0 && k < 3) {
        ctx.rect(-5, -5, 10, 10)
        ctx.rect(-2, -2, 4, 4)
      } else if (k >= 3 && k < 8) {
        ctx.arc(0, 0, 4.5, 0, PI * 2)
      } else if (k >= 13 && k < 19) {
        ctx.moveTo(0, -5)
        ctx.lineTo(5, 5)
        ctx.lineTo(-5, 5)
        ctx.closePath()
      } else {
        ctx.moveTo(0, -6)
        ctx.lineTo(6, 0)
        ctx.lineTo(0, 6)
        ctx.lineTo(-6, 0)
        ctx.closePath()
      }
      ctx.fill('evenodd')
      ctx.stroke()
      ctx.restore()
      if (!title) return
      ctx.font = (active ? 'bold 13' : '11') + 'px system-ui'
      const len = ctx.measureText(title).width + 12
      const y0 = y - 10
      let spot
      for (const [a, b] of [
        [x + 14, y0],
        [x - 14 - len, y0],
        [x - len / 2, y0 - 25],
        [x - len / 2, y0 + 24],
      ]) {
        if (a < 0 || a + len > w || b < 0 || b + 20 > h) continue
        if (busy.some(([i, j, width]) => Math.abs(j - b) < 22 && i < a + len && i + width > a)) continue
        spot = [a, b, len]
        break
      }
      if (!spot) return
      busy.push(spot)
      ctx.fillStyle = 'rgba(7,20,32,.83)'
      ctx.fillRect(...spot, 20)
      ctx.fillStyle = tint
      ctx.fillText(title, spot[0] + 6, spot[1] + 10)
    }
    const pins = []
    const pin = (k) => {
      const loc = fieldLocation(plan, s, k),
        active = k === s.target
      const p = place(loc)
      if (!p || (!active && pins.some(([x, y]) => hypot(p[0] - x, p[1] - y) < (mode === 'local' ? 13 : 21))))
        return
      pins.push(p)
      const title = k===20 && atBuilding(plan.chart,s.mark) ? ''
        : active || k < 3 || mode === 'local' ? label(plan, k, s.mark) : badge(k)
      mark(
        p,
        k,
        title,
        active
          ? '#ffd887'
          : logged(s.log, k)
            ? '#90d4ba'
            : k < 3
              ? '#ace9ff'
              : k < 8
                ? '#c2b3ff'
                : k < 13
                  ? '#ffd79f'
                  : '#97efb8',
        active,
      )
    }
    pin(s.target)
    if (lens) mark(lens, -2, viewpoint.subject, '#a5ffed', false)
    for (let k = 0; k < 20; k++) {
      // Samples closest to the pad share a single pixel at globe
      // scale. Prefer the pad and its local chart to a stack of labels.
      if (mode !== 'local' && !model && k >= 8 && k < 19) continue
      if ((mode === 'local' || model) && k >= 3 && k < 8 && k !== s.target) continue
      if (k !== s.target && ((k === 19 && s.log?.fieldSet) || available(plan, k))) pin(k)
    }
    const contact = place(s.at)
    if (contact) {
      const front = place(offsetPoint(s.at, 17 * sin(s.yaw), 17 * cos(s.yaw), crust.R))
      const ang =
        front && Math.abs(front[0] - contact[0]) < w * 0.45
          ? Math.atan2(front[0] - contact[0], contact[1] - front[1])
          : s.yaw
      mark(contact, -1, '本舰', '#66f0ff', false, ang)
    }
    for (const t of s.traffic || []) mark(place(t.at), -1, t.name, '#95c8ff', false, t.yaw)
    if (mode === 'local' || model)
      for (const t of s.life || []) {
        const p = place(t.at)
        if (!p || pins.some(([x, y]) => hypot(x - p[0], y - p[1]) < 9)) continue
        pins.push(p)
        mark(p, t.kind + 13, '', '#81e8ae')
      }
    factories.length = 0
    structures.length=0
    if (panel && !panel.hidden) {
      const avoid = Math.max(0, q('.da-sights')?.offsetHeight || 0)
      const reserved = [...busy]
      for (const [x,y] of pins) reserved.push([x-10,y-10,20,20])
      for (const k of plants()) {
        const point = place(worksPoint(k))
        if (model && point && proj.metres < 0.55) {
          // Keep the clickable plate clear of the machinery below it.
          const rise = Math.min(h * 0.38, 12 / proj.metres)
          const half = Math.min(w * 0.36, 23 / proj.metres)
          reserved.push([point[0] - half, point[1] - rise, 2 * half, rise + Math.min(28, h * 0.15)])
        }
        const spot = placard(
          ctx,
          w,
          h,
          point,
          k,
          visibleProcess(plantAt(plan.chart, k)),
          reserved,
          avoid,
          Math.min(76, h * 0.3),
        )
        if (spot) factories.push(spot)
      }
      if(manifest?.length) {
        const chosen=s.target===20 && atBuilding(plan.chart,s.mark)
        const priority=chosen?[chosen,...manifest.filter(k=>k!==chosen)]:manifest
        for(const a of priority) {
          const p=place(a.at)
          if(!p||p[0]<0||p[0]>w||p[1]<0||p[1]>h)continue
          if(structures.some(b=>hypot(b.x-p[0],b.y-p[1])<15))continue
          ctx.save()
          ctx.translate(p[0],p[1])
          ctx.rotate(PI/4)
          ctx.fillStyle=a===chosen?'#ffd791':'#80f4dd'
          ctx.strokeStyle='#03141d'
          ctx.lineWidth=2
          ctx.fillRect(-5,-5,10,10)
          ctx.strokeRect(-5,-5,10,10)
          ctx.restore()
          const box=structures.length<7 && placard(ctx,w,h,p,0,'',reserved,avoid,Math.min(76,h*.3),{kind:a.kind,name:siteLabel(a)})
          structures.push({a,x:p[0],y:p[1],box})
        }
      }
    }
    visits.draw(ctx, w, h, place, model?'local':mode, [...busy, ...pins.map(([x, y]) => [x-10, y-10, 20, 20]),
      ...structures.map(b => b.box).filter(Boolean).map(b => [b.l,b.t,b.width,b.height])],
      q('.da-sights')?.offsetHeight || 0, Math.min(76,h*.3))
    const read = cursorPos && proj.pick(...cursorPos)
    const point = read || center
    let note = ''
    if (crust.solid && point) {
      const { h, water, wet } = crust.surface(point)
      const name = crust.terrain === 2 ? '熔岩' : water > 0 ? '河面 ' + range(water) : '水面'
      const d = water - h
      const deep = d < 10 ? d.toFixed(1) + ' m' : range(d)
      const sound =
        mode === 'local' || model
          ? (w < 520 ? (crust.terrain === 2 ? '熔岩深 ' : '水深 ') : name + ' · 深 ') + deep
          : name
      const roof = (mode === 'local' || model) && proj.metres < 3 ? roofAt(crust, point) : 0
      note =
        '　·　' +
        (wet ? sound : roof >= 1 ? (w >= 540 ? range(h) + ' · ' : '') + '建筑高约 ' + roof + ' m' : range(h))
    }
    cursor.textContent = (read ? '' : '中心　') + position(point, mode === 'local' || model ? 5 : 3) + note
  }
  const xy = (e) => {
    const r = canvas.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      cursorPos = xy(e)
      zoom(Math.exp(-e.deltaY * 0.0014), cursorPos)
    },
    { passive: false },
  )
  canvas.addEventListener('contextmenu', (e) => {
    if (mode === 'relief') e.preventDefault()
  })
  canvas.addEventListener('pointercancel', () => {
    grab = null
  })
  canvas.addEventListener('pointerdown', (e) => {
    const pan = mode === 'relief' && (e.button === 2 || e.shiftKey)
    const [x, y] = xy(e)
    if (mode === 'relief' && grab?.touch && !grab.pair && e.pointerType === 'touch' && proj?.shift) {
      const a = grab.touch
      grab.pair = {
        id: e.pointerId,
        at: [x, y],
        start: [(a[0] + x) / 2, (a[1] + y) / 2],
        span: Math.max(1, hypot(x - a[0], y - a[1])),
        scale,
        view: proj,
      }
      canvas.setPointerCapture(e.pointerId)
      return
    }
    if (grab || !proj || (e.button && !pan)) return
    grab = {
      x,
      y,
      pan,
      touch: e.pointerType === 'touch' ? [x, y] : null,
      id: e.pointerId,
      initial: proj.point,
      anchor: proj.pick(x, y),
      view: proj,
      dist: 0,
    }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = (cursorPos = xy(e))
    if (grab?.touch && grab.id === e.pointerId) grab.touch = [x, y]
    if (grab?.pair) {
      const { pair, touch } = grab
      if (pair.id === e.pointerId) pair.at = [x, y]
      const [a, b] = touch,
        [u, v] = pair.at
      scale = bound((pair.scale * hypot(u - a, v - b)) / pair.span, 0.18, 320)
      slide(pair.view, pair.start, [(u + a) / 2, (v + b) / 2], pair.scale / scale)
      rerender()
      return
    }
    if (grab?.id !== e.pointerId) {
      rerender()
      return
    }
    const dx = x - grab.x,
      dy = y - grab.y
    grab.dist = max(hypot(dx, dy), grab.dist)
    if (grab.dist < 4) return
    if (mode === 'relief') {
      if (grab.pan) {
        slide(grab.view, [0, 0], [dx, dy], 1)
      } else {
        yaw = grab.view.yaw - (dx * 5.5) / width
        elevation = bound(grab.view.elevation + (dy * 1.94) / height, 0.46, 1.48)
      }
      rerender()
      return
    }
    const a = grab.initial
    if (grab.anchor && (mode !== 'globe' || proj.pick(x, y))) {
      center = anchored(grab.view, grab.anchor, x, y)
    } else if (mode === 'globe')
      center = [bound(a[0] + dy / proj.radiusPX, -PI / 2, PI / 2), headingDelta(a[1], dx / proj.radiusPX)]
    else if (mode === 'flat')
      center = [a[0] + (dy * PI) / proj.axis, headingDelta(a[1], (dx * PI) / proj.axis)]
    rerender()
  })
  canvas.addEventListener('pointerleave', () => {
    cursorPos = null
    rerender()
  })
  canvas.addEventListener('lostpointercapture', () => {
    grab = null
    rerender()
  })
  canvas.addEventListener('pointerup', (e) => {
    if (grab?.id !== e.pointerId) return
    const [x, y] = xy(e)
    const tap = proj && !grab.pan && !grab.pair && grab.dist < 4 && hypot(x - grab.x, y - grab.y) < 5
    grab = null
    rerender()
    if (!tap) return
    if (visits.tap(x,y)) return
    const factory = factories.find(f=>tagHit(f,x,y))
    if (factory) return locatePlant(factory.pad)
    const target=structures.find(b=>tagHit(b.box,x,y)) ||
      structures.find(b=>hypot(x-b.x,y-b.y)<11)
    if(target && plan.chart.buildings?.includes(target.a))return focusSite(target.a)
    let dist = e.pointerType === 'touch' ? 21 : 13,
      nearest
    for (const dot of hits) {
      const d = hypot(dot.x - x, dot.y - y)
      if (d < dist) {
        dist = d
        nearest = dot
      }
    }
    if (nearest) return select(nearest.k)
    const hit = proj.pick(x, y)
    if (hit && crust.solid) pointAt(hit)
  })
  update(initial)
  return {
    update,
    command,
    get vista() { return visits.vista },
    source: maps.source,
    dispose() {
      abandoned = true
      surface?.dispose()
      observer.disconnect()
      detach()
      if (!shared) maps.dispose()
      cancelAnimationFrame(live)
    },
  }
}
