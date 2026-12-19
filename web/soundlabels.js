import { localLimitKM } from './flightbounds.js'
// The model and its virtual reference are offset on some installations.
// Leader lines, service spheres and distances all use the latter.
import { add, toWorld, dot, sub, times, lerp } from './pilotspace.js'
import { liftOf, range3 } from './spatial.js'
const hull = '#87edff',
  station = '#ffcb80',
  skip = '#badbea',
  fixed = '#98ffcf'
const tau = Math.PI * 2
const kilo = (x) => x.toFixed(2) + ' km'
const height = (z) => (z >= 0 ? '+' : '') + kilo(z)
export function pencil(c, view, points, base, me, plan) {
  const { hub, player, destination, screen, spacing, inside, frame, service } = view
  const { cx, w, h, narrow } = screen
  const { image } = frame
  const basePoint = image(hub),
    own = image(player)
  const color = inside ? fixed : station
  const footprint = (v) => [v[0], hub[1], v[2]]
  const visible = (p) => p && p.x > -10 && p.y > -10 && p.x < w + 10 && p.y < h + 10
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const stroke = (a, b, tone, width = 1, dash = []) => {
    if (!a || !b) return
    c.setLineDash(dash)
    c.beginPath()
    c.moveTo(a.x, a.y)
    c.lineTo(b.x, b.y)
    c.strokeStyle = tone
    c.lineWidth = width
    c.stroke()
    c.setLineDash([])
  }
  const mark = (p, r, tone, kind) => {
    if (!visible(p)) return
    c.save()
    c.translate(p.x, p.y)
    c.beginPath()
    if (kind === 'diamond') {
      c.moveTo(0, -r)
      c.lineTo(r, 0)
      c.lineTo(0, r)
      c.lineTo(-r, 0)
      c.closePath()
    } else c.arc(0, 0, r, 0, tau)
    c.fillStyle = '#071522b3'
    c.fill()
    c.strokeStyle = tone
    c.lineWidth = 1.2
    c.stroke()
    if (kind) {
      c.beginPath()
      c.arc(0, 0, 1.9, 0, tau)
      c.fillStyle = tone
      c.fill()
      for (let i = 0; i < 4; i++) {
        c.beginPath()
        c.moveTo(r + 2, 0)
        c.lineTo(r + 6, 0)
        c.stroke()
        c.rotate(tau / 4)
      }
    }
    c.restore()
  }
  const taken = []
  const blocks = (x, y, a, b) =>
    taken.some(([u, v, j, k]) => u < x + a && u + j > x && v < y + b && v + k > y)
  const right = narrow ? w - 7 : screen.cx + screen.halfWidth + 7
  const left = narrow ? 7 : screen.cx - screen.halfWidth - 7
  const top = narrow ? 107 : 18,
    bottom = narrow ? screen.cy + screen.halfHeight + 17 : h - 121
  function caption(p, text, tone, side = 1, small = false) {
    if (!visible(p)) return false
    const size = small ? 10 : narrow ? 11 : 12
    c.font = '500 ' + size + 'px system-ui, PingFang SC, sans-serif'
    const tw = Math.ceil(c.measureText(text).width) + 14
    const th = small ? 17 : 22
    const t = small ? 10 : 23
    for (const [sx, dy] of [
      [side, -1],
      [-side, -1],
      [side, 1],
      [-side, 1],
      [side, -2.6],
      [-side, -2.6],
      [side, 2.6],
      [-side, 2.6],
    ]) {
      const x = Math.round(p.x + sx * t - (sx < 0 ? tw : 0))
      const y = Math.round(p.y + dy * t * 0.91 - th * 0.5)
      if (
        x < left ||
        x + tw > right ||
        y < top ||
        y + th > bottom ||
        blocks(x - 4, y - 3, tw + 8, th + 6)
      )
        continue
      taken.push([x, y, tw, th])
      if (!small) {
        stroke(p, { x: sx > 0 ? x : x + tw, y: y + th * 0.5 }, tone + 'bc', 0.9)
      }
      c.fillStyle = small ? '#03101bb0' : '#071320e3'
      c.fillRect(x, y, tw, th)
      c.fillStyle = tone
      if (!small) c.fillRect(sx > 0 ? x : x + tw - 2, y, 2, th)
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(text, x + 7, y + th * 0.5)
      return true
    }
    return false
  }
  function plumb(v, tone) {
    const height = Math.abs(v[1] - hub[1])
    if (height < 0.005) return
    const p = image(footprint(v)),
      q = image(v)
    if (!visible(p) && !visible(q)) return
    stroke(q, p, '#061825a9', 3.2)
    stroke(q, p, tone, 1.2, [4, 4])
    mark(p, 3.4, tone)
    const steps = Math.min(18, Math.floor(height / spacing))
    for (let j = 1; j <= steps; j++) {
      const d = image(lerp(footprint(v), v, (j * spacing) / height))
      if (!visible(d)) continue
      stroke({ x: d.x - 3, y: d.y }, { x: d.x + 3, y: d.y }, tone, 0.85)
    }
  }
  function ribbon(a, b, shade) {
    const dockA = image(a),
      dockB = image(b)
    const underA = image(footprint(a)),
      underB = image(footprint(b))
    if (!dockA || !dockB || !underA || !underB) return
    c.beginPath()
    c.moveTo(underA.x, underA.y)
    for (const p of [dockA, dockB, underB]) c.lineTo(p.x, p.y)
    c.closePath()
    const wash = c.createLinearGradient(dockB.x, dockB.y, underB.x, underB.y)
    wash.addColorStop(0, shade + '40')
    wash.addColorStop(1, shade + '06')
    c.fillStyle = wash
    c.fill()
    stroke(underA, underB, shade + 'ab', 1, [3, 4])
    for (let i = 0; i <= 8; i++) {
      const q = lerp(a, b, i / 8)
      stroke(image(q), image(footprint(q)), shade + (i % 8 ? '49' : 'bc'), 1, i % 8 ? [] : [3, 4])
    }
    stroke(dockA, dockB, '#06101a90', 5)
    stroke(dockA, dockB, shade, 1.45)
    const angle = Math.atan2(dockB.y - dockA.y, dockB.x - dockA.x)
    for (const i of [0.18, 0.49, 0.8]) {
      const q = image(lerp(a, b, i))
      if (!visible(q)) continue
      c.save()
      c.translate(q.x, q.y)
      c.rotate(angle)
      c.beginPath()
      c.moveTo(5.5, 0)
      c.lineTo(-5, 4.3)
      c.lineTo(-2.5, 0)
      c.lineTo(-5, -4.3)
      c.closePath()
      c.fillStyle = shade
      c.fill()
      c.restore()
    }
    for (const q of [dockA, dockB]) mark(q, 4.1, shade)
  }
  const lane = view.lane
  const craft = lane && points.find((p) => p.e.id === lane.ship)
  const inking = '#ffbf83',
    violet = '#c4b6ff'
  if (lane) {
    if (lane.port) {
      const incoming = craft?.e.action === 'dock'
      if (incoming) ribbon(lane.far, lane.near, inking)
      else ribbon(lane.near, lane.far, violet)
    } else {
      ribbon(lane.far, lane.near, inking)
      ribbon(...lane.reverse, violet)
      stroke(image(lane.far), image(lane.reverse[0]), '#a9cee777', 1, [2, 6])
    }
    if (craft) {
      const v = toWorld(craft.plot)
      plumb(v, fixed)
      mark(image(v), 9, fixed, 'diamond')
      caption(image(v), lane.line.code + '　' + height(liftOf(craft.e)), fixed, -1)
    }
  }
  for (const p of points) {
    if (p === craft || p.e.id === base.id || p.back || !visible(p) || !liftOf(p.plot)) continue
    const pos = toWorld(p.plot)
    stroke(image(pos), image(footprint(pos)), skip + '8c', 1, [2, 4])
  }
  plumb(player, hull)
  stroke(own, basePoint, '#0d1b2891', 3.6)
  stroke(own, basePoint, hull + 'de', 1, [8, 6])
  if (plan && destination) {
    const dest = image(destination)
    const paint = view.command ? '#77e3ff' : station
    plumb(destination, paint)
    stroke(own, dest, '#000813a9', 3.1)
    stroke(own, dest, paint, 1.38, view.command ? [] : [5, 4])
    const cut = view.cut
    if (cut) {
      if (cut.entry !== null) {
        const entry = image(lerp(player, destination, cut.entry))
        const exit = image(lerp(player, destination, cut.exit))
        stroke(entry, exit, '#52ffcc4a', 6)
        stroke(entry, exit, fixed, 2)
        if (cut.entry > 0.001) mark(entry, 4.6, fixed)
        if (cut.exit < 0.999 && cut.kind !== 'touch') mark(exit, 4.6, fixed)
      }
      if (cut.t > 0.04 && cut.t < 0.96 && cut.closest > 0.13) {
        const foot = image(cut.foot),
          tone = cut.kind === 'outside' ? hull : fixed
        stroke(foot, basePoint, '#05111ca6', 3.6)
        stroke(foot, basePoint, tone, 1, [2, 4])
        mark(foot, 3.4, tone)
      }
    }
    if (!narrow && visible(dest) && visible(own))
      for (const f of [0.42, 0.53, 0.64]) {
        const u = { x: own.x + (dest.x - own.x) * f, y: own.y + (dest.y - own.y) * f }
        c.save()
        c.translate(u.x, u.y)
        c.rotate(Math.atan2(dest.y - own.y, dest.x - own.x))
        c.beginPath()
        c.moveTo(-3, 3)
        c.lineTo(2, 0)
        c.lineTo(-3, -3)
        c.strokeStyle = paint
        c.lineWidth = 1.35
        c.stroke()
        c.restore()
      }
    caption(
      dest,
      (view.command ? '航向' : '预览') + '　' + kilo(range3(me, plan)),
      paint,
      dest?.x > cx ? 1 : -1,
    )
    mark(dest, 8, paint, 'diamond')
  }
  caption(own, liftOf(me) ? '本舰　' + height(liftOf(me)) : '本舰', hull, own?.x > cx ? 1 : -1)
  caption(
    basePoint,
    (base.kind === 'gate' ? '星门' : base.kind === 'station' ? '停靠信标' : '航标') +
      '　' +
      kilo(range3(me, base)),
    color,
    basePoint?.x > cx ? 1 : -1,
  )
  if (view.cut && view.cut.t > 0.04 && view.cut.t < 0.96 && view.cut.closest > 0.13)
    caption(
      image(view.cut.foot),
      '最近　' + kilo(view.cut.closest),
      view.cut.kind === 'outside' ? hull : fixed,
      1,
      narrow,
    )
  mark(own, 7.5, hull, 'circle')
  mark(basePoint, 5.5, color, 'diamond')

  if (lane) {
    const title = (v, label, color, side) => caption(image(v), label, color, side, narrow)
    if (lane.port) {
      title(lane.near, '班轮泊位', skip, -1)
      title(
        lane.far,
        (craft?.e.action === 'dock' ? '进港' : '出港') + '　' + height(lane.far[1]),
        craft?.e.action === 'dock' ? inking : violet,
        1,
      )
    } else {
      title(lane.far, '进门　' + (narrow ? '7.8' : '7.80') + ' km', inking, -1)
      title(lane.reverse[0], '接收　12 km', violet, 1)
      if (!narrow) title(lane.reverse[1], '末点高度　' + height(lane.reverse[1][1]), violet, 1)
    }
  }
  if (service > 0 && !narrow) {
    const edge = image(add(hub, times(frame.basis.up, service)))
    caption(
      edge,
      (base.kind === 'gate' ? '通行球' : '停靠球') + '　' + kilo(service),
      color,
      -1,
      true,
    )
  }
  const { right: axis } = frame.basis
  const heading = dot(sub(player, hub), axis) > 0 ? -1 : 1
  for (let i = 1; i <= 7; i++) {
    const r = spacing * i
    if (r > view.range * 0.76) break
    const q = add(hub, times(axis, r * heading))
    if (Math.abs(q[0]) > localLimitKM || Math.abs(q[2]) > localLimitKM) continue
    const p = image(q)
    if (visible(p) && caption(p, r + ' km', skip, heading, true)) mark(p, 1.9, skip)
  }
  if (!narrow) {
    const h = add(hub, [0, 0, -3 * spacing])
    if (h[2] > -localLimitKM) caption(image(h), '北', skip, -1, true)
  }
  c.restore()
}
