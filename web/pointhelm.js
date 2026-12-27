import { absolutePoint, offsetPoint, azimuth, inclination, manualRuler } from './pointcourse.js'
import { spanText } from './rangeframe.js'
import { localLimitKM } from './flightbounds.js'
import { centerRange, sectionOf } from './spatial.js'

const cyan = '#8cf5ff',
  ice = '#ceeaff',
  red = '#ff9c84'
const tau = Math.PI * 2
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const centre = (p) => ({ x: p.x, y: p.y, z: p.z || 0 })
const pose = ([x, y, z]) => ({ x: x * 1e-6, y: y * 1e-6, z: z * 1e-6 })
const editable = 'input,textarea,select,[contenteditable]'

export function pointHelm(s, gl, move) {
  const space = document.querySelector('#viewport')
  const button = document.querySelector('#range-console [data-point-helm]')
  const ruler = manualRuler()
  const labels = []
  let mouse,
    swallowed,
    course = null
  const valid = () =>
    gl &&
    s.features?.offsetMove &&
    !!s.me &&
    !!s.scene?.sector &&
    s.self &&
    !s.tactical &&
    !s.self.docked &&
    !s.me.docked &&
    !['cross', 'slip', 'jump', 'dock', 'spool', 'align'].includes(s.self.action) &&
    !s.scope?.active() &&
    !s.soundings?.current() &&
    !s.assay?.active() &&
    !s.finder?.active() &&
    !s.wayGlass?.active() &&
    !s.vertical?.shown() &&
    !s.quay?.active() &&
    !s.vista?.active() &&
    !s.passing?.active() &&
    !s.lightDesk?.active() &&
    !s.panSearch?.active() &&
    !gl.reel?.active() &&
    !document.hidden &&
    !document.body.classList.contains('cinema') &&
    !document.querySelector('dialog[open],#disconnected:not([hidden])')
  const selected = () => s.flights?.selected()
  const address = (flight) =>
    valid() && !flight?.blocked
      ? [s.id, s.self.class || 0, s.scene.sector.id, s.scene.sector.orbit || 0, flight?.key || 'ship'].join('/')
      : ''
  const body = (flight) => flight?.entity && (gl.craftPosition(flight.entity.id) || flight.entity)
  let subject = null
  const update = () => {
    const stage = ruler.stage()
    if (stage) {
      space.dataset.steering = stage
      space.dataset.steeringFor = subject?.entity.id || s.id
    } else {
      subject = null
      delete space.dataset.steering
      delete space.dataset.steeringFor
    }
    button.setAttribute('aria-pressed', String(!!stage))
    button.textContent = stage ? '取消' : '定点'
  }
  function cancel() {
    const used = ruler.cancel()
    if (used) update()
    return used
  }
  function arm(latched = false) {
    const focus = selected()
    const id = address(focus)
    if (!id) {
      cancel()
      return false
    }
    subject = focus || null
    ruler.start(id, latched)
    update()
    return true
  }
  const release = () => ruler.hold() === 'q' && cancel()
  const remember = (ev) => {
    mouse = { x: ev.clientX, y: ev.clientY }
  }
  const input = (flight) => {
    const plane = body(flight)
    return [
      address(flight),
      plane || (s.self?.helm?.position ? pose(s.self.helm.position) : s.me),
      localLimitKM,
      ruler.stage() === 'bearing' && mouse && gl.groundPick(mouse.x, mouse.y, plane),
      mouse?.y,
      innerHeight,
    ]
  }
  // Consume the rest of each physical gesture. For example, two quick
  // clicks may synthesize a dblclick after the Q key has been released.
  const swallow = (ev) => {
    ev.preventDefault()
    ev.stopImmediatePropagation()
  }
  function guard(ev) {
    if (
      !swallowed ||
      performance.now() - swallowed.t > 1450 ||
      !space.contains(ev.target) ||
      Math.hypot(ev.clientX - swallowed.x, ev.clientY - swallowed.y) > 8
    )
      return
    swallow(ev)
  }
  for (const event of ['click', 'dblclick', 'contextmenu']) document.addEventListener(event, guard, true)
  window.addEventListener('pointermove', remember, { passive: true })
  window.addEventListener('blur', cancel)
  window.addEventListener('resize', cancel)
  document.addEventListener('visibilitychange', cancel)
  document.addEventListener('focusin', (ev) => {
    if (ev.target.closest?.(editable + ',dialog')) cancel()
  })
  button.addEventListener('click', () => {
    if (!cancel()) arm(true)
    button.blur()
  })

  function press(ev, id) {
    swallowed = null
    if (!ruler.stage()) return false
    const screen = space.contains(ev.target)
    if (!screen) {
      if (!button.contains(ev.target)) cancel()
      return false
    }
    if (
      ev.defaultPrevented ||
      !ev.isPrimary ||
      ev.ctrlKey ||
      ev.metaKey ||
      ev.altKey ||
      ev.shiftKey ||
      (ev.button !== 0 && ev.button !== 2) ||
      !valid()
    ) {
      cancel()
      return false
    }
    const pointing = ev.button === 0 && ruler.stage() === 'bearing'
    if (!subject && pointing && ruler.hold() === 'q' && id) {
      cancel()
      return false
    }
    remember(ev)
    swallowed = { ...mouse, t: performance.now() }
    swallow(ev)
    if (ev.button === 2 || (!id && gl.bridgeHit?.(ev.clientX, ev.clientY))) {
      cancel()
      return true
    }
    // A ship's solid hull and its marker are the same approach target.
    // The explicit point button always chooses a coordinate.
    if (!subject && pointing && ruler.hold() === 'q') {
      const ship = gl.pick(mouse.x, mouse.y)
      if (ship && ship !== s.id && s.entities.some((e) => e.id === ship && !e.docked && e.action !== 'cross')) {
        cancel()
        return ship
      }
    }
    // Never reinterpret a cancelled squad order as a ship order. The server
    // fixes the offset on the indicated sortie, independently of this camera.
    const flight = subject
    const delta = ruler.choose(...input(selected()))
    update()
    if (delta && flight) s.flights.vector(flight, delta)
    else if (delta) move(delta.x, delta.y, delta.z)
    return true
  }
  function draw(ctx, me, w, h, right) {
    labels.length = 0
    const active = ruler.stage()
    const flight = selected()
    const fix = flight ? flight.unit?.destination : s.self?.action === 'move' && s.self.helm?.point
    if (active && (!valid() || (!subject && ruler.hold() === 'panel' && !s.rangeDial?.active()))) cancel()
    if (!ruler.stage() && !fix) {
      if (course) {
        course = null
        delete space.dataset.pointCourse
      }
      return
    }
    if (!valid()) return
    if (ruler.stage()) {
      const sketch = ruler.current(...input(flight))
      if (!sketch) return update()
      if (flight) {
        me = body(flight)
        sketch.subject = flight.label
        if (sketch.issue === '落点离本舰太近') sketch.issue = '落点离中队太近'
      }
      paintCourse(ctx, gl.projectLocal, me, sketch, w, h, right, labels, mouse)
    } else if (fix) {
      if (!course || course !== fix) {
        course = fix
        if (!space.dataset.pointCourse) space.dataset.pointCourse = 'active'
      }
      if (flight) me = body(flight)
      const goal = flight ? { x: fix[0], y: fix[1], z: fix[2] } : pose(fix.at)
      const v = sectionOf(goal, me)
      paintCourse(
        ctx,
        gl.projectLocal,
        me,
        {
          stage: 'flight',
          pick: { bearing: Math.atan2(v.x, v.y), range: centerRange(me, goal) },
          angle: v.elevation,
          offset: v,
          gap: flight ? centerRange(goal, me) : fix.gap * 0.000001,
          subject: flight?.label,
        },
        w,
        h,
        right,
        labels,
      )
    }
  }
  return { arm, release, cancel, press, draw, labels, active: () => !!ruler.stage() }
}

