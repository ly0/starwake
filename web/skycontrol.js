// Shared pointer-space camera for the galaxy and local ephemeris.
// Never mutate world coordinates while zooming, panning or changing focus.
export function camera(canvas, options) {
  const context = canvas.getContext('2d', { alpha: false })
  let width = 1,
    height = 1,
    pixel = 1,
    frame = 0,
    motion = null
  let x = 0,
    y = 0,
    k = 1,
    angle = 0,
    tilt = 0,
    drag = null
  const held = new Map()
  const bounds = () => options.limits?.(width, height) || [0.01, 128]
  const clamp = (value) => Math.max(bounds()[0], Math.min(bounds()[1], value))
  const state = () => ({
    width,
    height,
    x,
    y,
    k,
    angle,
    tilt,
    pixel,
    ctx: context,
    project: (u, v) => [width / 2 + (u - x) * k, height / 2 + (v - y) * k],
    unproject: (u, v) => [x + (u - width / 2) / k, y + (v - height / 2) / k],
  })
  function redraw() {
    if (frame || !canvas.isConnected) return
    frame = requestAnimationFrame(draw)
  }
  function draw(t) {
    frame = 0
    if (!canvas.isConnected || !canvas.clientWidth) return
    if (motion) {
      const f = Math.min(1, Math.max(0, (t - motion.start) / motion.duration))
      const q = motion.via ? (f < 0.5 ? motion.via[0] : motion.via[1]) : motion
      const u = motion.via ? (f < 0.5 ? f * 2 : f * 2 - 1) : f
      const a = u * u * (3 - 2 * u)
      k = Math.exp(Math.log(q.k) * (1 - a) + Math.log(q.tk) * a)
      // Translate in screen space when crossing orders of magnitude.
      // A fixed world-space easing would fling the selected body off screen.
      const mix = q.tk > q.k ? 1 - (q.k / k) * (1 - a) : (q.tk / k) * a
      x = q.x + (q.tx - q.x) * mix
      y = q.y + (q.ty - q.y) * mix
      if (f === 1) motion = null
      else redraw()
    }
    context.setTransform(pixel, 0, 0, pixel, 0, 0)
    context.save()
    options.draw(state())
    context.restore()
  }
  function fly(tx, ty, tk, duration = 360, waypoint = null) {
    tk = clamp(tk)
    if (!duration || matchMedia('(prefers-reduced-motion:reduce)').matches) {
      x = tx
      y = ty
      k = tk
      motion = null
    } else {
      motion = { x, y, k, tx, ty, tk, start: performance.now(), duration }
      // At kilometre resolution, traversing even two adjacent moons in
      // screen space would show nothing for almost all of an animation.
      if (waypoint) {
        const [a, b, zoom] = waypoint
        const m = clamp(zoom)
        motion.via = [
          { x, y, k, tx: a, ty: b, tk: m },
          { x: a, y: b, k: m, tx, ty, tk },
        ]
      } else if (
        options.bridge === true ||
        (typeof options.bridge === 'function' && options.bridge(k, tk))
      ) {
        const span = Math.max(Math.abs(tx - x) / width, Math.abs(ty - y) / height)
        if (span * Math.min(k, tk) > 1.7) {
          const a = (tx + x) * 0.5,
            b = (ty + y) * 0.5,
            m = clamp(0.68 / span)
          motion.via = [
            { x, y, k, tx: a, ty: b, tk: m },
            { x: a, y: b, k: m, tx, ty, tk },
          ]
          motion.duration = Math.max(
            duration,
            Math.min(1320, 690 + Math.log(Math.min(k, tk) / m) * 22),
          )
        }
      }
    }
    redraw()
  }
  const down = (clientX, clientY) => {
    const b = canvas.getBoundingClientRect()
    return [clientX - b.left, clientY - b.top]
  }
  function zoom(factor, u = width / 2, v = height / 2) {
    if (options.navigate?.(state(), factor, u, v, !!motion)) return
    motion = null
    let kk = clamp(k * factor)
    if (options.constrain) kk = clamp(options.constrain(state(), kk, u, v))
    x += (u - width / 2) * (1 / k - 1 / kk)
    y += (v - height / 2) * (1 / k - 1 / kk)
    k = kk
    options.change?.(state())
    redraw()
  }
  function setView(a, b) {
    angle = a
    tilt = b
    redraw()
  }
  // A subject can move in world space during a zoom. Move both endpoints
  // of that same camera motion without restarting its easing curve.
  function shift(dx, dy) {
    x += dx
    y += dy
    if (motion) {
      for (const q of motion.via || [motion]) {
        q.x += dx
        q.y += dy
        q.tx += dx
        q.ty += dy
      }
    }
    redraw()
  }
  const api = { redraw, fly, zoom, state, setView, shift, resize, moving: () => !!motion }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const [u, v] = down(e.clientX, e.clientY)
      const dz = e.deltaY * (e.deltaMode === 1 ? 18 : 1)
      zoom(Math.exp(Math.max(-0.68, Math.min(0.68, -dz * 0.0025))), u, v)
      options.leave?.()
    },
    { passive: false },
  )
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('pointerdown', (e) => {
    if (![0, 2].includes(e.button)) return
    canvas.setPointerCapture(e.pointerId)
    held.set(e.pointerId, down(e.clientX, e.clientY))
    const consumed = options.interrupt?.(state()) === true
    motion = null
    drag = {
      moved: held.size > 1,
      consumed,
      ox: e.clientX,
      oy: e.clientY,
      rotate: options.rotationDrag?.(e) ?? ((e.shiftKey || e.button === 2) && !!options.rotate),
    }
    options.leave?.()
  })
  const pair = () => {
    const [[a, b], [c, d]] = [...held.values()]
    return [(a + c) / 2, (b + d) / 2, Math.max(1, Math.hypot(a - c, b - d))]
  }
  canvas.addEventListener('pointermove', (e) => {
    const [a, b] = down(e.clientX, e.clientY)
    if (!held.has(e.pointerId) || !drag) {
      if (e.pointerType !== 'touch') options.hover?.(a, b, state())
      return
    }
    const [u, v] = held.get(e.pointerId)
    const two = held.size >= 2 && pair()
    held.set(e.pointerId, [a, b])
    if (!drag.moved) drag.moved = Math.hypot(e.clientX - drag.ox, e.clientY - drag.oy) > 4
    if (!drag.moved) return
    canvas.classList.add('moving')
    if (two) {
      const [p, q, d] = pair()
      zoom(d / two[2], two[0], two[1])
      if (!options.pan?.(p - two[0], q - two[1])) {
        x -= (p - two[0]) / k
        y -= (q - two[1]) / k
      }
    } else if (drag.rotate) {
      angle += (a - u) * 0.006
      const limit = options.tiltRange ?? 1.18
      tilt = Math.max(-limit, Math.min(limit, tilt + (b - v) * 0.006))
      options.rotate(state(), a - u, b - v)
    } else if (!options.pan?.(a - u, b - v)) {
      x -= (a - u) / k
      y -= (b - v) / k
    }
    options.change?.(state(), two ? 'zoom' : drag.rotate ? 'rotate' : 'pan')
    redraw()
  })
  function up(e) {
    if (!held.delete(e.pointerId)) return
    if (held.size === 0) {
      const click =
        drag && !drag.consumed && !drag.moved && e.button === 0 && e.type === 'pointerup'
      canvas.classList.remove('moving')
      drag = null
      if (click) options.pick?.(...down(e.clientX, e.clientY), state())
    }
  }
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(ev, up)
  canvas.addEventListener('pointerleave', () => options.leave?.())
  canvas.addEventListener('dblclick', (e) => {
    e.preventDefault()
    options.double?.(...down(e.clientX, e.clientY), state())
  })
  canvas.addEventListener('keydown', (e) => {
    if (['+', '=', '-', '_'].includes(e.key)) {
      e.preventDefault()
      zoom(['+', '='].includes(e.key) ? 1.5 : 1 / 1.5)
    } else options.key?.(e, state())
  })
  function resize() {
    if (!canvas.isConnected) {
      observer.disconnect()
      return
    }
    if (!canvas.clientWidth || !canvas.clientHeight) return
    const first = width === 1,
      oldWidth = width,
      oldHeight = height
    if (
      !first &&
      width === canvas.clientWidth &&
      height === canvas.clientHeight &&
      Math.min(devicePixelRatio || 1, 2.5) === pixel
    )
      return
    width = canvas.clientWidth
    height = canvas.clientHeight
    pixel = Math.min(devicePixelRatio || 1, 2.5)
    canvas.width = Math.round(width * pixel)
    canvas.height = Math.round(height * pixel)
    if (first) options.home?.(api)
    else {
      k = clamp(k * Math.min(width / oldWidth, height / oldHeight))
      motion = null
      options.resize?.(api)
    }
    redraw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  return api
}

