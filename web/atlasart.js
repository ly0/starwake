// Local depth pass for the navigation chart. Always draw bodies at
// their own centres, and route markers at the actual transfer beacons.
// Only the labels can be displaced when a moon and a gate overlap.
import {
  inDeep,
  wayAt,
  stars,
  gateDest,
  gateType,
  starTints,
  bodyCode,
  pigments,
} from './galaxy.js'
import { occulted } from './orbitalframe.js'
import { environment } from './regions.js'
import { drawPaths, localShell } from './trackplate.js'
import { separateContacts } from './skycontacts.js'
import { sky, plate, light, disc, line, label, reticle, fonts, gold, frost } from './skycontrol.js'
import { globe, sun, gateGlyph, segment } from './orrery.js'
import { location, formatLength } from './lightyear.js'
import { atFacility } from './surveycraft.js'
import { blend, clamp } from './voyageframe.js'
import { worldPlate } from './worldplate.js'
import { stellarRadius } from './parallax.js'
import { solarPoint, atlasName, scaleRule } from './atlasfocus.js'

const ink = ['#8cc7ff', '#6ff0db', '#c4a4fa']
const tau = 2 * Math.PI
const within = ({ x, y }, w, h, r = 0) => x > -r && y > -r && x < w + r && y < h + r
const hit = (r, t) => r[2] > t[0] && r[0] < t[2] && r[3] > t[1] && r[1] < t[3]
const dots = Array.from({ length: 735 }, (_, i) => {
  const seed = (n) => {
    const f = 43758.52 * Math.sin((i + 11) * n)
    return f - Math.floor(f)
  }
  return [seed(39.849), seed(17.421), seed(11.186)]
})
export function backdrop(c, screen, a, ready) {
  const { w, h } = screen.box
  const { yaw, tilt } = screen.frame
  sky(c, w, h, plate(environment(a.id).sky, ready), 0.258)
  c.save()
  const wrap = (x) => x - Math.floor(x)
  c.fillStyle = '#b7d2f1'
  for (const [u, v, r] of dots) {
    const x = w * wrap(u + 0.066 * Math.sin(yaw) * (0.63 + r)),
      y = h * wrap(v + 0.11 * Math.sin(tilt) * (0.53 + r))
    const sz = r ** 9
    c.globalAlpha = 0.17 + 0.5 * sz
    c.fillRect(x, y, 0.7 + 1.1 * sz, 0.7 + 1.1 * sz)
  }
  c.restore()
}

function radial(c, s, p, opacity, hue) {
  const {
    k,
    box: { w, h, min },
  } = s
  if (!within(p, w, h, min) || opacity < 0.01) return
  const step = scaleRule(k, w)
  const gap = step.length
  c.save()
  c.globalAlpha *= opacity
  for (let i = 1; i <= 6; i++) {
    const r = i * gap
    if (r > Math.hypot(w, h) * 0.75) break
    c.beginPath()
    c.arc(p.x, p.y, r, 0, tau)
    c.strokeStyle = hue + (i % 2 ? '38' : '26')
    c.setLineDash(i % 2 ? [1, 4] : [3, 7])
    c.lineWidth = 1
    c.stroke()
    c.setLineDash([])
    for (let n = 0; n < 24; n++) {
      const u = Math.cos((n * tau) / 24),
        v = Math.sin((n * tau) / 24)
      line(
        c,
        p.x + u * (r - 2),
        p.y + v * (r - 2),
        p.x + u * (r + 2),
        p.y + v * (r + 2),
        hue + '7e',
      )
    }
  }
  c.restore()
}

function emitGlyph(c, p, active) {
  const { x, y, tint } = p
  if (p.tier != null) gateGlyph(c, x, y, tint, active ? 1.48 : 1.08, p.tier)
  else if (p.port) {
    light(c, x, y, 23, tint, 0.45)
    c.save()
    c.translate(x, y)
    c.beginPath()
    for (let i = 0; i < 6; i++) c.lineTo(7 * Math.sin((tau * i) / 6), 7 * Math.cos((tau * i) / 6))
    c.closePath()
    c.fillStyle = '#04111e'
    c.strokeStyle = tint
    c.lineWidth = 1.5
    c.fill()
    c.stroke()
    disc(c, 0, 0, 2.4, tint)
    c.restore()
  } else {
    disc(c, x, y, 4, '#051524')
    disc(c, x, y, active ? 3.1 : 2.5, tint)
  }
  if (active) reticle(c, x, y, 15, tint, 0.3)
}

