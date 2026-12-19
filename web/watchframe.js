import { chartModel } from './shipkeys.js'
// The fleet layer reads the same kilometre ephemeris and camera basis as
// the plotted course. Its own view transform leaves the plan untouched.
import { chartRim } from './installation.js'
import { wayAt, stars, gateDest } from './galaxy.js'
import {
  atlasView,
  solarPoint,
  atlasChord,
  chartCeiling,
  framesFor,
  safeFrame,
  solarScreen,
} from './atlasfocus.js'
import { location, relativeTo, formatLength } from './lightyear.js'
import { alongArc, courseTangent } from './endpoints.js'
import { sum, scale, distance, delta } from './orbitalframe.js'
import { gold, fonts, line, light, label, disc } from './skycontrol.js'
import { atVessel } from './surveycraft.js'
import { outline } from './outlines.js'
import { shipLength } from './vessels.js'

const teal = '#69f3d4',
  violet = '#dbc1ff',
  tau = 2 * Math.PI
const colour = (row) => (row.own ? teal : row.crew ? '#78c9ff' : violet)
const soft = (c, x, y, r, color) => {
  c.beginPath()
  c.strokeStyle = color
  c.arc(x, y, r, 0, tau)
  c.stroke()
}
export const viewKind = (r, focus) => (focus === 'auto' ? (r.flow || r.duo ? 'leg' : 'site') : focus)

// Hold one scale through a ferry departure or gate arrival. A pilot's
// local view frames both vessel and waypoint, including a custom drop.
function approachBounds(model, r, i, offset) {
  const anchor = solarPoint(model, i)
  if (!r.own && !r.crew) return { center: anchor, span: (gateDest(model.star, i) != null ? 21 : 12.5) * 2.65 }
  return {
    center: sum(anchor, scale(offset, 0.5)),
    span: Math.max(15, distance(offset) * 1.68 + 5.6),
  }
}

// A ship on a curved approach can leave even a correctly framed
// beacon chord. Pan the camera in its image plane, keeping the scale,
// marker, measurements and projected relative positions intact.
function keepVisible(shot, r, frame, box) {
  const k = box.min / shot.span
  const [x, y] = frame.project(sum(delta(r.point.base, shot.center), r.point.offset))
  const px = box.cx + x * k,
    py = (shot.cy ?? box.cy) + y * k
  const floor = box.h - box.bottom - 10
  const top = Math.min(chartCeiling(box), floor - 22)
  const u = px - Math.max(16, Math.min(px, box.w - box.right - 16))
  const v = py - Math.max(top, Math.min(py, floor))
  if (!u && !v) return shot
  const shift = frame.world([u / k, v / k, 0])
  return { ...shot, center: sum(shot.center, shift) }
}
const smooth = (v) => v * v * (3 - 2 * v)
export function followBounds(model, r, frame, box, full) {
  if (!r.path || !Number.isFinite(r.clock)) return full
  const start = r.clock <= 0.5
  const endpoint = start ? r.from : r.to
  const near = approachBounds(model, r, endpoint, start ? r.path.a : r.path.b)
  const phase = start ? r.clock : 1 - r.clock
  const at = start ? r.progress : 1 - r.progress
  // The escape tangent can remain outside the straight chord after
  // the zoom has finished. Track the actual turn at the full scale.
  if (phase >= 0.285 || at >= 0.39 || full.span <= near.span)
    return keepVisible(full, r, frame, box)
  // Move the framing centre in step with *scale*, not time. Linear
  // motion over a multi-AU baseline would strand both ends off screen.
  const gain = smooth(Math.min(1, Math.max(0, phase / 0.285)))
  const span = near.span * Math.pow(full.span / near.span, gain)
  const mix = Math.min(1, Math.max((span - near.span) / (full.span - near.span), at / 0.39))
  if (mix >= 1) return keepVisible(full, r, frame, box)
  const center = sum(near.center, scale(delta(full.center, near.center), mix))
  return keepVisible(
    {
      center,
      span: near.span + (full.span - near.span) * mix,
      cy: box.cy + (full.cy - box.cy) * gain,
      endpoint,
    },
    r,
    frame,
    box,
  )
}

