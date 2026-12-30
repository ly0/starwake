// The draw camera is in the lander's moving tangent frame. The mirror
// uses the same asymmetric film plane and clips the submerged half space.
// Both renderers sample this one live image before the whitecaps and spray.
import * as T from 'three'
import { apronLens } from './rainmirror.js'

export const waterOverscan = 1.22

export function waterResolution(width, height, high) {
  const scale = Math.min(high ? 0.64 : 0.42, Math.sqrt((high ? 302400 : 147456) / (width * height)))
  return [Math.max(1, Math.floor(width * scale)), Math.max(1, Math.floor(height * scale))]
}

// Bounding volumes can see a sea behind an entire hillside. Ask whether
// any water samples passed the real depth test. Never wait for the GPU.
// Keep probing even when the reflection was skipped. Discard stale
// answers on cuts, rapid flight, lens changes and viewport resizes.
function waterVisibility(renderer, surface, radius) {
  const gl = renderer.getContext()
  const kind = gl.ANY_SAMPLES_PASSED
  const pending = []
  const free = []
  const before = surface.material.onBeforeRender
  let current, last, armed
  let index = 0
  function reset() {
    free.length = pending.length = 0
    last = current = undefined
    armed = false
  }
  renderer.domElement.addEventListener('webglcontextlost', reset)
  function test(camera, at, height) {
    index++
    if (gl.isContextLost()) return false
    armed = false
    while (pending.length && gl.getQueryParameter(pending[0].handle, gl.QUERY_RESULT_AVAILABLE)) {
      if (last) free.push(last)
      last = pending.shift()
      last.wet = gl.getQueryParameter(last.handle, gl.QUERY_RESULT)
    }
    if (pending.length < 3) {
      const slot = free.pop() || {
        handle: gl.createQuery(),
        here: new T.Vector3(),
        rotation: new T.Quaternion(),
      }
      if (slot.handle) {
        slot.here.copy(camera.position)
        slot.rotation.copy(camera.quaternion)
        slot.eye = height + camera.position.y
        slot.lat = at[0]
        slot.lon = at[1]
        slot.zoom = camera.projectionMatrix.elements[5]
        slot.shift = camera.projectionMatrix.elements[8]
        slot.width = renderer.domElement.width
        slot.height = renderer.domElement.height
        slot.index = index
        current = slot
        armed = true
      }
    }
    return (
      !last ||
      last.wet ||
      index - last.index > 4 ||
      Math.abs(last.lat - at[0]) * radius > 3 ||
      Math.abs(last.lon - at[1]) * radius > 3 ||
      Math.abs(last.eye - height - camera.position.y) > 2 ||
      last.here.distanceToSquared(camera.position) > 9 ||
      Math.abs(last.rotation.dot(camera.quaternion)) < 0.9992 ||
      last.zoom !== camera.projectionMatrix.elements[5] ||
      last.shift !== camera.projectionMatrix.elements[8] ||
      last.width !== renderer.domElement.width ||
      last.height !== renderer.domElement.height
    )
  }
  surface.material.onBeforeRender = function (...args) {
    before.apply(this, args)
    if (!armed || renderer.getRenderTarget()) return
    gl.beginQuery(kind, current.handle)
    armed = false
  }
  function finish() {
    if (!current) return
    if (armed) free.push(current)
    else {
      gl.endQuery(kind)
      pending.push(current)
    }
    current = undefined
    armed = false
  }
  return {
    test,
    finish,
    dispose() {
      finish()
      renderer.domElement.removeEventListener('webglcontextlost', reset)
      surface.material.onBeforeRender = before
      if (last) free.push(last)
      for (const slot of pending.concat(free)) gl.deleteQuery(slot.handle)
      reset()
    },
  }
}

