import { hostWay } from './orbitaddress.js'
import {
  wayAt,
  stars,
  starKinds,
  starTints,
  bodyCode,
  groups,
  jumps,
  gateDest,
  gateType,
  plateColor,
} from './galaxy.js'
import { KM_AU } from './astrometry.js'
import { stellarRadius } from './parallax.js'
import { ephemeris, occulted } from './orbitalframe.js'
import { worldPlate } from './worldplate.js'
import { drawPaths, localShell, strokePath } from './trackplate.js'
import {
  sky,
  plate,
  disc,
  light,
  line,
  reticle,
  crosshair,
  frost,
  gold,
  fonts,
  surveyLabel,
  label,
} from './skycontrol.js'
import { sun, globe, gateGlyph, segment } from './orrery.js'
import { atFacility } from './surveycraft.js'
import { environment } from './regions.js'
import { referencePlanet, chartRim } from './installation.js'
import { clamp, blend, gatePad } from './voyageframe.js'
import { KM_LY, KM_UNIT, location, move, placeName, formatLength } from './lightyear.js'
const tau = 2 * Math.PI
const inside = (p, w, h, margin = 0) =>
  p.x >= -margin && p.y >= -margin && p.x <= w + margin && p.y <= h + margin
const strokes = ['#7594b9', '#58c6d9', '#c792f8']
const origin = [0, 0, 0]

function backed(c, t, x, y, color, small = false, align = 'center') {
  c.font = '500 ' + (small ? 11 : 12) + 'px ' + fonts
  const a = c.measureText(t).width
  const l = x - (align === 'center' ? a * 0.5 : align === 'right' ? a : 0)
  c.fillStyle = '#050e18e6'
  c.fillRect(l - 5, y - 9, a + 10, 18)
  label(c, t, x, y, color, small ? 11 : 12, 500, align)
}

