import * as T from 'three'
import { basis, dot3, rangeBearing, unitPoint } from './geodesy.js'
import { reliefFrame } from './reliefgrid.js'
import { terrainSheet } from './reliefground.js'
import { coverLibrary } from './reliefcover.js'
import { portPieces, surveyWorks } from './reliefworks.js'

function lightVector(c, at) {
  const { e, u, n } = basis(at)
  const star = unitPoint(c.chart.sun)
  // A navigation plate remains legible at night. Keep solar azimuth but
  // supply a raking survey light when the star is below the local horizon.
  const v = new T.Vector3(dot3(e, star), dot3(u, star), -dot3(n, star))
  if (Math.hypot(v.x, v.z) < 0.12) v.set(-0.72, 0.86, -0.35)
  v.y = Math.max(0.47, Math.min(0.92, v.y))
  return v.normalize()
}

function compass(ctx, frame) {
  const { width: w, height: h, yaw, elevation, metres } = frame
  const x = 26,
    y = h - (w > 560 ? 21 : 16)
  const size = w > 560 ? 13 : 10
  const heading = Math.atan2(Math.sin(yaw), Math.cos(yaw) * Math.sin(elevation))
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = '#031521c9'
  ctx.strokeStyle = '#badbea90'
  ctx.beginPath()
  ctx.arc(0, 0, size + 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.rotate(heading)
  ctx.fillStyle = '#88eadf'
  ctx.beginPath()
  ctx.moveTo(0, -size)
  ctx.lineTo(5, 6)
  ctx.lineTo(0, 3)
  ctx.lineTo(-5, 6)
  ctx.fill()
  ctx.rotate(-heading)
  ctx.translate(size + 10, 0)
  ctx.fillStyle = '#e4f3ff'
  ctx.shadowColor = '#041722'
  ctx.shadowBlur = 3
  ctx.font = 'bold 11px system-ui'
  ctx.textAlign = 'center'
  ctx.fillText('N', 0, 4)
  ctx.restore()
  if (w < 485) return
  const length =
    [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find(
      (v) => v / metres >= 48,
    ) || 100000
  const a = 74,
    b = a + length / metres,
    j = h - 15
  ctx.save()
  ctx.shadowColor = '#03131e'
  ctx.shadowBlur = 5
  ctx.strokeStyle = '#deeffe'
  ctx.fillStyle = '#deeffe'
  ctx.beginPath()
  ctx.moveTo(a, j - 5)
  ctx.lineTo(a, j)
  ctx.lineTo(b, j)
  ctx.lineTo(b, j - 5)
  ctx.stroke()
  ctx.font = '12px system-ui'
  ctx.fillText(length >= 1000 ? length / 1000 + ' km' : length + ' m', a, j - 9)
  ctx.restore()
}

// An orthographic, half-resolution exposure from below the sea plane.
// The offscreen render keeps the main chart's sun and shadows. Only the
// chart camera changes, so neither flight render targets nor UI are sampled.
function reflectedCoast() {
  const water = { seaView: { value: new T.Matrix4() }, seaImage: { value: null }, glint: { value: 0 } }
  const cam = new T.OrthographicCamera()
  const focus = new T.Vector3()
  const horizon = new T.Color(0x518db2)
  const tide = [new T.Plane(new T.Vector3(0, 1, 0), -0.05)]
  let image
  function expose(gfx, scene, eye, target, w, h) {
    if (!image) image = new T.WebGLRenderTarget(w, h)
    else image.setSize(w, h)
    cam.copy(eye)
    cam.position.y *= -1
    focus.copy(target)
    focus.y *= -1
    cam.lookAt(focus)
    cam.updateMatrixWorld()
    const clip = gfx.clippingPlanes,
      sky = scene.background
    water.seaImage.value = null
    water.glint.value = 0
    try {
      scene.background = horizon
      gfx.clippingPlanes = tide
      gfx.setRenderTarget(image)
      gfx.render(scene, cam)
    } finally {
      gfx.setRenderTarget(null)
      gfx.clippingPlanes = clip
      scene.background = sky
    }
    water.seaView.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    water.seaImage.value = image.texture
    water.glint.value = 1
  }
  return {
    water,
    expose,
    dispose() {
      image?.dispose()
    },
  }
}

export function reliefStage(c, redraw, fallback) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true, preserveDrawingBuffer: true })
  if (!context) throw Error('WebGL2 unavailable')
  const gfx = new T.WebGLRenderer({
    canvas,
    context,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  })
  const saver = localStorage.swSaver === 'true'
  const scene = new T.Scene(),
    eye = new T.OrthographicCamera()
  const fill = new T.HemisphereLight(0xdaeeff, 0x948674, 1.27)
  const light = new T.DirectionalLight(0xffe8cd, 2.99)
  const edge = new T.DirectionalLight(0x91caff, 0.76)
  scene.add(fill, light, edge, light.target)
  light.castShadow = gfx.shadowMap.enabled = !saver
  gfx.shadowMap.type = T.PCFShadowMap
  gfx.shadowMap.autoUpdate = false
  const shadow = light.shadow
  const size = Math.min(gfx.capabilities.maxTextureSize, innerWidth < 820 ? 1024 : 2048)
  shadow.mapSize.set(size, size)
  shadow.bias = -0.000065
  shadow.radius = 1.8
  scene.background = new T.Color(0x0b1822)
  scene.fog = new T.Fog(0x42627b, 100, 800)
  let terrain
  try {
    terrain = new Worker(new URL('./reliefworker.js', import.meta.url), { type: 'module' })
  } catch (err) {
    gfx.dispose()
    gfx.forceContextLoss()
    throw err
  }
  const cover = coverLibrary(c)
  let current,
    waiting,
    queued,
    loading,
    closed = false,
    serial = 0,
    last = ''
  let stamp
  const changed = () => {
    const q = c.chart,
      p = q.ports
    const next = [p?.built, p?.surfaceVersion, ...(p?.mills || []), q.monuments, q.terminal, q.buildings]
    if (stamp && next.length === stamp.length && next.every((v, i) => v === stamp[i])) return false
    stamp = next
    return true
  }
  const ready = ({ tile, pieces }) => {
    const root = new T.Group()
    const mirror = tile.sea && c.terrain !== 2 && !saver ? reflectedCoast() : null
    const ground = terrainSheet(tile, c, mirror?.water)
    root.add(ground.mesh)
    const trees = cover.plant(tile, root)
    const axis = lightVector(c, tile.centre)
    const refresh = () => {
      if (!closed) {
        last = ''
        gfx.shadowMap.needsUpdate = true
        redraw()
      }
    }
    const works = surveyWorks(c, tile, root, pieces, axis, cover, refresh, saver)
    scene.add(root)
    const h = 0.5 * (tile.low + tile.high)
    const dist = Math.max(tile.radius * 1.85, tile.high - tile.low + 120)
    light.target.position.set(0, h, 0)
    light.position
      .copy(axis)
      .multiplyScalar(dist * 1.7)
      .add(light.target.position)
    edge.position.set(-axis.x, 0.44, -axis.z)
    const reach = tile.radius * 1.11
    const cam = shadow.camera
    Object.assign(cam, { left: -reach, right: reach, bottom: -reach, top: reach, near: 0.1, far: dist * 3.4 })
    cam.updateProjectionMatrix()
    shadow.normalBias = (reach / size) * 1.15
    gfx.shadowMap.needsUpdate = true
    return {
      tile,
      mirror,
      dispose() {
        mirror?.dispose()
        scene.remove(root)
        trees()
        works()
        ground.dispose()
        root.clear()
      },
    }
  }
  const fail = () => {
    if (!closed) fallback()
  }
  canvas.addEventListener('webglcontextlost', fail)
  terrain.onerror = terrain.onmessageerror = fail
  const request = (data) => {
    queued = null
    waiting = data
    const { centre, radius, skirt, serial, chart } = data
    loading = Promise.resolve(portPieces(c, centre, radius)).catch(() => null)
    terrain.postMessage({ chart, centre, radius, skirt, serial, cells: saver ? 176 : 304 })
  }
  terrain.onmessage = async ({ data }) => {
    if (closed) return
    const pieces = await loading
    if (closed || data.serial !== waiting?.serial) return
    if (queued) return request(queued)
    waiting = null
    try {
      current?.dispose()
      current = null
      current = ready({ ...data, pieces })
      last = ''
      redraw()
    } catch (err) {
      console.warn('立体测绘', err)
      fail()
    }
  }
  function draw(ctx, view, dpr, yaw, elevation, lift) {
    if (closed) return
    const { width: w, height: h, metres, point } = view
    const span = Math.max(w, h) * metres
    const radius = Math.max(51, span * 1.07)
    const skirt = radius * 2.14 + Math.abs(lift) * 2.2
    const fresh = changed()
    // An ownership or construction update can revoke a plot in flight.
    // Drop both its geometry and the composited labels immediately.
    if (fresh && current) {
      current.dispose()
      current = null
      ctx.clearRect(0, 0, w, h)
    }
    const fits = (tile) => {
      if (!tile) return false
      const gap = rangeBearing(point, tile.centre, c.R).range
      return (
        skirt < tile.skirt * 1.19 &&
        gap < tile.radius * 0.18 &&
        tile.radius > radius * 0.82 &&
        tile.radius < radius * 1.52
      )
    }
    if (fresh || !fits(queued || waiting || current?.tile)) {
      const data = {
        centre: point.slice(),
        radius,
        skirt,
        serial: ++serial,
        chart: fresh ? c.chart : queued?.chart,
      }
      if (waiting) queued = data
      else request(data)
    }
    if (!current || (waiting && !fits(current.tile))) return
    const frame = reliefFrame(current.tile, view, yaw, elevation, lift)
    const ratio = Math.min(saver ? 1 : 1.75, dpr, Math.sqrt(2480000 / (w * h)))
    const key = [point[0], point[1], w, h, ratio, metres, yaw, elevation, lift].join('/')
    if (key !== last) {
      last = key
      const u = Math.max(1, Math.floor(w * ratio)),
        v = Math.max(1, Math.floor(h * ratio))
      if (canvas.width !== u || canvas.height !== v) gfx.setSize(u, v, false)
      const width = w * metres,
        height = h * metres
      const dist = Math.max(span * 3.3, current.tile.high - current.tile.low + current.tile.skirt * 1.53, 160)
      Object.assign(eye, {
        left: -width / 2,
        right: width / 2,
        top: height / 2,
        bottom: -height / 2,
        near: 0.01,
        far: dist * 2.1,
      })
      const target = new T.Vector3(...frame.target)
      eye.position
        .set(...frame.direction)
        .multiplyScalar(dist)
        .add(target)
      eye.lookAt(target)
      eye.updateProjectionMatrix()
      scene.fog.near = dist - 0.285 * span
      scene.fog.far = dist + (c.chart.air > 0.2 ? 1.56 : 2.55) * span
      current.mirror?.expose(gfx, scene, eye, target, Math.ceil(u / 2), Math.ceil(v / 2))
      gfx.render(scene, eye)
    }
    ctx.drawImage(canvas, 0, 0, w, h)
    compass(ctx, frame)
    return frame
  }
  return {
    draw,
    dispose() {
      if (closed) return
      closed = true
      canvas.removeEventListener('webglcontextlost', fail)
      terrain.terminate()
      current?.dispose()
      waiting = queued = loading = current = null
      cover.dispose()
      shadow.dispose()
      scene.clear()
      gfx.dispose()
      gfx.forceContextLoss()
    },
  }
}