export function waterMirror(renderer, c, ring, air, omit) {
  const surface = ring.surface
  if (!surface || (c.terrain !== 0 && c.terrain !== 7)) return
  const { material } = surface
  const { waterImage, waterPlane, waterScreen } = material.uniforms
  const { mirror, aim, screen } = apronLens({
    radius: 6700,
    distance: 14000,
    ceiling: 1860,
    offset: 0,
    overscan: waterOverscan,
  })
  const flat = new T.Matrix4()
  const point = new T.Vector3()
  const savedRay = new T.Matrix3()
  const lens = new T.Matrix3()
  const hidden = []
  const u = air.uniforms
  const strength = waterPlane.value
  const samples = waterVisibility(renderer, surface, c.R)
  let target
  // Keep inactive worlds, dry passes and sub-surface cameras cheap.
  function prepare(cam, at, height, high, presentation) {
    strength.set(0, 0, 0, 0)
    cam.userData.waterCoverage = 0
    surface.mirror = null
    if (height + cam.position.y > 4900 || material.uniforms.filmOpacity.value < 0.001) return
    const level = c.channels || c.spring ? c.surface(at).water : 0
    const above = height + cam.position.y - level
    if (above <= 0.11 || above >= 1850 || !ring.shoreline.visible(cam, 5800)) return
    point.set(0, level - height, 0)
    if (!aim(cam, point, flat) || !samples.test(cam, at, height)) return
    const { width, height: rows } = renderer.domElement
    const [w, h] = waterResolution(width, rows, high)
    if (!target) {
      target = new T.WebGLRenderTarget(w, h)
      target.texture.name = 'Shore / reflected daylight'
    } else if (w !== target.width || h !== target.height) target.setSize(w, h)
    const fade =
      T.MathUtils.smoothstep(above, 0.11, 1.27) * (1 - T.MathUtils.smoothstep(above, 796, 1850))
    strength.set(level, fade, fade * (1 - presentation), height)
    cam.userData.waterCoverage = fade
    waterImage.value = target.texture
    waterScreen.value.copy(screen)
    surface.mirror = target.texture
    return mirror
  }
  function reflect(scene, sky, clouds, high) {
    if (!surface.mirror) return
    const prior = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace()
    const mip = renderer.getActiveMipmapLevel()
    const shadow = renderer.shadowMap
    const automatic = shadow.autoUpdate,
      update = shadow.needsUpdate
    const was = material.visible,
      height = u.heightEye.value
    const p = mirror.projectionMatrix.elements
    savedRay.copy(u.lookRay.value)
    try {
      // Never recurse through the lake, the submerged reef or a HUD.
      // Leave the station, industry, relief, ships and living canopy in place.
      material.visible = false
      for (const node of omit) {
        if (node?.visible) {
          node.visible = false
          hidden.push(node)
        }
      }
      shadow.autoUpdate = shadow.needsUpdate = false
      renderer.setRenderTarget(target)
      renderer.clear()
      lens.set(1 / p[0], 0, -p[8] / p[0], 0, 1 / p[5], -p[9] / p[5], 0, 0, 1)
      u.lookRay.value.setFromMatrix4(mirror.matrixWorld).multiply(lens)
      // View the sky from the surface. A ray through the planet from
      // the virtual eye would otherwise put the seafloor in the sky.
      u.heightEye.value = strength.x + 0.1
      u.reflectedSky.value = true
      renderer.render(sky, mirror)
      clouds.paint(renderer, mirror, high)
      u.heightEye.value = height
      u.reflectedSky.value = false
      ring.shoreline.render(renderer, scene, mirror)
    } finally {
      renderer.setRenderTarget(prior, face, mip)
      for (const node of hidden) node.visible = true
      hidden.length = 0
      material.visible = was
      shadow.autoUpdate = automatic
      shadow.needsUpdate = update
      u.lookRay.value.copy(savedRay)
      u.heightEye.value = height
      u.reflectedSky.value = false
    }
  }
  function dispose() {
    surface.mirror = waterImage.value = null
    samples.dispose()
    target?.dispose()
    target = null
  }
  return { prepare, reflect, finish: samples.finish, dispose }
}
