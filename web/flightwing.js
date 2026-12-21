import * as T from 'three'
import { wingBrackets } from './wingbrackets.js'
import { wingPaths, lineupAt, bearingFor, wingBounds, formationView } from './lineup.js'
import { courseTangent } from './endpoints.js'

const vec = () => new T.Vector3()
function tangent(out, path, t) {
  const [x, y, z] = courseTangent(path, t)
  return out.set(x, z, y).normalize()
}
export function flightWing(canvas, scene, actors, make, release) {
  let path, all, source, look, signature
  const numbers = wingBrackets(canvas)
  const local = vec(),
    dest = vec(),
    lens = new T.Quaternion(),
    inverse = new T.Quaternion()
  const owned = new Map()
  const near = vec(),
    direction = vec(),
    forward = vec()
  const basis = new T.Quaternion(),
    aligned = new T.Quaternion()
  function clear() {
    if (!path) return
    numbers.clear()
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
      obj.visible = Boolean(s.self.wing.formation) || near.lengthSq() < 400 * 400
      if (!obj.visible) continue
      tangent(direction, q.track, transit).applyQuaternion(basis)
      aligned.setFromUnitVectors(forward, direction)
      obj.quaternion.copy(ship.quaternion).premultiply(aligned)
      const surface = obj.userData.solid.userData
      surface.setFit(0, q.e.livery || 0)
      if (!s.saver) surface.inspect?.()
      obj.userData.animate(t, 1)
    }
    const custom = !!s.self.wing.formation?.shape
    const feather = custom ? Math.min(0.09, 6 / Math.max(1, s.self.inbound?.ticks || 1)) : 0
    const live =
      control &&
      phase > 0.18 - feather &&
      phase < 0.81 + feather &&
      Math.min(transfer.travelled, transfer.remaining) > 2500
    if (live) {
      const box = wingBounds(w, h, cinema, !document.getElementById('flightStrip').hidden)
      const { aim, view, range, ox, oy, fov } = formationView(group, look, w, h, box)
      near.fromArray(aim).applyQuaternion(basis).add(ship.position)
      direction.fromArray(view).applyQuaternion(basis)
      // Blend in the pilot's camera frame. Interpolating two world-space
      // camera positions directly can send the lens through the ship.
      const weight = feather
        ? Math.min(
            T.MathUtils.smoothstep(phase, 0.18 - feather, 0.18),
            1 - T.MathUtils.smoothstep(phase, 0.81, 0.81 + feather),
          )
        : 1
      const blend = weight < 1
      const fromFov = cam.fov
      const fromX = cam.view?.enabled ? cam.view.offsetX : 0
      const fromY = cam.view?.enabled ? cam.view.offsetY : 0
      if (blend) {
        lens.copy(cam.quaternion)
        local.copy(cam.position).sub(ship.position).applyQuaternion(inverse.copy(lens).invert())
      }
      cam.position.copy(near).addScaledVector(direction, -range)
      cam.up.set(0, 1, 0).applyQuaternion(basis)
      cam.lookAt(near)
      cam.up.set(0, 1, 0)
      if (blend) {
        dest.copy(cam.position).sub(ship.position).applyQuaternion(inverse.copy(cam.quaternion).invert())
        const r0 = local.length(),
          r1 = dest.length()
        const radius = Math.exp(
          T.MathUtils.lerp(Math.log(Math.max(r0, 0.001)), Math.log(Math.max(r1, 0.001)), weight),
        )
        cam.quaternion.copy(lens.slerp(cam.quaternion, weight))
        local.normalize().lerp(dest.normalize(), weight).setLength(radius).applyQuaternion(cam.quaternion)
        cam.position.copy(ship.position).add(local)
      }
      cam.fov = T.MathUtils.lerp(fromFov, fov, weight)
      if (custom) cam.far = Math.max(cam.far, range * 1.6 + 32)
      cam.setViewOffset(
        w,
        h,
        T.MathUtils.lerp(fromX, w / 2 - ox, weight),
        T.MathUtils.lerp(fromY, h / 2 - oy, weight),
        w,
        h,
      )
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      if (blend) {
        numbers.clear()
        if (canvas.dataset.formationEye) delete canvas.dataset.formationEye
      } else {
        const points = group.flatMap((q) => {
          near.copy(slot(q).position).project(cam)
          return [((near.x + 1) * w) / 2, ((1 - near.y) * h) / 2, near.z]
        })
        if (custom && !cinema) numbers.paint(s, group, points, cam, w, h)
        else numbers.clear()
        const photo = points.map((n) => n.toFixed(5)).join(' ')
        if (canvas.dataset.formationEye !== photo) canvas.dataset.formationEye = photo
      }
    } else {
      numbers.clear()
      if (canvas.dataset.formationEye) delete canvas.dataset.formationEye
    }
    const values = group.map((q) => Math.hypot(...q.rel).toFixed(5)).join(' ')
    if (canvas.dataset.formation !== values) canvas.dataset.formation = values
  }
  return { draw, clear }
}