function paintCourse(ctx, project, ship, sketch, w, h, right, labels, mouse) {
  const { offset, stage, issue, pick, angle } = sketch
  const me = centre(ship)
  const flying = stage === 'flight',
    tilt = stage === 'tilt'
  const color = issue ? red : sketch.subject ? '#a3ffd5' : flying ? ice : cyan
  const left = w < 900 ? 9 : 61
  const top = w < 900 ? 67 : 45
  const rim = h - (w < 900 ? 87 : 103)
  const toScreen = (p) => {
    const q = project(p)
    return q.depth > 0.002 ? { x: q.x / q.depth, y: q.y / q.depth } : null
  }
  const origin = toScreen(me)
  if (!origin) return
  const point = (v) => toScreen(absolutePoint(me, v))
  const end = offset && point(offset)
  ctx.save()
  ctx.font = '500 ' + (w < 900 ? 10 : 12) + 'px "SF Mono",Consolas,monospace'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.lineCap = 'round'
  function path(nodes, ink, width = 1, dash = []) {
    ctx.beginPath()
    let prior
    for (const n of nodes) {
      if (n) {
        if (prior) ctx.lineTo(n.x, n.y)
        else ctx.moveTo(n.x, n.y)
      }
      prior = n
    }
    ctx.setLineDash(dash)
    ctx.lineWidth = width
    ctx.strokeStyle = ink
    ctx.stroke()
    ctx.setLineDash([])
  }
  function box(x, y, text, sub) {
    const width = Math.max(ctx.measureText(text).width, sub ? ctx.measureText(sub).width : 0) + 22
    const u = Math.floor(clamp(x, left, right - width)),
      v = Math.floor(clamp(y, top, rim - (sub ? 43 : 22)))
    labels.push({ left: u - 4, top: v - 4, right: u + width + 4, bottom: v + (sub ? 47 : 26) })
    ctx.fillStyle = 'rgba(3,14,24,.95)'
    ctx.fillRect(u, v, width, sub ? 43 : 22)
    ctx.fillStyle = color
    ctx.fillRect(u, v, 2, sub ? 43 : 22)
    ctx.fillText(text, u + 10, v + 12)
    if (sub) {
      ctx.fillStyle = '#dbedf4'
      ctx.fillText(sub, u + 10, v + 31)
    }
  }
  function cross(at, r) {
    if (!at) return
    labels.push({ left: at.x - r - 3, top: at.y - r - 3, right: at.x + r + 3, bottom: at.y + r + 3 })
    ctx.beginPath()
    for (let i = 0; i < 4; i++) {
      ctx.moveTo(at.x + r * Math.cos((i * tau) / 4 + 0.15), at.y + r * Math.sin((i * tau) / 4 + 0.15))
      ctx.arc(at.x, at.y, r, (i * tau) / 4 + 0.15, ((i + 1) * tau) / 4 - 0.15)
    }
    ctx.strokeStyle = color
    ctx.lineWidth = 1.7
    ctx.stroke()
    ctx.fillStyle = color
    ctx.fillRect(at.x - 2, at.y - 2, 4, 4)
  }
  const drawable = pick && offset && pick.range < 4 * localLimitKM
  if (drawable) {
    const xy = point({ ...offset, z: 0 })
    if (!flying) {
      // A world-space circle becomes the meridian after the first click.
      const arc = Array.from({ length: 97 }, (_, i) => {
        const a = i / 96
        return point(
          tilt
            ? offsetPoint(pick, Math.PI * (a - 0.5))
            : offsetPoint({ range: pick.range, bearing: pick.bearing + tau * a }),
        )
      })
      path(arc, '#031725ba', 3.3)
      path(arc, issue ? '#ff947d9c' : '#73e8f5a3', 1.3, [6, 4])
      for (let i = 0; i <= 96; i += 4) {
        const a = arc[i]
        if (!a || (!tilt && i === 96)) continue
        const phase = i / 96
        const range = pick.range * (i % 16 === 0 ? 0.944 : 0.977)
        const b = point(
          tilt
            ? offsetPoint({ ...pick, range }, Math.PI * (phase - 0.5))
            : offsetPoint({ range, bearing: pick.bearing + tau * phase }),
        )
        path([a, b], i % 16 === 0 ? ice : '#9ed7e8b9', 1.1)
      }
    }
    if (Math.abs(offset.z) > 0.001) {
      path([origin, xy, end], '#a3deff99', 1, [3, 4])
      cross(xy, 4)
    }
    path([origin, end], '#021524af', 3.5)
    path([origin, end], color, 1.55, flying ? [8, 6] : [])
    if (end) cross(end, flying ? 8 : 11)
  }
  if (flying) {
    if (end && end.x > left && end.x < right && end.y > top && end.y < rim) {
      if (Math.hypot(end.x - origin.x, end.y - origin.y) > 28)
        box(
          end.x + (end.x + 140 > right ? -130 : 16),
          end.y - 34,
          (sketch.subject || '航点') + ' · ' + spanText(sketch.gap),
        )
    }
  } else {
    const line =
      (sketch.subject ? sketch.subject + '　' : '') +
      (issue || [azimuth(pick.bearing), spanText(pick.range), inclination(angle)].join('   '))
    const hint = tilt
      ? sketch.subject
        ? '2/2　上下调仰角 · 派出中队'
        : '2/2　上下调仰角 · 点击启航'
      : '1/2　点击空白处定方位与距离'
    const cursor = mouse || { x: origin.x, y: origin.y }
    const x = cursor.x + (cursor.x > right - 250 ? -240 : 18),
      y = cursor.y + (cursor.y > top + 80 ? -63 : 20)
    if (w < 600 && h > 660) box(w * 0.5 - 84, Math.round(h * 0.205), line, hint)
    else box(x, y, line, hint)
    if (mouse && tilt && end && Math.hypot(mouse.x - end.x, mouse.y - end.y) > 20)
      path([mouse, end], '#ffd89f9c', 1, [1, 4])
  }
  ctx.restore()
}
