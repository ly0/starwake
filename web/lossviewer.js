import * as T from 'three'
import { hull } from './hulls.js'
import { shipModel } from './shipkeys.js'
import { wreckage } from './wreckage.js'
import { capsuleClass } from './capspec.js'

// A separate camera and light rig, using leased flight geometry. Render on
// demand only. Opening the report never pauses or redirects the flight view.
export function lossViewer() {
  const canvas = document.createElement('canvas')
  const opts = { alpha: true, antialias: true, powerPreference: 'low-power' }
  const gl = canvas.getContext('webgl2', opts)
  if (!gl) return null
  const renderer = new T.WebGLRenderer({ canvas, context: gl, ...opts })
  renderer.setClearColor(0, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.14
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.01, 80)
  function light(point, c, power) {
    const key = new T.DirectionalLight(c, power)
    key.position.fromArray(point)
    scene.add(key)
  }
  light([4, 6, 3], 0xfff3dc, 3.29)
  light([-5, 2, 1], 0xff924f, 1.9)
  light([0, -3, 2], 0x8bd1ff, 0.94)
  light([1, 2, -4], 0x9ad8ff, 4.25)
  scene.add(new T.HemisphereLight(0xd9edff, 0x344e70, 1.11))
  let object,
    yaw,
    pitch,
    zoom,
    initialZoom = 1,
    active,
    drag,
    frame,
    lost = false
  const observe = new ResizeObserver(render)
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '三维舰体 · 拖动或方向键旋转，滚轮缩放，双击复位')
  function reset() {
    yaw = -0.42
    pitch = 0.253
    zoom = initialZoom
    render()
  }
  function render() {
    if (!active || !object || lost || frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (!active || !object || lost) return
      const w = active.clientWidth,
        h = active.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      pitch = T.MathUtils.clamp(pitch, -1.45, 1.45)
      zoom = T.MathUtils.clamp(zoom, 0.56, 2.83)
      const r = Math.max(1.38, 2.49 / camera.aspect) / zoom
      camera.position
        .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
        .multiplyScalar(r)
      camera.lookAt(0, 0, 0)
      renderer.render(scene, camera)
      active.classList.add('ready')
    })
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || drag) return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch }
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (e.pointerId !== drag?.id) return
    yaw = drag.yaw - (e.clientX - drag.x) * 0.011
    pitch = drag.pitch + (e.clientY - drag.y) * 0.011
    render()
  }
  canvas.onlostpointercapture = () => {
    drag = null
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom *= Math.exp(-e.deltaY * 0.0013)
      render()
    },
    { passive: false },
  )
  canvas.ondblclick = reset
  canvas.onkeydown = (e) => {
    switch (e.key) {
      case 'ArrowLeft':
        yaw += 0.22
        break
      case 'ArrowRight':
        yaw -= 0.22
        break
      case 'ArrowUp':
        pitch += 0.17
        break
      case 'ArrowDown':
        pitch -= 0.17
        break
      case 'Home':
        reset()
        break
      case '+':
      case '=':
        zoom *= 1.175
        break
      case '-':
        zoom /= 1.175
        break
      default:
        return
    }
    e.preventDefault()
    render()
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    lost = true
    active?.classList.remove('ready')
  })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    render()
  })
  function leave() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    drag = null
    observe.disconnect()
    active?.classList.remove('ready')
    active = null
    canvas.remove()
    if (!object) return
    scene.remove(object)
    object.userData.release?.()
    renderer.renderLists.dispose()
    object = null
  }
  async function show(node, record, length, broken) {
    leave()
    if (!node) return
    const wreck = broken && record.hull !== capsuleClass && record.wreck
    const e = {
      id: 'frame-' + Number(record.wreck || 0).toString(36),
      ttl: 7185,
      kind: 'wreck',
      class: record.hull,
    }
    const art = wreck ? wreckage(e, length) : hull(shipModel(record.hull), true)
    object = art
    if (!wreck) art.scale.setScalar(0.1)
    art.userData.animate?.(15, 0)
    const ready = await art.userData.detail
    if (art !== object) return
    if (!ready) {
      leave()
      return
    }
    initialZoom = record.hull === capsuleClass ? 0.765 : 1
    active = node
    scene.add(art)
    node.append(canvas)
    observe.observe(node)
    reset()
    if ((await art.userData.inspect()) && art === object) {
      art.userData.animate?.(15, 0)
      render()
    }
  }
  return { leave, show, reset }
}
