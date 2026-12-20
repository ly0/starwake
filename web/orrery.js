// A compressed navigation view and a linear, orthographic survey. In
// either mode, measure with the 3D catalogue, never the projected pixels.
import { adjustedLeg, calibration } from './propulsion.js'
import { stellarWay } from './reach.js'
import { gateSymbol, pathData } from './icons.js'
import {
  camera,
  light,
  disc,
  line,
  sky,
  plate,
  reticle,
  crosshair,
  label,
  ink,
  gold,
  frost,
  tooltip,
  fonts,
  surveyLabel,
} from './skycontrol.js'
import {
  inDeep,
  wayAt,
  bodyCode,
  gateDest,
  gateType,
  plateColor,
  stars,
  gateSite,
  pigments,
  starTints,
  starKinds,
  surfaces,
  pairedLabel,
  stationName,
  offices,
} from './galaxy.js'
import { leg, separation, KM_AU, manifest } from './astrometry.js'
import { contactMenu, separateContacts } from './skycontacts.js'
import { bandOrbit, bandCamera, bandView, bandFraming } from './bandorbit.js'
import { drawEquator, sketchBand } from './banddrawing.js'
import { attitude } from './attitude.js'
import {
  observer,
  waypoint,
  ephemeris,
  spinStart,
  sideView,
  delta,
  orbitView,
  occulted,
} from './orbitalframe.js'
import { sharedOrbit, pairObserver } from './twinorbit.js'
import { worldPlate } from './worldplate.js'
import { drawPaths, localShell } from './trackplate.js'
import { fitsLocal, metricStep, measure } from './nearspace.js'
import { diagramScale } from './outlines.js'
import { nearPlot } from './nearplot.js'
import { sitePlan } from './siteplan.js'
import { drawSection } from './crosssection.js'
import { referencePlanet } from './installation.js'
const tau = Math.PI * 2
const rescale = (s, w) => {
  const radius = (point) => Math.hypot(point[0], point[1])
  const inner = Math.log(radius(s.ways[5])),
    outer = Math.log(radius(wayAt(s, s.planets + 4)))
  return 0.205 + (0.795 * (Math.log(radius(w)) - inner)) / (outer - inner)
}
const angleOf = (w) => Math.atan2(w[1], w[0])
const glyphs = ['中心港', '天梯', '冰脉', '方舟', '星冕']
// Public orbits have dense indices. Private coordinates carry their own
// address. Never allocate a sparse array (or count these as planets).
function waypointNode(list, index) {
  return inDeep(index) ? list.find((p) => p.i === index) : list[index]
}
function model(s, i, round, linear = 0, frame) {
  const w = wayAt(s, i),
    gate = stars[gateDest(s, i)],
    label = stellarWay(i) ? '主星锚地' : inDeep(i)
      ? '深空'
      : gate
        ? gate.name
        : i === 4 && s.star === 5
          ? '吸积盘'
          : glyphs[i] || bodyCode(w)
  const p = w[2] ? s.ways[4 + w[2]] : null
  const companion = s.companion?.[1] === i
  if (linear) {
    const [u, v, d] = frame.project(waypoint(w))
    const x = u / linear,
      y = v / linear,
      depth = d / linear
    const incline = Math.cos(frame.tilt)
    const offset = [0, (-w[6] * Math.sin(frame.tilt)) / linear]
    const r = Math.hypot(w[0], w[1], w[6]) / linear
    const b = s.bodies[i - 5]
    let globe = null
    if (b) {
      const [cx, cy, cz] = frame.project(b)
      globe = { x: cx / linear, y: cy / linear, z: cz / linear, radius: b[3] / linear }
    }
    return { i, gate, w, r, x, y, depth, label, turn: 0, incline, offset, globe, companion }
  }
  const turn = round ? 0 : -0.23,
    cos = Math.cos(turn),
    sin = Math.sin(turn),
    incline = round ? 1 : 0.66
  const oval = (radius, a) => {
    const u = radius * Math.cos(a),
      v = radius * Math.sin(a) * incline
    return [cos * u - sin * v, sin * u + cos * v]
  }
  let offset = [0, 0],
    r,
    a
  if (gate) {
    a = angleOf(w)
    if (p) {
      r = rescale(s, p)
      const [u, v] = oval(1, a)
      const d = Math.hypot(u, v)
      offset = [(u * 0.146 + v * 0.111) / d, (v * 0.146 - u * 0.111) / d]
    } else r = 1.137
  } else if (stellarWay(i)) {
    a = angleOf(w)
    r = 0.107
  } else if (inDeep(i)) {
    a = angleOf(w)
    r = Math.min(1.16, Math.max(0.07, rescale(s, w)))
  } else if (i === 3 || i === 4) {
    r = i === 4 ? 0.107 : Math.min(1.02, Math.max(0.57, rescale(s, w)))
    a = angleOf(w)
  } else {
    r = rescale(s, p)
    a = angleOf(p)
    if (w[3]) {
      const radius = (p[4] === 1 ? 0.075 : 0.055) + 0.025 * w[3]
      const b = Math.atan2(w[1] - p[1], w[0] - p[0])
      offset = [radius * Math.cos(b), radius * Math.sin(b)]
    }
    if (i < 3)
      offset = [
        [0.112, -0.015],
        [0.042, -0.109],
        [-0.112, 0.032],
      ][i]
  }
  // Only the schematic exaggerates separation. On the linear chart
  // both marks stay at their catalogue fixes, even below pixel scale.
  if (companion) {
    const first = model(s, s.companion[0], round)
    const u = first.offset[0],
      v = first.offset[1]
    const scale = 0.067 / Math.hypot(u, v)
    offset = [u + scale * (u * 0.53 - v * 0.85), v + scale * (u * 0.85 + v * 0.53)]
  }
  const [x, y] = oval(r, a)
  return {
    i,
    companion,
    gate,
    w,
    r,
    x: x + offset[0],
    y: y + offset[1],
    label,
    turn,
    incline,
    offset,
    globe: null,
  }
}