// Restrict the line network to a bounded depth slice. A remote star on
// the same sightline must not appear to be inside a planetary orbit.
function connections(c, screen, shot, focus, trace, hover, opacity, hits, labels) {
  const {
    k,
    box: { w, h },
    map,
    view,
  } = screen
  const id = view.point.id,
    ref = stars[id]
  const cluster = shot.type === 'cluster',
    belongs = (i) => cluster && stars[i].group === shot.group
  const maxZ = 1.86 * Math.max(w, h)
  const step = k * KM_UNIT,
    ly = k * KM_LY
  if (step > 55000) return
  const wide = step < 3.4
  const points = new Map()
  const offset = view.point.base.map((v, j) => v + view.point.offset[j])
  const related = new Set([...focus].map((n) => stars[n].group))
  const span = (Math.hypot(w, h) * 2.65) / step
  const near = offset.map((n) => n / KM_UNIT)
  const group = groups[ref.group]
  c.save()
  c.globalAlpha *= opacity
  const bg = []
  const far = stars.length
  for (let i = 0; i < far; i++) {
    const s = stars[i]
    const dx = s.x - ref.x - near[0],
      dy = s.y - ref.y - near[1],
      dz = s.z - ref.z - near[2]
    if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) > span && !focus.has(i)) continue
    const q = map([dx * KM_UNIT, dy * KM_UNIT, dz * KM_UNIT])
    if (!focus.has(i) && Math.abs(q.z) > maxZ && !belongs(i)) continue
    points.set(i, q)
    if (!focus.has(i) && inside(q, w, h, 14)) bg.push(i)
  }
  const active = new Set(
    trace.report.legs.flatMap((a) => [a.from * 4096 + a.id, a.id * 4096 + a.from]),
  )
  const distant = ly < 140
  const path = []
  if (cluster && opacity > 0.1) {
    // Drop a short guide to the parallel plane through the departure
    // star. The real depth projection is retained when the view rotates.
    c.save()
    c.setLineDash([2, 4])
    for (const id of shot.members) {
      const p = points.get(id)
      if (!p || !inside(p, w, h)) continue
      const foot = screen.project(
        move(location(id), [0, 0, (stars[shot.p.id].z - stars[id].z) * KM_UNIT]),
      )
      if (Math.hypot(foot.x - p.x, foot.y - p.y) < 18) continue
      line(c, p.x, p.y, foot.x, foot.y, '#8fbcc466')
      if (inside(foot, w, h)) disc(c, foot.x, foot.y, 2.2, '#91c1d461')
    }
    c.restore()
  }
  for (const [a, b, type] of jumps) {
    const x = points.get(a),
      y = points.get(b)
    if (!x || !y || (!inside(x, w, h, 48) && !inside(y, w, h, 48))) continue
    if (
      shot.type === 'link' &&
      ((a === shot.p.id && b === shot.b.id) || (b === shot.p.id && a === shot.b.id))
    )
      continue
    const key = active.has(a * 4096 + b)
    const near = related.has(stars[a].group) || related.has(stars[b].group)
    if (key) path.push([x, y])
    else if (cluster && belongs(a) && belongs(b)) {
      line(c, x.x, x.y, y.x, y.y, '#72bac326', 4)
      line(c, x.x, x.y, y.x, y.y, '#79ced99f', 1.2)
    } else if (!wide || type || near) {
      line(
        c,
        x.x,
        x.y,
        y.x,
        y.y,
        strokes[type] + (near ? (distant ? '70' : '58') : type ? '38' : '22'),
        near ? 1 : 0.76,
      )
    }
  }
  for (const [a, b] of path) line(c, a.x, a.y, b.x, b.y, '#ffc378ae', 1.45)
  let selected = []
  for (const id of bg) {
    const p = points.get(id),
      a = stars[id]
    const near = related.has(a.group),
      hot = hover?.id === id
    const factor = belongs(id) ? 1 : 1 - (0.48 * Math.abs(p.z)) / maxZ
    const r =
      clamp(step * 0.22, 0.72, 2.9) *
      (belongs(id) ? 1.65 : near ? 1.2 : cluster ? 0.6 : 0.92) *
      factor
    if ((near || hot) && step > 4)
      light(c, p.x, p.y, 8 + r * 3, starTints[a.star], belongs(id) ? 0.87 : 0.58)
    if (belongs(id) && step > 5) disc(c, p.x, p.y, r + 3, starTints[a.star] + '77', 0.65)
    disc(c, p.x, p.y, r, starTints[a.star] + (near ? 'fa' : 'bf'))
    if (hot) reticle(c, p.x, p.y, 10, frost)
    const item = { ...p, id, spot: location(id), role: 'star', name: a.name, r: Math.max(7, r + 4) }
    hits.push(item)
    if (belongs(id) && inside(p, w, h, -12))
      labels.push({ ...item, color: '#c2e4ef', size: w < 620 ? 10 : 12 })
    else if (((near && step > 6) || hot) && inside(p, w, h, -26)) selected.push(item)
  }
  selected.sort((a, b) => Math.abs(a.z) - Math.abs(b.z))
  for (const p of selected.slice(0, boxLimit(w))) labels.push({ ...p, color: '#99b8cd', size: 11 })
  if (group && wide && step > 2.2) {
    const p = points.get(group.members[0])
    if (p && inside(p, w, h, -42))
      labels.push({ ...p, name: group.name, color: '#95b6c3', size: 12, r: 24 })
  }
  c.restore()
}
const boxLimit = (w) => (w < 680 ? 4 : 14)