export function fieldBounds(model, r, mode, frame, box, catalog, motion = true) {
  const tag = viewKind(r, mode)
  if (tag === 'disc') return { center: [0, 0, 0], span: model.radius * 2.28 }
  if (tag === 'entry' && r.path) {
    const offset = r.path.b
    const target = approachBounds(model, { own: true }, r.to, offset)
    const frameAtExit = { ...r, point: alongArc(r.path, 1) }
    return keepVisible({ ...target, span: Math.max(25, target.span * 1.16) }, frameAtExit, frame, box)
  }
  if (tag === 'leg') {
    const full = atlasChord(model, r.from, r.to, frame, box)
    return mode === 'auto' && motion ? followBounds(model, r, frame, box, full) : full
  }
  const pos = sum(r.point.base, r.point.offset)
  if (tag === 'ship' && r.docked) return { center: pos, span: 9 }
  if (tag === 'ship')
    return { center: pos, span: Math.max(0.37, shipLength(chartModel(r), catalog) * 0.0026) }
  if (tag === 'orbit') {
    const shots = framesFor(model, r.way, catalog)
    return shots.find((s) => s.kind === 'local') ?? shots[0]
  }
  return keepVisible(approachBounds(model, r, r.way, r.point.offset), r, frame, box)
}
const key = (mode, r) => {
  const focus = viewKind(r, mode)
  // A ship travelling at interplanetary speed changes the origin used
  // for numerical precision mid-flight. Its own camera should not reset.
  const where =
    focus === 'leg' || focus === 'entry'
      ? [r.from, r.to]
      : focus === 'disc' || focus === 'ship'
        ? []
        : [r.way]
  return [focus, r.key, r.id, ...where].join('/')
}
export function shipCamera() {
  let zoom = 1,
    dx = 0,
    dy = 0,
    prior = null,
    animation = null,
    renderKey = '',
    previousID,
    world = null,
    saved = null
  const center = () => {
    zoom = 1
    dx = dy = 0
  }
  function picture(view, frame, model, row, mode, catalog, now, motion, preset = null) {
    const box = safeFrame(view.width, view.height)
    const tag = preset?.tag ?? key(mode, row)
    if (renderKey !== tag) {
      const starJump = previousID != null && previousID !== row.id
      // Auto framing already reaches the handover at the local scale.
      // Restarting a fly-to on every phase change would pull the
      // camera back toward an obsolete position.
      if (prior && motion && (starJump || mode !== 'auto' || previousID == null))
        animation = { old: prior, start: now, starJump, ms: starJump ? 420 : 615 }
      else animation = null
      renderKey = tag
      previousID = row.id
      if (saved?.renderKey === tag) ({ zoom, dx, dy } = saved)
      else center()
      saved = null
    }
    const shot = preset?.shot ?? fieldBounds(model, row, mode, frame, box, catalog, motion)
    const [a, b, m] = atlasView(box, frame, shot)
    let x = a - dx / (m * zoom),
      y = b - dy / (m * zoom),
      k = m * zoom,
      veil = 0
    if (animation) {
      const t = Math.min(1, (now - animation.start) / animation.ms)
      const u = t * t * (3 - 2 * t)
      const old = animation.old
      if (animation.starJump) veil = 1 - u
      else {
        const z = Math.exp((1 - u) * Math.log(old.k) + u * Math.log(k))
        const p = k > old.k ? 1 - (old.k / z) * (1 - u) : (k / z) * u
        x = old.x + (x - old.x) * p
        y = old.y + (y - old.y) * p
        k = z
      }
      if (t >= 1) animation = null
    }
    const q = {
      ...view,
      x,
      y,
      k,
      project: (u, v) => [(u - x) * k + box.w * 0.5, (v - y) * k + box.h * 0.5],
    }
    const screen = solarScreen(q, frame, [0, 0])
    prior = { x, y, k }
    world = screen
    return { screen, veil, changing: !!animation, shot }
  }
  return {
    picture,
    remember: () => ({ renderKey, zoom, dx, dy }),
    reset(settings = null, instant = false) {
      if (instant) prior = animation = world = null
      saved =
        settings &&
        [settings.dx, settings.dy, settings.zoom].every(Number.isFinite) &&
        settings.zoom >= 0.22 &&
        settings.zoom <= 10
          ? settings
          : null
      previousID = undefined
      renderKey = ''
      center()
    },
    position: () => world,
    pan(u, v) {
      animation = null
      dx += u
      dy += v
      return true
    },
    zoom(factor, u, v) {
      if (!world) return true
      animation = null
      const b = world.box
      // Pin the point below the pointer. A keyboard zoom remains centred.
      const next = Math.max(0.22, Math.min(10, zoom * factor))
      const ratio = next / zoom
      const x = u === b.w / 2 ? 0 : u - b.cx,
        y = v === b.h / 2 ? 0 : v - b.cy
      dx = x + (dx - x) * ratio
      dy = y + (dy - y) * ratio
      zoom = next
      return true
    },
    cancel() {
      animation = null
    },
  }
}
function drawRing(c, p, r, color, caption, box) {
  if (r < 7 || r > Math.max(box.w, box.h) * 2) return
  c.save()
  c.lineWidth = 1
  c.setLineDash([6, 5])
  soft(c, p.x, p.y, r, color + 'af')
  c.setLineDash([])
  if (r > 38 && p.x + r + 7 < box.w - 32 && p.y + r + 14 < box.h - box.bottom)
    label(c, caption, p.x, p.y + r + 11, color, 10, 500, 'center')
  c.restore()
}
const within = ({ x, y }, b, d = 15) => x >= -d && x <= b.w + d && y >= -d && y <= b.h + d

