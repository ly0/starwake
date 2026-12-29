import * as T from 'three'

// 3 m cockpit clearance and a 300 km citadel in one draw. A conventional
// 24 bit buffer with this range can round two walls hundreds of metres
// apart to the same value. Keep picking, starmaps, shadow maps, lens
// flares and the cloak's resolved depth in their original coordinates.
// Only the actual orbital colour pass uses floating point reversed Z.
export function orbitalDepth(renderer, world) {
  const depth = renderer.state?.buffers?.depth
  const active = !!(
    world &&
    depth?.setReversed &&
    depth?.getReversed &&
    renderer.extensions?.has('EXT_clip_control')
  )
  const gl = active && renderer.getContext()
  const levels = active && gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, gl.SAMPLES)
  const camera = new T.PerspectiveCamera()
  function supports(samples) {
    return active && (!samples || levels?.includes(samples))
  }
  function reversed(scene, view, enabled) {
    return enabled && scene === world && view.isPerspectiveCamera && !view.parent && active
  }
  // Three bakes the current depth convention into its program key,
  // including the programs submitted by compileAsync.
  function submit(scene, view, object) {
    const previous = depth.getReversed()
    try {
      depth.setReversed(true)
      depth.setClear(1)
      if (object) return renderer.compileAsync(object, view, scene)
      renderer.render(scene, view)
      return true
    } finally {
      depth.setReversed(previous)
      depth.setClear(1)
    }
  }
  function compile(object, scene, view, enabled) {
    if (reversed(scene, view, enabled)) return submit(scene, view, object)
    return renderer.compileAsync(object, view, scene)
  }
  function draw(scene, view, enabled) {
    if (!reversed(scene, view, enabled)) {
      renderer.render(scene, view)
      return false
    }
    // The renderer sets reversedDepth when binding the first material.
    // A copied projection must then be recomputed on every subsequent
    // draw, even if a different lens was used on the last frame.
    camera.copy(view, false)
    if (camera.reversedDepth) camera.updateProjectionMatrix()
    return submit(scene, camera)
  }
  return { supports, draw, compile }
}

// Direct / power-saving output uses the canvas' native 24 bit depth.
// Increase the near distance only if no foreground actor is at risk.
// Keep the near field on small ships and close-ups. A sphere of radius
// 'near * corner' encloses the asymmetric near rectangle.
export function clearDepth(view, ship, length, actors) {
  const corner = Math.hypot(
    1,
    (1 + Math.abs(view.projectionMatrix.elements[8])) / view.projectionMatrix.elements[0],
    (1 + Math.abs(view.projectionMatrix.elements[9])) / view.projectionMatrix.elements[5],
  )
  const eye = view.position
  const min = 0.003
  let gap = Math.min(0.36 * corner, eye.distanceTo(ship.position) - length * 1.25)
  if (gap <= min * corner) return min
  for (const actor of actors.values()) {
    const obj = actor.obj
    if (!obj.visible) continue
    const distance = eye.distanceTo(obj.position)
    const radius = actor.model >= 0 ? obj.scale.x * 1.25 : obj.scale.x
    gap = Math.min(gap, distance - radius)
    if (gap <= min * corner) return min
  }
  return Math.max(min, (gap * 0.48) / corner)
}
