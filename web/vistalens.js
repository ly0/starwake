// A survey camera shares the flight lens and light rig. Its diagram is static:
// neither the active grid nor an object from another grid is used as scenery.
import * as T from 'three'
import { acquire, magnify, measureDeck } from './macroview.js'
import { registerYard } from './yardlight.js'
import { fieldAt } from './parallax.js'
import { director, portraitWeight } from './skyframe.js'
import { mountGate } from './gateaxis.js'
import { modelOffset } from './proportions.js'
const viewAngle = (width, height) => 51 + Math.round(25 * portraitWeight(width, height))
const radians = Math.PI / 180
const north = new T.Vector3(0, 1, 0)
const V = (...a) => new T.Vector3(...a)
const localVector = (n, local) => V(...n).applyMatrix3(local)
function fieldFrame({ site, old, split, limb }, width, height) {
  const { id, way, axis } = site
  const chart = site.epoch || (old ? 'port' : false)
  const base = fieldAt(id, way, undefined, chart)
  // Reuse a common orientation at both addresses, even when the two
  // baselines subtend different solid angles or have different phases.
  const basis = chart === 'port' ? fieldAt(id, way) : base
  const portrait = portraitWeight(width, height)
  const rot = director(basis, portrait)
  const local = new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(rot))
  const inertial = local.clone().transpose()
  const host = localVector(basis.byKey.get(basis.home).n, local)
  const up = north.clone()
  if (Math.abs(host.dot(up)) > 0.998) up.set(1, 0, 0)
  const aspect = width / height
  const angle = viewAngle(width, height)
  const tangent = Math.tan((angle * radians) / 2)
  // In portrait the sky rises above the facility. The physical focal
  // length stays constant on a given sensor, including at a deep gate.
  const px = (0.43 - 0.36 * portrait) * Math.min(2, aspect) * tangent
  const py = (0.095 + 0.38 * portrait) * tangent
  const mobile = width <= 700
  const short = height <= 540
  const below = Math.min(0.34, (short ? 113 : mobile ? 182 : width <= 930 ? 192 : 214) / height)
  const above = Math.min(0.26, (short ? 57 : mobile ? 128 : 157) / height)
  const bias = T.MathUtils.clamp(-0.015 - 0.24 * portrait, 2 * below - 0.73, 0.73 - 2 * above)
  const focus = V(-(0.34 - 0.31 * portrait) * Math.min(aspect, 2) * tangent, bias * tangent, -1)
  const source = V(px, py, -1).normalize()
  const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(V(), host, up))
  q.multiply(new T.Quaternion().setFromUnitVectors(source, V(0, 0, -1)))
  // Roll the frame around the sightline if the receiver is edge on.
  // This cannot move a gate's axis, planet, or stellar background.
  if (axis) {
    const n = V(...axis.n)
    let best = -1,
      choice
    for (let i = -36; i <= 36; i++) {
      const test = new T.Quaternion().setFromAxisAngle(host, (i * Math.PI) / 36).multiply(q)
      const depth = Math.abs(n.dot(focus.clone().normalize().applyQuaternion(test)))
      const score = Math.min(0.71, depth) - Math.abs(i) * 0.004
      if (score > best) {
        choice = test
        best = score
      }
    }
    q.copy(choice)
  }
  const splitView = split && limb
  if (splitView) {
    // Look along the tangent, slightly above the deck. Preserve the
    // installed orientation and put the sunward end of the yard on the right.
    const { right, sun } = limb
    const normal = sun.clone().cross(right)
    const back = sun.clone().addScaledVector(normal, 0.68).normalize()
    const vertical = back.clone().cross(right)
    q.setFromRotationMatrix(new T.Matrix4().makeBasis(right, vertical, back))
    focus.x = 0
    focus.y = (above - below) * tangent
  }
  const position = V(...modelOffset(site.e))
  // The rigid model's support points are in world km. With a fixed
  // orientation, each edge imposes a linear lower bound on camera range.
  // Fit the default eye once. Never resize a mesh or the sky to make it fit.
  const inverse = q.clone().invert()
  const across = (splitView ? (mobile ? 0.818 : 0.772) : 0.933) * aspect * tangent
  const top = (1 - 2 * above) * tangent
  const bottom = (1 - 2 * below) * tangent
  const pt = V()
  let eye = (site.gate ? 5.7 : 10.8) / Math.min(1, (aspect * 1.12 * tangent) / Math.tan(25.5 * radians))
  if (splitView) eye = 0
  let minimum = 0
  for (const [x, z, y] of site.points) {
    pt.set(x, y, z).applyQuaternion(inverse)
    minimum = Math.max(minimum, pt.length() + 0.15)
    eye = Math.max(
      eye,
      (pt.x + across * pt.z) / (across - focus.x),
      (-pt.x + across * pt.z) / (across + focus.x),
      (pt.y + top * pt.z) / (top - focus.y),
      (-pt.y + bottom * pt.z) / (bottom + focus.y),
    )
  }
  if (splitView) eye = Math.max(1.11 * eye, 1.13 * minimum)
  minimum /= focus.length()
  return { id, way, base, chart, local, inertial, focus, q, position, aspect, angle, eye, minimum }
}

