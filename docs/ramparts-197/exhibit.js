// Render the same SWD1 model, coupled drives and hull shader as flight.
// The public copy is gzip-compressed. The original bytes include an asset
// checksum and the door planes from which the server builds its approaches.
import * as T from 'three'
import { castingArchive } from '../../web/profilemesh.js'
import { unpackCasting, template, linkage, positionParts, castingBounds } from '../../web/partsweep.js'
import { castingMetal } from '../../web/castfinish.js'
import { plateStock } from '../../web/casttextures.js'

export async function assembly(id, signal) {
  const embedded = window.orbitalFiles?.[id]
  const packed = document.documentElement.dataset.casting === 'gzip'
  const src = packed ? 'ramparts-197/' + id + '.swd' : '../web/art/mill/' + id + '.bin'
  const r = await fetch(embedded || src, { signal })
  if (!r.ok) throw Error('未能载入模型')
  const data = packed
    ? await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : await r.arrayBuffer()
  return unpackCasting(packed && !embedded ? castingArchive(data, true) : data, 10000 + id)
}

export async function dockView(canvas, report) {
  const options = { alpha: true, antialias: true, powerPreference: 'high-performance' }
  const gl = canvas.getContext('webgl2', options)
  if (!gl) throw Error('当前未开启 WebGL 2')
  const renderer = new T.WebGLRenderer({ canvas, context: gl, ...options })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.29
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 12)
  camera.position.z = 4
  const scene = new T.Scene()
  const rig = new T.Group(),
    stand = new T.Group(),
    body = new T.Group()
  stand.rotation.x = -Math.PI / 2
  rig.add(stand)
  stand.add(body)
  scene.add(rig)
  const sun = new T.Group()
  const light = (color, energy, x, y, z) => {
    const lamp = new T.DirectionalLight(color, energy)
    lamp.position.set(x, y, z)
    sun.add(lamp)
  }
  scene.add(new T.HemisphereLight(0xcddeff, 0x837565, 1.1), sun)
  light(0xffe5bd, 3.05, 3, 4, -1.7)
  light(0x9cbdfc, 1.17, -4, 0.8, 2)
  light(0x7cceff, 1, 1.5, 3, 4)
  light(0xff772b, 1.13, -1, 0.2, -1.9)
  let material
  let data,
    model,
    center,
    radius,
    joints,
    focus = -1
  let fitted = true,
    zoom = 1,
    pitch = 0,
    yaw = 0,
    auto = false,
    paused = matchMedia('(prefers-reduced-motion: reduce)').matches
  let frame = 0,
    w = 1,
    h = 1,
    time = 0,
    last = 0,
    visible = false,
    dirty = true,
    lightIndex = 0
  const lamps = [0, 1.687, -1.19]
  const desired = new T.Vector3()
  const maxZoom = 192
  function resize() {
    w = Math.max(1, canvas.clientWidth)
    h = Math.max(1, canvas.clientHeight)
    renderer.setSize(w, h, false)
    if (fitted && model) fit()
    dirty = true
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  const clamp = T.MathUtils.clamp
  const { ready } = plateStock()
  if (!(await ready).every(Boolean)) throw Error('表面图样载入失败')
  // Fit the initial projected silhouette, including offset cantilevers.
  // Manual inspection and continuous orbit keep a fixed pivot.
  function fit() {
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0, 'XYZ'))
    const transform = rotation.clone().multiply(stand.quaternion)
    const point = new T.Vector3()
    const projected = new T.Box3()
    for (const child of body.children) {
      const attr = child.geometry.attributes.position
      for (let j = 0; j < attr.count; j++) {
        point.fromBufferAttribute(attr, j).sub(center).divideScalar(radius).applyQuaternion(transform)
        projected.expandByPoint(point)
      }
    }
    const size = projected.getSize(point)
    zoom = clamp((Math.min(w / size.x, h / size.y) * 1.85) / Math.min(w, h), 0.9, 1.81)
    projected.getCenter(desired).applyQuaternion(rotation.invert())
  }
  function home(index = -1) {
    focus = index
    desired.set(0, 0, 0)
    zoom = 1
    yaw = model.yaw
    pitch = model.pitch
    fitted = index < 0
    if (fitted) fit()
    else {
      const [x, y, z, heading, size] = data[0].ports[index]
      desired.set(x, y, z).sub(center).applyQuaternion(stand.quaternion).divideScalar(radius)
      yaw = -Math.PI / 2 - heading
      pitch = 0.038
      zoom = clamp((radius * 2.24) / (0.814 * size), 1, 16)
    }
    auto = false
    dirty = true
    paint()
  }
  function install(spec, design) {
    for (const node of body.children) node.geometry.dispose()
    body.clear()
    data = spec.parts
    model = design
    joints = linkage(data)
    const geometries = data.map(template)
    ;({ center, radius } = castingBounds(geometries))
    const old = material
    material = castingMetal(model.id, model.radius, radius, true)
    old?.dispose()
    material.userData.ready.then(() => {
      if (model === design) dirty = true
    })
    stand.scale.setScalar(1 / radius)
    body.position.copy(center).negate()
    for (const [j, g] of geometries.entries()) {
      const mesh = new T.Mesh(g, material)
      mesh.name = data[j].role
      body.add(mesh)
    }
    time = 1.75 * 0.65
    lightIndex = 0
    last = 0
    canvas.dataset.model = design.id
    canvas.dataset.parts = data.length
  }
  function paint() {
    if (!visible || !model || !w || !h) return
    dirty = false
    const span = 1.102 / zoom
    const dx = span * Math.max(1, w / h)
    const dy = span * Math.max(1, h / w)
    camera.left = -dx
    camera.right = dx
    camera.top = dy
    camera.bottom = -dy
    camera.updateProjectionMatrix()
    rig.rotation.set(pitch, yaw, 0, 'XYZ')
    rig.position.copy(desired).applyQuaternion(rig.quaternion).negate()
    sun.rotation.y = lamps[lightIndex]
    positionParts(joints, time, 0)
    for (const mesh of body.children) {
      const joint = joints.get(mesh.name)
      mesh.position.copy(joint.offset)
      mesh.quaternion.copy(joint.q)
    }
    renderer.render(scene, camera)
    // One normalised radius is the actual geometric radius in metres.
    const pixelsPerKm = ((w / (2 * dx)) * 1000) / model.radius
    report({ yaw, pitch, zoom, auto, paused, lightIndex, pixelsPerKm, focus })
  }
  function tick(now) {
    if (!visible) return
    frame = requestAnimationFrame(tick)
    const elapsed = Math.min(0.08, (now - last) * 0.001)
    if (elapsed < 1 / 40 && !dirty) return
    last = now
    if (!paused) time += elapsed * 0.65
    if (auto) yaw += elapsed * 0.146
    if (dirty || auto || !paused) paint()
  }
  function show(yes) {
    visible = yes
    cancelAnimationFrame(frame)
    if (yes) {
      resize()
      paint()
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }
  function action(key) {
    if (!model) return
    if (key === 'sun') lightIndex = (lightIndex + 1) % lamps.length
    if (key === 'turn') {
      auto = !auto
      if (auto) {
        paused = false
        fitted = false
        zoom = Math.min(1.037, zoom)
        desired.set(0, 0, 0)
      }
    }
    if (key === 'hold') {
      paused = !paused
      if (paused) auto = false
    }
    if (key === 'in' || key === 'out') {
      fitted = false
      zoom = clamp(zoom * (key === 'in' ? 1.32 : 1 / 1.32), 0.72, maxZoom)
    }
    if (key === 'reset') {
      lightIndex = 0
      home(focus)
    }
    dirty = true
    paint()
  }
  // At an installed span of 300 km even a single berth can fill the
  // viewport. Turn about the selected plate rather than the station axis.
  canvas.addEventListener('dblclick', (event) => {
    if (!visible || !model || focus >= 0 || event.button !== 0) return
    const box = canvas.getBoundingClientRect()
    const at = new T.Vector2(
      (2 * (event.clientX - box.left)) / box.width - 1,
      1 - (2 * (event.clientY - box.top)) / box.height,
    )
    const ray = new T.Raycaster()
    ray.setFromCamera(at, camera)
    const hit = ray.intersectObjects(body.children, false)[0]
    if (!hit) return
    desired.copy(rig.worldToLocal(hit.point))
    zoom = Math.min(maxZoom, zoom * 4)
    fitted = auto = false
    paused = true
    paint()
  })
  const fingers = new Map()
  function pinch() {
    const [a, b] = [...fingers.values()]
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    fitted = false

    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
    auto = false
    dirty = true
  })
  canvas.addEventListener('pointermove', (e) => {
    const point = fingers.get(e.pointerId)
    if (!point) return
    if (fingers.size > 1) {
      const old = pinch()
      point.set(e.clientX, e.clientY)
      zoom = clamp((zoom * pinch()) / old, 0.72, maxZoom)
    } else {
      const gain = 4.7 / Math.max(250, Math.min(h, w)) / Math.pow(zoom, 0.39)
      yaw += (e.clientX - point.x) * gain
      pitch = clamp(pitch + (e.clientY - point.y) * gain, -1.56, 1.56)
      point.set(e.clientX, e.clientY)
    }
    dirty = true
  })
  for (const key of ['lostpointercapture', 'pointercancel', 'pointerup']) {
    canvas.addEventListener(key, (e) => fingers.delete(e.pointerId))
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      fitted = false
      const dy = e.deltaY * (e.deltaMode ? 16 : 1)
      zoom = clamp(zoom * Math.exp(-clamp(dy, -160, 160) * 0.0026), 0.72, maxZoom)
      dirty = true
    },
    { passive: false },
  )
  return { install, show, action, home }
}
