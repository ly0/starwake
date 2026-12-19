// A fold leaves the contact grid entirely. Keep the range finder pointed
// at the live ship, on the same clock as the exterior and the flight strip.
import {
  wayAt,
  stars,
  bodyCode,
  pigments,
  starKinds,
  gateDest,
  gateType,
  gateSite,
} from './galaxy.js'
import { manifest } from './astrometry.js'
import { placeName } from './lightyear.js'
import { flightPulse } from './passage.js'
import { courseSpeed, flightDistance as metric } from './course.js'
import { ephemeris, distance, delta } from './orbitalframe.js'
import { transferAt } from './sightline.js'
import { stellarRadius } from './parallax.js'
import { worldPlate, preparePlates } from './worldplate.js'
import { drawPaths } from './trackplate.js'
import { globe, sun, gateGlyph, segment } from './orrery.js'
import { plate, sky, light, line, disc, label, fonts } from './skycontrol.js'
import { tacticalField, barLength } from './flightfield.js'

const amber = '#ffca80',
  ice = '#7ce7eb',
  white = '#eaf9ff',
  soft = '#a0bccc'
const clamp = (x, l, r) => Math.max(l, Math.min(r, x))
function endpoint(s, i) {
  const w = wayAt(s, i),
    dest = stars[gateDest(s, i)]
  const type = dest ? 'gate' : w[5] ? 'port' : 'site'
  const name = dest ? dest.name.replace(/星系$/, '') + '门' : placeName(s.id, i).split(' · ').at(-1)
  const base = dest ? gateSite(s, i) : w[2] ? bodyCode(w) : '深空'
  return { name, type, base, tier: dest ? gateType(s, dest) : 0 }
}
function position(v, x, y, w, h) {
  const shift = (p) => ({ ...p, x: p.x + x, y: p.y + y })
  return {
    ...v,
    w,
    h,
    star: shift(v.star),
    start: shift(v.start),
    end: shift(v.end),
    ship: shift(v.ship),
    point: (p) => shift(v.point(p)),
  }
}
// Leave a lane between the helm, the route card and the right-side
// overview. Portrait devices stack their instruments above and below.
function playArea(w, h, small) {
  if (small) return { x: 16, y: 23, width: w - 32, height: h - 77 }
  const compact = w < 900
  const l = compact ? 9 : Math.min(w * 0.241, 352)
  const r = compact ? 9 : Math.min(450, w * 0.296)
  const t = compact
    ? w >= h
      ? Math.min(148, h * 0.39)
      : Math.min(h * 0.43, 251)
    : Math.min(h * 0.18, 168)
  const b = compact ? Math.min(h * 0.26, 218) : Math.min(h * 0.259, 225)
  return { x: l, y: t, width: w - l - r, height: h - t - b }
}
function graticule(c, v, small) {
  const { w, h, px, star } = v
  const gap = barLength(px, small ? 167 : 140).width
  const x0 = ((star.x % gap) + gap) % gap,
    y0 = ((star.y % gap) + gap) % gap
  c.save()
  c.fillStyle = small ? '#9ac6e332' : '#99c9e03c'
  c.beginPath()
  const k = small ? 2 : 1.5
  for (let x = x0; x <= w; x += gap) {
    for (let y = y0; y <= h; y += gap) {
      c.rect(x - k, y - 0.5, 2 * k, 1)
      c.rect(x - 0.5, y - k, 1, 2 * k)
    }
  }
  c.fill()
  c.restore()
}
function occupants(c, v, survey, small) {
  const { w, h, px, star, point, near } = v
  const { field, orbits } = survey,
    { leg, ids } = field,
    { from, to, star: a } = leg
  const family = near >= 0 ? near : field.common ? ids[0] : -1
  drawPaths(c, {
    frame: v.frame,
    orbits,
    ox: star.x,
    oy: star.y,
    px,
    w,
    h,
    amount: 1,
    focus: to,
    anchor: family >= 0 ? family + 5 : -1,
    host: family < 0 ? -1 : a.ways[family + 5][2],
    here: from,
  })
  const inside = ({ x, y }, r) => x >= -r && y >= -r && x <= w + r && y <= h + r
  const rSun = stellarRadius[a.star] * px
  if (inside(star, rSun * 2 + 30) && rSun < 4 * w)
    sun(c, star.x, star.y, Math.max(small ? 7 : 9, rSun), a.star)
  const list = []
  for (const [i, b] of a.bodies.entries()) {
    const p = point(b),
      r = b[3] * px
    if (r > 4 * w || !inside(p, 2.22 * r + 8)) continue
    const moon = i >= a.planets
    if (moon && r < 1.5 && orbits.paths[i].radius * px < 26) continue
    list.push({ i, p, r, moon })
  }
  list.sort((u, v) => u.p.z - v.p.z)
  for (const { i, p, r, moon } of list) {
    const m = a.ways[i + 5][4],
      tint = pigments[m]
    if (r >= 2.3) {
      const visible = worldPlate(c, a, i + 5, v.frame, p.x, p.y, r, w, h)
      if (visible && r >= 10) disc(c, p.x, p.y, r, tint + '53', 1)
      if (!visible)
        globe(c, p.x, p.y, r, m, plate('planetchart'), Math.atan2(star.y - p.y, star.x - p.x), {
          star: a,
          i: i + 5,
          frame: v.frame,
        })
    } else {
      if (!moon) light(c, p.x, p.y, small ? 11 : 9, tint, 0.65)
      disc(c, p.x, p.y, moon ? 1.4 : small ? 3.8 : 2.4, tint)
    }
  }
  return list
}
function wake(c, v, small) {
  const { w, h, px, start, end, ship, theta } = v
  const span = Math.hypot(w, h) * 1.05
  const dx = Math.cos(theta),
    dy = Math.sin(theta)
  const flown = Math.min(span, Math.hypot(start.x - ship.x, start.y - ship.y))
  const behind = { x: ship.x - dx * flown, y: ship.y - dy * flown }
  const n = small ? 1.58 : 1
  c.save()
  c.lineCap = 'round'
  segment(c, ship, end, w, h, '#ffce8ad6')
  line(c, behind.x, behind.y, ship.x, ship.y, '#4de6f343', n * 4)
  line(c, behind.x, behind.y, ship.x, ship.y, '#82fbff', n * 1.32)
  // Two small ticks at each tenth only when the whole leg would
  // be legible. Never manufacture detail on a sub-pixel approach.
  const total = Math.hypot(end.x - start.x, end.y - start.y)
  if (total > n * 195 && total < span * 2.3) {
    for (let i = 1; i < 10; i++) {
      const x = start.x + ((end.x - start.x) * i) / 10,
        y = start.y + ((end.y - start.y) * i) / 10
      const d = (i === 5 ? 5 : 2) * n
      line(
        c,
        x - dy * d,
        y + dx * d,
        x + dy * d,
        y - dx * d,
        x < ship.x ? '#c2ffffaa' : '#fbd091ab',
        1.1 * n,
      )
    }
  }
  c.restore()
}
function ownShip(c, v, small) {
  const {
    ship: { x, y },
    theta,
  } = v
  c.save()
  c.translate(x, y)
  c.rotate(theta)
  const k = small ? 1.55 : 1
  c.scale(k, k)
  light(c, 0, 0, 32, '#43d8f6', 0.69)
  c.scale(1, 0.19)
  light(c, -6, 0, 33, '#70ebff', 0.89)
  c.scale(1, 1 / 0.19)
  c.beginPath()
  c.moveTo(11, 0)
  c.lineTo(-8, -6.6)
  c.lineTo(-4, 0)
  c.lineTo(-8, 6.6)
  c.closePath()
  c.lineJoin = 'round'
  c.lineWidth = 3
  c.strokeStyle = '#041623'
  c.stroke()
  c.fillStyle = '#ffffff'
  c.fill()
  c.restore()
}

