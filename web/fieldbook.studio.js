import * as T from 'three'
import { castingArchive } from './profilemesh.js'
import { template, unpackCasting, linkage, positionParts, castingBounds } from './partsweep.js'
import { customsModule, inhabited, fieldRim } from './fieldtypes.js'
import { castingMetal } from './castfinish.js'
import { plateStock } from './casttextures.js'
import { districtBeacon } from './fieldbook.beacon.js'

// Standalone catalogue, flight scene and the market consume the same SWD1
// mesh. Only the transport differs between the game and static hosting.
const packed = document.documentElement.dataset.mesh === 'gzip'
async function load(model, signal) {
  const path = 'art/mill/' + model.id + (packed ? '.swd' : '.bin')
  const response = await fetch(path, { signal })
  if (!response.ok) throw Error('模型读取失败')
  const packet = packed
    ? new Response(response.body.pipeThrough(new DecompressionStream('gzip')))
    : response
  const bytes = await packet.arrayBuffer()
  const { parts, eye } = unpackCasting(packed ? castingArchive(bytes, true) : bytes, 10000 + model.id)
  if (parts.length !== model.parts.length || parts.some((x, i) => x.role !== model.parts[i]))
    throw Error('部件目录与模型不符')
  return { parts, eye, model }
}
const limit = (n, min, max) => Math.max(min, Math.min(n, max))
const axes = { side: [0, 0, 1], front: [1, 0, 0], top: [0, 1, 0.00001] }
function baseView(eye) {
  return new T.Vector3(eye[0], eye[2], -eye[1]).normalize()
}

function kit({ parts, eye, model }) {
  const pivot = new T.Group()
  const body = new T.Group()
  pivot.add(body)
  pivot.rotation.x = -Math.PI / 2
  const geo = parts.map(template)
  const { center, radius } = castingBounds(geo)
  const physical = fieldRim(model.id, model.stats.rim)
  const material = castingMetal(model.id, physical, radius, inhabited(model.id))
  body.position.copy(center).negate()
  pivot.scale.setScalar(1 / radius)
  const rig = linkage(parts)
  let extra = 0
  for (const [i, g] of geo.entries()) {
    const mesh = new T.Mesh(g, material)
    mesh.name = parts[i].role
    // A bounding sphere can be centred in a gap. Keep the leader anchored
    // to a real point on the mesh as the joint turns or leaves its seat.
    const v = new T.Vector3(),
      anchor = new T.Vector3()
    let closest = Infinity
    for (let j = 0; j < g.attributes.position.count; j++) {
      v.fromBufferAttribute(g.attributes.position, j)
      const d = v.distanceToSquared(g.boundingSphere.center)
      if (d < closest) {
        anchor.copy(v)
        closest = d
      }
    }
    mesh.userData.anchor = anchor
    mesh.userData.part = i + 1
    mesh.userData.bearing = rig.get(mesh.name)
    body.add(mesh)
    extra = Math.max(extra, mesh.userData.bearing.delta.length() / radius)
  }
  const beacon = model.id === 5129 && districtBeacon(parts, body)
  return {
    model,
    beacon,
    material,
    eye: baseView(eye),
    rig,
    body,
    pivot,
    extra,
    dispose() {
      if (beacon) beacon.close()
      for (const g of geo) g.dispose()
      material.dispose()
    },
  }
}

function cells(n, width, height, compact) {
  // Keep every pair visible in both portrait and landscape. Labels are
  // outside the WebGL scissor so a model never covers its own selector.
  const caption = compact ? 29 : 38
  const margin = n === 1 ? (compact ? 22 : 33) : 0
  if (n === 0) return []
  let cols = 1,
    best = 0
  for (let c = 1; c <= Math.min(n, 4); c++) {
    const rows = Math.ceil(n / c)
    const available = Math.min(width / c, height / rows - (n > 1 ? caption : 0))
    if (available > best) {
      best = available
      cols = c
    }
  }
  const rows = Math.ceil(n / cols)
  const h = Math.floor((height - 2 * margin) / rows)
  const w = Math.floor(width / cols)
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols)
    const across = Math.min(cols, n - row * cols)
    return {
      x: Math.floor((width - across * w) / 2) + (i % cols) * w,
      y: margin + row * h,
      w,
      h,
      drawH: h - (n === 1 ? 0 : caption),
    }
  })
}

