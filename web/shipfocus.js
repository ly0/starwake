// Local ships are drawn in kilometres. Use their length projected into
// the active lens, not distance to our pilot, to choose the assembly.
// Explicit subjects keep priority during a pan, with the camera offset
// for the HUD and when the user has selected low power rendering.
import { Vector3, Sphere, Frustum } from 'three'

export function shipFocus() {
  const point = new Vector3()
  const bound = new Sphere(point),
    lens = new Frustum()
  const candidates = []
  const visible = []
  return function resolve(actors, cam, height, subject, partner, saver, preview = false) {
    if (preview && saver) return
    const matrix = cam.projectionMatrix.elements
    lens.setFromProjectionMatrix(cam.projectionMatrix)
    const focal = 0.5 * height * matrix[5]
    candidates.length = visible.length = 0
    for (const [id, actor] of actors) {
      if (actor.model < 0) continue
      const obj = actor.obj
      const surface = obj.userData.solid.userData
      if (!surface.inspect) continue
      const pin = id === subject || id === partner
      const length = obj.scale.x
      const radius = 0.72 * length
      // A second, future lens may ask for the next asset. Its ranking
      // must not affect the current LOD, damage marks or engine state.
      const row = preview ? { surface } : actor
      row.focusRank = 0
      if (!preview) visible.push(actor)
      if (!obj.visible) continue
      if (pin) {
        row.focusRank = id === subject ? 2e7 : 1e7
      } else {
        if (saver) continue
        point.copy(obj.position).applyMatrix4(cam.matrixWorldInverse)
        const depth = -point.z
        const size = (length * focal) / Math.max(depth, cam.near)
        if (size < (actor.inFocus ? 74 : 108)) continue
        // All six camera-space planes can change with setViewOffset.
        bound.radius = radius
        if (!lens.intersectsSphere(bound)) continue
        row.focusRank = Math.min(1e6, size * (actor.inFocus ? 1.23 : 1))
      }
      candidates.push(row)
    }
    // Bound the number of simultaneous close meshes and engine plumes
    // even when a crowded receive sphere passes through the camera.
    if (candidates.length > 6) {
      candidates.sort((a, b) => b.focusRank - a.focusRank)
      for (let i = 6; i < candidates.length; i++) candidates[i].focusRank = 0
    }
    if (preview) {
      for (const row of candidates) {
        if (row.focusRank && row.surface.prefetch?.()) break
      }
      return
    }
    for (const actor of visible) {
      const surface = actor.obj.userData.solid.userData
      actor.inFocus = actor.focusRank > 0
      if (actor.inFocus) surface.inspect()
      else surface.standOff()
    }
  }
}
