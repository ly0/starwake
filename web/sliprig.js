import * as T from 'three'
import { mountGate } from './gateaxis.js'

// Borrow just the rigid mesh. The actor, local traffic, picks, nameplates
// and any live effects belong exclusively to the server's current grid.
// Before a grid handoff or model eviction the original hierarchy is restored.
export function projectRange(distance) {
  return 160 / Math.max(160, distance)
}
export function slipRig(scene, canvas, take) {
  const group = new T.Group(),
    delta = new T.Vector3()
  let source, site
  group.visible = false
  scene.add(group)
  function release() {
    if (!source) return
    const rig = source.userData.solid
    if (rig.userData.farField) rig.userData.farField.value = 0
    source.add(rig)
    source = null
    site = null
    group.visible = false
    delete canvas.dataset.flyby
    delete canvas.dataset.flyKm
    delete canvas.dataset.inboundCast
  }
  function draw(shot, cam, center, catalog, t) {
    if (!shot?.site || !Number.isFinite(shot.distance) || shot.distance > 6000) return release()
    if (site !== shot.site) {
      release()
      site = shot.site
      source = take(site, catalog)
      source.userData.solid.userData.wave?.set(-1, -1, 0)
      group.add(source.userData.solid)
      if (site.axis) mountGate(group, site.axis)
      else group.rotation.set(0, site.yaw, 0)
      group.visible = true
      canvas.dataset.flyby = [site.id, site.way, shot.departing ? 'out' : 'in'].join('/')
    }
    // The scene's depth buffer ends at 420 km. Beyond 160 km scale
    // the COMPLETE view vector and geometry by the same factor, about
    // the eye, preserving every projected corner of the distant mesh.
    group.position.copy(center).add(delta.fromArray(shot.shift))
    const distance = group.position.distanceTo(cam.position)
    const k = projectRange(distance)
    group.scale.copy(source.scale).multiplyScalar(k)
    if (k < 1) group.position.lerpVectors(cam.position, group.position, k)
    const data = source.userData.solid.userData
    if (data.farField) data.farField.value = T.MathUtils.smoothstep(distance, 19, 47)
    if (site.citadel) {
      // Hide the loading proxy. The same compiled mesh becomes the local
      // actor on the first actual update of the destination grid.
      group.visible = data.cast > 0
      canvas.dataset.inboundCast = String(data.cast || 0)
    }
    source.userData.solid.userData.animate?.(t, 0)
    canvas.dataset.flyKm = shot.distance.toFixed(3)
  }
  return { draw, release }
}
