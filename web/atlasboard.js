import {
  inDeep,
  wayAt,
  stars,
  groups,
  gateDest,
  gateType,
  gateSite,
  bodyCode,
  passages,
  portList,
} from './galaxy.js'
import { leg, separation, orbitalAltitude, KM_AU, KM_UNIT } from './astrometry.js'
import { observer, sideView } from './orbitalframe.js'
import { gateSymbol, icon } from './icons.js'
import { tooltip } from './skycontrol.js'
import { atlasProfile, nearestSite, receivingEnd } from './atlasprofile.js'
import { renderSolar } from './atlasart.js'
import {
  atlasName,
  atlasChord,
  solarModel,
  solarPoint,
  atlasView,
  rotatedCamera,
  framesFor,
  firstDetail,
  outerLimit,
  solarScreen,
  safeFrame,
  chooseFrame,
  atlasLevels,
  scaleRule,
} from './atlasfocus.js'

const tool = (op, label, desc = label, cls = '') =>
  `<button type="button" class="${cls}" data-solar="${op}" aria-label="${desc}" title="${desc}">${label}</button>`
const tap = (op, name, desc) => tool(op, icon(name, 16), desc, 'solar-tap')
const toolbar = () => `<div class="atlas-steps" aria-label="星图比例层级"></div>
<div class="atlas-range" hidden>
    ${tool('pair', '', '同时查看两端的直距和投影距离', 'solar-range')}
    ${tool('side', '正侧', '将连线转到正侧，显示全长')}
   </div>
   <div class="atlas-dock">
 <div class="atlas-object">
  ${tap('prev', 'left', '上个航点 · ←')}
  ${tool('list', '', '选择星门、空间站或天体', 'solar-name')}
  ${tap('next', 'right', '下个航点 · →')}
 </div>
 <div class="atlas-buttons">
 ${tool('up', '拉远', '返回上一层 · 退格键')}
 ${tool('in', '放大', '向下一层放大 · 回车键')}
 ${tool('orbit', '轨道图', '在星系轨道图查看间距和飞行操作')}
 ${tool('plan', '设为终点', '在航线规划中选择这个航点', 'solar-plan')}
 </div>
</div><div class="atlas-choices" hidden></div>`
const range = (a, i, j) => separation(leg(a.id, i, j).au)
const kind = (a, i) => {
  if (inDeep(i)) return 'flag'
  const dest = gateDest(a, i)
  return dest != null
    ? gateSymbol(gateType(a, stars[dest]))
    : wayAt(a, i)[5]
      ? 'station'
      : i < 5
        ? 'focus'
        : 'planet'
}
function detail(a, i) {
  if (inDeep(i)) return '深空坐标'
  const gate = gateDest(a, i),
    w = wayAt(a, i)
  if (gate !== null) return passages[gateType(a, stars[gate])] + '星门 · ' + gateSite(a, i)
  if (w[5]) return '空间站 · ' + bodyCode(w)
  return i < 5 ? '作业点' : w[3] ? '卫星巡天台' : '行星巡天台'
}
function readout(a, i, base) {
  const d = orbitalAltitude(a, i)
  const height = d && Math.round(d.altitude).toLocaleString('en-US')
  return [
    detail(a, i),
    height && '距地表 ' + height + ' km',
    '从' + atlasName(a, base) + '出发　' + range(a, base, i),
  ]
    .filter(Boolean)
    .join('　·　')
}