function insignia(c, p, tint, site, small) {
  const { x, y } = p
  const m = small ? 1.72 : 1.17
  if (site.type === 'gate') gateGlyph(c, x, y, tint, m, site.tier)
  else {
    c.save()
    c.translate(x, y)
    c.scale(m, m)
    light(c, 0, 0, 17, tint, 0.39)
    if (site.type === 'port') {
      c.rotate(Math.PI / 4)
      c.fillStyle = '#051125'
      c.fillRect(-5.5, -5.5, 11, 11)
      c.lineWidth = 1.5
      c.strokeStyle = tint
      c.strokeRect(-5.5, -5.5, 11, 11)
      c.fillStyle = tint
      c.fillRect(-2.3, -2.3, 4.6, 4.6)
    } else disc(c, 0, 0, 5, tint, 1.5)
    c.restore()
  }
  disc(c, x, y, 10.6 * m, tint + '88', 1.1)
}
function nameplates(c, v, survey, bodies, small, area) {
  const { star: a } = survey.field.leg
  const { start, end, ship } = v
  const taken = []
  const safe = (x, y, n, d) => {
    if (
      x < area.x ||
      x + n > area.x + area.width ||
      y < area.y - 7 ||
      y + d > area.y + area.height + 7
    )
      return false
    if (taken.some((b) => x < b.x + b.w && x + n > b.x && y < b.y + b.h && y + d > b.y))
      return false
    taken.push({ x: x - 4, y: y - 3, w: n + 8, h: d + 6 })
    return true
  }
  for (const p of [start, end, ship]) taken.push({ x: p.x - 14, y: p.y - 14, w: 28, h: 28 })
  for (const [j, p] of [start, end].entries()) {
    if (p.x < 0 || p.x > v.w || p.y < 0 || p.y > v.h) continue
    const tone = j ? amber : ice,
      site = survey.ends[j]
    insignia(c, p, tone, site, small)
    if (small) continue
    const tight = area.width < 530
    const size = tight ? 13 : 15
    c.font = '600 ' + size + 'px ' + fonts
    const n = Math.max(c.measureText(site.name).width + 10, tight ? 56 : 90)
    const x = clamp(p.x - n / 2, area.x, area.x + area.width - n)
    for (const side of [j ? -1 : 1, j ? 1 : -1]) {
      const y = p.y + (side > 0 ? 29 : tight ? -50 : -67)
      if (!safe(x, y, n, tight ? 21 : 39)) continue
      line(c, p.x, p.y + 14 * side, p.x, p.y + 24 * side, tone + 'cc', 1)
      label(c, site.name, x + n / 2, y + 10, tone, size, 600, 'center')
      if (!tight) label(c, site.base, x + n / 2, y + 29, soft, 12, 500, 'center')
      break
    }
  }
  if (small) return
  // Resolve major bodies before moons. The reference body and any
  // world above the resolution limit take precedence over distant dots.
  const worlds = [...bodies].sort((a, b) => b.r - a.r)
  for (const { i, p, r, moon } of worlds) {
    if (moon && r < 3) continue
    const name = bodyCode(a.ways[i + 5])
    const wide = name.length * 8 + 15
    for (const d of [1, -1]) {
      const x = d === 1 ? p.x + r + 10 : p.x - r - 10 - wide
      if (safe(x, p.y - 8, wide, 16)) {
        label(c, name, x + wide / 2, p.y, pigments[a.ways[i + 5][4]], 12, 650, 'center')
        break
      }
    }
  }
  if (safe(v.star.x - 41, v.star.y + 18, 82, 17))
    label(c, starKinds[a.star], v.star.x, v.star.y + 27, soft, 12, 500, 'center')
}
function numbers(c, v, survey, trip, small, area) {
  const { star: a, at } = survey.field.leg
  const corner = area.x + area.width
  const bottom = area.y + area.height
  const atEnd = v.focus === 1
  const ref = v.near >= 0 ? v.near : survey.field.common ? survey.field.ids[0] : -1
  const center = ref >= 0 ? a.bodies[ref] : null
  const origin = trip.heliocentric ?? at(trip.fraction)
  const orbital = !!center
  const range = orbital ? distance(delta(origin, center)) - center[3] : distance(origin)
  const base = orbital ? bodyCode(a.ways[ref + 5]) : a.star === 5 ? '黑洞' : '主星'
  const hint = orbital ? (range < 0 ? '穿越' : '高度') : '星距'
  const rangeText = base + ' ' + hint + ' ' + metric(Math.abs(range))
  const bar = barLength(v.px, small ? 142 : Math.min(area.width * 0.29, 166))
  const x = area.x + (small ? 8 : 6),
    y = small ? 275 : bottom + 14
  const font = small ? 24 : 13
  const n = small ? 2 : 1.3
  line(c, x, y, x + bar.width, y, soft, n)
  for (const f of [0, 0.5, 1])
    line(c, x + f * bar.width, y - 6 * n, x + f * bar.width, y + 2 * n, soft, n)
  label(c, bar.label, x, y - 14 * n, white, font, 600)
  if (small) {
    label(c, rangeText, corner - 4, y - 6, white, 24, 550, 'right')
    const cap = v.near >= 0 ? (atEnd ? '进场' : '离场') : survey.field.common ? '近域' : '全程'
    label(c, cap, x, 28, ice, 25, 600)
    return
  }
  const tight = area.width < 594
  const left = area.x + 5
  const status = v.near >= 0 ? (atEnd ? '进场' : '离场') : survey.field.common ? '近域' : '全程'
  label(c, status + '  /  ' + rangeText, corner - 5, y - 6, white, tight ? 12 : 14, 550, 'right')
  if (area.height > 185) {
    label(
      c,
      a.name + '   ·   ' + metric(survey.field.leg.km),
      left,
      area.y - 25,
      white,
      tight ? 13 : 17,
      600,
    )
    if (!tight && v.w >= 900 && area.height >= 215)
      label(
        c,
        '余程  ' + metric(trip.remaining) + '     ' + courseSpeed(trip.speed),
        corner - 5,
        area.y - 25,
        soft,
        13,
        500,
        'right',
      )
  }
}
function render(c, area, survey, trip, fixed, small, w, h) {
  const { field } = survey
  const v = position(
    field.view(
      trip.fraction,
      trip.elapsed / survey.duration,
      area.width,
      area.height,
      fixed,
      trip.heliocentric,
    ),
    area.x,
    area.y,
    w,
    h,
  )
  c.save()
  sky(c, w, h, plate('nocturne'), small ? 0.28 : 0.48)
  graticule(c, v, small)
  const bodies = occupants(c, v, survey, small)
  wake(c, v, small)
  nameplates(c, v, survey, bodies, small, area)
  ownShip(c, v, small)
  if (small) {
    const fade = c.createLinearGradient(0, 184, 0, 291)
    fade.addColorStop(0, '#02091200')
    fade.addColorStop(0.57, '#020912d7')
    fade.addColorStop(1, '#020912ed')
    c.fillStyle = fade
    c.fillRect(0, 184, w, 118)
  }
  numbers(c, v, survey, trip, small, area)
  c.restore()
  return v
}