function aim(row) {
  if (row.path && (row.flow || row.aligning)) return courseTangent(row.path, row.progress ?? 0)
  if (row.crew && row.bow) return row.bow
  if (row.direction) return row.direction
  if ((row.own || row.crew) && !row.flow && !row.aligning) {
    if (['jump', 'dock'].includes(row.stage) && row.near > 0) return scale(row.point.offset, -1)
    return null
  }
  if (!row.flow && !row.own && [3, 4].includes(row.stage))
    return scale(row.point.offset, row.stage === 3 ? -1 : 1)
  return relativeTo(location(row.id, row.from), location(row.id, row.to))
}
// A hollow lozenge belongs to the reported grid, never a precise ship
// position. A broken ring is a progress estimate between two public sites.
function reportSymbol(c, p, row, color, r) {
  c.save()
  c.translate(p.x, p.y)
  c.strokeStyle = color
  c.lineWidth = 1.5
  c.fillStyle = '#0a1826df'
  if (row.flow) {
    c.setLineDash([r * 0.55, r * 0.24])
    c.beginPath()
    c.arc(0, 0, r, 0, tau)
    c.fill()
    c.stroke()
    disc(c, 0, 0, 1.8, color)
  } else {
    c.rotate(Math.PI / 4)
    c.fillRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44)
    c.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44)
  }
  c.restore()
}
function heading(screen, row) {
  const forward = aim(row)
  if (!forward) return -0.39 + screen.frame.yaw
  const [x, y] = screen.frame.project(forward)
  return Math.atan2(y, x)
}
function tail(c, screen, row, p, shade) {
  if (!row.flow) return
  const first = row.path
    ? alongArc(row.path, Math.max(0, row.progress - (screen.span * 0.4) / row.path.km))
    : location(row.id, row.from)
  const a = screen.project(first),
    norm = Math.hypot(a.x - p.x, a.y - p.y)
  if (norm < 5) return
  const span = Math.min(Math.min(screen.box.w, screen.box.h) * 0.32, norm)
  const x = p.x + ((a.x - p.x) * span) / norm,
    y = p.y + ((a.y - p.y) * span) / norm
  const paint = c.createLinearGradient(x, y, p.x, p.y)
  paint.addColorStop(0, shade + '00')
  paint.addColorStop(0.77, shade + '73')
  paint.addColorStop(1, '#ffffff')
  c.save()
  c.shadowColor = shade
  c.shadowBlur = 9
  line(c, x, y, p.x, p.y, paint, 3)
  c.restore()
}
function wedge(c, p, angle, r, shade, filled) {
  c.save()
  c.translate(p.x, p.y)
  c.rotate(angle)
  c.beginPath()
  c.moveTo(1.26 * r, 0)
  c.lineTo(-r, -0.73 * r)
  c.lineTo(-0.53 * r, 0)
  c.lineTo(-r, 0.73 * r)
  c.closePath()
  c.fillStyle = filled ? shade : '#0c1423'
  c.strokeStyle = '#04101a'
  c.lineWidth = 3
  c.stroke()
  c.fill()
  c.lineWidth = 1.15
  c.strokeStyle = filled ? '#f2feff' : shade
  c.stroke()
  c.restore()
}