export function light(c, x, y, r, color, alpha = 1) {
  if (r <= 0) return
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(0.23, color + '75')
  g.addColorStop(1, color + '00')
  c.save()
  c.globalAlpha *= alpha
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.restore()
}
export function disc(c, x, y, r, color, stroke = 0) {
  if (r <= 0) return
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  if (stroke) {
    c.lineWidth = stroke
    c.strokeStyle = color
    c.stroke()
  } else {
    c.fillStyle = color
    c.fill()
  }
}
export function line(c, ax, ay, bx, by, color, w = 1) {
  c.strokeStyle = color
  c.lineWidth = w
  c.beginPath()
  c.moveTo(ax, ay)
  c.lineTo(bx, by)
  c.stroke()
}
// A fixed photographic backdrop. Faint background stars do not participate
// in picking. Only projected celestial bodies and real links are interactive.
const photos = new Map()
export function plate(name, redraw) {
  if (!photos.has(name)) {
    const img = new Image()
    img.src = '/media/' + name + '.webp'
    photos.set(name, img)
  }
  const img = photos.get(name)
  if (!img.complete && redraw) img.addEventListener('load', redraw, { once: true })
  return img
}
export function sky(c, w, h, img, opacity = 0.19) {
  c.fillStyle = '#040a12'
  c.fillRect(0, 0, w, h)
  if (img?.naturalWidth) {
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight),
      dx = img.naturalWidth * k,
      dy = img.naturalHeight * k
    c.save()
    c.globalAlpha = opacity
    c.drawImage(img, (w - dx) * 0.5, (h - dy) * 0.5, dx, dy)
    c.restore()
  }
  const g = c.createRadialGradient(
    w * 0.47,
    h * 0.52,
    h * 0.1,
    w * 0.47,
    h * 0.52,
    Math.max(w, h) * 0.63,
  )
  g.addColorStop(0, '#142d4622')
  g.addColorStop(0.7, '#060e194d')
  g.addColorStop(1, '#02060edd')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
}
export function reticle(c, x, y, r, color, spin = 0) {
  c.save()
  c.translate(x, y)
  c.rotate(spin)
  c.strokeStyle = color
  c.lineWidth = 1.5
  for (let j = 0; j < 4; j++) {
    c.rotate(Math.PI / 2)
    c.beginPath()
    c.arc(0, 0, r, -0.51, 0.51)
    c.stroke()
    line(c, r + 1, 0, r + 4, 0, color, 1)
  }
  c.restore()
}
export function crosshair(c, x, y, r, color) {
  c.save()
  c.translate(x, y)
  c.rotate(Math.PI * 0.25)
  c.strokeStyle = color
  c.lineWidth = 1.4
  c.strokeRect(-r * 0.72, -r * 0.72, 1.44 * r, 1.44 * r)
  c.restore()
}
export const fonts = '-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif'
export const ink = '#c8dfef',
  gold = '#ffd17d',
  frost = '#72e6eb'