function writeTags(c, box, pins, showLabels, stellar, exclusions, paired) {
  const { w, h, top, bottom, right } = box
  const safeBottom = h - bottom + 9
  const reserved = [
    [0, 0, w * 0.53, top + 3],
    [0, 0, w <= 504 ? 166 : 218, h <= 300 ? 71 : w <= 504 ? 76 : 125],
    [w - 365, 0, w, top],
    [w - right - 9, 0, w, 263],
    [0, safeBottom, w, h],
    ...exclusions,
  ]
  if (stellar) reserved.push(stellar)
  for (const { head: p } of pins) reserved.push([p.x - 9, p.y - 9, p.x + 9, p.y + 9])
  for (const record of pins) {
    const { head: p, members } = record
    if ((!showLabels || paired) && !p.locked) continue
    if (w < 460 && p.moon && !p.locked && !p.port) continue
    let text = p.label
    if (!paired && members.length > 1) text += '  +' + (members.length - 1)
    const size = p.locked ? (w < 500 ? 12 : 13) : p.port || p.tier != null ? 12 : 11
    c.font = (p.locked ? 600 : 500) + ' ' + size + 'px ' + fonts
    const width = Math.ceil(c.measureText(text).width) + 10,
      height = size + 7
    const dx = p.x < w * 0.51 ? 1 : -1,
      dy = p.y < h * 0.5 ? 1 : -1
    const offsets = []
    for (const step of p.locked ? [0, 18, 38, 64, 94] : [0, 20]) {
      for (const sx of [dx, -dx])
        for (const sy of [dy, -dy]) {
          const x = p.x + sx * (width / 2 + 15 + step * 0.46)
          offsets.push([x, p.y + sy * (13 + step)])
        }
      if (p.locked || step === 0)
        for (const sy of [dy, -dy]) offsets.push([p.x, p.y + sy * (25 + step)])
    }
    for (const [x, y] of offsets) {
      const r = [x - width / 2, y - height / 2, x + width / 2, y + height / 2]
      if (
        r[0] < 6 ||
        r[2] > w - 8 ||
        r[1] < 6 ||
        r[3] > safeBottom ||
        reserved.some((v) => hit(v, r))
      )
        continue
      reserved.push(r)
      const edgeX = clamp(p.x, r[0], r[2]),
        edgeY = clamp(p.y, r[1], r[3])
      const len = Math.hypot(edgeX - p.x, edgeY - p.y)
      if (len > 15)
        line(
          c,
          p.x + (10 * (edgeX - p.x)) / len,
          p.y + (10 * (edgeY - p.y)) / len,
          edgeX,
          edgeY,
          p.tint + '78',
        )
      if (p.locked || p.tier != null || p.port) {
        c.fillStyle = p.locked ? '#07141eee' : '#05101bb6'
        c.fillRect(r[0], r[1], width, height)
        if (p.locked) {
          c.fillStyle = p.tint
          c.fillRect(r[0], r[1], 1.8, height)
        }
      }
      label(c, text, x, y + 0.5, p.tint, size, p.locked ? 600 : 500, 'center')
      record.rect = r
      break
    }
  }
}