// Leave one label at the tracked vessel. Secondary ships have their
// own actual positions, but share a glint at interplanetary scales.
export function shipMarks(c, screen, row, ships, art, catalog, showLabels, ready, entry = false) {
  const b = screen.box,
    p = screen.project(row.point)
  const shade = colour(row)
  const i = entry ? row.to : row.way
  const near = screen.span < 800
  const on = screen.project(location(row.id, i))
  const distant = (entry || (row.flow && near)) && row.scheduled > screen.span * 3 && i === row.to
  let landing = null
  const hits = []
  c.save()
  if (near) {
    const gate = gateDest(stars[row.id], i) != null
    const port = wayAt(stars[row.id], i)[5]
    if (gate || port)
      drawRing(
        c,
        on,
        (gate ? 2.5 + chartRim(stars[row.id], i) : 1) * screen.k,
        gate ? '#74cee5' : '#89deb7',
        gate ? '过门 2.5 km' : '停靠 1 km',
        b,
      )
    if (row.path && i === row.to && (row.flow || row.aligning)) {
      landing = landingGuide(c, screen, row, p, on, showLabels, distant)
    } else if (!distant && Math.hypot(p.x - on.x, p.y - on.y) > 32 && within(p, b) && within(on, b)) {
      c.setLineDash([2, 4])
      line(c, p.x, p.y, on.x, on.y, shade + '91')
      c.setLineDash([])
      disc(c, on.x, on.y, 2.8, gold)
    }
  }
  const claimed = [p]
  for (const other of ships) {
    if ((other.key === row.key && !(row.ticket && row.docked)) || other.docked || other.id !== row.id)
      continue
    // Outbound long-distance traces can appear collinear with a port
    // but cannot be inside that port's local grid.
    if (screen.span < 2000 && (other.flow || other.way !== i)) continue
    const point = screen.project(other.point)
    if (!within(point, b, 9) || claimed.some((q) => Math.hypot(q.x - point.x, q.y - point.y) < 13)) continue
    claimed.push(point)
    const col = colour(other)
    light(c, point.x, point.y, 11, col, 0.25)
    if (other.crew && !other.actual) reportSymbol(c, point, other, col, 5.9)
    else wedge(c, point, heading(screen, other), other.own ? 5.5 : 4.1, col, other.own)
    hits.push({ row: other, p: point })
  }
  let tag = '',
    drawing = ''
  if (!distant && within(p, b)) {
    tail(c, screen, row, p, shade)
    const angle = heading(screen, row)
    const reported = row.crew && !row.actual
    const px = row.docked || reported ? 0 : shipLength(chartModel(row), catalog) * 0.001 * screen.k
    const size = Math.max(12, px * 0.66)
    const moving =
      row.flow ||
      (row.crew
        ? !!row.direction && !['idle', 'standby'].includes(row.stage)
        : row.own
          ? !!row.speed
          : row.stage !== 0)
    const mesh =
      px > 12 && !row.docked && atVessel(c, row, screen, p, catalog, aim(row), moving ? 0.68 : 0, ready)
    const resolved =
      mesh ||
      (px > 13 &&
        !row.docked &&
        outline(
          c,
          { e: row.entity ?? { kind: 'trader' }, u: p.x, v: p.y, me: row.own, ink: shade },
          row.id,
          row.way,
          catalog,
          screen.k,
          b.w,
          b.h,
          (row.own && !row.flow && !row.speed) || row.stage === 0 ? null : angle,
          ready,
        ))
    drawing = reported ? row.source : mesh ? 'mesh' : resolved ? 'outline' : 'glyph'
    light(c, p.x, p.y, Math.max(28, size * 1.5), shade, resolved ? 0.054 : 0.31)
    if (!resolved) {
      if (reported) reportSymbol(c, p, row, shade, 7.8)
      else if (row.docked) {
        c.strokeStyle = shade
        c.lineWidth = 1.5
        c.strokeRect(p.x - 4, p.y - 4, 8, 8)
        disc(c, p.x, p.y, 1.4, shade)
      } else wedge(c, p, angle, 6.7, shade, true)
    }
    c.save()
    c.strokeStyle = shade
    c.lineWidth = 1.45
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.arc(p.x, p.y, size + 2, ((i + 0.24) * Math.PI) / 2, ((i + 0.76) * Math.PI) / 2)
      c.stroke()
    }
    c.restore()
    hits.unshift({ row, p })
    const text = row.own
      ? '本舰'
      : reported
        ? row.name + (row.waiting ? ' · 等回报' : row.flow ? ' · 估算' : ' · 航区')
        : row.name
    const avoid = (art.pins || []).flatMap((q) => (q.rect ? [q.rect] : []))
    if (landing?.rect) avoid.push(landing.rect)
    if (art.model) {
      const { x, y, radius: r } = art.model
      avoid.push([x - r, y - r, x + r, y + r])
    }
    c.font = '600 12px ' + fonts
    const width = Math.ceil(c.measureText(text).width + 14),
      height = 21
    if (showLabels)
      place: for (const r of [size + 20, size + 45, size + 73]) {
        for (const ax of p.x > b.cx ? [-1, 1] : [1, -1])
          for (const ay of p.y > b.cy ? [-1, 1] : [1, -1]) {
            const x = p.x + ax * r,
              y = p.y + ay * r
            const u = x + (ax < 0 ? -width : 0),
              v = y - height / 2
            if (u < 7 || u + width > b.w - 43 || v < 55 || v + height > b.h - b.bottom - 4) continue
            if (
              avoid.some((t) => u < t[2] + 4 && u + width > t[0] - 4 && v < t[3] + 2 && v + height > t[1] - 2)
            )
              continue
            line(c, p.x + ax * (size + 2) * 0.71, p.y + ay * (size + 2) * 0.71, x, y, shade + 'cc')
            c.fillStyle = '#051820e8'
            c.fillRect(u, v, width, height)
            c.fillStyle = shade
            c.fillRect(x - 1, v, 2, height)
            label(c, text, u + width / 2, y, shade, 12, 600, 'center')
            tag = text
            break place
          }
      }
  }
  c.restore()
  return { p, hits, tag, drawing, landing: landing?.range }
}