export function fieldStudio(canvas, onPick, onView, onRects, onPins) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: false,
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  renderer.setClearColor(0x000000, 0)
  renderer.autoClear = false
  const scene = new T.Scene()
  const lens = new T.PerspectiveCamera(28, 1, 0.025, 160)
  const plane = new T.OrthographicCamera(-1, 1, 1, -1, 0.025, 160)
  const pointer = new T.Raycaster()
  const ink = new T.MeshBasicMaterial({ color: 0xc4e9fb, toneMapped: false, side: T.DoubleSide })
  const quiet = new T.MeshStandardMaterial({ color: 0x273848, roughness: 0.62, metalness: 0.38 })
  scene.add(new T.HemisphereLight(0xc9dfff, 0x968275, 1.19))
  const lamps = [
    [0xffeed8, 4.39, 1.7, 3.1, 0.55],
    [0x7aaff4, 1.61, -2, 0.5, 2],
    [0xffb374, 1.09, -0.6, -2, -0.65],
    [0xa3dfff, 2.67, -1.3, 1.26, -3],
  ].map(([color, energy, x, y, z]) => {
    const light = new T.DirectionalLight(color, energy)
    const base = new T.Vector3(x, y, z)
    scene.add(light)
    return { light, base }
  })
  let devices = [],
    rects = [],
    width = 0,
    height = 0,
    dirty = true,
    loading = false
  let elapsed = 0,
    last = 0,
    apart = 0,
    velocityX = 0,
    velocityY = 0,
    zoom = 1
  let axis = 'orbit',
    bearing = 0,
    tilt = 0,
    baseline,
    frame = 0
  const contacts = new Map()
  const direction = new T.Vector3()
  const flags = { mode: 'model', part: 0, only: false, spread: 0.82, ink: false, run: true }
  const request = () => {
    dirty = true
    if (!frame) frame = requestAnimationFrame(draw)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (width < 1 || height < 1) return
    renderer.setSize(width, height, false)
    rects = cells(devices.length, width, height, width <= 515)
    onRects(rects)
    request()
  }
  function pointAt(which = 'orbit') {
    axis = which
    const v = axes[axis] ? new T.Vector3(...axes[axis]) : baseline
    if (!v) return
    bearing = Math.atan2(v.x, v.z)
    tilt = Math.asin(v.y)
    zoom = 1
    velocityX = velocityY = 0
    onView(axis, zoom)
    request()
  }
  function turn(x, y) {
    bearing += x
    tilt = limit(tilt + y, -1.5707, 1.5707)
    if (axis !== 'orbit') {
      axis = 'orbit'
      onView(axis, zoom)
    }
    request()
  }
  function magnify(factor) {
    zoom = limit(zoom * factor, 0.51, flags.mode === 'model' ? 16 : 4.2)
    onView(axis, zoom)
    request()
  }
  function setCamera(d, rect) {
    const { w, drawH } = rect
    const aspect = w / drawH
    const isolated =
      flags.only && flags.part && flags.mode === 'parts' && d.body.children[flags.part - 1]
    const target = new T.Vector3()
    let extent = (devices.length > 1 ? 1.027 : 1.074) * (1 + apart * d.extra * 0.793)
    if (isolated) {
      const sphere = isolated.geometry.boundingSphere
      target.copy(sphere.center).applyMatrix4(isolated.matrixWorld)
      extent = Math.max(0.035, 1.168 * sphere.radius * d.pivot.scale.x)
    } else if (flags.mode === 'parts' && w >= 535) {
      extent *= 1 + Math.max(0, Math.min(0.34, (drawH + 123 - w) / drawH))
    }
    const goal = extent / Math.min(1, aspect)
    const orth = axis !== 'orbit'
    const camera = orth ? plane : lens
    const fov = camera.fov
    if (orth)
      Object.assign(camera, { top: goal, bottom: -goal, left: -goal * aspect, right: goal * aspect })
    else camera.aspect = aspect
    camera.zoom = zoom
    camera.updateProjectionMatrix()
    const dist = orth ? 8 : goal / Math.sin(T.MathUtils.degToRad(fov * 0.5))
    direction.set(Math.sin(bearing) * Math.cos(tilt), Math.sin(tilt), Math.cos(bearing) * Math.cos(tilt))
    camera.position.copy(direction).multiplyScalar(dist).add(target)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    for (const { light, base } of lamps) light.position.copy(base).applyQuaternion(camera.quaternion)
    return camera
  }
  function pose(d) {
    const pick = flags.mode === 'parts' ? flags.part : 0
    // Separating a rotor in motion can let its blades sweep a neighbour.
    // Stop the bench clock while examining the individual mechanisms.
    const before = d.model.id === 6834 && flags.bare
    positionParts(d.rig, before ? 0 : elapsed, apart)
    if (d.beacon) {
      d.beacon.read({ chain: flags.example, machinery: 'active' })
      d.beacon.update(null, elapsed, !flags.run)
    }
    for (const node of d.body.children) {
      const { part, bearing: joint } = node.userData
      const dim = pick && pick !== part
      node.visible = !(dim && flags.only) && !(before && customsModule(node.name))
      node.position.copy(joint.offset)
      node.quaternion.copy(joint.q)
      node.material = dim
        ? quiet
        : flags.ink
          ? ink
          : d.beacon && d.beacon.index + 1 === part
            ? d.beacon.emitter
            : d.material
    }
  }
  function draw(now) {
    frame = 0
    const dt = limit((now - last) / 1000, 0, 0.07)
    last = now
    if (document.hidden || !width || !height || loading || !devices.length) return
    const motion = flags.run && flags.mode !== 'parts'
    if (motion) elapsed += dt * 0.65
    const goal = flags.mode === 'parts' ? flags.spread : 0
    const glide = !contacts.size && Math.abs(velocityX) + Math.abs(velocityY) > 0.0003
    if (glide) {
      turn(velocityX * dt * 60, velocityY * dt * 60)
      velocityX *= Math.exp(-dt * 10)
      velocityY *= Math.exp(-dt * 10)
    }
    const moving = Math.abs(goal - apart) > 0.001
    apart = moving ? T.MathUtils.lerp(apart, goal, 1 - Math.exp(-dt * 12)) : goal
    if (!dirty && !moving && !glide && !motion) return
    dirty = false
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, width, height)
    renderer.clear()
    renderer.setScissorTest(true)
    for (const [i, d] of devices.entries()) {
      const rect = rects[i]
      if (!rect || rect.drawH < 1) continue
      const { x, y, w, drawH } = rect
      pose(d)
      d.pivot.updateMatrixWorld()
      const camera = setCamera(d, rect)
      scene.add(d.pivot)
      renderer.setViewport(x, height - y - drawH, w, drawH)
      renderer.setScissor(x, height - y - drawH, w, drawH)
      renderer.render(scene, camera)
      if (flags.mode === 'parts' && !flags.only) {
        onPins(
          d.body.children.map((node) => {
            const v = node.userData.anchor.clone().applyMatrix4(node.matrixWorld).project(camera)
            return { i: node.userData.part, x: x + ((v.x + 1) * w) / 2, y: y + ((1 - v.y) * drawH) / 2 }
          }),
          width,
          height,
        )
      }
      scene.remove(d.pivot)
    }
    const shown = devices.map((d) => d.model.id).join(',')
    if (canvas.dataset.rendered !== shown) canvas.dataset.rendered = shown
    if ((motion || moving || glide) && !frame) frame = requestAnimationFrame(draw)
  }
  function tap(x, y) {
    const i = rects.findIndex((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.drawH)
    if (i < 0 || !devices[i] || loading) return
    const d = devices[i]
    if (devices.length > 1) {
      onPick(d.model.id, 0)
      return
    }
    const r = rects[i]
    pointer.setFromCamera(
      { x: (2 * (x - r.x)) / r.w - 1, y: 1 - (2 * (y - r.y)) / r.drawH },
      setCamera(d, r),
    )
    const hit = pointer.intersectObjects(
      d.body.children.filter((n) => n.visible),
      false,
    )[0]
    if (hit || flags.mode === 'parts') onPick(d.model.id, hit?.object.userData.part || 0)
  }
  function pinch() {
    const [a, b] = contacts.values()
    return Math.hypot(a.x - b.x, a.y - b.y) || 1
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    velocityX = velocityY = 0
    contacts.set(e.pointerId, { x: e.clientX, y: e.clientY, total: 0 })
    if (contacts.size > 1) for (const p of contacts.values()) p.total = 100
  })
  canvas.addEventListener('pointermove', (e) => {
    const p = contacts.get(e.pointerId)
    if (!p) return
    const span = contacts.size === 2 ? pinch() : 0
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    p.total += Math.abs(dx) + Math.abs(dy)
    p.x = e.clientX
    p.y = e.clientY
    if (span) {
      magnify(pinch() / span)
      return
    }
    if (contacts.size !== 1 || p.total < 3) return
    const rate = 0.0068 / Math.sqrt(Math.max(1, zoom))
    velocityX = -dx * rate
    velocityY = dy * rate
    turn(velocityX, velocityY)
    velocityX = limit(velocityX, -0.054, 0.054)
    velocityY = limit(velocityY, -0.054, 0.054)
  })
  let clickTimer
  canvas.addEventListener('pointerup', (e) => {
    const hit = contacts.get(e.pointerId)
    contacts.delete(e.pointerId)
    if (hit?.total < 4) {
      const b = canvas.getBoundingClientRect()
      clearTimeout(clickTimer)
      clickTimer = setTimeout(() => tap(e.clientX - b.x, e.clientY - b.y), 220)
    }
  })
  canvas.addEventListener('lostpointercapture', (e) => contacts.delete(e.pointerId))
  canvas.addEventListener('dblclick', () => {
    clearTimeout(clickTimer)
    pointAt()
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      magnify(Math.exp(-limit(e.deltaY, -330, 330) * 0.0012))
    },
    { passive: false },
  )
  canvas.addEventListener('keydown', (e) => {
    const op = {
      ArrowLeft: () => turn(0.114, 0),
      ArrowRight: () => turn(-0.114, 0),
      ArrowUp: () => turn(0, 0.114),
      ArrowDown: () => turn(0, -0.114),
      '+': () => magnify(1.12),
      '=': () => magnify(1.12),
      '-': () => magnify(1 / 1.12),
      0: () => pointAt(),
    }[e.key]
    if (op) {
      op()
      e.preventDefault()
    }
  })
  document.addEventListener('visibilitychange', request)
  canvas.addEventListener('webglcontextrestored', request)
  plateStock().ready.then(request)
  return {
    pointAt,
    update(next) {
      if (flags.only !== next.only || (next.mode !== 'model' && zoom > 4.2)) {
        zoom = 1
        onView(axis, zoom)
      }
      Object.assign(flags, next)
      request()
    },
    async show(models, signal, keep) {
      clearTimeout(clickTimer)
      loading = true
      delete canvas.dataset.rendered
      renderer.setScissorTest(false)
      renderer.clear()
      const data = await Promise.all(models.map((d) => load(d, signal)))
      signal.throwIfAborted()
      const previous = devices
      devices = data.map(kit)
      for (const d of previous) d.dispose()
      for (const d of devices) d.material.userData.ready.then(request)
      // In one tower family, a metre has the same scale in all three viewports.
      // A single model still fits its own viewport for close inspection.
      if (devices.length > 1 && devices.every((d) => d.model.role === 'tower')) {
        const widest = Math.max(...devices.map((d) => d.model.stats.rim))
        for (const d of devices) d.pivot.scale.multiplyScalar(d.model.stats.rim / widest)
      }
      baseline = devices[0].eye
      loading = false
      if (!keep) pointAt()
      resize()
    },
  }
}