export function sun(c, x, y, r, type) {
  const tint = starTints[type],
    hole = type === 5
  c.save()
  c.translate(x, y)
  light(c, 0, 0, 7.3 * r, tint, 0.22)
  light(c, 0, 0, 3.5 * r, tint, 0.56)
  c.globalCompositeOperation = 'lighter'
  c.scale(1, 0.047)
  light(c, 0, 0, 9 * r, tint, 0.67)
  c.scale(1, 1 / 0.047)
  for (let i = 0; i < 23; i++) {
    const angle = 2.4 * i,
      len = r * (1.5 + 0.88 * Math.cos(i * 13.12))
    line(c, 0, 0, Math.cos(angle) * len, Math.sin(angle) * len, tint + '23', 1)
  }
  c.globalCompositeOperation = 'source-over'
  disc(c, 0, 0, r, hole ? '#020307' : tint)
  disc(c, 0, 0, r, tint, 1.5)
  if (!hole) light(c, 0, 0, 1.34 * r, '#ffffff', 0.95)
  if (hole || type === 6) {
    c.rotate(-0.29)
    for (let i = 0; i < 8; i++) {
      c.beginPath()
      c.ellipse(0, 0, r * (2.1 + 0.11 * i), r * (0.29 + 0.013 * i), 0, -0.28, 3.5)
      c.strokeStyle = i === 4 ? '#ffe6bc' : tint + '61'
      c.lineWidth = 1
      c.stroke()
    }
  }
  if (type === 4) {
    light(c, r * 1.48, -r * 0.77, r * 2, '#69b5fd')
    disc(c, r * 1.48, -r * 0.77, r * 0.64, '#ebffff')
  }
  c.restore()
}
export function globe(c, x, y, r, kind, img, direction, sky = null) {
  const color = pigments[kind]
  const ring = kind === 1
  const band = sky
    ? sketchBand(c, x, y, r, sky)
    : (back) => {
        if (!ring) return
        for (let i = 0; i < 8; i++) {
          c.beginPath()
          c.ellipse(
            x,
            y,
            r * (1.28 + 0.087 * i),
            r * (0.37 + 0.02 * i),
            -0.36,
            back ? Math.PI : 0,
            back ? tau : Math.PI,
          )
          c.lineWidth = 0.64 + r / 32
          c.strokeStyle = color + ['f5', 'ac', '6a', '1b', '68', '9f', '52', '31'][i]
          c.stroke()
        }
      }
  band(true)
  light(c, x, y, r * 2.05, color, 0.42)
  disc(c, x, y, r, color)
  c.save()
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.clip()
  if (img?.naturalWidth) {
    c.globalAlpha = 0.87
    c.drawImage(
      img,
      256 * ((kind % 4) + 0.24),
      128 * (Math.floor(kind / 4) + 0.1),
      256 * 0.53,
      128 * 0.8,
      x - r,
      y - r,
      r * 2,
      r * 2,
    )
    c.globalAlpha = 1
  }
  const g = c.createRadialGradient(
    x + Math.cos(direction) * r * 0.6,
    y + Math.sin(direction) * r * 0.6,
    0,
    x + Math.cos(direction) * r * 0.6,
    y + Math.sin(direction) * r * 0.6,
    r * 1.43,
  )
  g.addColorStop(0, '#ffffff55')
  g.addColorStop(0.29, '#ffffff18')
  g.addColorStop(0.56, '#0a193453')
  g.addColorStop(0.82, '#030816ec')
  g.addColorStop(1, '#030813fc')
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.restore()
  disc(c, x, y, r, color + '99', 0.75)
  c.beginPath()
  c.arc(x, y, r, direction - 1.05, direction + 1.05)
  c.strokeStyle = '#eafaffaf'
  c.lineWidth = 1
  c.stroke()
  band(false)
}
const gatePaths = new Map()
export function gateGlyph(c, x, y, color, sz, tier = 0) {
  c.save()
  c.translate(x, y)
  c.scale(sz, sz)
  light(c, 0, 0, 15, color, 0.4)
  c.fillStyle = '#06101d'
  c.strokeStyle = color
  const span = 0.775
  c.scale(span, span)
  c.translate(-12, -12)
  c.beginPath()
  c.arc(12, 12, 8, 0, tau)
  c.fill()
  if (!gatePaths.has(tier)) gatePaths.set(tier, new Path2D(pathData(gateSymbol(tier))))
  c.lineWidth = sz < 0.6 ? 2.22 : 1.84
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke(gatePaths.get(tier))
  c.restore()
}
// A short line on a world chart can project to tens of millions of
// pixels when zooming in on a moon. Clip before applying dash patterns.
export function segment(c, a, b, w, h, color) {
  let start = 0,
    end = 1
  const dx = b.x - a.x,
    dy = b.y - a.y
  for (const [p, v, max] of [
    [a.x, dx, w],
    [a.y, dy, h],
  ]) {
    if (!v) {
      if (p < 0 || p > max) return
      continue
    }
    const near = -p / v,
      far = (max - p) / v
    start = Math.max(start, Math.min(near, far))
    end = Math.min(end, Math.max(near, far))
  }
  if (end <= start) return
  c.save()
  c.setLineDash([5, 4])
  line(c, a.x + dx * start, a.y + dy * start, a.x + dx * end, a.y + dy * end, color, 1.5)
  c.restore()
}
export function mountOrrery(element, s, select, opts = {}) {
  const cvs = element.querySelector('canvas'),
    tip = element.querySelector('.sky-tip')
  const extents = Math.max(...s.ways.map((w) => Math.hypot(w[0], w[1], w[6])))
  const panel = element.querySelector('.spin-deck')
  const attitudeDisplay = attitude(panel, s)
  const orbits = ephemeris(s)
  const contacts = contactMenu(element, s, {
    choose: select,
    onSpan(i, j) {
      section = paired = false
      locked = -1
      relation = following = null
      anchor = i
      focus = j
      linear = extents
      round = false
      spin = sideView(waypoint(wayAt(s, i)), waypoint(wayAt(s, j)))
      toolbar()
      layout()
      select(j, i)
      fitRoute(sheet, i, j, 470)
    },
  })
  let spin = observer(...spinStart),
    frame = observer(),
    locked = -1
  const detail = nearPlot(element, s, opts.runtime)
  const plan = sitePlan(element, s, opts.runtime)
  const fromChart = 0.18
  let relation = null
  let hubOnly = false,
    upcoming = -1
  const scaleButtons = element.closest('.ephemeris').querySelector('.orbit-scale-tabs')
  const ruler = element.querySelector('.orbit-ruler')
  const crossTab = scaleButtons.querySelector('[data-scale=section]')
  let section = false,
    paired = false
  const mode = element.querySelector('.orbit-mode')
  const power = element.querySelector('.sky-power')
  const bar = element.querySelector('.sky-note i')
  const tool = (key) => element.querySelector('[data-lens="' + key + '"]')
  let lastSample,
    lastNearWay = -1,
    trip = null,
    returnLocal = false
  const pilotTag = element.querySelector('.orbit-flight')
  pilotTag.onclick = () => {
    if (trip) {
      setLinear()
      fitRoute(sheet, trip.from, trip.to, 410)
    }
  }
  const preview = opts.anchor >= 0 && wayAt(s, opts.way) && opts.way !== opts.anchor
  // Use the same installed drive, calibration and neutral starting
  // conditions as the detail readout, in both orthographic projections.
  let driveKey = ''
  const measuredLeg = (from, to) => adjustedLeg(leg(s.id, from, to, hull), opts.runtime.brief?.stats?.drive)
  let hull = 0,
    focus = -1,
    here = -1,
    live = [],
    sailing = null,
    hover = -1,
    round = !!preview,
    linear = preview ? extents : 0,
    anchor = opts.anchor ?? -1,
    showMoons = true,
    picked = [],
    points = [],
    extra = [...new Set([opts.way, opts.anchor].filter(inDeep))],
    sheet,
    scale = 1
  if (preview) {
    for (const name of ['linear', 'plane', 'range'])
      element.querySelector('[data-lens="' + name + '"]').classList.add('enabled')
  }
  const backdrop = plate('nocturne', () => sheet?.redraw())
  const textures = plate('planetchart', () => sheet?.redraw())
  function layout() {
    frame = linear && !round ? spin : observer()
    points = s.ways.map((_, i) => model(s, i, round, linear, frame))
    for (const index of extra) {
      const point = model(s, index, round, linear, frame)
      const slot = opts.runtime?.brief?.career?.markers?.findIndex(
        (q) => q.id === s.id && q.orbit === index,
      )
      if (slot >= 0) point.label += ' · ' + (slot + 1)
      points.push(point)
    }
  }
  layout()
  const fit = (w, h) =>
    Math.max(
      36,
      Math.min(
        (w - 91) / (linear ? 2.08 : 2.38),
        (h - 92) / (round ? (linear ? 2.05 : 2.33) : 1.65),
      ),
    )
  const home = (a, d = 0) => {
    paired = false
    upcoming = -1
    locked = -1
    const { width, height } = a.state()
    a.fly(0, 0, fit(width, height), d)
  }
  function initial(a) {
    if (trip && !trip.aligning && linear) return fitRoute(a, trip.from, trip.to)
    if (!preview) return home(a)
    const twin = sharedOrbit(s, anchor, opts.way)
    if (twin) {
      round = false
      spin = pairObserver(twin)
      toolbar()
      layout()
    }
    return fitRoute(a, anchor, opts.way)
  }
  function fitRoute(a, source, destination, ms = 0) {
    if (source === destination) return home(a, ms)
    paired = true
    relation = null
    upcoming = -1
    const first = waypointNode(points, source),
      last = waypointNode(points, destination)
    // Leave room for the scale, ruler and the small triad. A projected
    // separation of nearly zero must not produce an unlimited zoom.
    const view = a.state()
    const p = pairView(first, last, view)
    a.fly(p.x, p.y, p.k, ms)
  }
  function pairView(a, b, view) {
    const { width, height } = view
    const compact = width < 540 || height < 440
    const same = linear && !round && sharedOrbit(s, a.i, b.i)
    if (same) {
      const [cx, cy] = frame.project(same.center)
      // The local plane contains both sites and their parent centre.
      // Include the limb and allow room for the instruments at high zoom.
      const radius = same.radius * 1.12
      const left = Math.min(a.x, b.x, (cx - radius) / extents)
      const right = Math.max(a.x, b.x, (cx + radius) / extents)
      const top = Math.min(a.y, b.y, (cy - radius) / extents)
      const bottom = Math.max(a.y, b.y, (cy + radius) / extents)
      const inset = width < 510 ? 0 : width < 695 ? 88 : 134
      const head = width < 510 ? 105 : 36
      const foot = compact ? 110 : 144
      const k = Math.max(
        1,
        Math.min(
          Math.max(65, width - inset - (compact ? 95 : 122)) / (right - left),
          Math.max(61, height - head - foot) / (bottom - top),
        ),
      )
      return {
        x: (left + right) * 0.5 - (inset * 0.5) / k,
        y: (top + bottom) * 0.5 + ((foot - head) * 0.5) / k,
        k,
      }
    }
    const span = Math.hypot(...delta(waypoint(a.w), waypoint(b.w))) / extents
    const edge = compact ? 91 : 165
    const foot = compact ? (width < 360 ? 157 : 138) : 207
    const k = Math.max(
      1,
      Math.min(
        Math.max(60, width - edge) / Math.max(1e-14, Math.abs(a.x - b.x)),
        Math.max(45, height - foot) / Math.max(1e-14, Math.abs(a.y - b.y)),
        ((linear && !round ? 1.62 : 4.5) * Math.min(width, height)) / span,
      ),
    )
    return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 + (compact ? 26 : 31) / k, k }
  }
  function center(i, close = false) {
    locked = -1
    paired = false
    const p = waypointNode(points, i)
    if (!p) return
    const { width, height, k } = sheet.state()
    const base = fit(width, height)
    relation = null
    if (linear && close && !p.w[2]) {
      const { n, km } = referencePlanet(s, i)
      relation = { n, km, i }
      const planet = waypointNode(points, n)
      const margin = Math.max(planet.globe?.radius * 2.4 || 0, 0.0001)
      const ux = planet.globe?.x ?? planet.x,
        uy = planet.globe?.y ?? planet.y
      const zoom = Math.min(
        (width - 150) / (Math.abs(p.x - ux) + 2 * margin),
        (height - 174) / (Math.abs(p.y - uy) + 2 * margin),
      )
      sheet.fly((ux + p.x) / 2, (uy + p.y) / 2, Math.max(base * 0.55, zoom), 560)
      return
    }
    if (linear && p.w[2] && (close || k > base * 40)) {
      // Fit the full satellite group and every orbital installation.
      // From deep zoom, selecting another planet should not leave a
      // lone marker or a blank field on screen.
      const family = points.filter((q) => q.w[2] === p.w[2])
      const xs = family.map((q) => q.x),
        ys = family.map((q) => q.y)
      for (const { globe: g } of family) {
        if (!g) continue
        xs.push(g.x - g.radius * 1.8, g.x + g.radius * 1.8)
        ys.push(g.y - g.radius * 1.8, g.y + g.radius * 1.8)
      }
      const bounds = (v) => [Math.min(...v), Math.max(...v)]
      const [l, r] = bounds(xs),
        [t, b] = bounds(ys)
      const zoom = Math.min((width - 112) / (r - l), (height - 142) / (b - t))
      if (Number.isFinite(zoom) && zoom > base * 3.4) {
        sheet.fly((l + r) * 0.5, (t + b) * 0.5, zoom, 480)
        return
      }
    }
    const localScale = linear && !p.w[2] && p.i === 4 ? base * 23 : base * 3.4
    sheet.fly(
      p.x,
      p.y,
      close ? localScale : Math.min(linear ? localScale : Infinity, Math.max(k, base * 1.6)),
    )
  }
  function showLevel(level) {
    const three = level === 'space'
    panel.hidden = !three
    element.toggleAttribute('data-space', three)
    if (three)
      attitudeDisplay.draw(
        frame,
        focus,
        sliceFrom(),
        orbits,
        locked,
        closeBand >= 0 && locked === closeBand,
      )
    if (level === 'near' || level === 'site' || level === 'section')
      contacts.update([], -1, [], 0, 0)
    if (level !== 'near') following = null
    const near = level === 'near'
    for (const button of scaleButtons.children) {
      const pressed = String(button.dataset.scale === level)
      if (button.getAttribute('aria-pressed') !== pressed)
        button.setAttribute('aria-pressed', pressed)
      if (button.dataset.scale === 'family') {
        const subject = waypointNode(points, focus)
        const deep = subject && !subject.w[2]
        const title = deep ? (focus === 4 ? '内圈' : '近邻') : '行星群'
        if (button.textContent !== title) button.textContent = title
        const info = deep ? '以最近的行星为参照，查看独立航点' : '展开选中天体及其卫星、设施'
        if (button.title !== info) button.title = info
      }
      if (button.dataset.scale === 'near') {
        button.disabled = here < 0 || opts.runtime.self.action === 'cross'
        button.title =
          here < 0
            ? '只有身在本星系才能观察近场'
            : button.disabled
              ? '折航结束后可查看本地'
              : '展开当前位置，查看近场公里间距'
      }
    }
    tool('center').title = near
      ? '放大并跟随选中目标'
      : level === 'site'
        ? '居中设施'
        : '聚焦当前航点，展开周边航线'
    tool('moons').disabled = near || level === 'site'
    if (!near) tool('range').classList.toggle('enabled', anchor >= 0)
    tool('range').title = near ? '固定或清除本地测距起点' : '从选中航点开始测距，再按一次取消'
  }
  function setLinear() {
    locked = -1
    const switched = !linear || !round
    linear = extents
    round = true
    tool('plane').classList.add('enabled')
    tool('linear').classList.add('enabled')
    layout()
    if (switched) home(sheet, 0)
  }
  let following = null
  function localView(animate = true) {
    section = paired = false
    following = null
    hubOnly = false
    upcoming = here
    const frame = detail.current()
    if (!frame) return
    setLinear()
    upcoming = here
    if (focus !== here && here >= 0) select(here)
    const { width, height } = sheet.state()
    const a = fitsLocal(frame, width, height)
    const p = waypointNode(points, frame.way)
    lastNearWay = frame.way
    sheet.fly(p.x + a.x / extents, p.y + a.y / extents, a.k * extents, animate ? 1020 : 0)
  }
  function frameContact(p) {
    const hub = waypointNode(points, here)
    if (!hub || !p) return
    const { width, height } = sheet.state()
    following = p
    const pos = diagramScale(p, s.id, here, opts.runtime.catalog, width, height)
    sheet.fly(hub.x + pos.x / extents, hub.y + pos.y / extents, pos.k * extents, 585)
  }
  function frameSite(way, animate = true) {
    section = paired = false
    if (!waypointNode(points, way)) return
    leave()
    following = null
    if (!linear || !round) setLinear()
    upcoming = way
    hubOnly = true
    const { width, height } = sheet.state()
    const p = waypointNode(points, way)
    const a = plan.fit(way, width, height)
    sheet.fly(p.x + a.x / extents, p.y + a.y / extents, a.k * extents, animate ? 920 : 0)
  }
  element.querySelector('.site-info').onclick = () => frameSite(plan.way())
  const sliceFrom = () => (anchor >= 0 ? anchor : here)
  function toolbar() {
    tool('linear').classList.toggle('enabled', !!linear)
    tool('plane').classList.toggle('enabled', round)
    tool('plane').title = linear
      ? round
        ? '切换到可旋转的立体视图'
        : '回到等比俯视'
      : '切换俯视投影'
  }
  function freeView() {
    const wasSpatial = linear && !round && !section
    const planar = linear && round && !section
    const deep = detail.enabled() || plan.way() >= 0
    const prior = frame
    const { width, height, k } = sheet.state()
    const pair = paired || section
    const chosen = locked
    leave()
    relation = following = null
    upcoming = -1
    locked = -1
    section = hubOnly = false
    linear = extents
    round = !!wasSpatial
    if (!round && Math.abs(spin.tilt) < 0.02) spin = observer(...spinStart)
    layout()
    toolbar()
    if (deep) {
      if (!round && orbits.sites[focus]) return frameOrbit(focus, 400)
      return center(focus, true)
    }
    if (chosen >= 0 && round) return center(chosen, true)
    if (pair && sliceFrom() >= 0 && sliceFrom() !== focus)
      return fitRoute(sheet, sliceFrom(), focus)
    if (planar || wasSpatial) {
      const view = sheet.state()
      if (k < fit(width, height) * 2) return home(sheet, 210)
      if (round && k / extents >= fromChart) return center(focus, true)
      const pivot = rotationPivot(view, prior)
      const [x, y] = frame.project(pivot)
      sheet.fly(x / linear, y / linear, k, 0)
      return
    }
    home(sheet, 230)
  }
  // When zoomed in use the depth of the selected site, or of its
  // parent if centred on the orbital shell. Lifting the current screen
  // centre at this depth avoids a sideways jump when the user rotates.
  function rotationPivot(view, old) {
    let z = 0
    if (locked >= 0) z = old.project(orbits.sites[locked].center)[2]
    else if (view.k > fit(view.width, view.height) * 2) {
      let best = Infinity
      const test = (p) => {
        const [x, y, depth] = old.project(p)
        const d = Math.hypot(x - view.x * extents, y - view.y * extents)
        if (d < best) {
          z = depth
          best = d
        }
      }
      for (const w of s.ways) test(waypoint(w))
      for (const body of orbits.bodies) test(body)
    }
    return old.world([view.x * extents, view.y * extents, z])
  }
  function rotateTo(next) {
    if (closeBand >= 0 && locked === closeBand) frameOrbit(locked, 490, false)
    if (!linear || round || section) freeView()
    const view = sheet.state()
    const prior = frame
    const pivot = rotationPivot(view, frame)
    spin = next
    layout()
    const [x, y] = frame.project(pivot)
    if (locked >= 0) {
      // With a parent in focus, rotate about its centre, keeping its
      // position fixed even on narrow displays with asymmetric insets.
      const centre = orbits.sites[locked].center
      const [a, b] = prior.project(centre),
        [u, v] = frame.project(centre)
      // Also shift the endpoint if the pilot turns the camera before
      // arrival. Starting another fly would discard the pending zoom.
      sheet.shift((u - a) / extents, (v - b) / extents)
    } else if (paired && sliceFrom() >= 0 && sliceFrom() !== focus) {
      // Midpoint of the measured leg stays pinned when rotating. Do
      // not zoom in when the two endpoints project to nearly a point.
      const a = waypointNode(points, sliceFrom()),
        b = waypointNode(points, focus)
      const p = pairView(a, b, view)
      sheet.fly(p.x, p.y, p.k, 0)
    } else sheet.fly(x / linear, y / linear, view.k, 0)
  }
  function rotateChart(azimuth, tilt) {
    if (!linear || round || section) freeView()
    const yaw = (spin.yaw + azimuth) % tau
    const angle = Math.min(Math.PI / 2, Math.max(-Math.PI / 2, spin.tilt + tilt))
    rotateTo(observer(yaw, angle))
  }
  let axisMotion = 0,
    closeBand = -1
  function zoomBand(band, ms = 700) {
    const { width, height } = sheet.state()
    const p = bandFraming(frame, band, width, height, anchor >= 0)
    closeBand = locked
    sheet.fly(p.x / extents, p.y / extents, p.px * extents, ms)
  }
  function alignBand(mode, fit = false) {
    const band = locked === focus ? bandOrbit(s, orbits.sites[focus]) : null
    if (!band) return
    const destination = bandCamera(band, mode)
    if (fit && closeBand === locked) {
      axisMotion++
      return frameOrbit(locked, 600, false)
    }
    const start = performance.now()
    const turn = ++axisMotion
    const from = frame
    let prior = from
    const azimuth = Math.atan2(
      Math.sin(destination.yaw - from.yaw),
      Math.cos(destination.yaw - from.yaw),
    )
    if (
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      bandView(frame, band).mode === mode
    ) {
      rotateTo(destination)
      if (fit) zoomBand(band)
      return
    }
    const move = (now) => {
      if (
        turn !== axisMotion ||
        !element.isConnected ||
        frame !== prior ||
        locked !== band.path.way ||
        section
      )
        return
      const u = Math.max(0, Math.min(1, (now - start) / 540))
      const v = u * u * (3 - 2 * u)
      rotateTo(
        u === 1
          ? destination
          : observer(from.yaw + azimuth * v, from.tilt + (destination.tilt - from.tilt) * v),
      )
      prior = frame
      if (u < 1) requestAnimationFrame(move)
      else if (fit) zoomBand(band)
    }
    requestAnimationFrame(move)
  }
  function sideOn() {
    const from = sliceFrom()
    if (from < 0 || from === focus || focus < 0) return
    locked = -1
    relation = following = null
    spin = sideView(waypoint(wayAt(s, from)), waypoint(wayAt(s, focus)))
    if (anchor < 0) {
      anchor = from
      opts.onMeasure?.(anchor)
    }
    layout()
    fitRoute(sheet, from, focus, 310)
  }
  function frameOrbit(i, ms = 520, orient = true) {
    closeBand = -1
    const path = orbits.sites[i]
    if (!path) return
    paired = false
    relation = following = null
    if (orient) {
      const view = sheet.state()
      const pivot = rotationPivot(view, frame)
      spin = orbitView(path)
      layout()
      const [u, v] = frame.project(pivot)
      sheet.fly(u / extents, v / extents, view.k, 0)
    }
    locked = i
    const [x, y] = frame.project(path.center)
    const { width, height } = sheet.state()
    const compact = width < 550 || height < 395
    const narrow = width < 510
    const band = bandOrbit(s, path)
    const head = narrow ? (band ? 138 : 97) : compact ? 24 : 37,
      foot = anchor >= 0 ? (compact ? 86 : 123) : 46
    const inset = narrow ? 18 : width < 725 ? 137 : 185
    const space = width - (inset + (narrow ? 64 : 59))
    const halfFrame = Math.max(36, Math.min(space * 0.45, (height - head - foot) * 0.45))
    const extent = Math.max(path.radius, band?.far || 0)
    const k = (halfFrame * extents) / extent
    const shift = narrow ? -11 : Math.min((inset - 47) * 0.5, width * 0.102)
    sheet.fly(x / extents - shift / k, y / extents + ((foot - head) * 0.5) / k, k, ms)
  }
  element.addEventListener('twinview', ({ detail }) => {
    const twin = sharedOrbit(s, detail.from, detail.to)
    if (!twin) return
    leave()
    contacts.close()
    section = hubOnly = returnLocal = false
    locked = upcoming = -1
    relation = following = null
    anchor = detail.from
    focus = detail.to
    linear = extents
    round = false
    spin = pairObserver(twin)
    toolbar()
    layout()
    select(focus, anchor)
    fitRoute(sheet, anchor, focus)
  })
  element.addEventListener('orbitalview', (event) => {
    leave()
    contacts.close()
    section = paired = false
    relation = following = null
    hubOnly = false
    upcoming = -1
    const path = orbits.sites[focus]
    if (!path) {
      setLinear()
      center(focus, true)
      return
    }
    const was = !linear || round
    linear = extents
    round = false
    toolbar()
    if (was) {
      layout()
      home(sheet)
    }
    frameOrbit(focus, 650)
    if (event.detail?.survey === 'band') alignBand('cut')
  })
  function orbitalDetail() {
    if (locked >= 0) {
      locked = -1
      home(sheet, 460)
    } else if (orbits.sites[focus]) frameOrbit(focus)
  }
  function showArea(level) {
    if (level === 'space') return freeView()
    locked = -1
    const from = sliceFrom()
    const canSpan = from >= 0 && focus >= 0 && from !== focus
    relation = null
    following = null
    leave()
    section = !!(level === 'section' && canSpan && !section)
    if (level === 'section' && canSpan) {
      returnLocal = false
      setLinear()
      fitRoute(sheet, from, focus)
      return
    }
    if (level === 'near') return localView()
    if (level === 'site') return frameSite(focus)
    upcoming = -1
    hubOnly = false
    returnLocal = false
    setLinear()
    if (level === 'family') center(focus, true)
    else home(sheet, detail.enabled() ? 890 : 400)
  }
  scaleButtons.onclick = (ev) => {
    const item = ev.target.closest('[data-scale]')
    if (item) showArea(item.dataset.scale)
  }
  function closestPoint(u, v) {
    let best = -1,
      d = Infinity
    for (const p of points) {
      const span = Math.hypot(u - p.x, v - p.y)
      if (span < d) {
        d = span
        best = p.i
      }
    }
    return { i: best, dist: d * extents }
  }
  function draw({ ctx: c, width: w, height: h, k, project, x: cx, y: cy }) {
    sky(c, w, h, backdrop, 0.36)
    const [ox, oy] = project(0, 0),
      base = fit(w, h),
      amount = k / base
    const px = k / extents
    const from = sliceFrom()
    const available = from >= 0 && focus >= 0 && focus !== from
    if (locked >= 0 && locked !== focus) locked = -1
    if (locked < 0) closeBand = -1
    if (element.hasAttribute('data-gap-pixels')) delete element.dataset.gapPixels
    element.toggleAttribute('data-band-zoom', closeBand >= 0)
    if (element.dataset.discs) delete element.dataset.discs
    crossTab.hidden = !available
    if (section && !available) section = false
    if (section) {
      if (detail.enabled()) detail.clear()
      if (plan.way() !== -1) plan.clear()
      picked = []
      showLevel('section')
      element.dataset.crosscut = from + '-' + focus
      ruler.hidden = false
      pilotTag.hidden = true
      const {
        dt,
        step,
        label: tick,
        angle,
      } = drawSection(c, s, opts.runtime, from, focus, w, h, trip)
      power.textContent = '倾角 ' + angle
      bar.style.width = step + 'px'
      mode.textContent = tick + ' · 等比剖面'
      const distance = (d) => (d === 0 ? '0 km' : separation(Math.abs(d) / KM_AU))
      const full = distance(dt.deep) + ' · ' + measuredLeg(from, focus).time.toFixed(1) + ' 秒'
      const txt = '俯视投影 ' + distance(dt.flat) + '　高度差 ' + distance(dt.dz)
      const id = from + '-' + focus + '-' + hull + '-' + driveKey
      if (ruler.dataset.cut !== id) {
        ruler.dataset.cut = id
        ruler.title = '回到等比俯视图'
        ruler.textContent =
          waypointNode(points, from).label +
          ' → ' +
          waypointNode(points, focus).label +
          '　' +
          full +
          '　×'
        const note = document.createElement('small')
        note.textContent = txt
        ruler.append(note)
      }
      return
    }
    if (element.dataset.crosscut || ruler.dataset.cut) {
      delete element.dataset.crosscut
      delete ruler.dataset.cut
      ruler.title = '取消测距'
    }
    const deep = !paired && linear && round && px >= fromChart
    pilotTag.hidden = !trip || !!deep
    if (deep) {
      const near = closestPoint(cx, cy)
      const at =
        upcoming >= 0 &&
        Math.hypot(cx - waypointNode(points, upcoming).x, cy - waypointNode(points, upcoming).y) *
          extents <
          Math.max(75, Math.hypot(w, h) / px)
          ? upcoming
          : near.i
      const close = at === here && detail.current()
      const [x, y] = project(waypointNode(points, at).x, waypointNode(points, at).y)
      const step = metricStep(px, 37)
      showLevel(close ? 'near' : 'site')
      mode.textContent = measure(step) + ' · 俯视'
      bar.style.width = step * px + 'px'
      power.textContent = measure(w / px) + ' 宽'
      ruler.hidden = true
      element.querySelector('.line-plot').hidden = true
      picked = []
      if (!close) {
        if (detail.enabled()) detail.clear()
        plan.draw(c, { x, y, w, h, way: at, here, k: px, anchor, trip, ready: sheet.redraw })
        return
      }
      if (plan.way() !== -1) plan.clear()
      lastNearWay = here
      detail.draw(c, { frame: close, x, y, k: px, w, h, anchor: -1, service: sailing, hubOnly })
      hubOnly = false
      if (following && following.e.id !== detail.position()?.e.id) following = null
      if (following) element.querySelector('.near-info').dataset.tracked = following.e.id
      else delete element.querySelector('.near-info').dataset.tracked
      return
    }
    if (detail.enabled()) detail.clear()
    if (plan.way() !== -1) plan.clear()
    if (relation && (!linear || relation.i !== focus)) relation = null
    showLevel(linear ? (!round ? 'space' : amount > 140 || relation ? 'family' : 'system') : '')
    scale = Math.min(1.7, Math.max(0.52, Math.pow(k / 306, 0.58)))
    const sz = scale,
      starR = (s.star === 2 ? 20 : s.star === 5 ? 14 : 15) * sz
    const hot = waypointNode(points, hover) || waypointNode(points, focus),
      host = hot?.w[2] || 0
    const { turn, incline } = waypointNode(points, 0)
    if (!linear || amount < 240) {
      c.save()
      c.translate(ox, oy)
      c.rotate(turn)
      // Project the ecliptic and its graticule in one consistent frame.
      c.save()
      c.scale(1, incline)
      for (let i = 0; i < 12; i++) {
        c.rotate(tau / 12)
        line(c, starR * 2, 0, k * 1.2, 0, i % 3 === 2 ? '#8accde28' : '#75b5d712', 0.8)
      }
      for (let j = 0; j < 120; j++) {
        c.rotate(tau / 120)
        line(
          c,
          k * 1.035,
          0,
          k * (j % 10 === 9 ? 1.067 : 1.046),
          0,
          j % 5 === 4 ? '#c9e9ff76' : '#86a2c740',
          1,
        )
      }
      c.restore()
      for (let i = 5; i <= s.planets + 4; i++) {
        const p = waypointNode(points, i),
          chosen = p.w[2] === host
        if (linear) break
        const radius = k * p.r
        c.beginPath()
        c.ellipse(0, 0, radius, radius * incline, 0, 0, tau)
        c.strokeStyle = chosen ? frost + 'ae' : '#98bada5c'
        c.lineWidth = chosen ? 1.24 : 0.82
        c.stroke()
      }
      // A faint broken line distinguishes the debris stream from the planets.
      c.beginPath()
      if (amount <= 40)
        c.ellipse(
          0,
          0,
          k * waypointNode(points, 3).r,
          k * waypointNode(points, 3).r * incline,
          0,
          0,
          tau,
        )
      c.setLineDash([2, 8])
      c.lineWidth = 1.5
      c.strokeStyle = '#ffd59d56'
      c.stroke()
      c.restore()
    }
    if (linear)
      drawPaths(c, {
        frame,
        orbits,
        ox,
        oy,
        px,
        w,
        h,
        amount,
        focus,
        anchor,
        host,
        showMoons,
        here,
        locked,
      })
    if (ox > -starR * 10 && ox < w + starR * 10 && oy > -starR * 8 && oy < h + starR * 8)
      sun(c, ox, oy, starR, s.star)
    const nodes = points.map((p) => {
      const [x, y] = project(p.x, p.y),
        moon = !!p.w[3]
      const rad = inDeep(p.i)
        ? 7
        : p.gate
          ? 7 * Math.max(0.81, sz)
          : (p.i < 5 || p.companion ? 6 : moon ? 3.35 : [10, 15, 8, 9, 7, 8, 12, 10][p.w[4]]) *
            (linear ? Math.min(sz, 0.52 + amount * 0.049) : sz)
      if (!p.globe) return { ...p, x, y, cx: x, cy: y, rad, moon }
      const [cx, cy] = project(p.globe.x, p.globe.y)
      const resolved = Math.hypot(cx - x, cy - y) > 12 || p.globe.radius * k > 12
      const radius = Math.max(Math.min(rad, moon ? 4 : 9), p.globe.radius * k)
      return {
        ...p,
        x,
        y,
        cx,
        cy,
        resolved,
        rad: resolved ? 5 : Math.max(rad, radius),
        radius,
        moon,
      }
    })
    const visible = nodes.filter(
      (p) => p.i === focus || p.i === anchor || p.i === here || p.w[5] || !p.moon || showMoons,
    )
    for (const p of visible) {
      if (
        linear &&
        !round &&
        amount < 20 &&
        (!p.moon || p.i === focus) &&
        (p.i === focus || p.gate || p.i >= 5)
      ) {
        const x = p.x - p.offset[0] * k,
          y = p.y - p.offset[1] * k
        line(c, x, y, p.x, p.y, p.i === focus ? gold + 'bf' : '#a6efff5e', 0.9)
        disc(c, x, y, 2, '#a6efff78')
      }
      if (p.companion) {
        const first = nodes[s.companion[0]]
        if (!linear) line(c, first.x, first.y, p.x, p.y, '#95d7f5ad', 0.9)
        continue
      }
      if (!p.w[2] || (p.i >= 5 && !p.moon && !p.gate)) continue
      const b = nodes[p.w[2] + 4]
      if (!linear && p.moon && amount > 1.58 && (p.w[2] === host || amount > 2.22))
        disc(c, b.cx, b.cy, Math.hypot(b.cx - p.cx, b.cy - p.cy), '#8caac354', 0.75)
      if (!p.moon && p.i !== locked) line(c, b.cx, b.cy, p.x, p.y, '#a6efff96', 0.8)
    }
    if (relation) {
      const from = waypointNode(nodes, relation.i),
        to = waypointNode(nodes, relation.n)
      segment(c, from, { x: to.cx, y: to.cy }, w, h, '#84dceda6')
    }
    const basePoint = anchor < 0 ? here : anchor
    picked = []
    const blocked = []
    const onScreen = ({ x, y }) => x > -40 && y > -40 && x < w + 40 && y < h + 40
    const score = (p) =>
      p.i === hover
        ? 10
        : p.i === focus
          ? 9
          : p.i === anchor
            ? 8.5
            : p.i === here
              ? 8
              : p.gate
                ? 7.5
                : p.i < 5
                  ? 7
                  : p.w[5]
                    ? 6
                    : !p.moon
                      ? 5
                      : 2
    const candidates = visible.filter(onScreen)
    const pins = separateContacts(candidates, (p) =>
      p.i === focus
        ? 110
        : p.i === anchor
          ? 100
          : p.i === here
            ? 90
            : p.gate
              ? 80
              : p.w[5]
                ? 70
                : p.i < 5
                  ? 65
                  : !p.moon
                    ? 60
                    : 40,
    )
    const sorted = pins.map((g) => g.head).sort((a, b) => score(a) - score(b))
    const avoid = (x, y, rx, ry) => blocked.push([x - rx, y - ry, x + rx, y + ry])
    avoid(ox, oy, starR + 4, starR + 4)
    avoid(74, 52, 79, 54)
    if (!panel.hidden)
      avoid(
        panel.offsetLeft + panel.offsetWidth / 2,
        panel.offsetTop + panel.offsetHeight / 2,
        panel.offsetWidth / 2 + 5,
        panel.offsetHeight / 2 + 4,
      )
    const buttons = element.querySelector('.sky-tools')
    const bw = buttons.offsetWidth + 12,
      bh = buttons.offsetHeight + 14
    avoid(w - bw / 2, bh / 2, bw / 2, bh / 2)
    avoid(135, h - 20, 135, 17)
    if (anchor >= 0) avoid(w / 2, h - 70, Math.min(224, w * 0.46), 34)
    if (relation) {
      const from = waypointNode(nodes, relation.i),
        to = waypointNode(nodes, relation.n),
        x = (from.x + to.cx) / 2,
        y = (from.y + to.cy) / 2
      const text = '最近行星 ' + to.label + '　' + separation(relation.km / KM_AU)
      c.font = '500 11px ' + fonts
      const span = c.measureText(text).width / 2 + 10
      if (
        x > span + 5 &&
        x < w - span - 35 &&
        y > 62 &&
        y < h - 110 &&
        Math.hypot(from.x - to.cx, from.y - to.cy) > span * 2.5
      ) {
        c.fillStyle = '#071829ed'
        c.fillRect(x - span, y - 11, 2 * span, 22)
        c.strokeStyle = '#57889895'
        c.strokeRect(x - span, y - 11, 2 * span, 22)
        label(c, text, x, y, '#a9e6ee', 11, 500, 'center')
        avoid(x, y, span + 3, 14)
      }
    }
    let worlds = 0
    const resolved = visible.filter((p) => p.resolved).sort((a, b) => a.globe.z - b.globe.z)
    for (const p of resolved) {
      const { cx, cy, radius: r, x, y, i } = p
      if (cx + 2.22 * r < 0 || cy + 2.22 * r < 0 || cx - 2.22 * r > w || cy - 2.22 * r > h) continue
      if (i !== locked) line(c, cx, cy, x, y, '#7bbeea90')
      if (worldPlate(c, s, i, frame, cx, cy, r, w, h, sheet.redraw)) worlds++
      else
        globe(c, cx, cy, r, p.w[4], textures, Math.atan2(oy - cy, ox - cx), { star: s, i, frame })
      if (r < Math.min(w, h) * 0.34) avoid(cx, cy, r + 3, r + 3)
      else disc(c, cx, cy, r, '#0209154d')
      picked.push({ i, x: cx, y: cy, r })
    }
    if (basePoint >= 0 && focus >= 0 && basePoint !== focus && locked < 0) {
      const a = waypointNode(nodes, basePoint),
        b = waypointNode(nodes, focus)
      segment(c, a, b, w, h, anchor < 0 ? gold + 'c7' : '#a5ffde')
    }
    if (locked >= 0) {
      const path = orbits.sites[locked]
      const parent = waypointNode(nodes, path.host + 5)
      const marker = waypointNode(nodes, locked)
      const hidden = occulted(frame, path, s.bodies[path.host][3])
      marker.behind = hidden
      if (hidden) disc(c, marker.x, marker.y, 19, '#06131bc9')
      const band = bandOrbit(s, path)
      const state = band && bandView(frame, band)
      if (state?.mode !== 'cut')
        localShell(c, { w, h, frame, path, ox, oy, px, parent, marker, hidden })
      if (band) {
        const close = closeBand === locked
        const span = drawEquator(c, {
          w,
          h,
          frame,
          px,
          parent,
          marker,
          band,
          state,
          blocked,
          close,
        })
        if (span > 0) element.dataset.gapPixels = span
      }
    }
    if (worlds) element.dataset.discs = worlds
    else delete element.dataset.discs
    for (const p of sorted) {
      const { x, y, rad: r, i, moon, w: way } = p
      const selected = i === focus,
        primary = i === here,
        hot = i === hover
      const color = selected ? gold : primary ? frost : i === 3 ? '#f6c384' : '#8cdfeb'
      if (p.gate)
        gateGlyph(
          c,
          x,
          y,
          selected ? gold : plateColor[gateType(s, p.gate)],
          r / 7,
          gateType(s, p.gate),
        )
      else if (p.resolved) {
        disc(c, x, y, 3, selected ? gold : '#c3e9fc')
        crosshair(c, x, y, 7, color)
      } else if (i >= 5 && !p.companion && !inDeep(i)) {
        if (moon && r < 4.6) disc(c, x, y, r, pigments[way[4]] + 'c5')
        else
          globe(
            c,
            x,
            y,
            r,
            way[4],
            textures,
            Math.atan2(oy - y, ox - x),
            p.globe ? { star: s, i, frame } : null,
          )
      } else {
        light(c, x, y, 11, color, 0.68)
        crosshair(c, x, y, 6.6, color)
        disc(c, x, y, 2.25, '#f4fbff')
      }
      if (way[5]) {
        const u = x + (i >= 5 && !p.companion && !p.resolved ? r + 3 : 0),
          v = y - (i >= 5 && !p.companion && !p.resolved ? r : 0)
        c.fillStyle = '#092339'
        c.fillRect(u - 3, v - 3, 6, 6)
        c.lineWidth = 1.18
        c.strokeStyle = '#9cdeff'
        c.strokeRect(u - 3, v - 3, 6, 6)
      }
      if (i === anchor) disc(c, x, y, r + 9, '#8df2bd', 1.5)
      if (primary) reticle(c, x, y, r + 5, frost)
      if (selected || hot)
        reticle(c, x, y, r + (primary ? 11 : 5), selected ? gold : '#ffffff', Math.PI / 4)
      if (live[i] > Number(primary)) {
        disc(c, x + r + 3, y + r + 3, 2.6, '#91edb1')
      }
      picked.unshift({ i, x, y, r: Math.max(8, r + 4) })
      avoid(x, y, r + 2, r + 2)
    }
    contacts.update(pins, basePoint, blocked, w, h)
    const caption = (i, str, x, y, style, margin, size = 12) => {
      c.font = '500 ' + size + 'px ' + fonts
      const width = c.measureText(str).width
      for (const [dx, dy] of [
        [1, -0.5],
        [1, 0.8],
        [-1, -0.5],
        [-1, 0.85],
        [0, -1.44],
        [0, 1.44],
        [1, 1.9],
        [-1, -1.9],
        [1, -2],
        [-1, 2],
      ]) {
        const a = x + dx * (margin + 6 + width / 2),
          b = y + dy * (margin + 5),
          l = a - width / 2 - 2,
          t = b - 8,
          r = a + width / 2 + 2,
          d = b + 8
        if (
          l < 7 ||
          r > w - 8 ||
          t < 12 ||
          d > h - 12 ||
          blocked.some((q) => l < q[2] && r > q[0] && t < q[3] && d > q[1])
        )
          continue
        if (i < 5 || i === focus || i === here || Math.abs(dy) > 1.7)
          line(
            c,
            x + dx * margin * 0.74,
            y + Math.sign(dy) * margin * 0.55,
            a - dx * (width / 2 + 3),
            b,
            style + '62',
            0.88,
          )
        label(c, str, a, b, style, size, i === focus ? 650 : 500, 'center')
        blocked.push([l - 2, t, r + 2, d])
        if (i >= 0) picked.push({ i, x: a, y: b, r: 0, l, t, d, end: r })
        return
      }
    }
    const annotated = new Set()
    const measured = anchor >= 0 && focus >= 0 && anchor !== focus
    const selectedMark = linear && focus >= 0 && contacts.count(focus) > 1
    if (measured || selectedMark) {
      for (const i of measured ? [focus, anchor] : [focus]) {
        const p = waypointNode(nodes, i)
        const name = p.gate
          ? p.label + ' 星门'
          : i === 0
            ? stationName(s.id)
            : p.w[5]
              ? p.label + ' ' + offices[p.w[5]].name
              : p.label
        const tag = surveyLabel(
          c,
          w,
          h,
          blocked,
          p,
          measured ? waypointNode(nodes, i === anchor ? focus : anchor) : { x: w / 2, y: h / 2 },
          name + (p.behind ? ' · 背面' : ''),
          measured ? i === anchor : i === here,
          measured ? '' : i === here ? '此' : '选',
        )
        if (!tag) continue
        picked.unshift({ i, r: 0, l: tag.l, t: tag.t, d: tag.d, end: tag.r })
        annotated.add(i)
      }
    }
    for (const p of sorted.reverse()) {
      if (annotated.has(p.i)) continue
      const { i, label: tag, x, y, w: way, moon, rad } = p
      if (
        moon &&
        !way[5] &&
        amount < 1.65 &&
        i !== focus &&
        i !== anchor &&
        i !== hover &&
        i !== here
      )
        continue
      const txt =
        i === closeBand && way[5]
          ? (i === here ? '当前 · ' : '') + stationName(s.id, i).split(' · ').at(-1)
          : i === here
            ? '当前 · ' + tag
            : (p.gate ? '→ ' : '') +
              tag +
              (p.gate && i === closeBand ? '门' : '') +
              (way[5] && i >= 5 && amount > 1.28 ? '  ' + offices[way[5]].name : '')
      const color =
        i === focus
          ? gold
          : i === here
            ? frost
            : i === hover
              ? '#ffffff'
              : p.gate
                ? plateColor[gateType(s, p.gate)]
                : i < 5
                  ? '#c2f3ff'
                  : moon
                    ? '#a7c0d4'
                    : ink
      caption(
        i,
        txt + (p.behind ? ' · 背面' : ''),
        x,
        y,
        color,
        rad + (i === here || i === focus ? 4 : 0),
        i === focus || i === here ? 13 : moon ? 10 : 11.5,
      )
    }
    if (amount > 1.12 && Math.abs(ox) < w + 100 && Math.abs(oy) < h + 100)
      caption(-1, starKinds[s.star], ox, oy, '#ffe9c8', starR)
    drawService(element, c, nodes, s.id, sailing, w, h)
    if (trip) drawPilot(pilotTag, c, nodes, trip, w, h)
    if (linear) {
      const inKM = (linear / k) * 58 < 0.06 * KM_AU
      const d = (inKM ? linear : linear / KM_AU) / k
      const unit = 10 ** Math.floor(Math.log10(58 * d))
      const val = unit * ([1, 2, 5, 10].find((v) => unit * v >= 38 * d) || 10)
      mode.textContent =
        val.toLocaleString('en-US', { maximumFractionDigits: 6 }) +
        (inKM ? ' km' : ' AU') +
        (round ? ' · 等比俯视' : closeBand >= 0 ? ' · 星环剖面' : ' · 立体投影')
      bar.style.width = val / d + 'px'
    } else {
      mode.textContent = '轨道压缩 · 卫星与门区间距放大'
      bar.style.width = '46px'
    }
    ruler.hidden = anchor < 0
    if (anchor >= 0) {
      const span = measuredLeg(anchor, focus)
      const neighbours =
        anchor !== focus &&
        s.ways[anchor]?.[5] &&
        s.ways[focus]?.[5] &&
        sharedOrbit(s, anchor, focus)
      const endpoint = (i) =>
        neighbours ? offices[s.ways[i][5]].name : waypointNode(points, i).label
      ruler.textContent =
        (neighbours ? neighbours.code + '　' : '测距　') +
        endpoint(anchor) +
        '  →  ' +
        endpoint(focus) +
        '　' +
        (anchor === focus
          ? '选择另一航点'
          : separation(span.au) + ' · ' + span.time.toFixed(1) + ' 秒') +
        '　×'
      if (anchor !== focus && linear) {
        const u = waypointNode(points, anchor).w,
          v = waypointNode(points, focus).w
        const plane = Math.hypot(v[0] - u[0], v[1] - u[1])
        const high = Math.abs(v[6] - u[6])
        const distance = (d) => (d === 0 ? '0 km' : separation(d / KM_AU))
        const note = document.createElement('small')
        const proj = round
          ? plane
          : Math.hypot(
              waypointNode(points, anchor).x - waypointNode(points, focus).x,
              waypointNode(points, anchor).y - waypointNode(points, focus).y,
            ) * extents
        note.textContent =
          (round ? '俯视投影 ' : '当前投影 ') + distance(proj) + '　高度差 ' + distance(high)
        if (neighbours) {
          const clearance = neighbours.clearance
          note.textContent =
            (round ? '俯视投影 ' : '当前投影 ') +
            distance(proj) +
            '　' +
            (clearance < 0 ? '母体遮挡视线' : '航线最低高度 ' + distance(clearance))
        }
        ruler.append(note)
      }
    }
    power.textContent =
      amount < 1000
        ? amount.toFixed(1) + '×'
        : amount < 1e6
          ? (amount / 1000).toFixed(1) + 'k×'
          : (amount / 1e6).toFixed(1) + 'M×'
  }
  function hit(x, y) {
    let d = 1e8,
      index = -1
    for (const p of picked) {
      if (!p.r) {
        if (x > p.l && x < p.end && y > p.t && y < p.d) return p.i
        continue
      }
      const e = Math.hypot(x - p.x, y - p.y)
      if (e <= p.r && e < d) {
        index = p.i
        d = e
      }
    }
    return index
  }
  function hoverAt(x, y) {
    if (section || plan.way() !== -1) return
    if (detail.enabled()) {
      detail.hover(x, y)
      sheet.redraw()
      return
    }
    const i = hit(x, y)
    if (hover !== i) {
      hover = i
      sheet.redraw()
    }
    cvs.classList.toggle('hotspot', i !== -1)
    if (i === -1) return tooltip(tip, x, y, '')
    const p = waypointNode(points, i)
    const name = p.gate
      ? '星门 · ' + p.gate.name + ' · ' + gateSite(s, i)
      : p.w[5]
        ? stationName(s.id, i)
        : i < 5 || inDeep(i)
          ? p.label
          : bodyCode(p.w) + ' · ' + surfaces[p.w[4]] + (p.w[3] ? '卫星' : '行星')
    const from = anchor >= 0 ? anchor : here < 0 ? 0 : here
    const count = contacts.count(i)
    tooltip(
      tip,
      x,
      y,
      '<b>' +
        name +
        '</b><small>' +
        (anchor >= 0
          ? '距 ' + waypointNode(points, anchor).label + '　'
          : here < 0
            ? '距中心港 '
            : '') +
        separation(leg(s.id, from, i).au) +
        '</small>' +
        (count > 1 ? '<small>点击展开 · ' + count + ' 处投影重叠</small>' : ''),
    )
  }
  function leave() {
    if (detail.enabled()) {
      detail.resetHover()
      sheet.redraw()
    }
    if (hover !== -1) {
      hover = -1
      sheet.redraw()
    }
    tip.hidden = true
  }
  sheet = camera(cvs, {
    bridge: true,
    tiltRange: Math.PI / 2,
    rotationDrag(ev) {
      if (section || detail.enabled() || plan.way() !== -1) return false
      const invert = ev.shiftKey || ev.button === 2
      return linear && !round ? !invert : invert
    },
    rotate(_a, dx, dy) {
      rotateChart(dx * 0.006, dy * 0.006)
    },
    // A cursor far from any charted site must not turn into a view of
    // the pilot's grid. Let the user zoom back from an unmarked field.
    constrain(a, k, u, v) {
      if (section) return a.k
      if (!linear || !round || k <= a.k || k / extents < fromChart) return k
      const [x, y] = a.unproject(u, v)
      const next = closestPoint(x - (u - a.width / 2) / k, y - (v - a.height / 2) / k)
      return next.dist < Math.max(80, (Math.hypot(a.width, a.height) * extents * 0.65) / k)
        ? k
        : a.k
    },
    limits: (w, h) => [
      fit(w, h) * 0.55,
      !linear ? fit(w, h) * 7 : round ? extents * 980 : extents * (closeBand >= 0 ? 32 : 1.28),
    ],
    home: initial,
    change(a, kind) {
      contacts.close()
      if (section || kind === 'rotate') return
      if (locked >= 0) {
        const path = orbits.sites[locked]
        if (closeBand === locked) {
          const band = bandOrbit(s, path)
          const fit = bandFraming(frame, band, a.width, a.height, anchor >= 0)
          const d = Math.hypot(a.x - fit.x / extents, a.y - fit.y / extents) * a.k
          if (d <= Math.hypot(a.width, a.height) * 0.55 && a.k / extents >= fit.px * 0.28) return
          closeBand = -1
        }
        const [u, v] = frame.project(path.center)
        const screen = (path.radius * a.k) / extents
        const d = Math.hypot(a.x - u / extents, a.y - v / extents) * a.k
        if (screen < 36 || d > Math.max(screen * 0.78, Math.min(a.width, a.height) * 0.28))
          locked = -1
      }
      if (paired && a.k / extents >= fromChart) {
        const next = closestPoint(a.x, a.y)
        if (next.dist > (Math.hypot(a.width, a.height) * extents * 0.4) / a.k) return
      }
      paired = false
      relation = null
      following = null
      hubOnly = false
      upcoming = -1
      if (!linear || !round || a.k / extents < fromChart) return
      // Bound free-panning to the selected installation and its local
      // approach. No arbitrary jump between grids when two sites align.
      const i = detail.enabled() ? here : plan.way()
      if (i < 0) return
      upcoming = i
      const p = waypointNode(points, i)
      const limit = Math.max(80 / extents, (Math.hypot(a.width, a.height) * 0.66) / a.k)
      const d = Math.hypot(a.x - p.x, a.y - p.y)
      if (d > limit)
        sheet.fly(p.x + ((a.x - p.x) * limit) / d, p.y + ((a.y - p.y) * limit) / d, a.k, 0)
    },
    resize() {
      contacts.close()
      if (closeBand >= 0 && locked === closeBand)
        return zoomBand(bandOrbit(s, orbits.sites[locked]), 0)
      if (locked >= 0) return frameOrbit(locked, 0, false)
      if (paired && sliceFrom() >= 0 && sliceFrom() !== focus)
        return fitRoute(sheet, sliceFrom(), focus, 0)
      if (detail.enabled()) {
        if (following) frameContact(detail.position())
        else localView(false)
      } else if (plan.way() !== -1) frameSite(plan.way(), false)
    },
    draw,
    leave,
    hover: hoverAt,
    pick(x, y) {
      if (detail.enabled()) {
        const p = detail.hit(x, y)
        if (p) {
          detail.choose(p.e.id)
          if (following && p.e.id !== following.e.id) following = null
        }
        sheet.redraw()
        return
      }
      const i = hit(x, y)
      if (i !== -1 && !contacts.show(i)) select(i)
    },
    double(x, y) {
      if (section) return showArea('section')
      if (detail.enabled()) {
        const p = detail.hit(x, y)
        if (!p) return localView()
        detail.choose(p.e.id)
        return frameContact(p)
      }
      if (plan.way() >= 0) return frameSite(plan.way())
      const i = hit(x, y)
      if (i !== -1) center(i, true)
      else home(sheet, 300)
    },
    key(e) {
      if (e.key.startsWith('Arrow')) {
        if (e.shiftKey && !section && !detail.enabled() && plan.way() < 0) {
          e.preventDefault()
          const delta = Math.PI / 12
          return rotateChart(
            e.key === 'ArrowLeft' ? -delta : e.key === 'ArrowRight' ? delta : 0,
            e.key === 'ArrowDown' ? delta : e.key === 'ArrowUp' ? -delta : 0,
          )
        }
        e.preventDefault()
        if (detail.enabled()) {
          detail.cycle(['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1)
          sheet.redraw()
          return
        }
        select(
          points[
            (points.length +
              points.findIndex((p) => p.i === focus) +
              (['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1)) %
              points.length
          ].i,
        )
      }
    },
  })
  element.addEventListener('click', (ev) => {
    const pinpoint = ev.target.closest('.near-info [data-zoom-contact]')
    if (pinpoint && detail.enabled()) {
      if (following) localView()
      else frameContact(detail.position())
      return
    }
    const arrow = ev.target.closest('button[data-near]')
    if (arrow && detail.enabled()) {
      detail.cycle(Number(arrow.dataset.near))
      sheet.redraw()
      return
    }
    const b = ev.target.closest('[data-lens]')
    if (!b) return
    switch (b.dataset.lens) {
      case 'range':
        if (section) return showArea('section')
        if (detail.enabled()) {
          detail.measureFrom()
          sheet.redraw()
          break
        }
        if (anchor >= 0) paired = false
        anchor = anchor >= 0 ? -1 : focus
        opts.onMeasure?.(anchor)
        element.querySelector('[data-lens="range"]').classList.toggle('enabled', anchor >= 0)
        sheet.redraw()
        break
      case 'bandFit':
        return alignBand('cut', true)
      case 'bandCut':
        return alignBand('cut')
      case 'bandPole':
        return alignBand('pole')
      case 'peri':
        return orbitalDetail()
      case 'side':
        return sideOn()
      case 'polar':
        return rotateTo(observer())
      case 'linear':
        section = false
        locked = -1
        linear = linear ? 0 : extents
        round = !!linear
        toolbar()
        layout()
        home(sheet, 310)
        break
      case 'plus':
        sheet.zoom(1.55)
        break
      case 'minus':
        sheet.zoom(1 / 1.55)
        break
      case 'reset':
        section = false
        relation = null
        locked = -1
        if (linear && !round) {
          spin = observer(...spinStart)
          layout()
        }
        home(sheet, 320)
        break
      case 'center':
        if (detail.enabled()) frameContact(detail.position())
        else if (plan.way() >= 0) frameSite(plan.way())
        else center(focus, true)
        break
      case 'plane':
        if (linear) return freeView()
        relation = null
        round = !round
        layout()
        b.classList.toggle('enabled', round)
        home(sheet, 300)
        break
      case 'moons':
        showMoons = !showMoons
        b.classList.toggle('enabled', showMoons)
        sheet.redraw()
        break
    }
  })
  return (target, position, traffic, ship = 0, reference = anchor, track = null) => {
    const nextTrip = position >= 0 ? manifest(opts.runtime) : null
    const pins = opts.runtime?.brief?.career?.markers || []
    const visibleDeep = [
      ...new Set(
        [
          target,
          position,
          reference,
          nextTrip?.from,
          nextTrip?.to,
          opts.runtime?.scene?.sector?.id===s.id?opts.runtime.scene.navigation?.districtWay:null,
          ...pins.filter((q) => q.id === s.id).map((q) => q.orbit),
        ].filter((i) => inDeep(i) && wayAt(s, i)),
      ),
    ].sort((a, b) => a - b)
    const changedDeep = String(visibleDeep) !== String(extra)
    if (changedDeep) {
      extra = visibleDeep
      if (inDeep(hover) && !extra.includes(hover)) hover = -1
      layout()
    }
    const leaving =
      nextTrip &&
      !nextTrip.aligning &&
      (!trip || trip.aligning || nextTrip.from !== trip.from || nextTrip.to !== trip.to)
    const arrival = trip && !nextTrip && returnLocal && position === trip.to
    const dirty =
      changedDeep ||
      !!nextTrip ||
      !!trip ||
      (detail.enabled() && (lastSample !== opts.runtime.scene.sampled || !element.dataset.near))
    if (following && dirty && position === here && !leaving) {
      const next = detail.current()?.points.find((p) => p.e.id === following.e.id)
      if (next) sheet.shift((next.x - following.x) / extents, (next.y - following.y) / extents)
      if (!next) localView()
      following = next || null
    }
    trip = nextTrip
    lastSample = opts.runtime.scene.sampled
    const drive = opts.runtime.brief?.stats?.drive
    const driveStamp = drive ? [drive.warp,drive.cruise,calibration(drive)].join('/') : ''
    if (
      !dirty &&
      track?.tick === sailing?.tick &&
      track?.code === sailing?.code &&
      hull === ship && driveStamp === driveKey &&
      anchor === reference &&
      focus === target &&
      position === here &&
      String(traffic) === String(live)
    )
      return
    if (focus !== target || anchor !== reference || position !== here) contacts.close()
    driveKey = driveStamp
    hull = ship
    sailing = track
    anchor = reference
    if (locked >= 0 && target !== focus && !leaving && !nextTrip) {
      if (orbits.sites[target]) frameOrbit(target, 610)
      else center(target, true)
    } else if (
      paired &&
      linear &&
      !round &&
      focus !== target &&
      sliceFrom() >= 0 &&
      target !== sliceFrom() &&
      !leaving &&
      !nextTrip
    ) {
      fitRoute(sheet, sliceFrom(), target, 345)
    } else if (section && focus !== target) {
      if (target === sliceFrom()) {
        section = false
        center(target, true)
      } else if (sliceFrom() >= 0) fitRoute(sheet, sliceFrom(), target)
    } else if (
      focus !== target &&
      focus !== -1 &&
      !leaving &&
      !arrival &&
      !nextTrip &&
      (detail.enabled() || plan.way() >= 0) &&
      target !== upcoming
    ) {
      frameSite(target)
    } else if (focus !== target && focus !== -1 && target !== upcoming) {
      const { width, height, project } = sheet.state(),
        p = waypointNode(points, target),
        [x, y] = project(p.x, p.y)
      if (x < 20 || x > width - 20 || y < 20 || y > height - 20) center(target)
    }
    focus = target
    here = position
    live = traffic
    if (leaving) {
      contacts.close()
      section = false
      relation = null
      returnLocal = detail.enabled() || upcoming === here
      upcoming = -1
      hubOnly = false
      setLinear()
      fitRoute(sheet, trip.from, trip.to, returnLocal ? 720 : 0)
    } else if (arrival) {
      returnLocal = false
      localView()
    } else if (detail.enabled() && lastNearWay !== here && here >= 0) localView(false)
    else if (here < 0 && detail.enabled()) home(sheet, 0)
    sheet.redraw()
  }
}

// Keep the same astronomical projection as the interactive chart. Compress
// the outer lanes, zoom to the departure and arrival, and magnify the last
// few kilometres around a gate pair. The mark follows confirmed phase only.
export function transitPlot(c, s, from, to, phase, destinationName) {
  const w = 320,
    h = 190
  c.setTransform(c.canvas.width / w, 0, 0, c.canvas.height / h, 0, 0)
  c.clearRect(0, 0, w, h)
  const orbits = s.ways.map((_, i) => model(s, i, false))
  const a = orbits[from] ?? model(s, from, false),
    b = orbits[to] ?? model(s, to, false)
  const span = Math.hypot(a.x - b.x, a.y - b.y)
  const k = Math.min(520, 230 / (Math.abs(b.x - a.x) + 0.12), 130 / (Math.abs(b.y - a.y) + 0.11))
  const ox = w / 2 - ((a.x + b.x) * k) / 2,
    oy = h / 2 - ((a.y + b.y) * k) / 2
  for (const p of orbits.slice(5, s.planets + 5)) {
    const x = ox + p.x * k,
      y = oy + p.y * k
    c.beginPath()
    c.ellipse(ox, oy, p.r * k, p.r * k * p.incline, p.turn, 0, tau)
    c.strokeStyle = '#85bed546'
    c.lineWidth = p.i === from || p.i === to ? 1.3 : 0.7
    c.stroke()
    const tint = pigments[p.w[4]]
    light(c, x, y, 12, tint, 0.42)
    disc(c, x, y, p.w[4] === 1 ? 5.5 : 3.6, tint)
    if (
      Math.hypot(x - ox - a.x * k, y - oy - a.y * k) > 29 &&
      Math.hypot(x - ox - b.x * k, y - oy - b.y * k) > 29
    )
      label(c, p.label, x + 9, y + 3, '#829bb3', 10)
  }
  for (const p of orbits.slice(s.planets + 5, s.gates[0]))
    disc(c, ox + p.x * k, oy + p.y * k, 1.35, '#b3d3ea8f')
  for (const i of s.gates) {
    const p = orbits[i]
    gateGlyph(
      c,
      ox + p.x * k,
      oy + p.y * k,
      plateColor[gateType(s, p.gate)],
      0.49,
      gateType(s, p.gate),
    )
  }
  sun(c, ox, oy, 7, s.star)
  const a1 = ox + a.x * k,
    a2 = oy + a.y * k,
    b1 = ox + b.x * k,
    b2 = oy + b.y * k
  const x = a1 + (b1 - a1) * phase,
    y = a2 + (b2 - a2) * phase
  c.save()
  c.setLineDash([4, 2])
  line(c, a1, a2, b1, b2, '#c3e3f0a4', 1.1)
  c.restore()
  line(c, a1, a2, x, y, '#6ee9ff', 1.7)
  for (const [rx, ry, n, other, col] of [
    [a1, a2, a, b, frost],
    [b1, b2, b, a, gold],
  ]) {
    disc(c, rx, ry, 6, col, 1)
    const tight = span * k < 41
    let tx = rx + (tight && n.x >= other.x ? 12 : tight ? -12 : 0),
      ty = ry + (n.y <= other.y ? -14 : 20)
    if (tx < 35) tx = 35
    if (tx > w - 35) tx = w - 35
    ty = Math.max(14, Math.min(h - 7, ty))
    const name = Array.from((n === b && destinationName) || pairedLabel(s, n.i, other.i, n.label))
    const text = name.length <= 6 ? name.join('') : name.slice(0, 5).join('') + '…'
    label(c, text, Math.min(w - 40, Math.max(40, tx)), ty, col, 12, 520, 'center')
  }
  c.save()
  c.translate(x, y)
  c.rotate(Math.atan2(b2 - a2, b1 - a1))
  light(c, 0, 0, 22, frost, 0.78)
  c.fillStyle = '#efffff'
  c.beginPath()
  c.moveTo(7, 0)
  c.lineTo(-4, -4)
  c.lineTo(-2, 0)
  c.lineTo(-4, 4)
  c.closePath()
  c.fill()
  c.restore()
}

// Labels show intersystem travel as a handoff. The physical trail stays
// in one stellar frame, including when the viewer is in the other system.
function drawService(root, c, nodes, id, t, w, h) {
  const tag = root.querySelector('.line-plot')
  if (!tag) return
  tag.hidden = !t
  if (!t) return
  const start = t.cross && t.stage >= 4 ? 2 : 0
  const endpoint = t.nodes[start]
  const sky = endpoint.id === id
  const fraction = Math.min(1, Math.max(0, t.progress * (t.nodes.length - 1) - start))
  const status =
    t.code + '　' + (sky ? '' : stars[endpoint.id].name + ' · ') + t.status + '　' + t.range
  const eta = t.stage === 2 || t.stage === 5 ? '　' + (t.left / 5).toFixed(1) + ' s' : ''
  tag.textContent = status + eta
  tag.title = status + (eta ? '　抵达' + eta : '') + ' · 查看班轮时刻表'
  tag.dataset.options = JSON.stringify({ tab: 'packets', line: t.code })
  tag.dataset.stage = String(t.stage)
  tag.dataset.present = String(sky)
  if (!sky) return
  const a = waypointNode(nodes, endpoint.way),
    b = nodes[t.nodes[start + 1].way]
  const x = a.x + (b.x - a.x) * fraction,
    y = a.y + (b.y - a.y) * fraction
  if (x < 0 || x > w || y < 0 || y > h) return
  c.save()
  const color = '#8dfff0'
  const yaw = Math.atan2(b.y - a.y, b.x - a.x)
  if (t.stage === 2 || t.stage === 5) {
    const tail = Math.min(50, Math.hypot(x - a.x, y - a.y))
    const u = x - Math.cos(yaw) * tail,
      v = y - Math.sin(yaw) * tail
    const st = c.createLinearGradient(u, v, x, y)
    st.addColorStop(0, '#3cebd800')
    st.addColorStop(1, '#8fffecca')
    line(c, u, v, x, y, st, 2.6)
    c.translate(x, y)
    c.rotate(yaw)
    c.beginPath()
    c.moveTo(9, 0)
    c.lineTo(-7, -5)
    c.lineTo(-3, 0)
    c.lineTo(-7, 5)
    c.closePath()
    c.fillStyle = color
    c.strokeStyle = '#072435'
    c.lineWidth = 1.4
    c.fill()
    c.stroke()
    c.rotate(-yaw)
    c.translate(-x, -y)
  } else {
    disc(c, x, y, 18, color, 1.5)
    disc(c, x, y, 24, '#82ffed56', 1)
  }
  const xx = Math.max(29, Math.min(w - 29, x)),
    yy = y > 65 ? y - 31 : y + 31
  c.fillStyle = '#05222cee'
  c.fillRect(xx - 25, yy - 10, 50, 19)
  c.strokeStyle = '#68e2d4a1'
  c.lineWidth = 1
  c.strokeRect(xx - 25, yy - 10, 50, 19)
  label(c, t.code, xx, yy, color, 11, 600, 'center')
  c.restore()
}

// The server's folding phase uses elapsed time. Project the integrated
// distance fraction between chart anchors, with the same acceleration
// curve as the flight instruments and the external camera.
function drawPilot(tag, c, nodes, t, w, h) {
  const a = waypointNode(nodes, t.from),
    b = waypointNode(nodes, t.to)
  const f = Math.max(0, Math.min(1, t.at / t.au))
  const x = a.x + (b.x - a.x) * f,
    y = a.y + (b.y - a.y) * f
  const d = Math.hypot(b.x - a.x, b.y - a.y)
  tag.textContent =
    (t.aligning ? '校准' : '本舰') +
    '　' +
    separation(t.au - t.at) +
    '　' +
    t.remaining.toFixed(1) +
    ' s'
  tag.dataset.from = t.from
  tag.dataset.to = t.to
  tag.dataset.fraction = f.toFixed(7)
  tag.title = t.name + ' · ' + t.speed.toFixed(2) + ' AU/s · 点击定位本航段'
  if (x < -20 || x > w + 20 || y < -20 || y > h + 20) return
  c.save()
  const center = { x, y }
  segment(c, a, center, w, h, '#92e0ffdc')
  c.translate(x, y)
  c.rotate(Math.atan2(b.y - a.y, b.x - a.x))
  const beam = Math.min(63, d * f)
  if (beam > 2) {
    const trail = c.createLinearGradient(-beam, 0, 0, 0)
    trail.addColorStop(0, '#35c7ff00')
    trail.addColorStop(1, '#bbf8ffff')
    line(c, -beam, 0, 0, 0, trail, 3)
  }
  light(c, 0, 0, 22, '#7cdfff', 0.8)
  c.beginPath()
  c.moveTo(10, 0)
  c.lineTo(-8, -5)
  c.lineTo(-4, 0)
  c.lineTo(-8, 5)
  c.closePath()
  c.strokeStyle = '#0b1b26'
  c.fillStyle = '#e9fcff'
  c.lineWidth = 2
  c.stroke()
  c.fill()
  c.restore()
}