export function jumpFlash(c, box, veil, text) {
  if (veil <= 0) return
  c.save()
  c.globalAlpha = veil
  c.fillStyle = '#0d2131'
  c.fillRect(0, 0, box.w, box.h)
  light(c, box.cx, box.cy, Math.max(box.w, box.h) * 0.42, '#98e6ff', 0.42)
  c.globalAlpha = Math.min(1, veil * 2)
  label(c, text, box.cx, box.cy, '#e9fbff', 15, 600, 'center')
  c.restore()
}

// Only the real, selected approach vector gets a cross. The gate
// radius around the centre is independent of this targeting aid.
function landingGuide(c, screen, row, p, hub, labels, distant) {
  const b = screen.box,
    range = distance(row.path.b),
    landing = { range }
  const at = (d) => screen.project(alongArc(row.path, 1 - d / row.path.km))
  const end = at(0)
  if (!within(end, b, 20)) return landing
  const span = Math.min(row.scheduled, row.path.km * 0.4, screen.span * 2.7)
  c.save()
  c.beginPath()
  c.moveTo(end.x, end.y)
  for (let i = 1; i <= 36; i++) {
    const v = at(span * (i / 36) ** 2)
    c.lineTo(v.x, v.y)
  }
  c.lineWidth = 1.5
  c.strokeStyle = '#c0fbf8aa'
  c.setLineDash([2, 5])
  c.stroke()
  c.setLineDash([])
  line(c, end.x, end.y, hub.x, hub.y, gold + '89')
  light(c, end.x, end.y, 23, gold, 0.45)
  soft(c, end, 8, gold)
  for (const k of [-1, 1]) {
    line(c, end.x + k * 5, end.y, end.x + k * 13, end.y, gold, 1.4)
    line(c, end.x, end.y + k * 5, end.x, end.y + k * 13, gold, 1.4)
  }
  if (labels && (distant || Math.hypot(p.x - end.x, p.y - end.y) > 27)) {
    const text = '落点 · ' + formatLength(range)
    c.font = '600 11px ' + fonts
    const w = Math.ceil(c.measureText(text).width + 14),
      h = 20
    const top = chartCeiling(b)
    find: for (const lift of [28, 53, 81])
      for (const side of end.x > b.cx ? [-1, 1] : [1, -1])
        for (const sign of [-1, 1]) {
          const u = end.x + side * 21,
            v = end.y + sign * lift
          const x = side === 1 ? u : u - w,
            y = v - h * 0.5
          if (x < 7 || x + w > b.w - b.right - 6 || y < top - 4 || y + h > b.h - b.bottom) continue
          const near = (q, r) => q.x > x - r && q.x < x + w + r && q.y > y - r && q.y < y + h + r
          if (near(hub, 28) || (!distant && near(p, 18))) continue
          line(c, end.x + side * 6, end.y + sign * 7, u, v, gold + 'a6')
          c.fillStyle = '#0b1824ed'
          c.fillRect(x, y, w, h)
          c.fillStyle = gold
          c.fillRect(u - 1, y, 2, h)
          label(c, text, x + w * 0.5, v, gold, 11, 600, 'center')
          landing.rect = [x, y, x + w, y + h]
          break find
        }
  }
  c.restore()
  return landing
}