export function label(c, t, x, y, fill = ink, size = 12, weight = 500, align = 'left') {
  c.save()
  c.textAlign = align
  c.textBaseline = 'middle'
  c.font = weight + ' ' + size + 'px ' + fonts
  c.strokeStyle = '#030914ce'
  c.lineWidth = 3
  c.lineJoin = 'round'
  c.strokeText(t, x, y)
  c.fillStyle = fill
  c.fillText(t, x, y)
  c.restore()
}
export function tooltip(tip, x, y, html) {
  const w = tip.parentNode.clientWidth,
    h = tip.parentNode.clientHeight
  if (!html) {
    tip.hidden = true
    return
  }
  if (tip.innerHTML !== html) tip.innerHTML = html
  tip.hidden = false
  const p = x + 16 + tip.offsetWidth > w ? x - tip.offsetWidth - 10 : x + 16,
    q = y + 18 + tip.offsetHeight > h ? y - tip.offsetHeight - 10 : y + 18
  tip.style.left = Math.max(4, Math.min(p, w - tip.offsetWidth - 4)) + 'px'
  tip.style.top = Math.max(4, Math.min(q, h - tip.offsetHeight - 4)) + 'px'
}

// Endpoints are true astronomical coordinates, including when several
// objects occupy the same pixel. Place the caption, never the point.
export function surveyLabel(c, w, h, occupied, p, q, name, from, mark) {
  const { x, y } = p
  if (x < 0 || y < 0 || x > w || y > h) return
  c.save()
  const size = w < 490 ? 11 : 12
  c.font = '600 ' + size + 'px ' + fonts
  const width = Math.ceil(c.measureText(name).width) + 36
  const color = from ? '#94efc4' : gold
  const vx = x - q.x,
    vy = y - q.y
  let score = Infinity,
    hit = null
  for (let len = 28; len <= 160; len += 20) {
    if (len > score + 12) break
    for (const side of [1, -1])
      for (const vertical of [-1, 1]) {
        for (const f of [0.35, 0.73, 1, 1.3]) {
          const stem = x + side * len,
            base = y + vertical * f * len
          const l = side > 0 ? stem : stem - width,
            t = base - 12,
            r = l + width,
            d = base + 12
          if (l < 5 || r > w - 6 || t < 5 || d > h - 6) continue
          if (occupied.some((b) => l < b[2] && r > b[0] && t < b[3] && d > b[1])) continue
          const cost =
            len * Math.hypot(1, f) +
            (side * vx + vertical * vy * f < 0 ? 29 : 0) +
            Math.abs(0.75 - f) * 11
          if (cost >= score) continue
          hit = { l, t, r, d, stem, base }
          score = cost
        }
      }
  }
  if (hit) {
    const { l, t, r, d, stem, base } = hit
    const rail = stem > x ? stem - 7 : stem + 7
    for (const [tint, weight] of [
      ['#071525dd', 3],
      [color + 'dc', 1],
    ]) {
      line(c, x, y, rail, base, tint, weight)
      line(c, rail, base, stem, base, tint, weight)
    }
    disc(c, x, y, 4.2, '#081421')
    disc(c, x, y, 2.35, color)
    c.fillStyle = '#07121ef5'
    c.fillRect(l, t, width, d - t)
    c.strokeStyle = color + '88'
    c.lineWidth = 1
    c.strokeRect(l, t, width, d - t)
    c.fillStyle = color + '24'
    c.fillRect(l, t, 22, d - t)
    label(c, mark || (from ? 'A' : 'B'), l + 11, base, color, 12, 600, 'center')
    label(c, name, l + 28, base, color, size, 600)
    occupied.push([l - 3, t - 3, r + 3, d + 3])
  }
  c.restore()
  return hit
}