function drawChord(c, p, q) {
  const dx = q.x - p.x,
    dy = q.y - p.y,
    n = Math.hypot(dx, dy)
  if (n < 38) return
  const x = dx / n,
    y = dy / n
  const span = c.createLinearGradient(p.x, p.y, q.x, q.y)
  span.addColorStop(0, '#72e6eb')
  span.addColorStop(0.65, '#e2d7aa')
  span.addColorStop(1, '#ffcd7a')
  c.save()
  c.translate(p.x, p.y)
  c.rotate(Math.atan2(y, x))
  line(c, 15, 0, n - 15, 0, '#050f1ba6', 5)
  line(c, 15, 0, n - 15, 0, span, 1.4)
  for (let j = 1; j < 10; j++) {
    const u = (n * j) / 10
    if (u <= 19 || u >= n - 19) continue
    const v = j === 5 ? 7 : 3
    line(c, u, -v, u, v, '#bcf1f5b2')
  }
  if (n > 100) {
    line(c, n - 26, -5, n - 18, 0, '#ffe4a4', 2)
    line(c, n - 26, 5, n - 18, 0, '#ffe4a4', 2)
  }
  c.restore()
}
export function renderSolar(c, screen, system, context) {
  const { k, box, ox, oy, local, frame, span } = screen
  const { w, h, min } = box
  const { star: a, radius, orbits } = system
  const { way, anchor, hover, showLabels, catalog, redraw } = context
  const src = local(solarPoint(system, anchor)),
    dest = local(solarPoint(system, way))
  const stellar = { x: ox, y: oy }
  const spread = radius * k
  const amount = (spread * 2) / min
  const ring = orbits.sites[way]
  const occult = ring && occulted(frame, ring, a.bodies[ring.host][3])
  const deep = 1 - blend(170, 4400, span)
  backdrop(c, screen, a, redraw)
  // Between the stellar neighbourhood and the outer planets there may
  // be thousands of AU without a resolved body. Hold a physical ruler
  // in view rather than enlarging the system to bridge this interval.
  if (amount < 0.75) radial(c, screen, stellar, 1 - blend(0.23, 0.75, amount), '#8fc6e4')
  if (amount > 3) radial(c, screen, dest, blend(3, 13, amount) * (0.41 + 0.56 * deep), '#96cad9')
  const corona = clamp(
    stellarRadius[a.star] * k,
    clamp(5 + Math.log10(Math.max(1, spread)) * 3, 6, 13),
    108,
  )
  let exclusion = null
  if (within(stellar, w, h, corona * 8)) {
    sun(c, ox, oy, corona, a.star)
    exclusion = [ox - corona - 2, oy - corona - 2, ox + corona + 2, oy + corona + 2]
  }
  const host = wayAt(a, way)[2]
  if (amount < 0.22 && within(stellar, w, h, -30)) {
    label(c, a.name, ox, oy - 28, starTints[a.star], 14, 600, 'center')
    label(c, formatLength(radius * 2), ox, oy + 30, '#c6d2e6', 11, 500, 'center')
  }
  if (spread < 9) return { pins: [], stellar }
  if (deep < 0.99) {
    c.save()
    c.globalAlpha *= blend(7, 64, spread) * (1 - deep)
    drawPaths(c, {
      frame,
      orbits,
      ox,
      oy,
      px: k,
      w,
      h,
      amount,
      focus: way,
      anchor,
      host,
      showMoons: true,
      here: -1,
    })
    c.restore()
  }
  if (way !== anchor && span > 180 && Math.hypot(src.x - dest.x, src.y - dest.y) > 22) {
    c.save()
    c.globalAlpha *= blend(16, 79, spread)
    if (context.paired && within(src, w, h, 50) && within(dest, w, h, 50)) drawChord(c, src, dest)
    else segment(c, src, dest, w, h, '#ebca88ac')
    c.restore()
  }
  let spheres = 0
  const exclusions = []
  const bodies = orbits.bodies.map((pos, j) => ({ ...local(pos), j })).sort((u, v) => u.z - v.z)
  const hostPoint = bodies.find((b) => b.j === ring?.host)
  for (const b of bodies) {
    const { x, y, j } = b
    const r = a.bodies[j][3] * k,
      moon = j >= a.planets
    const ww = a.ways[j + 5],
      orbit = orbits.paths[j].radius * k
    const primary = ring?.host === j
    if (orbit < 3 || (moon && orbit < 12 && r < 5) || !within(b, w, h, r * 2.22 + 17)) continue
    if (r > Math.max(w, h) * 3 || deep > 0.99) continue
    c.save()
    c.globalAlpha *= (1 - deep) * blend(3, 19, orbit)
    const size = Math.max(r, moon ? 2.2 : 5.7)
    if (r > 10 && worldPlate(c, a, j + 5, frame, x, y, r, w, h, redraw)) spheres++
    else if (size < 3) disc(c, x, y, size, pigments[ww[4]] || '#b8ccdd')
    else
      globe(c, x, y, size, ww[4], plate('planetchart', redraw), Math.atan2(oy - y, ox - x), {
        star: a,
        i: j + 5,
        frame,
      })
    if (size > box.min * 0.57) disc(c, x, y, size, '#020a1540')
    if (size > 14 && size < box.min * 0.45)
      exclusions.push([x - size * 0.88, y - size * 0.88, x + size * 0.88, y + size * 0.88])
    if (primary && size > 14 && y + size < h - box.bottom - 13) {
      const name = bodyCode(ww)
      label(c, name, x, y + size + 12, '#cbe8f6', 12, 500, 'center')
    }
    c.restore()
  }
  if (ring && ring.radius * k > 22 && deep < 0.95 && ring.radius * k < 1e5) {
    const r = a.bodies[ring.host][3] * k
    localShell(c, {
      w,
      h,
      frame,
      path: ring,
      ox,
      oy,
      px: k,
      parent: { cx: hostPoint.x, cy: hostPoint.y, radius: r },
      marker: dest,
      hidden: occult,
    })
  }
  let model = null
  if (span < 1700 && catalog && !inDeep(way)) {
    const p = location(a.id, way)
    const art = atFacility(c, p, screen, catalog, performance.now() * 0.001, redraw)
    if (art) {
      model = art
      exclusions.push([
        art.x - art.radius,
        art.y - art.radius,
        art.x + art.radius,
        art.y + art.radius,
      ])
    }
  }
  const show = spread > 21
  const list = []
  if (show)
    for (const i of [...system.order, ...new Set([anchor, way].filter(inDeep))]) {
      const pos = local(solarPoint(system, i))
      if (!within(pos, w, h, 12)) continue
      const ww = wayAt(a, i),
        peer = gateDest(a, i)
      const port = !!ww[5],
        tier = peer == null ? null : gateType(a, stars[peer])
      const fixed = way === i || i === anchor,
        moon = !!ww[3]
      if (!fixed && tier == null && !port && amount < 0.4) continue
      const label = tier != null || port || i < 5 || fixed ? atlasName(a, i) : bodyCode(ww)
      const tint =
        i === way
          ? gold
          : i === anchor
            ? frost
            : hover === i
              ? '#fff1cf'
              : port
                ? '#a5e7ef'
                : tier != null
                  ? ink[tier]
                  : moon
                    ? '#a0b8d8'
                    : '#d1deed'
      list.push({
        ...pos,
        i,
        w: ww,
        moon,
        tier,
        port,
        tint,
        label,
        rad: tier != null ? 10 : port ? 8 : 5,
        locked: fixed || hover === i,
      })
    }
  const rank = (p) =>
    p.i === way
      ? 100
      : p.i === anchor
        ? 90
        : p.i === hover
          ? 80
          : p.tier != null
            ? 65
            : p.port
              ? 55
              : p.moon
                ? 1
                : p.i < 5
                  ? 7
                  : 20
  const pins = separateContacts(list, rank)
  for (const { head } of pins.slice().reverse()) {
    if (context.paired && !head.locked) {
      disc(c, head.x, head.y, 2.1, head.tint + '96')
      continue
    }
    if (head.i === way && model) {
      if (Math.hypot(head.x - model.x, head.y - model.y) > model.radius * 1.3) {
        line(c, head.x, head.y, model.x, model.y, gold + '64')
        reticle(c, head.x, head.y, 9, gold)
      }
    } else emitGlyph(c, head, head.locked)
  }
  if (!model) writeTags(c, box, pins, showLabels, exclusion, exclusions, context.paired)
  else if (
    Math.hypot(dest.x - model.x, dest.y - model.y) > model.radius * 1.3 &&
    dest.y < h - box.bottom - 15 &&
    showLabels
  )
    label(c, '航标', dest.x, dest.y + 18, gold, 11, 500, 'center')
  return { pins, stellar, model, occult, spheres }
}
