import * as T from 'three'
import { hullAxes } from './hullaxes.js'

const { clamp } = T.MathUtils
const transfers = new Set([
  'align',
  'spool',
  'cross',
  'slip',
  'standby',
  'jump',
  'receive',
  'dock',
  'castoff',
])

// A bridge is local to one vessel and one grid. Instrument views own
// their projection, including during the handoff to the next sector.
export function atHelm(s) {
  return (
    !!s.me &&
    !!s.self &&
    !s.self.docked &&
    !s.tactical &&
    !transfers.has(s.self.action) &&
    !s.dropLens &&
    !s.gunPost?.active() &&
    !s.lightDesk?.active() &&
    !s.quay?.active() &&
    !s.rangeDial?.active() &&
    !s.soundings?.current() &&
    !s.wayGlass?.active() &&
    !s.finder?.active() &&
    !s.vertical?.aim() &&
    !s.vertical?.planet()
  )
}

// The Courier has a recessed sensor strip at the front of its conning
// deck. Other hulls have no seat sockets. Estimate the observation deck
// from the calibrated dorsal extent, before the detail mesh is loaded.
function eyePoint(model) {
  const eye = new T.Vector3(-1.16, 0.97, 0)
  const points = hullAxes[model]
  if (!model || !points) return eye
  let roof = 0
  for (let i = 1; i < points.length; i += 3) roof = Math.max(roof, points[i])
  eye.y = (roof / 1e7) * 0.56
  return eye
}

export function helmCamera(model) {
  const eye = eyePoint(model)
  // Ships use local +X as the bow, +Y as up. Three cameras face -Z.
  const bow = new T.Quaternion(0, -Math.SQRT1_2, 0, Math.SQRT1_2)
  const attitude = new T.Euler(0, 0, 0, 'YZX')
  const angles = new T.Euler(0, 0, 0, 'YXZ')
  const head = new T.Quaternion()
  const axis = new T.Vector3()
  let panel
  const seat = {
    axis,
    head,
    power: 1,
    screens: [],
    inspect(target) {
      if (panel === target) return seat.home()
      panel = target
      const { x, y, z } = target.center
      angles.set(Math.atan2(y, Math.hypot(x, z)), Math.atan2(-x, -z), 0)
    },
    home() {
      panel = undefined
      angles.set(0, 0, 0)
      seat.power = 1
      return true
    },
    drag(dx, dy) {
      if (dx || dy) panel = undefined
      const k = 0.0045 / seat.power
      angles.y = clamp(angles.y + dx * k, -1.76, 1.76)
      angles.x = clamp(angles.x - dy * k, -1.16, 1.16)
    },
    wheel(amount) {
      seat.zoom(Math.exp(-amount * 0.0016))
    },
    zoom(ratio) {
      panel = undefined
      seat.power = clamp(seat.power * ratio, 0.8, 3)
    },
    apply(cam, ship, bank, w, h, shift) {
      // Rotate about a fixed eye in the moving ship. Keep the steering
      // bank but level out the decorative cant applied to the hull.
      ship.localToWorld(cam.position.copy(eye))
      attitude.set(bank, ship.rotation.y, ship.rotation.z)
      head.setFromEuler(angles)
      cam.quaternion.setFromEuler(attitude).multiply(bow).multiply(head)
      cam.up.set(0, 1, 0).applyQuaternion(cam.quaternion)
      const aperture = 0.58 * clamp(h / w, 1, 1.75)
      // Keep both edges of the enlarged display on a phone after rotation.
      if (panel)
        seat.power = clamp((1.55 * aperture * (w / h) * panel.center.length()) / panel.width, 0.8, 3)
      cam.fov = seat.fov = (2 * Math.atan(aperture / seat.power) * 180) / Math.PI
      cam.near = 0.003
      cam.far = 1200
      cam.setViewOffset(w, h, 0, -shift, w, h)
      axis.set(0, 0, -1).applyQuaternion(cam.quaternion)
      seat.yaw = Math.atan2(axis.x, -axis.z)
      seat.pitch = Math.asin(clamp(axis.y, -1, 1))
      seat.x = w * 0.5
      seat.y = h * 0.5 + shift
    },
  }
  return seat
}