function localGrid(c, screen, p, r, color) {
  const {
    frame,
    box: { w, h },
  } = screen
  const x = frame.right,
    y = frame.down
  strokePath(
    c,
    {
      radius: r,
      x: p.x,
      y: p.y,
      ax: x[0] * r,
      ay: y[0] * r,
      bx: x[1] * r,
      by: y[1] * r,
      depth: Math.abs(Math.sin(frame.tilt)),
      start: -frame.yaw + (frame.tilt < 0 ? Math.PI : 0),
    },
    w,
    h,
    color,
  )
}
// Orthographic projection of the whole reception shell. The sphere and
// its latitudes share the site camera. No mock hull or future coordinates.
function receiverSphere(c, screen, p, r, km, occupied) {
  const { frame, box: { w, h } } = screen
  if (r < 4 || !inside(p, w, h, r)) return
  c.save()
  c.translate(p.x, p.y)
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, r)
  glow.addColorStop(0, '#21457400')
  glow.addColorStop(.68, '#499bc008')
  glow.addColorStop(.94, '#70d4fb12')
  glow.addColorStop(1, '#8cdeff2d')
  c.fillStyle = glow
  c.beginPath()
  c.arc(0, 0, r, 0, tau)
  c.fill()
  const arcs = []
  for (let b = -2; b <= 2; b++) {
    const phi = b * Math.PI / 6
    const u = Math.cos(phi)
    arcs.push(t => [u * Math.cos(t), u * Math.sin(t), Math.sin(phi)])
  }
  for (let b = 0; b < 6; b++) {
    const phi = b * Math.PI / 6
    arcs.push(t => [Math.cos(phi) * Math.cos(t), Math.sin(phi) * Math.cos(t), Math.sin(t)])
  }
  // Draw back arcs first; depth is measured along the current view axis.
  const steps = clamp(Math.ceil(r * .53), 72, 384)
  const near = new Path2D(), far = new Path2D()
  for (const circle of arcs) {
    let last = null, pen = null
    for (let i = 0; i <= steps; i++) {
      const [u,v,z] = frame.project(circle(tau * i / steps))
      const x = u * r, y = v * r
      const path = z >= 0 ? near : far
      if (last) {
        if (pen !== path) path.moveTo(...last)
        path.lineTo(x,y)
        pen = path
      }
      last = [x,y]
    }
  }
  c.lineWidth = .78
  c.setLineDash([2,5])
  c.strokeStyle = '#85c8ef35'
  c.stroke(far)
  c.setLineDash([])
  c.strokeStyle = '#86d8f266'
  c.stroke(near)
  c.beginPath()
  c.arc(0, 0, r, 0, tau)
  c.lineWidth = 1.15
  c.strokeStyle = '#90eafeac'
  c.stroke()
  if (r > 64) {
    c.beginPath()
    for (let i = 0; i < 72; i++) {
      const a = i * tau / 72
      const u = Math.cos(a), v = Math.sin(a), m = r - (i % 6 === 0 ? 6 : 2)
      c.moveTo(m * u, m * v)
      c.lineTo(r * u, r * v)
    }
    c.stroke()
  }
  c.restore()
  if (r > 69 && inside(p, w, h, -23)) {
    const tx = clamp(p.x + .54 * r, 64, w - 64), ty = p.y - .84 * r
    if (ty < 44 || ty > h - 52) return
    backed(c, '距门缘 ' + km + ' km', tx, ty, '#a8eeff')
    occupied.push([tx - 55, ty - 13, tx + 55, ty + 13])
  }
}
export function markStep(k) {
  const goal = 82 / k
  const unit = goal >= KM_LY * 0.008 ? KM_LY : goal > KM_AU * 0.01 ? KM_AU : 1
  const a = 10 ** Math.floor(Math.log10(goal / unit)) * unit
  const km = [1, 2, 5, 10].map((v) => v * a).find((n) => n >= goal * 0.66)
  return { km, px: km * k, text: formatLength(km) }
}
function scaleWheel(c, screen, anchor) {
  const {
    k,
    box: { w, h },
  } = screen
  if (!inside(anchor, w, h, 60)) return
  const { km, px } = markStep(k)
  const radius = Math.min(w, h) * 0.39
  const step = radius / px > 1.5 ? px : radius
  const limit = Math.min(6, Math.max(1, Math.floor((Math.min(w, h) * 0.46) / step)))
  c.save()
  c.setLineDash([2, 6])
  for (let i = 1; i <= limit; i++) {
    const r = i * step
    disc(c, anchor.x, anchor.y, r, i === limit ? '#90cbdf4a' : '#76a1ca26', 0.88)
    if (i === limit && step === px && w > 680) {
      const x = anchor.x + Math.cos(0.63) * r,
        y = anchor.y - Math.sin(0.63) * r
      if (x < w - 125 && y > 34) backed(c, formatLength(i * km), x, y, '#83a7be', true)
    }
  }
  c.setLineDash([])
  for (let i = 0; i < 60; i++) {
    const r = limit * step,
      t = (i * tau) / 60
    if (r <= 60) break
    const a = anchor.x + Math.cos(t) * r,
      b = anchor.y + Math.sin(t) * r
    const length = i % 5 ? 3 : 7
    line(
      c,
      a,
      b,
      a + Math.cos(t) * length,
      b + Math.sin(t) * length,
      i % 5 ? '#9acef020' : '#9acef05b',
    )
  }
  c.restore()
}
// At intermediate scales a deep-space gate can be the only resolved
// object for millions of km. Indicate the actual bearing to a fixed
// reference beyond the viewport. Nothing is pulled into the scene.
function exterior(c, screen, spot, p, occupied) {
  const {
    box: { w, h, slim },
    local,
    view: { span },
  } = screen
  if (span < 24 || span > KM_AU * 70 || !inside(p, w, h, -55)) return
  const star = stars[spot.id],
    way = wayAt(star, spot.way)
  const host = way[2] ? hostWay(star, spot.way) : referencePlanet(star, spot.way).n
  const b = star.bodies[host - 5]
  const [x, y, z] = b
  const q = local(spot.id, b)
  const km = Math.hypot(x - spot.base[0], y - spot.base[1], z - spot.base[2])
  const dx = q.x - p.x,
    dy = q.y - p.y,
    len = Math.hypot(dx, dy)
  if (inside(q, w, h, 24) || len < 80 || km <= 0) return
  const nx = dx / len,
    ny = dy / len
  const d = Math.min(w, h) * 0.317
  const u = p.x + nx * d,
    v = p.y + ny * d
  if (u < 19 || u > w - 47 || v < 52 || v > h - 52) return
  const text =
    (slim ? '' : way[2] ? (way[3] ? '卫星 ' : '行星 ') : '最近行星 ') +
    bodyCode(wayAt(star, host)) +
    '　' +
    formatLength(km)
  c.save()
  c.setLineDash([3, 6])
  line(c, p.x + nx * 24, p.y + ny * 24, u, v, '#a3dbe698')
  c.setLineDash([])
  const x1 = u - nx * 8,
    y1 = v - ny * 8
  line(c, u, v, x1 + ny * 4, y1 - nx * 4, '#91d7e9', 1.3)
  line(c, u, v, x1 - ny * 4, y1 + nx * 4, '#91d7e9', 1.3)
  c.font = '500 11px ' + fonts
  const width = c.measureText(text).width * 0.5 + 6
  const a = clamp(u, width + 8, w - width - 29),
    t = v + (ny < -0.27 ? -17 : 17)
  backed(c, text, a, t, '#a3ccde', true)
  occupied.push([a - width, t - 10, a + width, t + 10])
  c.restore()
}
function texture(c, img, w, h, x, y, opacity) {
  if (!img?.naturalWidth || opacity <= 0) return
  const s = Math.max(w / img.width, h / img.height) * 1.22
  c.save()
  c.globalAlpha *= opacity
  c.globalCompositeOperation = 'screen'
  c.drawImage(
    img,
    (w - s * img.width) / 2 + x,
    (h - s * img.height) / 2 + y,
    s * img.width,
    s * img.height,
  )
  c.restore()
}
// Retain at most the last few frames of the route in memory, even when
// the user has computed a long journey via several remote stops.
export function voyageArt(trace, catalog, pilot, ready) {
  const cache = new Map()
  const backdrop = plate('nocturne', ready),
    spheres = plate('planetchart', ready)
  const skies = new Map()
  const region = (n) => {
    const key = environment(n).sky
    if (!skies.has(key)) skies.set(key, plate(key, ready))
    return skies.get(key)
  }
  const plan = (n) => {
    if (!cache.has(n)) {
      if (cache.size >= 5) cache.delete(cache.keys().next().value)
      const s = stars[n]
      cache.set(n, {
        atlas: ephemeris(s),
        radius: Math.max(...s.ways.map((w) => Math.hypot(w[0], w[1], w[6]))),
      })
    }
    return cache.get(n)
  }
  function draw(c, screen, shot, t, hover, transition = null) {
    const { k, frame, box, project, local, view } = screen
    const { w, h, slim } = box
    const hits = [],
      labels = [],
      pins = [],
      names = [],
      occluders = []
    const cluster = shot.type === 'cluster'
    const focus = new Set([shot.p.id, view.point.id])
    if (shot.a) focus.add(shot.a.id)
    if (shot.b) focus.add(shot.b.id)
    const localFocus = new Map()
    const uniqueSpot = (p, source) => {
      if (!p || p.way < 0) return
      const key = p.id + '-' + p.way
      if (!localFocus.has(key)) localFocus.set(key, { p, source })
      focus.add(p.id)
    }
    uniqueSpot(shot.p, shot)
    uniqueSpot(shot.b, shot)
    if (transition) {
      uniqueSpot(transition.p, transition)
      uniqueSpot(transition.b, transition)
    }
    const out = blend(0.0002, 0.032, view.span / KM_LY)
    const close = 1 - blend(120, 18000, view.span)
    const stamp = screen.project(shot.p)
    const drift = Math.sin(frame.yaw) * w * 0.048
    sky(c, w, h, backdrop, 0.23 + 0.11 * out)
    texture(c, region(view.point.id), w, h, drift, h * frame.tilt * 0.07, 0.105 + (1 - out) * 0.076)
    if (out > 0.01) connections(c, screen, shot, focus, trace, hover, out, hits, labels)
    let model = null,
      discs = 0
    // A constant-position scale indicator remains while solar systems
    // are unresolved and the next star lies beyond the camera frame.
    if (view.span > KM_AU * 80 && view.span < KM_LY * 0.85) {
      scaleWheel(c, screen, project(location(view.point.id)))
    } else if (view.span > 20 && view.span < KM_AU * 70) {
      for (const { p } of localFocus.values()) {
        const q = project(p)
        if (!inside(q, w, h, -12) || Math.abs(q.z) > box.min * 1.6) continue
        const goal = shot.b ? project(shot.b) : null
        if (
          view.span < 3500 ||
          !goal ||
          !inside(goal, w, h, 10) ||
          shot.type === 'link' ||
          cluster
        ) {
          scaleWheel(c, screen, q)
          exterior(c, screen, p, q, occluders)
          break
        }
      }
    }
    for (const id of focus) {
      const star = stars[id],
        q = project(location(id))
      if (Math.abs(q.z) > Math.max(w, h) * 2 && view.span > KM_AU * 300) continue
      const { atlas, radius } = plan(id)
      if (Math.abs(q.z) > Math.max(w, h) * 3.4 + radius * k * 1.35) continue
      const spread = radius * k
      if (!inside(q, w, h, spread * 1.48 + 180)) continue
      const sites = [...localFocus.values()].filter((s) => s.p.id === id)
      const tag = sites[0]?.p.way ?? -1
      const host = wayAt(star, tag)?.[2] || 0
      const amount = (spread / box.min) * 2
      const halo = stellarRadius[star.star] * k
      const size = clamp(halo, clamp(4 + Math.log10(Math.max(1, spread)) * 3.7, 5, 14), 108)
      if (spread > 8 && close < 0.96) {
        c.save()
        c.globalAlpha = blend(8, 73, spread) * (1 - close)
        drawPaths(c, {
          frame,
          orbits: atlas,
          ox: q.x,
          oy: q.y,
          px: k,
          w,
          h,
          amount,
          focus: tag,
          anchor: sites[1]?.p.way ?? -1,
          host,
          showMoons: true,
          here: -1,
          locked: shot.type === 'orbit' && shot.p.id === id ? tag : -1,
        })
        c.restore()
      }
      if (inside(q, w, h, size * 8)) {
        sun(c, q.x, q.y, size, star.star)
        const name = star.name
        const ref = { ...q, id, spot: location(id), role: 'star', name, r: size + 7 }
        hits.push(ref)
        occluders.push([q.x - size, q.y - size, q.x + size, q.y + size])
        if (cluster && id === shot.p.id) {
          reticle(c, q.x, q.y, 23, '#84dcf6', 0)
        }
        if (shot.type !== 'link' && (!cluster || (id !== shot.a.id && id !== shot.b.id)))
          names.push({
            ...ref,
            name: out > 0.3 ? name : starKinds[star.star],
            color: '#f3d7af',
            size: 12,
          })
      }
      if (spread < 15 || close >= 0.995) continue
      const bodies = atlas.bodies.map((b, j) => ({ ...local(id, b), j }))
      bodies.sort((a, b) => a.z - b.z)
      for (const body of bodies) {
        const { x, y, j } = body,
          way = j + 5
        const moon = j >= star.planets
        const p = wayAt(star, way)
        const actual = star.bodies[j][3] * k
        const important = p[2] === host || way === tag
        const orbit = atlas.paths[j].radius * k
        if ((orbit < 6 && !important) || (moon && orbit < 12 && actual < 3)) continue
        if (!inside(body, w, h, actual * 2.22 + 24)) continue
        const r = Math.max(actual, moon ? 2.95 : p[4] === 1 || p[4] === 6 ? 8.8 : 6)
        if (r > Math.max(w, h) * 4 && view.span < 1200) continue
        c.save()
        c.globalAlpha = (1 - close) * blend(4, 23, orbit)
        if (actual > 11 && worldPlate(c, star, way, frame, x, y, r, w, h, ready)) discs++
        else if (r < 4) disc(c, x, y, r, '#a7bfcb')
        else globe(c, x, y, r, p[4], spheres, Math.atan2(q.y - y, q.x - x), { star, i: way, frame })
        if (r > box.min * 0.57) disc(c, x, y, r, '#020a153e')
        c.restore()
        if (r < box.min * 0.42) occluders.push([x - r - 2, y - r - 2, x + r + 2, y + r + 2])
        const spot = { id, way: -1, base: atlas.bodies[j], offset: origin }
        const mark = {
          ...body,
          id,
          name: bodyCode(p),
          way,
          role: 'body',
          spot,
          r: Math.max(r + 3, 7),
        }
        hits.push(mark)
        if ((important || !moon) && inside(body, w, h, -15))
          labels.push({ ...mark, color: moon ? '#b5cedf' : '#c0d9ec', size: 11 })
        if (shot.p.id === id && shot.type === 'orbit' && j === shot.host) {
          const path = atlas.sites[shot.p.way]
          const parent = { cx: x, cy: y, radius: r }
          localShell(c, {
            w,
            h,
            frame,
            path,
            ox: q.x,
            oy: q.y,
            px: k,
            parent,
            marker: stamp,
            hidden: occulted(frame, path, star.bodies[j][3]),
          })
        }
      }
    }

    // Pixel-aligned facility mesh rendered in its own short-range
    // projection. The surface offset is applied once, before rotation.
    if (k > 1.1) {
      for (const { p } of localFocus.values()) {
        const marker = project(p)
        if (!inside(marker, w, h, k * 21)) continue
        const art = atFacility(c, p, screen, catalog, t, ready)
        if (art) {
          model = { ...art, id: p.id, way: p.way }
          const r = Math.min(box.min * 0.32, art.radius)
          occluders.push([art.x - r, art.y - r, art.x + r, art.y + r])
        }
      }
    }
    const title = (s, p) =>
      s.type === 'link'
        ? stars[p.id].name
        : s.type === 'deep' && p === s.b
          ? bodyCode(stars[p.id].ways[s.host + 5]) + ' · 球心'
          : placeName(p.id, p.way)
    const waypointPin = (spot, name, role, style, ref = null) => {
      const q = project(spot),
        a = { ...q, spot, id: spot.id, way: spot.way, name, role, r: 12, style, ref }
      pins.push(a)
      hits.push(a)
      return a
    }
    let blocked = false
    const main = shot.type === 'link'
    const insideGate = shot.type === 'site' && shot.gate
    if (main || cluster || ['warp', 'deep'].includes(shot.type)) {
      const a = main ? location(shot.p.id) : (shot.a ?? shot.p)
      const b = main ? location(shot.b.id) : shot.b
      const p = waypointPin(a, title(shot, a), main || cluster ? 'star' : 'way', frost)
      const q = waypointPin(
        b,
        title(shot, b),
        main || cluster ? 'star' : shot.type === 'deep' ? 'body' : 'way',
        gold,
        p,
      )
      p.ref = q
      const length = Math.hypot(q.x - p.x, q.y - p.y)
      if (length > 18) {
        if (
          !cluster &&
          Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(q.x), Math.abs(q.y)) < 1e7
        ) {
          line(c, p.x, p.y, q.x, q.y, '#ffd27922', 7)
          line(c, p.x, p.y, q.x, q.y, '#ffd27949', 2.9)
        }
        if (cluster && length > 45) {
          // A displaced chord leaves a real gate connection visible
          // between the stars even when the same pair is measured.
          const sx = ((q.y - p.y) * 18) / length,
            sy = ((p.x - q.x) * 18) / length
          const end = (p) => ({ x: p.x + sx, y: p.y + sy })
          segment(c, end(p), end(q), w, h, '#eccc8e')
        } else segment(c, p, q, w, h, main ? '#f2c180' : '#9af0e2')
        const u = (p.x + q.x) / 2,
          v = (p.y + q.y) / 2
        if (length > 209 && u > 74 && u < w - 102 && v > 40 && v < h - 76) {
          const caption = main || cluster ? shot.ly.toFixed(3) + ' 光年' : formatLength(shot.km)
          const dx = (q.y - p.y) / length,
            dy = (p.x - q.x) / length
          backed(c, caption, u + dx * 22, v + dy * 22, main || cluster ? '#ffe0a9' : '#b7ffe7')
          occluders.push([u - 62, v - 33, u + 62, v + 33])
        }
      }
    } else if (insideGate || (shot.type === 'site' && shot.port && shot.drop)) {
      const incoming = insideGate && shot.role === 'in'
      const q = waypointPin(shot.p, incoming ? '接收球面' : insideGate ? '通行点' : '停靠信标', 'way', gold)
      const range = shot.drop || 0
      const rim = insideGate ? chartRim(stars[shot.p.id], shot.p.way) : 0
      localGrid(c, screen, q, (insideGate ? 2.5 + rim : 1) * k, '#f8d28e')
      if (incoming) {
        receiverSphere(c, screen, q, (range + rim) * k, range, occluders)
      } else if (range > 0 && range * k > 15) {
        const at = move(shot.p, gatePad(pilot, shot))
        const p = waypointPin(
          at,
          '折航落点',
          'entry',
          frost,
          q,
        )
        q.ref = p
        localGrid(c, screen, q, (range + rim) * k, '#7bdeea')
        if (inside(q, w, h, 40) || inside(p, w, h, 40)) segment(c, q, p, w, h, '#a9e1e3')
        const dx = p.x - q.x,
          dy = p.y - q.y
        if (Math.hypot(dx, dy) > 114) {
          const a = q.x + dx * 0.65,
            b = q.y + dy * 0.65
          const label = range.toLocaleString('en-US') + ' km'
          backed(c, label, a, b, '#adedf8')
          occluders.push([a - 29, b - 11, a + 29, b + 11])
        }
      }
    } else {
      if (shot.type === 'orbit')
        blocked = occulted(frame, plan(shot.p.id).atlas.sites[shot.p.way], shot.radius)
      const name =
        shot.type === 'site' && shot.port
          ? '停靠点'
          : placeName(shot.p.id, shot.p.way) + (blocked ? ' · 背面' : '')
      waypointPin(shot.p, name, 'way', gold)
    }

    // During the crossing the stellar endpoints are out of view for
    // much of the zoom. Keep a gate or port pin in shot until the
    // corresponding sun and orbital system have become identifiable.
    if (view.span < KM_LY * 0.009) {
      for (const { p } of localFocus.values()) {
        if (pins.some((pin) => pin.spot.id === p.id && pin.spot.way === p.way)) continue
        const pos = project(p)
        if (!inside(pos, w, h, -10) || Math.abs(pos.z) > 2 * Math.max(w, h)) continue
        if (pins.some((pin) => Math.hypot(pos.x - pin.x, pos.y - pin.y) < 28)) continue
        const star = project(location(p.id))
        if (view.span > KM_AU * 75 && Math.hypot(star.x - pos.x, star.y - pos.y) < 22) continue
        waypointPin(p, placeName(p.id, p.way), 'way', frost)
      }
    }
    // A soft dot and a name mark unresolved measurements even when the
    // physical body occupies less than one device pixel.
    const occupied = occluders.slice()
    occupied.push(slim ? [0, 0, w, 66] : [0, 0, Math.min(261, w * 0.28), 207])
    occupied.push([0, h - 52, slim ? 142 : 272, h], [w - (slim ? 43 : 70), 4, w, h])
    for (const pin of pins) {
      const { x, y, name, role, style, spot } = pin
      if (!inside(pin, w, h, 25)) continue
      const match = role === 'way' && spot.way >= 0 && gateDest(stars[spot.id], spot.way)
      if (blocked) disc(c, x, y, 17, '#020c1bc4')
      if (match !== null && match !== false && !insideGate) {
        const tier = gateType(stars[spot.id], stars[match])
        gateGlyph(c, x, y, plateColor[tier], 1.28, tier)
      } else if (role === 'entry') {
        c.save()
        c.translate(x, y)
        c.rotate(Math.atan2(pin.ref.y - y, pin.ref.x - x))
        c.beginPath()
        c.moveTo(8, 0)
        c.lineTo(-6, -5)
        c.lineTo(-3, 0)
        c.lineTo(-6, 5)
        c.closePath()
        c.fillStyle = style
        c.fill()
        c.restore()
      } else if (role !== 'star') {
        disc(c, x, y, 5.5, '#061420de')
        crosshair(c, x, y, 7, style)
      }
      reticle(c, x, y, role === 'star' ? 18 : 13, style, Math.PI / 4)
      occupied.push([x - 14, y - 15, x + 14, y + 15])
      const q = pin.ref || { x: box.cx, y: box.cy }
      if (inside(pin, w, h, -4)) {
        const tag = surveyLabel(
          c,
          w,
          h,
          occupied,
          pin,
          q,
          name,
          style === frost,
          pins.length === 1 ? '◎' : null,
        )
        if (tag) pin.tag = tag
      }
    }
    for (const mark of [...names, ...labels]) {
      const { x, y, name, color, r, size } = mark
      if (!inside(mark, w, h, -12)) continue
      const half = name.length * size * 0.52 + 3
      for (const side of [1, -1]) {
        const a = x + side * (r + half + 4),
          b = y + r * 0.52 + 4,
          l = a - half,
          right = a + half
        if (
          l < 5 ||
          right > w - 10 ||
          b < 8 ||
          b > h - 18 ||
          occupied.some((m) => l < m[2] && right > m[0] && b - 8 < m[3] && b + 8 > m[1])
        )
          continue
        label(c, name, a, b, color, size, 500, 'center')
        occupied.push([l, b - 8, right, b + 8])
        if (mark.role) {
          const target = hits.find(
            (p) => p.role === mark.role && p.id === mark.id && p.way === mark.way,
          )
          if (target) target.tag = { l, r: right, t: b - 8, d: b + 8 }
        }
        break
      }
    }
    const visible = hits.filter((s) => inside(s, w, h)).length
    return { hits, pins, model, discs, blocked, visible, scale: markStep(k) }
  }
  return draw
}
