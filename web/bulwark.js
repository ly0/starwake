import { tangent, roundBody } from './batterysight.js'
import * as T from 'three'
import { metres } from './dropdata.js'
import { tracking } from './battery.js'
import { isFighterWing, wingRange } from './proportions.js'

// Positions and sizes are the same kilometres as the world pass. The HUD
// reserves room for the two consoles without moving an object in the grid.
export function bulwark(glass, buttons, canvas) {
  const eye = new T.Vector3(),
    center = new T.Vector3(),
    next = new T.Vector3()
  const point = new T.Vector3(),
    delta = new T.Vector3()
  const limit = T.MathUtils.clamp
  let camera = '',
    piercing = null
  let missile = 0
  let wide = false,
    chain = [],
    lastLive = 0,
    margin = 1
  const low = new T.Vector3(),
    high = new T.Vector3(),
    axis = new T.Vector3(),
    ahead = new T.Vector3()
  let current = null,
    assigned = '',
    host = '',
    target = '',
    radius = 1,
    distance = 1,
    pitch = 0.32,
    heading = -0.73,
    magnify = 1,
    following = false,
    drag = null
  let cx = 0,
    cy = 0,
    left = 0,
    right = 0,
    top = 0,
    bottom = 0,
    width = 0,
    height = 0
  let changed = true
  const observer = new ResizeObserver(() => (changed = true))
  observer.observe(glass)
  const sizes = () => {
    const b = glass.getBoundingClientRect()
    left = b.left
    right = b.right
    top = b.top
    bottom = b.bottom
    width = Math.max(1, b.width)
    height = Math.max(1, b.height)
    cx = left + 0.5 * width
    cy = top + 0.5 * height
    changed = false
  }
  const reset = (follow = false) => {
    missile = 0
    wide = false
    lastLive = 0
    camera = ''
    following = follow
    assigned = ''
    heading = -0.73
    pitch = 0.32
    magnify = 1
    drag = null
    changed = true
  }
  const track = () => following
  glass.addEventListener('pointerdown', (e) => {
    if (e.button === 0 || e.button === 2) {
      glass.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, p: pitch, h: heading }
    }
  })
  glass.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return
    heading = drag.h - 0.006 * (e.clientX - drag.x)
    pitch = limit(drag.p + 0.005 * (e.clientY - drag.y), -1.46, 1.46)
  })
  glass.addEventListener('lostpointercapture', () => (drag = null))
  glass.addEventListener('contextmenu', (e) => e.preventDefault())
  glass.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      magnify = limit(magnify * Math.exp(limit(e.deltaY, -200, 200) * 0.0017), 0.3, 7)
    },
    { passive: false },
  )
  glass.addEventListener('dblclick', () => reset(following))
  function use(v, t, pier, route) {
    chain = route || []
    piercing = pier
    if (
      camera &&
      !v?.hangar?.tubes.some((u) => u.live === camera) &&
      (camera !== pier?.id || ['safe', 'lost'].includes(pier.phase))
    )
      reset()
    current = v
    target = t?.id || ''
    host = v?.host || ''
    if (!v || (following && !target)) reset()
    if (!v) {
      buttons.hidden = true
      delete canvas.dataset.watchPost
      buttons.replaceChildren()
    }
  }
  function viewpoint(cam, actors, w, h, dt, reduced, s, t) {
    if (changed) sizes()
    const station = actors.get(host)
    if (!station) return
    const tracked = target && actors.get(target)
    const flight =
      missile && s.scene?.hazards?.find((h) => h.key === missile && h.sender === host && h.next)
    if (missile && !flight) reset()
    const convoy = camera && actors.get(camera)
    // Frame the actual contact set. Keep the last camera centre briefly after
    // the hulls vanish so all the feeds and impact flashes remain visible.
    if (wide) {
      low.setScalar(Infinity)
      high.setScalar(-Infinity)
      let n = 0
      for (const id of chain) {
        const o = actors.get(id)
        if (!o) continue
        const at = o.obj.position,
          outline = Math.max(0.12, (o.prior.rimM || 0) / 1000)
        low.min(point.copy(at).addScalar(-outline))
        high.max(point.copy(at).addScalar(outline))
        if (!n) axis.copy(at)
        ahead.copy(at)
        n++
      }
      if (n) {
        lastLive = t
        next.addVectors(low, high).multiplyScalar(0.5)
        margin = Math.max(2.5, 0.56 * low.distanceTo(high))
      } else if (!lastLive || t - lastLive > 2) reset()
    }
    const actor = convoy || (following && tracked ? tracked : station)
    // Ships use a hull length. A wing's visual scale is already a radius,
    // including the outer wingmen through acceleration, bank and attrition.
    const wing = !wide && !flight && isFighterWing(actor.prior)
    radius = wing
      ? actor.obj.scale.x
      : Math.max(0.005, (actor.prior.rimM || 0) / 1000 || actor.obj.scale.x * 0.5)
    const key = wide
      ? 'chain-' + host
      : flight
        ? 'round-' + flight.key
        : actor === station
          ? host
          : camera || target
    if (wide) {
      radius = margin
    } else if (flight) {
      radius = roundBody(flight)
      tangent(flight, t - s.received, next, point, delta)
    } else next.copy(actor.obj.position)
    if (key !== assigned) {
      center.copy(next)
      // The default broadside puts the selected contact clear of the
      // armour. Re-ordering the overview must not rotate a gunner's view.
      if (wide) {
        delta.subVectors(ahead, axis)
        heading = Math.atan2(delta.x, delta.z) + Math.PI * 0.5
        if (
          next
            .clone()
            .sub(station.obj.position)
            .dot(point.set(Math.sin(heading), 0, Math.cos(heading))) < 0
        )
          heading += Math.PI
        pitch = 0.315
      } else if (flight) {
        heading = Math.atan2(delta.x, delta.z) + 1.99
        pitch = limit(-Math.atan2(delta.y, Math.hypot(delta.x, delta.z)) * 0.6 + 0.12, -1.25, 1.25)
      } else if (convoy || tracked) {
        delta.subVectors((convoy || tracked).obj.position, station.obj.position)
        if (Math.hypot(delta.x, delta.z) > 0.001)
          heading = Math.atan2(delta.x, delta.z) - (convoy ? 1.07 : following ? 0.41 : 1.26)
        pitch = limit(
          Math.atan2(delta.y, Math.hypot(delta.x, delta.z)) *
            (wing ? 0.34 : following || convoy ? 1 : 0.38) +
            (wing ? 0.398 : convoy ? 0.19 : following ? 0.08 : 0.32),
          -1.32,
          1.32,
        )
      }
    }
    // Use the exterior projection's vertical scale; do not magnify ships to
    // make them appear to fill the same volume as a citadel.
    cam.fov = 48
    const preferred = wing
      ? wingRange(radius, h, Math.min(width, height), cam.fov)
      : (radius * (flight ? 1.72 : actor === station ? 1.08 : convoy ? 1.55 : 1.36) * h) /
        (Math.min(width, height) * Math.tan((cam.fov * Math.PI) / 360))
    const range = Math.max(radius * 1.065, preferred * magnify)
    const snap = reduced || assigned !== key
    distance = snap ? range : T.MathUtils.lerp(distance, range, 1 - Math.exp(-Math.min(0.12, dt) * 16))
    center.copy(next)
    assigned = key
    const y = Math.sin(pitch),
      flat = Math.cos(pitch)
    eye.set(Math.sin(heading) * flat, y, Math.cos(heading) * flat)
    cam.position.copy(center).addScaledVector(eye, distance)
    cam.up.set(0, 1, 0)
    cam.lookAt(center)
    cam.near = Math.max(flight ? 0.00004 : 0.00015, Math.min(0.18, distance * 0.001))
    cam.far = Math.max(1680, distance + 1400)
    cam.setViewOffset(w, h, w * 0.5 - cx, h * 0.5 - cy, w, h)
    if (canvas.dataset.watchPost !== key) canvas.dataset.watchPost = key
  }
  const labels = (cam, actors, w, h) => {
    if (!current) return
    const active = current.contacts || []
    const inbound = new Set(piercing?.arrival?.raiders?.map((e) => e.id) || [])
    const marks = wide
      ? active.filter((c) => chain.includes(c.id))
      : missile
        ? []
        : active.filter(
            (c) =>
              c.id === target ||
              c.left >= 0 ||
              inbound.has(c.id) ||
              c.id === piercing?.id ||
              c.id === camera,
          )
    marks.sort((a, b) => Number(b.id === target) - Number(a.id === target))
    const used = new Set()
    buttons.hidden = false
    for (const c of marks) {
      const actor = actors.get(c.id)
      if (!actor || width < 110 || height < 100) continue
      const main = c.id === target
      const z = actor.obj.position
      point.copy(z).project(cam)
      let x = ((1 + point.x) * w) / 2,
        y = ((1 - point.y) * h) / 2
      const inset = Math.min(78, 0.25 * width)
      const behind = point.z > 1 || point.z < -1
      const edge = behind || x < left + inset || x > right - inset || y < top + 19 || y > bottom - 47
      if (edge) {
        if (!main) continue
        const gx = (behind ? -1 : 1) * (x - cx),
          gy = (behind ? -1 : 1) * (y - cy)
        const k = Math.min(
          (0.5 * width - inset) / Math.max(0.001, Math.abs(gx)),
          (0.5 * height - 44) / Math.max(0.001, Math.abs(gy)),
        )
        x = cx + gx * k
        y = cy + gy * k
      }
      if (!Number.isFinite(x + y)) continue
      if (!main && [...used].some((n) => Math.abs(n.posX - x) < 120 && Math.abs(n.posY - y) < 50))
        continue
      let node = [...buttons.children].find((n) => n.dataset.mark === c.id)
      if (!node) {
        node = document.createElement('button')
        node.type = 'button'
        node.dataset.bp = 'select'
        node.dataset.mark = c.id
        node.innerHTML = '<i></i><b></b><span></span>'
        buttons.append(node)
      }
      used.add(node)
      node.posX = x
      node.posY = y
      const state =
        ((main && following) || c.id === camera ? 'close ' : '') +
        (inbound.has(c.id) ? 'ambush ' : c.id === piercing?.id ? 'escort ' : '') +
        (main ? 'chosen ' : '') +
        (edge ? 'edge ' : '') +
        (c.left === 0 ? 'fixed' : c.left > 0 ? 'seeking' : 'free')
      if (node.className !== state) node.className = state
      const text = wide
        ? chain.indexOf(c.id) === 0
          ? '首击'
          : '第 ' + chain.indexOf(c.id) + ' 跳'
        : (edge ? '↗ ' : '') + actor.prior.name
      if (node.children[1].textContent !== text) node.children[1].textContent = text
      const small = wide
        ? actor.prior.name
        : metres(c.range) + (c.left > 0 ? '  ' + tracking(c.left) : c.left === 0 ? '  已锁定' : '')
      if (node.lastChild.textContent !== small) node.lastChild.textContent = small
      node.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`
      if (c.left > 0) node.style.setProperty('--arc', 360 * (1 - c.left / c.total) + 'deg')
    }
    for (const child of [...buttons.children]) if (!used.has(child)) child.remove()
  }
  return {
    use,
    viewpoint,
    labels,
    reset,
    track,
    camera: () => camera,
    wide: () => wide,
    overview() {
      const open = !wide && chain.length > 0
      reset()
      wide = open
    },
    accompany(id) {
      const old = camera
      reset()
      if (id !== old) camera = id
    },
    salvo: () => missile,
    follow(id) {
      reset()
      missile = id
    },
  }
}
