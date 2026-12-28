// Render the same local +Z and installed materials used by orbit.js.
// Each model is drawn to its own transparent tile. The distance grid
// itself never takes its scale from the enlarged identification tiles.
import * as T from 'three'
import { postCasting } from './portcast.js'
import { initialYaw } from './proportions.js'
let engine
function device() {
  if (engine && !engine.getContext().isContextLost()) return engine
  const canvas = document.createElement('canvas')
  const flags = { alpha: true, antialias: true, powerPreference: 'low-power' }
  const context = canvas.getContext('webgl2', flags)
  if (!context) return null
  const out = new T.WebGLRenderer({ canvas, context, ...flags })
  out.setClearColor(0, 0)
  out.setSize(320, 320, false)
  out.toneMapping = T.ACESFilmicToneMapping
  out.toneMappingExposure = 1.35
  engine = out
  return out
}

export function castingTiles(canvas, refresh) {
  const painter = device()
  if (!painter) return { paint: () => false, close() {} }
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.03, 11)
  const space = new T.Scene()
  space.add(new T.HemisphereLight(0xedfaff, 0x889ac4, 1.8))
  for (const [tone, n, x, y, z] of [
    [0xffe5bb, 4.2, -2, 4, 3],
    [0x80d5ff, 5.6, 3, 1, -3],
    [0xe79162, 2, -1, -4, 2],
  ]) {
    const light = new T.DirectionalLight(tone, n)
    light.position.set(x, y, z)
    space.add(light)
  }
  const models = new Map()
  let frame = 0,
    updated = 0
  function load() {
    frame = 0
    if (!canvas.isConnected) return
    let pending = false,
      changed = false
    for (const part of models.values()) {
      const state = part.model.userData.cast
      if (!state) pending = true
      if (state > 0 && !part.live) {
        part.live = true
        changed = true
      }
    }
    if (changed) {
      updated = 0
      refresh()
    }
    if (pending) frame = requestAnimationFrame(load)
  }
  const make = (variant) => {
    const model = postCasting({ variant, kind: 'habitat', machinery: 'standby' }, 1)
    const tile = document.createElement('canvas')
    tile.width = tile.height = 320
    const current = { model, tile }
    model.userData.loaded.then(() => {
      if (models.get(variant) !== current || !current.live || !canvas.isConnected) return
      current.key = null
      refresh()
    })
    if (!frame) frame = requestAnimationFrame(load)
    return current
  }
  function paint(ctx, variant, face, yaw, angle, x, y, width) {
    if (!models.has(variant)) {
      // A single plan can be inspected relative to many different structures.
      // Keep the GPU working set bounded even during long sessions.
      if (models.size > 5) {
        const [id, part] = models.entries().next().value
        part.model.userData.release()
        models.delete(id)
      }
      models.set(variant, make(variant))
    }
    const part = models.get(variant)
    if (!part.live || painter.getContext().isContextLost()) return false
    const { model, tile } = part
    const key = [yaw, angle, face?.[0], face?.[1]].join('/')
    if (key !== part.key || performance.now() - updated > 3000) {
      const co = Math.cos(angle)
      camera.position.set(Math.sin(yaw) * co, Math.sin(angle), Math.cos(yaw) * co).multiplyScalar(4)
      camera.lookAt(0, 0, 0)
      if (face?.[0])
        model.rotation.set((-face[1] * Math.PI) / 18000, Math.PI - (face[0] * Math.PI) / 18000, 0, 'YXZ')
      else model.rotation.set(0, variant >= 5332 && variant <= 5345 ? initialYaw : 0, 0)
      space.add(model)
      model.userData.read(null, true)
      model.userData.animate(0, 0)
      painter.render(space, camera)
      const c = tile.getContext('2d')
      c.clearRect(0, 0, 320, 320)
      c.drawImage(painter.domElement, 0, 0)
      space.remove(model)
      part.key = key
      updated = performance.now()
    }
    ctx.drawImage(tile, x - width / 2, y - width / 2, width, width)
    return true
  }
  return {
    paint,
    apertures: (id) => models.get(id)?.model.userData.ports,
    close() {
      cancelAnimationFrame(frame)
      for (const part of models.values()) part.model.userData.release()
      models.clear()
      painter.renderLists.dispose()
    },
  }
}
