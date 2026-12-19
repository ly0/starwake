// A catalogue preview holds no pilot, connection, inventory or ship controls.
// Its WebGL context is lent to the two-lane comparison, then reused here.
import * as T from 'three'
import { hullTour, sweepDuration } from './titancamera.js'
import { furnaceTour } from './forgecamera.js'
import { exercise } from './dreadcamera.js'
import { poses } from './loftframe.js'
import { hull } from './hulls.js'
import { createStation } from './architecture.js'
import { objectScale } from './proportions.js'
import { postCasting } from './portcast.js'
import { exposeStructures, releaseSun } from './sundial.js'
import { registerPaints } from './enamel.js'

const clamp = T.MathUtils.clamp
const palettes = [
  [
    [0xffefd6, 3.45],
    [0xa0c8ff, 1.89],
    [0x72c9ff, 1.36],
    [0xff7b2e, 1.45],
  ],
  [
    [0xffcc83, 3.9],
    [0x92afff, 1.61],
    [0xffb777, 1.15],
    [0xff5423, 3.58],
  ],
  [
    [0xd1dcff, 3.23],
    [0xb6a6ff, 1.72],
    [0x46dfff, 1.87],
    [0xb068ff, 2.34],
  ],
]
const angles = [
  [1.3, 4.2, 1.6],
  [-3.7, 0.4, 2.7],
  [1.1, 2.5, -3.9],
  [-2.5, -1.3, -3.1],
]
export function lightStage(canvas, catalog, report = () => {}, showStroke = () => {}) {
  registerPaints(catalog)
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.setClearColor(0x020811, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  const camera = new T.PerspectiveCamera(30, 1, 0.015, 340)
  const scene = new T.Scene(),
    rig = new T.Group()
  scene.add(rig, new T.HemisphereLight(0xdfedff, 0x93877e, 0.98))
  const lights = angles.map((pos) => {
    const l = new T.DirectionalLight()
    l.position.set(...pos)
    scene.add(l)
    return l
  })
  const reduced = matchMedia('(prefers-reduced-motion:reduce)')
  let installed,
    pending,
    suspended = false,
    lost = false,
    dirty = true,
    spinning = false
  let yaw = 0,
    pitch = 0,
    zoom = 1,
    drive = 0,
    thrust = 0,
    last = 0,
    paint = 0,
    lighting = 0
  const m = new T.Matrix4(),
    pan = new T.Vector2()
  const stops = { ...poses, keel: [0, -Math.PI / 2], port: [Math.PI, 0] }
  let stop = 'home',
    roll = 0.095
  function setSun(i) {
    lighting = i
    for (const [j, [color, power]] of palettes[i].entries()) {
      lights[j].color.set(color)
      lights[j].intensity = power
    }
    renderer.toneMappingExposure = [1.18, 1.08, 1.14][i]
    dirty = true
  }
  let fill = 1
  function resize() {
    if (suspended) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    fill = path ? Math.min(1, (1.2 * canvas.parentElement.clientHeight) / h) : 1
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(w, h, false)
    dirty = true
  }
  function release(entry) {
    if (!entry) return
    entry.model.removeFromParent()
    if (entry.model.userData.release) entry.model.userData.release()
    else if (entry.plate.site)
      entry.model.traverse((n) => {
        n.geometry?.dispose()
        n.material?.dispose()
      })
  }
  let path,
    siegeTarget = false,
    lampMode = 1,
    lock,
    shot,
    touring = false,
    running = false,
    handoff
  function announce() {
    report(touring && shot ? { running, time: shot.time, name: shot.chapter.name } : null)
  }
  function pause() {
    handoff = null
    if (!running) return
    running = false
    announce()
  }
  function testSiege(deploy = !siegeTarget, immediate = false) {
    if (!path?.siege || !installed?.model.userData.setSiege) return
    pause()
    siegeTarget = deploy
    installed.model.userData.setSiege(deploy, immediate)
    dirty = true
    return deploy
  }
  function tourTime(value) {
    if (!path) return
    shot = path.sample(value)
    if (path.siege) {
      const works=path.industrial?furnaceTour(shot.time):null
      let u = works?.open ?? exercise(value)
      let rotation=works?.rotation??0
      if (handoff) {
        const t = handoff.t
        const remainder=1-t*t*(3-2*t)
        u += (handoff.deployment - u) * remainder
        const delta=handoff.rotation-rotation
        rotation+=(delta-16*Math.round(delta/16))*remainder
      }
      installed.model.userData.previewSiege(u,rotation,touring)
      siegeTarget = works?.opening ?? (u === 1 || (u > 0 && value < 37.2))
    }
    // Both ends show the same pose. Keep a manual seek to the last
    // frame at the right edge until playback actually resumes.
    if (!running && value === sweepDuration) shot.time = sweepDuration
    ;[yaw, pitch, roll] = shot.pose
    dirty = true
    announce()
  }
  function seek(value) {
    if (!path || !touring) return
    pause()
    zoom = 1
    pan.set(0, 0)
    tourTime(value)
  }
  function play(value) {
    if (!value) return pause()
    if (!touring || running || !shot) return
    running = true
    // Resume the path from a manual pose around the shortest arc.
    const a = yaw - shot.pose[0]
    handoff = {
      t: 0,
      deployment: installed.model.userData.siegeTravel?.() ?? 0,
      rotation: installed.model.userData.kilnClock?.() ?? 0,
      yaw: Math.atan2(Math.sin(a), Math.cos(a)),
      pitch: pitch - shot.pose[1],
      zoom: zoom - 1,
      pan: pan.clone(),
    }
    last = performance.now()
    dirty = true
    announce()
  }
  reduced.addEventListener('change', () => {
    if (reduced.matches) pause()
  })
  function home(view = 'home') {
    stop = view
    const pair = stops[stop]
    yaw = pair ? pair[0] : installed?.plate.site ? -0.3 : -0.64
    pitch = pair ? pair[1] : installed?.plate.site ? 0.22 : 0.32
    roll = pair || installed?.plate.site ? 0 : 0.095
    pan.set(0, 0)
    zoom = 1
    lock = path?.locks.find((x) => x.id === stop)
    const point = path?.points.find((x) => x.id === stop)
    touring = !!path && stop === 'tour'
    running = touring && !reduced.matches
    handoff = null
    shot = null
    if (lock) {
      shot = { pose: lock.data }
      ;[yaw, pitch, roll] = shot.pose
      announce()
    } else if (touring || point) tourTime(point?.time || 0)
    else {
      if (path?.siege) {
        if (stop === 'home') siegeTarget = false
        installed.model.userData.setSiege(siegeTarget, true)
      }
      announce()
    }
    last = performance.now()
    dirty = true
  }
  function livery(n) {
    paint = n
    if (!installed?.plate.site) installed?.model.userData.setFit(0, n)
    dirty = true
  }
  async function select(plate, view = stop) {
    stop = view
    release(pending)
    pending = null
    const { site, index } = plate
    const model = site
      ? site.yard
        ? postCasting(site.e, 1)
        : createStation(site.style, site.title)
      : hull(index, index === 0)
    const entry = { model, plate }
    pending = entry
    try {
      if (site) {
        model.rotation.y = site.yaw
        model.scale.setScalar((objectScale(site.e, site.style) * 10) / plate.span)
        if (site.yard) {
          await model.userData.loaded
          if (pending !== entry) return false
          if (model.userData.cast !== site.item) throw Error('未能载入设施模型')
        }
      } else {
        const d = model.userData
        await d.detail
        if (pending !== entry) return false
        await d.inspect()
        if (pending !== entry) return false
        if (!d.detailed()) throw Error('未能载入舰体模型')
        d.setFit(0, paint)
      }
      if (pending !== entry) return false
      pending = null
      release(installed)
      installed = entry
      rig.add(model)
      path = site ? null : hullTour(plate.part)
      if (path?.siege && (!model.userData.previewSiege || path.medical !== model.userData.medical || path.industrial !== model.userData.industrial))
        throw Error(path.industrial ? '未能载入工业核心' : path.medical ? '未能载入分诊阵列' : '未能载入会战机构')
      siegeTarget = false
      home(stop)
      thrust = 0
      resize()
      if (!suspended) draw(performance.now())
      return true
    } catch (err) {
      if (pending === entry) {
        pending = null
        release(entry)
      }
      throw err
    }
  }
  // Fit the actual convex outline in perspective. Solve both sides of
  // x/(zCamera-z) and y/(zCamera-z) so the nearer end is not cut off.
  function compose() {
    const { plate } = installed
    rig.rotation.set(pitch, yaw, roll, 'XYZ')
    const a = m.makeRotationFromEuler(rig.rotation).elements,
      pts = plate.coords
    const tangent = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
    const fy = tangent * 0.79 * fill
    const fx = tangent * 0.79 * camera.aspect * (canvas.clientWidth < 600 ? 0.97 : 1.065)
    const k = 10 / plate.span
    let xp = -Infinity,
      xn = -Infinity,
      yp = -Infinity,
      yn = -Infinity,
      front = -Infinity
    const extra = installed.model.userData.siegeExtents?.()
    const end = pts.length + (extra?.length || 0)
    for (let i = 0; i < end; i += 3) {
      const wing = i >= pts.length
      const points = wing ? extra : pts
      const index = wing ? i - pts.length : i
      const scale = wing ? 1 : k
      const x = points[index] * scale,
        y = points[index + 1] * scale,
        z = points[index + 2] * scale
      const sx = (x * a[0] + y * a[4] + z * a[8]) / fx
      const sy = (x * a[1] + y * a[5] + z * a[9]) / fy
      const depth = x * a[2] + y * a[6] + z * a[10]
      xp = Math.max(xp, depth + sx)
      xn = Math.max(xn, depth - sx)
      yp = Math.max(yp, depth + sy)
      yn = Math.max(yn, depth - sy)
      front = Math.max(front, depth)
    }
    let ox = (xn - xp) * fx * 0.5,
      oy = (yn - yp) * fy * 0.5
    let distance = Math.max(xp + xn, yp + yn) * 0.5
    if (shot) {
      const [, , , x, y, z, field, weight] = shot.pose
      const scale = 1 / Math.min(fill, camera.aspect / 1.34)
      // Rotate both the ship and its focus point in the same frame.
      // At full weight the focal point is at (0,0) on the image plane.
      ox -= (ox + x * a[0] + y * a[4] + z * a[8]) * weight
      oy -= (oy + x * a[1] + y * a[5] + z * a[9]) * weight
      const depth = x * a[2] + y * a[6] + z * a[10]
      distance += (depth + (field * 0.5 * scale) / tangent - distance) * weight
    }
    rig.position.set(ox, oy, 0)
    camera.position.z = Math.max(front + 0.22, distance / zoom)
    const height = 2 * camera.position.z * Math.tan(T.MathUtils.degToRad(camera.fov / 2))
    rig.position.x += height * camera.aspect * pan.x
    rig.position.y -= height * pan.y
  }
  function draw(t) {
    if (!installed || suspended || lost) return
    const dt = clamp((t - last) * 0.001, 0, 0.1)
    const { model, plate } = installed
    const target = plate.site ? 0 : drive
    // Keep a commanded fly-by in step with a 60 Hz display. At rest,
    // let the gallery fall back to low-rate lamps or no motion at all.
    const moving =
      spinning || running || model.userData.cycling?.() || thrust !== target || (!reduced.matches && (target || (lock && lampMode) || (path && stop === 'core')))
    if (!dirty && !moving && (reduced.matches || dt < 0.067)) return
    last = t
    if (running) {
      tourTime(shot.time + dt)
      if (handoff) {
        handoff.t = Math.min(1, handoff.t + dt / 1.4)
        const t = handoff.t,
          k = 1 - t * t * (3 - 2 * t)
        yaw += handoff.yaw * k
        pitch += handoff.pitch * k
        zoom = 1 + handoff.zoom * k
        pan.copy(handoff.pan).multiplyScalar(k)
        if (t === 1) handoff = null
      }
    }
    if (spinning) yaw += dt * 0.19
    thrust = Math.abs(thrust - target) < 0.003 ? target : thrust + (target - thrust) * (1 - Math.exp(-4.2 * dt))
    model.userData.read?.(null, reduced.matches)
    model.userData.animate?.(t * 0.001, thrust, 0, null, null, lock?.tube * lampMode || 0)
    if (path?.siege) showStroke(model.userData.siegeTravel(), siegeTarget)
    compose()
    if (plate.site && !plate.site.yard)
      exposeStructures(renderer, scene, lights[0], { compact: true, half: 0.008 })
    renderer.render(scene, camera)
    dirty = false
  }
  function animate(t) {
    requestAnimationFrame(animate)
    if (document.hidden || suspended || lost || !installed) return
    const fast = running || spinning || installed.model.userData.cycling?.() || (!reduced.matches && drive && !installed.plate.site)
    if (!dirty && t - last < (fast ? 15 : 30)) return
    draw(t)
  }
  const pointers = new Map()
  function midpoint() {
    const [a, b] = pointers.values()
    return b
      ? [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(10, Math.hypot(a.x - b.x, a.y - b.y))]
      : [a.x, a.y, 0]
  }
  function magnify(value) {
    const before = zoom
    zoom = clamp(zoom * value, 0.55, 4.5)
    pan.multiplyScalar(zoom / before)
    dirty = true
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (![0, 1, 2].includes(e.button) || pointers.size >= 2 || suspended) return
    pause()
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, e)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || suspended) return
    const prev = midpoint()
    pointers.set(e.pointerId, e)
    const curr = midpoint()
    const dx = curr[0] - prev[0],
      dy = curr[1] - prev[1]
    if (prev[2] || e.shiftKey || e.buttons & 6) {
      pan.x = clamp(pan.x + dx / canvas.clientWidth, -0.46 * zoom, 0.46 * zoom)
      pan.y = clamp(pan.y + dy / canvas.clientHeight, -0.46 * zoom, 0.46 * zoom)
      if (prev[2]) magnify(curr[2] / prev[2])
    } else {
      yaw += dx * 0.007
      pitch = clamp(pitch + dy * 0.006, -Math.PI / 2, Math.PI / 2)
    }
    dirty = true
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(event, (e) => pointers.delete(e.pointerId))
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (suspended) return
      e.preventDefault()
      pause()
      magnify(Math.exp(-e.deltaY * 0.0013))
    },
    { passive: false },
  )
  canvas.addEventListener('contextmenu', (e) => {
    if (!suspended) e.preventDefault()
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    lost = true
    canvas.dataset.lost = '1'
  })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    delete canvas.dataset.lost
    resize()
  })
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  observer.observe(canvas.parentElement)
  resize()
  setSun(0)
  requestAnimationFrame(animate)
  return {
    renderer,
    select,
    home,
    livery,
    setSun,
    play,
    seek,
    spin(value) {
      if (value) pause()
      spinning = value
      dirty = true
    },
    testSiege,
    testLights(value) {
      lampMode = value
      dirty = true
    },
    engines(value) {
      drive = value ? 0.88 : 0
      dirty = true
    },
    lend() {
      suspended = true
      pointers.clear()
      releaseSun(renderer)
    },
    recover() {
      suspended = false
      renderer.setScissorTest(false)
      resize()
      setSun(lighting)
    },
  }
}