export function flightPlate(radar, phaseOf) {
  const canvas = radar.canvas
  const target = canvas.closest('button')
  const normal = target.title
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const lens = document.querySelector('#flightLens')
  let fixed = false,
    survey,
    previous = -Infinity,
    large = false
  function lock() {
    lens.setAttribute('aria-pressed', String(fixed))
    lens.textContent = fixed ? '全程固定' : '自动跟飞'
    lens.title = fixed ? '切换到自动跟飞' : '固定为全程比例'
  }
  lock()
  lens.addEventListener('click', () => {
    fixed = !fixed
    lock()
    previous = -Infinity
  })
  const clear = () => {
    if (!survey) return false
    survey = null
    phaseOf(null, 0, 0)
    previous = -Infinity
    lens.hidden = true
    target.title = normal
    for (const name of ['view', 'px', 'from', 'to', 'fraction', 'km']) delete canvas.dataset[name]
    delete document.querySelector('#effects').dataset.view
    return true
  }
  const show = (s, t, camera, ctx, w, h) => {
    const m = manifest(s)
    if (!m || m.aligning) {
      clear()
      return null
    }
    const { a, from, to } = m
    if (
      !survey ||
      survey.field.leg.star !== a ||
      survey.field.leg.from !== from ||
      survey.field.leg.to !== to
    ) {
      const field = tacticalField(a, from, to)
      if (!field) {
        clear()
        return null
      }
      survey = {
        field,
        orbits: ephemeris(a),
        ends: [endpoint(a, from), endpoint(a, to)],
        duration: m.time - 2.6,
      }
      for (const name of ['range', 'contact', 'localKm']) delete canvas.dataset[name]
      canvas.dataset.from = from
      canvas.dataset.to = to
      canvas.dataset.km = field.leg.km
      previous = -Infinity
    }
    const trip =
      camera?.course?.fraction != null
        ? camera.course
        : transferAt(
            a.id,
            from,
            to,
            m.pace ?? s.self.class,
            phaseOf(m.phase, survey.duration, t),
            m.path,
            m.inbound,
          )
    flightPulse(s, m, trip)
    const stopped = motion.matches || s.saver
    const full = !!ctx,
      freeze = stopped || fixed
    lens.hidden = !full || !!stopped
    if (full) {
      const area = playArea(w, h, false)
      const v = render(ctx, area, survey, trip, freeze, false, w, h)
      ctx.canvas.dataset.view = v.near >= 0 ? 'following' : 'course'
      if (!lens.hidden) {
        const left = area.width < 594 || area.height < 215 || w < 900
        const x = Math.round(area.x + (left ? area.width - 58 : area.width / 2))
        const y = Math.round(area.y - 24)
        lens.style.left = x + 'px'
        lens.style.top = Math.max(56, y) + 'px'
      }
    } else if (large) delete document.querySelector('#effects').dataset.view
    if (large !== full || !full || t - previous >= 1 / (s.saver ? 12 : 36)) {
      large = full
      target.title = full ? '回到舰外视角 [T]' : '展开折航战术图 [T]'
      const v = render(
        radar,
        playArea(480, 300, true),
        survey,
        trip,
        freeze || full,
        true,
        480,
        300,
      )
      canvas.dataset.view = v.near >= 0 ? 'following' : 'course'
      canvas.dataset.px = v.px
      canvas.dataset.fraction = trip.fraction
      previous = t
    }
    return trip
  }
  let prefetch = ''
  function prepare(s) {
    const { sector } = s.scene
    const from = sector.orbit || 0
    const to = Number(s.self.target?.split('-')[1])
    if (!Number.isInteger(to)) return
    const key = sector.id + '/' + from + '/' + to
    if (key === prefetch) return
    prefetch = key
    preparePlates(stars[sector.id], from, to)
  }
  return { show, clear, prepare }
}
