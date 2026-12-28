// One small preview renderer shared across orders. The briefing and the
// live grid share the same Blender meshes, bearings and material library.
// Closing the dialog releases the cached actor and stops drawing.
import * as T from 'three'
import { postCasting } from './portcast.js'

let preview
function viewport(){
  if (preview && !preview.getContext().isContextLost()) return preview
  const canvas = document.createElement('canvas')
  const opts = { alpha: true, antialias: true, powerPreference: 'low-power' }
  const context = canvas.getContext('webgl2', opts)
  if (!context) return null
  const r = new T.WebGLRenderer({ canvas, context, ...opts })
  r.setClearColor(0x000000, 0)
  r.toneMapping = T.ACESFilmicToneMapping
  r.toneMappingExposure = 1.31
  preview = r
  return r
}
export function viewCitadel(stage, variant) {
  const renderer = viewport()
  if (!renderer) return
  const canvas = renderer.domElement
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1,1,1,-1,0.03,12)
  const art = postCasting({ kind:'habitat', variant }, 1)
  const sun = (color, power, x, y, z) => {
    const lamp = new T.DirectionalLight(color,power)
    lamp.position.set(x,y,z)
    scene.add(lamp)
  }
  scene.add(art, new T.HemisphereLight(0xf1fbff,0xb8c9fc,1.4))
  sun(0xffdda3,3.6,-4,5,3)
  sun(0x8acbff,4,4,1,-2)
  sun(0xff9050,1.8,1,-2,1)
  let raf = 0, last = -Infinity, angle = 0, tilt = 0, drag, size = 0, ready = false
  art.userData.loaded.then(() => { last = -Infinity })
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const resize = () => {
    const pixels = Math.min(600, Math.max(128, Math.ceil(stage.clientWidth*Math.min(2,devicePixelRatio*1.5))))
    if (size !== pixels) {
      size = pixels
      renderer.setSize(size,size,false)
      last = -Infinity
    }
  }
  const turn = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    angle = drag.angle - (e.clientX - drag.x) * .014
    tilt = Math.max(-1.31,Math.min(1.31,drag.tilt+(e.clientY-drag.y)*.012))
    last = -Infinity
  }
  const press = (e) => {
    if (!ready || drag || e.button !== 0) return
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, angle, tilt }
    canvas.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  const drop = (e) => {
    if (drag?.id === e.pointerId) drag = null
  }
  function animate(t){
    if (!stage.isConnected || art.userData.cast === -1) return
    raf = requestAnimationFrame(animate)
    if (document.hidden || !art.userData.cast) return
    if (ready && (t-last < 50 || (motion.matches && last>0))) return
    if (!ready) {
      const [x,y,z] = art.userData.eye || [3.2,-6.9,2.7]
      angle = Math.atan2(x,-y)
      tilt = Math.atan2(z,Math.hypot(x,y))
      ready = true
      resize()
    }
    last = t
    const c = Math.cos(tilt)
    camera.position.set(Math.sin(angle)*c,Math.sin(tilt),Math.cos(angle)*c).multiplyScalar(4)
    camera.lookAt(0,0,0)
    art.userData.read(null, motion.matches)
    art.userData.animate(t/1000,0)
    renderer.render(scene,camera)
    if (stage.dataset.mode !== 'solid') {
      stage.dataset.mode = 'solid'
      stage.dataset.variant = art.userData.cast
      stage.title = '拖动查看城塞外形。视角不影响航向。'
    }
  }
  stage.append(canvas)
  stage.dataset.mode='plate'
  canvas.addEventListener('pointerdown', press)
  canvas.addEventListener('pointermove', turn)
  canvas.addEventListener('lostpointercapture', drop)
  raf = requestAnimationFrame(animate)
  const close = () => {
    cancelAnimationFrame(raf)
    canvas.removeEventListener('pointerdown', press)
    canvas.removeEventListener('pointermove', turn)
    canvas.removeEventListener('lostpointercapture', drop)
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id)
    drag = null
    canvas.remove()
    scene.remove(art)
    art.userData.release()
    renderer.renderLists.dispose()
  }
  return { close, resize }
}