export function cameraFrame(cam, frame, state) {
  const { id, way, base, chart, local, inertial, focus, q, position, aspect } = frame
  cam.aspect = aspect
  cam.fov = frame.angle
  cam.quaternion
    .copy(q)
    .multiply(new T.Quaternion().setFromEuler(new T.Euler(state.pitch, state.yaw, 0, 'YXZ')))
  const d = Math.max(frame.minimum, frame.eye * state.dolly)
  cam.position.copy(focus).applyQuaternion(cam.quaternion).multiplyScalar(-d).add(position)
  // The complete body must remain in the depth range even in a
  // narrow split pane. This only changes clipping, never scale or FOV.
  const bound = frame.minimum * focus.length()
  const center = cam.position.distanceTo(position)
  cam.far = Math.max(420, center + bound + 2)
  cam.near = Math.min(0.18, Math.max(0.003, (center - bound) / 800))
  if (state.inspect) magnify(cam, state.inspect)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld(true)
  // The camera is several km from the beacon. Re-evaluate even the
  // apparent radius at this position, rather than sliding the skybox.
  const delta = cam.position.clone().applyMatrix3(inertial).toArray()
  const origin = base.origin.map((v, i) => v + delta[i])
  const field = fieldAt(id, way, origin, chart)
  if (state.split && state.limb) {
    state.pins = [state.limb.dark, state.limb.light].map((p) => p.point.clone().project(cam))
  }
  return { id, way, instrument: false, local, inertial, field, cloudDetail: 1 }
}
export { fieldFrame, viewAngle }

export function vistaLens(scene, dome, sky, lens, build) {
  const cam = new T.PerspectiveCamera(51, 1, 0.003, 420)
  const sample = new T.Group()
  sample.visible = false
  scene.add(sample)
  const hidden = [],
    models = new Map()
  let frame, mode, key, angle, active
  function take(site, catalog, old) {
    if (active) sample.remove(active)
    if (!models.has(site.key)) {
      if (models.size >= 3) {
        const [k, obj] = models.entries().next().value
        models.delete(k)
        obj.traverse((o) => {
          o.geometry?.dispose()
          o.material?.dispose()
        })
      }
      models.set(site.key, build(site.e, catalog, site.style))
    }
    active = models.get(site.key)
    models.delete(site.key)
    models.set(site.key, active)
    active.position.fromArray(modelOffset(site.e))
    if (site.axis) mountGate(active, site.axis)
    else active.rotation.set(0, site.yaw, 0)
    registerYard(active, site.e, site.id, site.way, site.epoch || old)
    sample.add(active)
  }
  return (state, catalog, width, height, t, bloom) => {
    const { site, old } = state
    const current = [site.id, site.way, site.epoch, old, state.split, width, height].join('/')
    if (key !== current) {
      take(site, catalog, old)
      frame = fieldFrame(state, width, height)
      key = current
      angle = null
    }
    // Consume a double-click in the frame the pilot actually saw.
    // Keyboard entry can arrive even before the first paint.
    if (state.request) {
      if (angle === null) cameraFrame(cam, frame, state)
      const target = acquire(cam, active, state.request, state.inspect)
      if (!target && !state.request.auto) Object.assign(state, { pitch: 0, yaw: 0, dolly: 1 })
      state.inspect = target
      state.request = null
      angle = null
    }
    const view = [
      state.pitch,
      state.yaw,
      state.dolly,
      state.inspect?.revision,
      state.inspect?.power,
    ].join('/')
    if (angle !== view) {
      mode = cameraFrame(cam, frame, state)
      state.measurement = state.inspect ? measureDeck(cam, active, height) : null
      angle = view
    }
    mode.diagnostic = state.split && !state.clean ? state.limb : null
    active.userData.animate(t, 0)
    // Keep the shared sky and photometry. Do not disturb transforms,
    // scripts, visibility or picking for the next live frame.
    for (const object of scene.children) {
      if (!object.visible || object === dome || object.isLight) continue
      object.visible = false
      hidden.push(object)
    }
    sample.visible = true
    try {
      sky(cam, t, site.id, site.way, 0, 0, 0, 0, mode)
      sky.structures(scene)
      lens.draw(scene, cam, bloom ? sky.aperture() : null)
    } finally {
      sample.visible = false
      for (const obj of hidden) obj.visible = true
      hidden.length = 0
    }
    return mode.field
  }
}
