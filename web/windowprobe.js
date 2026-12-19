import * as T from 'three'
import { measureGlass } from './glassray.js'

// The measurement lives in berth coordinates, stationary while the
// player looks around. Use the exact camera, including its view offset.
export function windowProbe(scene, cam, view) {
  const ray = new T.Raycaster(),
    point = new T.Vector3(),
    ndc = new T.Vector2()
  const contacts = []
  function clear(local) {
    ray.set(cam.position, local)
    ray.near = cam.near
    ray.far = cam.far
    contacts.length = 0
    ray.intersectObject(view.stars, false, contacts)
    if (!contacts.length) return false
    ray.far = contacts[0].distance - 0.001
    contacts.length = 0
    // Opaque hulls and instanced ribs block the beam. Do not count
    // emissive sprites, dust motes, transparent light shafts or labels.
    scene.traverseVisible((o) => {
      if (contacts.length || !o.isMesh || !o.material.depthWrite) return
      ray.intersectObject(o, false, contacts)
    })
    return !contacts.length
  }
  function read(x, y) {
    const local = new T.Vector3(0, 0, -1)
    if (x != null) {
      ray.setFromCamera(ndc.set(2 * x - 1, 1 - 2 * y), cam)
      local.copy(ray.ray.direction)
    }
    if (!clear(local)) return
    const source = view.skyRay(local)
    if (!source) return
    const { ray: n, field, bodies } = source
    return { local, reading: measureGlass(probe.site, field, bodies, n) }
  }
  function at(hit, width, height) {
    point.copy(cam.position).addScaledVector(hit.local, 5).project(cam)
    if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || Math.abs(point.z) > 1) return
    return { x: (point.x + 1) * width * 0.5, y: (1 - point.y) * height * 0.5 }
  }
  const probe = { read, at, clear, site: null }
  return probe
}