export function makeAtlas(host, options, api) {
  const canvas = host.querySelector('canvas'),
    tip = host.querySelector('.sky-tip')
  const meter = host.querySelector('.galactic-scale')
  const card = host.closest('.route-planner').querySelector('.solar-inspector')
  const header = card.parentElement.querySelector('.atlas-inspector')
  let pinned = null,
    returning = null,
    transfer = null,
    cardID = ''
  const bar = document.createElement('div')
  bar.className = 'atlas-navigation'
  bar.hidden = true
  bar.innerHTML = toolbar()
  host.appendChild(bar)
  const $ = (s) => bar.querySelector(s)
  const name = $('.solar-name'),
    levels = $('.atlas-steps'),
    list = $('.atlas-choices')
  let system = null,
    way = null,
    base = null,
    paired = false,
    frames = [],
    guide = null
  let frame = observer(),
    step = 0,
    hover = null,
    aim = null,
    phase = 'out',
    stamp = '',
    hits = [],
    at = null
  let savedScroll = null
  // A very short landscape viewport cannot show the search toolbar,
  // map and tabs simultaneously. Scroll within this panel only.
  function reveal() {
    const scroller = host.closest('#content')
    if (!scroller || scroller.scrollHeight <= scroller.clientHeight) return
    const { top, bottom, height } = host.getBoundingClientRect()
    const available = scroller.getBoundingClientRect()
    if (height > available.height + 1 || (top >= available.top && bottom <= available.bottom + 1))
      return
    const start = scroller.scrollTop
    scroller.scrollTop += top - available.top - (available.height - height) / 2
    savedScroll = { scroller, start, finish: scroller.scrollTop }
  }
  let skipUntil = 0,
    direction = 0,
    spin = null
  const locked = () => phase === 'in'
  const available = () => locked() && !!at
  const root = () => system.star
  const lens = () => api.lens()
  const hide = () => {
    list.hidden = true
    name.setAttribute('aria-expanded', 'false')
  }
  const leave = () => {
    if (hover != null) {
      hover = null
      lens().redraw()
    }
    tooltip(tip, 0, 0, '')
    canvas.classList.remove('hotspot')
  }
  const press = (i) => {
    if (i === way) return
    paired = false
    way = i
    frames = framesFor(system, way, options.catalog)
    if (at) step = chooseFrame(frames, at.span)
    hover = null
    stamp = ''
    hide()
    lens().redraw()
  }
  const centered = (m, ms = 670, cam = lens()) => {
    const v = cam.state()
    const box = safeFrame(v.width, v.height)
    const [x, y, k] = atlasView(box, frame, m)
    delete host.dataset.atlasSpan
    cam.fly(x, y, k, ms)
  }
  function fly(to, ms, cam = lens()) {
    if (!locked()) return
    if (to < 0) {
      api.out(root().id)
      return
    }
    leave()
    hide()
    paired = false
    step = Math.max(0, Math.min(frames.length - 1, to))
    aim = step
    spin = null
    const shot = frames[step]
    const duration =
      ms ?? Math.min(1060, 380 + Math.abs(Math.log10((at?.span || shot.span) / shot.span)) * 125)
    centered(shot, duration, cam)
  }
  function activate(id, choice = null, depth = 0, ms = 880, cam = lens(), restore = null) {
    if (!stars[id] || !options.catalog) return
    const a = stars[id]
    hide()
    if (!system || system.star !== a) system = solarModel(a)
    guide = options.solarGuide(id)
    pinned = Number.isInteger(restore?.pinned) && wayAt(a, restore.pinned) ? restore.pinned : null
    returning = restore?.returning || null
    transfer = null
    hover = null
    spin = null
    aim = null
    base = pinned ?? guide.anchor
    paired = !!restore?.paired && base !== choice
    way = Number.isInteger(choice) && wayAt(a, choice) ? choice : guide.way
    frames = framesFor(system, way, options.catalog)
    phase = 'in'
    at = null
    hits = []
    stamp = ''
    const v = cam.state()
    step = depth
    frame = observer(v.angle, v.tilt)
    api.origin(a, cam)
    if (
      restore &&
      restore.id === a.id &&
      [restore.angle, restore.tilt, restore.x, restore.y, restore.k].every(Number.isFinite)
    ) {
      api.setAttitude(restore.angle, restore.tilt, cam)
      frame = observer(restore.angle, restore.tilt)
      api.origin(a, cam)
      const fit = safeFrame(v.width, v.height).min / restore.min
      aim = null
      cam.fly(restore.x, restore.y, restore.k * fit, 0)
    } else fly(depth, ms, cam)
  }
  function reset() {
    bar.hidden = true
    card.hidden = true
    delete header.dataset.atlasRole
    card.inert = bar.inert = false
    transfer = null
    cardID = ''
    if (savedScroll && Math.abs(savedScroll.scroller.scrollTop - savedScroll.finish) < 3)
      savedScroll.scroller.scrollTop = savedScroll.start
    savedScroll = null
    host.classList.remove('atlas-depth')
    for (const key of [
      'atlasId',
      'atlasPhase',
      'atlasWay',
      'atlasFrom',
      'atlasHidden',
      'atlasModel',
      'atlasSpan',
      'atlasDisc',
    ])
      delete host.dataset[key]
    phase = 'out'
    stamp = ''
    at = null
    hits = []
    api.invalidate()
  }
  function exit(cam = lens(), immediate = false) {
    if (!locked()) {
      if (phase === 'closing' && immediate) reset()
      return
    }
    hide()
    leave()
    api.origin(null, cam)
    phase = 'closing'
    aim = null
    direction = 0
    if (immediate || cam.state().k <= firstDetail) reset()
  }
  function inspectChoice(i) {
    const lift = pickDepth(i)
    const stay = paired && i !== base
    press(i)
    if (stay) return pair()
    fly(lift)
  }
  function pickDepth(i) {
    if (!at || at.span > system.radius * 0.9) return 0
    const f = framesFor(system, i, options.catalog)
    const level = frames[step]?.kind
    const j = f.findIndex((row) => row.kind === level)
    return j < 0 ? chooseFrame(f, at.span) : j
  }
  function advance(d) {
    const i = system.order.indexOf(way),
      n = system.order.length
    inspectChoice(system.order[(i + n + d) % n])
  }
  function directory(group = null) {
    const a = root()
    const ids = group ? group.map((q) => q.i) : system.order
    const section = (title, ids) =>
      !ids.length
        ? ''
        : `<h4>${title}</h4>` +
          ids
            .map(
              (i) =>
                `<button type="button" data-solar-choose="${i}" aria-pressed="${i === way}" title="${readout(a, i, base)}">${icon(kind(a, i), 14)}<span>${atlasName(a, i)}</span><b>${range(a, base, i)}</b></button>`,
            )
            .join('')
    const tags = group
      ? section('同一方向　·　' + ids.length + ' 处航点', ids)
      : [
          section('私人位置', [...new Set([guide.anchor, base, way].filter(inDeep))]),
          section('星门', a.gates),
          section(
            '空间站',
            ids.filter((i) => wayAt(a, i)[5]),
          ),
          section(
            '作业点',
            ids.filter((i) => i > 0 && i < 5),
          ),
          section(
            '天体巡天台',
            ids.filter((i) => i >= 5 && !wayAt(a, i)[5] && gateDest(a, i) == null),
          ),
        ].join('')
    list.innerHTML = `<header><span>从 ${atlasName(a, base)} 量起</span>${tap('close', 'close', '关闭列表')}</header><section>${tags}</section>`
    list.hidden = false
    name.setAttribute('aria-expanded', 'true')
    const chosen = list.querySelector('[aria-pressed=true]')
    if (chosen)
      list.querySelector('section').scrollTop = chosen.offsetTop - list.clientHeight * 0.42
  }
  function refresh() {
    if (!locked()) return
    const next = options.solarGuide(root().id)
    if (guide.anchor !== next.anchor || guide.way !== next.way || guide.planned !== next.planned) {
      base = pinned ?? next.anchor
      if (base === way) paired = false
      guide = next
      stamp = ''
      hide()
      lens().redraw()
    }
  }

  function pair(side = false) {
    if (!at || way === base) return
    hide()
    leave()
    const cam = lens()
    paired = true
    spin = null
    aim = null
    const q = atlasChord(system, base, way, frame, at.box)
    if (side) {
      const across = sideView(solarPoint(system, base), solarPoint(system, way))
      // Pivot on the midpoint so a chord already in frame stays there.
      const t = rotatedCamera(cam.state(), q.center, frame, across)
      api.setAttitude(across.yaw, across.tilt, cam)
      frame = across
      api.origin(root(), cam)
      cam.fly(...t, 0)
    }
    centered(atlasChord(system, base, way, frame, at.box), side ? 355 : 725)
  }
  function showRange(screen) {
    const m = $('.atlas-range')
    const text = $('[data-solar=pair]')
    const q = atlasChord(system, base, way, frame, screen.box)
    m.hidden = !q
    if (!q) return
    const h = orbitalAltitude(root(), way)
    const real = range(root(), base, way)
    const visible = q.visible < 0.001 ? '0 m' : separation(q.visible / KM_AU)
    const about = h ? '距地表 ' + Math.round(h.altitude).toLocaleString('en-US') + ' km' : '深空'
    const line = paired ? '投影 ' + visible : about
    const out = `<span>${icon('ruler', 13)} ${paired ? '直距' : '两端'}　<b>${real}</b></span><small>${line}</small>`
    if (text.innerHTML !== out) text.innerHTML = out
    text.title = readout(root(), way, base) + '。点此将两端一起放大'
    $('[data-solar=side]').hidden = !paired
    m.classList.toggle('paired', paired)
  }
  function updateBar(screen, art) {
    showRange(screen)
    const a = root(),
      here = frames[step]
    const rule = scaleRule(screen.k, screen.box.w)
    meter.innerHTML = `<i style="width:${rule.length.toFixed(2)}px"></i>${rule.text}<span>等比投影</span>`
    const model = art.model ? (art.model.real ? 'mesh' : 'plate') : ''
    const target = options.routeTarget()
    const preview = (target ?? options.homeID) !== a.id
    const key = [a.id, way, base, pinned, returning?.id, returning?.way, target].join('/')
    if (key !== cardID) {
      cardID = key
      if (preview) header.dataset.atlasRole = target == null ? '本舰位置' : '航线目标'
      else delete header.dataset.atlasRole
      card.innerHTML = atlasProfile(a, way, base, {
        catalog: options.catalog,
        pinned,
        returning,
        preview,
      })
      card.hidden = false
    }
    const id = [a.id, way, base, step, !!art.occult, model, paired, art.spheres || 0].join('/')
    if (!lens().moving()) host.dataset.atlasSpan = String(screen.span)
    else delete host.dataset.atlasSpan
    if (id === stamp) return api.level(a)
    stamp = id
    const origin = atlasName(a, base)
    const d = range(a, base, way)
    const hidden = art.occult ? ' · 背面' : ''
    const code = gateDest(a, way) != null ? ' · ' + gateSite(a, way) : ''
    const upto = atlasName(a, way)
    $('[data-solar=plan]').hidden = inDeep(way)
    const desc = readout(a, way, base)
    name.innerHTML = `${icon(kind(a, way), 18)}<span><strong>${upto}${code}${hidden}</strong><small>${base === way ? '本地航标' : '从 ' + origin + '　' + d}</small></span>${icon('down', 13)}`
    name.title = desc + '。单击切换航点'
    name.setAttribute('aria-label', upto + '，' + desc + '。切换航点')
    const next = $('[data-solar=in]')
    const last = step === frames.length - 1
    next.textContent = last ? '居中' : '放大'
    next.title = last
      ? inDeep(way)
        ? '重新对准深空坐标'
        : '重新对准所选设施'
      : '放大到' + atlasLevels[frames[step + 1].kind] + ' · 回车键'
    levels.innerHTML = [
      tool('group', '星座', '返回' + groups[a.group].name),
      ...frames.map(({ kind }, j) =>
        tool(
          String(j),
          atlasLevels[kind],
          '查看' + atlasLevels[kind],
          !paired && j === step ? 'solar-on' : '',
        ),
      ),
    ].join('')
    Object.assign(host.dataset, {
      atlasId: String(a.id),
      atlasPhase: paired ? 'chord' : here.kind,
      atlasWay: String(way),
      atlasFrom: String(base),
      atlasModel: model,
      atlasHidden: String(!!art.occult),
      atlasDisc: String(art.spheres || 0),
    })
    api.level(a)
  }
  function paint(view, labels) {
    if (phase === 'out') return false
    if (transfer && (!lens().moving() || !locked())) transfer = null
    if (card.inert !== !!transfer) card.inert = bar.inert = !!transfer
    if (transfer) {
      const old = api.project(transfer.system.star)
      if (view.k < firstDetail) {
        bar.hidden = true
        host.classList.remove('atlas-depth')
        return false
      }
      if (Math.hypot(view.x - old[0], view.y - old[1]) < Math.hypot(view.x, view.y)) {
        renderSolar(view.ctx, solarScreen(view, transfer.frame, old), transfer.system, {
          way: transfer.way,
          anchor: transfer.base,
          paired: transfer.paired,
          showLabels: labels,
          catalog: options.catalog,
          redraw: lens().redraw,
        })
        const prev = scaleRule(view.k / KM_UNIT, view.width)
        meter.textContent = prev.text
        return true
      }
    }
    if (view.k < firstDetail) {
      if (phase === 'in' && !lens().moving()) exit()
      if (phase === 'closing') reset()
      return false
    }
    const a = root()
    if (bar.hidden) {
      bar.hidden = false
      host.classList.add('atlas-depth')
      reveal()
      api.invalidate()
    }
    const screen = solarScreen(view, frame, api.project(a))
    const art = renderSolar(view.ctx, screen, system, {
      way,
      anchor: base,
      paired,
      hover,
      showLabels: labels,
      catalog: options.catalog,
      redraw: lens().redraw,
    })
    at = screen
    hits = art.pins
    if (!lens().moving()) aim = null
    step = chooseFrame(frames, screen.span)
    updateBar(screen, art)
    return true
  }
  function find(x, y, r = 15) {
    let found = null,
      best = r
    for (const pin of hits) {
      const t = pin.rect
      if (t && x >= t[0] && x < t[2] && y >= t[1] && y < t[3]) return pin
      const d = Math.hypot(x - pin.head.x, y - pin.head.y)
      if (d < best) {
        found = pin
        best = d
      }
    }
    return found
  }
  function point(x, y) {
    const pin = find(x, y)
    const i = pin?.head.i ?? null
    if (i !== hover) {
      hover = i
      lens().redraw()
      canvas.classList.toggle('hotspot', i !== null)
    }
    if (i == null) return tooltip(tip, 0, 0, '')
    const rows = pin.members
      .slice(0, 4)
      .map(({ i }) => `<b>${atlasName(root(), i)}</b>　${range(root(), base, i)}`)
    if (pin.members.length > 1) rows.push('单击查看 ' + pin.members.length + ' 个重合航点')
    else rows.push(detail(root(), i) + '　·　双击放大')
    tooltip(tip, x, y, rows.join('<br>'))
  }
  function pick(x, y, twice) {
    const pin = find(x, y, 22)
    hide()
    leave()
    if (!pin) return
    press(pin.head.i)
    if (twice) fly(step + 1)
    else if (pin.members.length > 1) directory(pin.members)
  }
  // Large empty scales are crossed with a log-scale flight, rather than
  // changing a body's radius or pulling an orbit away from its parent.
  function navigate(view, factor, u, v, moving) {
    if (transfer) return true
    const dir = Math.sign(factor - 1)
    const now = performance.now()
    if (!dir) return true
    if (!locked()) {
      if (phase === 'closing' && moving) {
        if (dir === 1) activate(root().id, way)
        return true
      }
      if (dir < 0 || view.k * factor < outerLimit || !options.catalog) return false
      const id = api.near(u, v)
      if (id == null) return true
      direction = dir
      skipUntil = now + 220
      activate(id)
      return true
    }
    hide()
    if (moving && direction === dir && now < skipUntil) return true
    if (moving && aim != null) {
      if (dir === direction && now < skipUntil + 230) return true
      const goal = dir === direction ? aim : aim + dir
      direction = dir
      skipUntil = now + 200
      if (goal !== aim) fly(goal)
      return true
    }
    if (!at) return true
    if (paired) {
      paired = false
      stamp = ''
    }
    const span = at.span / factor
    const auto = (to) => {
      direction = dir
      skipUntil = now + 210
      fly(to)
      return true
    }
    if (dir < 0 && span > frames[step].span * 1.44) return auto(step - 1)
    // A pin under the mouse is a better focus than a previous selection.
    // At the canvas centre the +/- keys always follow the selected site.
    const center = u === view.width / 2 && v === view.height / 2
    const pin = center ? null : find(u, v, 57)
    if (dir > 0 && pin && pin.head.i !== way) press(pin.head.i)
    if (dir > 0 && step < frames.length - 1) {
      const gap = frames[step].span / frames[step + 1].span
      if (gap > 4 && span < frames[step].span * 0.55) return auto(step + 1)
    }
    if (dir > 0 && step === frames.length - 1 && span < frames[step].span * 0.48) return true
    const centerPoint = at.local(frames[step].center)
    const near = at.local(solarPoint(system, way))
    const pivot = center ? centerPoint : pin && dir > 0 ? near : null
    if (
      pivot &&
      Math.abs(pivot.x - view.width * 0.5) < view.width * 0.51 &&
      Math.abs(pivot.y - view.height * 0.5) < view.height * 0.51
    ) {
      const z = view.k * factor
      lens().fly(
        view.x + (pivot.x - view.width * 0.5) * (1 / view.k - 1 / z),
        view.y + (pivot.y - view.height * 0.5) * (1 / view.k - 1 / z),
        z,
        0,
      )
      return true
    }
    return false
  }

  function orient(angle, tilt) {
    if (!locked()) return false
    const next = observer(angle, tilt)
    const cam = lens(),
      v = cam.state()
    // Rotate about the detailed subject, not about the primary many
    // millions of km off screen. A drag keeps the same pivot throughout.
    spin ??=
      paired && at ? atlasChord(system, base, way, frame, at.box).center : frames[step].center
    const t = rotatedCamera(v, spin, frame, next)
    frame = next
    api.origin(root(), cam)
    cam.fly(...t, 0)
    return true
  }
  function resize(cam) {
    if (!locked()) return
    if (transfer) {
      // Resizing stops the lens animation. Finish on a valid view
      // even if it happened halfway between the two star systems.
      transfer = null
      card.inert = bar.inert = false
      if (!paired) return fly(step, 0, cam)
    }
    if (paired) {
      const view = cam.state()
      centered(atlasChord(system, base, way, frame, safeFrame(view.width, view.height)), 0, cam)
    }
  }
  function key(e) {
    if (transfer) return
    const keys = {
      ArrowRight: () => advance(1),
      ArrowLeft: () => advance(-1),
      ArrowUp: () => fly(step + 1),
      ArrowDown: () => fly(step - 1),
      Backspace: () => fly(paired ? 0 : step - 1),
      Enter: () => fly(step + 1),
      Home: () => fly(0),
    }
    if (e.key === 'Escape' && !list.hidden) {
      e.stopPropagation()
      e.preventDefault()
      hide()
      canvas.focus({ preventScroll: true })
      return
    }
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault()
      e.stopPropagation()
      keys[e.key]()
    }
  }
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !list.hidden) key(e)
  })
  bar.addEventListener('click', (e) => {
    const t = e.target.closest('button')
    if (!t || !available() || transfer) return
    if ('solarChoose' in t.dataset) {
      inspectChoice(+t.dataset.solarChoose)
      hide()
    } else {
      const op = t.dataset.solar,
        id = root().id
      if (op === 'list') {
        if (list.hidden) directory()
        else hide()
        return
      }
      if (op === 'orbit') return options.inspect(id, way, base === way ? null : base)
      if (op === 'plan') {
        pinned = null
        base = guide.anchor
        if (base === way) paired = false
        options.plan(id, way)
        if (paired) pair()
        return
      }
      if (op === 'pair' || op === 'side') pair(op === 'side')
      else if (op === 'group') fly(-1)
      else if (op === 'up') fly(paired ? 0 : step - 1)
      else if (op === 'in') fly(step + 1)
      else if (op === 'next' || op === 'prev') advance(op === 'prev' ? -1 : 1)
      else if (op === 'close') hide()
      else if (Number.isInteger(+op) && frames[+op]) fly(+op)
    }
    canvas.focus({ preventScroll: true })
  })
  // Preview only. Fly via a true star-to-star leg in the same map.
  // Do not change a selected route until the pilot chooses a destination.
  function otherEnd(back) {
    const exit = receivingEnd(root(), way)
    if (!at || (back ? !returning : !exit)) return
    const cam = lens(),
      v = cam.state()
    const previous = { system, way, base, paired, frame, view: snapshot() }
    const view = back ? returning : { id: exit.id, way: exit.port, pinned: exit.back, paired: true }
    const saved = back ? null : { ...previous.view, returning: null }
    const box = at.box
    activate(view.id, view.way, 0, 0, cam, view)
    transfer = previous
    card.inert = bar.inert = cam.moving()
    pinned = view.pinned ?? null
    base = pinned ?? guide.anchor
    paired = !!view.paired && base !== way
    returning = saved
    const [x, y] = api.project(previous.system.star)
    const k = Math.min(
      63,
      Math.max(118, v.width - 240) / Math.abs(x || 1e-8),
      Math.max(70, v.height - 217) / Math.abs(y || 1e-8),
    )
    const via = [x * 0.5, y * 0.5, k]
    const dest = back
      ? [view.x, view.y, (view.k * box.min) / view.min]
      : atlasView(box, frame, atlasChord(system, base, way, frame, box))
    // activate() rearranges the local basis. Restore the departure
    // pose in that basis before starting the two halves of the flight.
    const [a, b] = api.project(previous.system.star)
    cam.fly(a + v.x, b + v.y, v.k, 0)
    cam.fly(...dest, 2360, via)
    delete host.dataset.atlasSpan
    host.closest('.route-planner').querySelector('.route-scroll').scrollTop = 0
    canvas.focus({ preventScroll: true })
  }
  card.addEventListener('click', (e) => {
    const b = e.target.closest('[data-atlas-action]')
    if (!b || !available() || transfer) return
    const op = b.dataset.atlasAction
    const a = root()
    if (op === 'return' || op === 'peer') return otherEnd(op === 'return')
    if (op === 'near') {
      const near = nearestSite(a, way, gateDest(a, way) == null ? a.gates : portList(a.id))
      pinned = base = way
      press(near)
      pair()
    } else if (op === 'pin' || op === 'reset') {
      pinned = op === 'reset' || pinned === way ? null : way
      base = pinned ?? guide.anchor
      stamp = ''
      if (paired && base !== way) pair()
      else {
        paired = false
        fly(step)
      }
    }
    canvas.focus({ preventScroll: true })
  })
  function snapshot() {
    if (!available()) return null
    const { angle, tilt, x, y, k } = lens().state()
    return { id: root().id, way, paired, pinned, returning, angle, tilt, x, y, k, min: at.box.min }
  }
  function interrupt(view) {
    // A click that stops a preview between systems is not a selection
    // of the galactic star, lane or waypoint underneath that pointer.
    const consumed = !!transfer
    spin = null
    if (transfer) {
      if (!at) {
        const v = api.project(transfer.system.star)
        if (Math.hypot(view.x - v[0], view.y - v[1]) < Math.hypot(view.x, view.y)) {
          const prev = transfer
          activate(prev.system.star.id, prev.way, 0, 0, lens(), prev.view)
          lens().fly(view.x - v[0], view.y - v[1], view.k, 0)
        }
      }
      transfer = null
      card.inert = bar.inert = false
      lens().redraw()
    }
    direction = 0
    skipUntil = 0
    aim = null
    if (locked() && view.k < firstDetail) exit()
    else if (phase === 'closing' && view.k >= firstDetail) {
      phase = 'in'
      api.origin(root(), lens())
    }
    return consumed
  }
  return {
    activate,
    exit,
    paint,
    orient,
    resize,
    key,
    point,
    pick,
    navigate,
    refresh,
    leave,
    locked,
    available,
    interrupt,
    snapshot,
    transferring: () => !!transfer,
    passage: () => (transfer ? [transfer.system.star.id, root().id] : null),
  }
}
