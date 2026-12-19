import * as T from 'three'
import { wingPaths, lineupAt, bearingFor, wingBounds, formationView } from './lineup.js'
import { courseTangent } from './endpoints.js'

const vec = () => new T.Vector3()
function tangent(out, path, t) {
  const [x, y, z] = courseTangent(path, t)
  return out.set(x, z, y).normalize()
}
export function flightWing(canvas, scene, actors, make, release) {
  let path, all, source, look, signature
  const owned = new Map()
  const near = vec(),
    direction = vec(),
    forward = vec()
  const basis = new T.Quaternion(),
    aligned = new T.Quaternion()
  function clear() {
    if (!path) return
    for (const obj of owned.values()) release(obj)
    owned.clear()
    path = all = source = look = signature = null
    delete canvas.dataset.formation
    delete canvas.dataset.formationEye
  }
  function draw(s, cam, ship, t, transfer, phase, w, h, cinema, control) {
    const next = transfer?.path
    if (!next || !s.self.wing) return clear()
    if (path !== next) {
      clear()
      path = next
    }
    if (source !== s.scene) {
      source = s.scene
      all = wingPaths(s, path)
      const key = all.map((q) => q.id).join('/')
      if (key !== signature) {
        look = bearingFor(all, path)
        signature = key
        for (const [id, obj] of owned)
          if (!all.some((q) => q.id === id)) {
            release(obj)
            owned.delete(id)
          }
      }
    }
    const group = lineupAt(all, path, transfer.fraction)
    if (group.length < 2 || !group.some((q) => q.me)) return clear()
    const slot = (c) => (c.me ? ship : actors.get(c.id)?.obj || owned.get(c.id))
    const transit = transfer.fraction
    forward.set(1, 0, 0).applyQuaternion(ship.quaternion)
    basis.setFromUnitVectors(tangent(direction, path, transit), forward)
    for (const q of group) {
      if (q.me) continue
      let obj = slot(q)
      if (!obj) {
        obj = make(q.e, s.catalog)
        obj.rotation.order = 'YZX'
        owned.set(q.id, obj)
        scene.add(obj)
      }
      near.fromArray(q.rel).applyQuaternion(basis)
      obj.position.copy(ship.position).add(near)
      obj.visible = near.lengthSq() < 400 * 400
      if (!obj.visible) continue
      tangent(direction, q.track, transit).applyQuaternion(basis)
      aligned.setFromUnitVectors(forward, direction)
      obj.quaternion.copy(ship.quaternion).premultiply(aligned)
      const surface = obj.userData.solid.userData
      surface.setFit(0, q.e.livery || 0)
      if (!s.saver) surface.inspect?.()
      obj.userData.animate(t, 1)
    }
    const live =
      control &&
      phase > 0.18 &&
      phase < 0.81 &&
      Math.min(transfer.travelled, transfer.remaining) > 2500
    if (live) {
      const box = wingBounds(w, h, cinema, !document.getElementById('flightStrip').hidden)
      const { aim, view, range, ox, oy, fov } = formationView(group, look, w, h, box)
      near.fromArray(aim).applyQuaternion(basis).add(ship.position)
      direction.fromArray(view).applyQuaternion(basis)
      cam.position.copy(near).addScaledVector(direction, -range)
      cam.up.set(0, 1, 0).applyQuaternion(basis)
      cam.lookAt(near)
      cam.up.set(0, 1, 0)
      cam.fov = fov
      cam.setViewOffset(w, h, w / 2 - ox, h / 2 - oy, w, h)
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      const photo = group
        .flatMap((q) => {
          near.copy(slot(q).position).project(cam)
          return [((near.x + 1) * w) / 2, ((1 - near.y) * h) / 2, near.z]
        })
        .map((n) => n.toFixed(5))
        .join(' ')
      if (canvas.dataset.formationEye !== photo) canvas.dataset.formationEye = photo
    } else if (canvas.dataset.formationEye) delete canvas.dataset.formationEye
    const values = group.map((q) => Math.hypot(...q.rel).toFixed(5)).join(' ')
    if (canvas.dataset.formation !== values) canvas.dataset.formation = values
  }
  return { draw, clear }
}
