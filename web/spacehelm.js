import * as T from 'three'
import { deckShock } from './deckshock.js'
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

// The pilot rig is ten object units long. A remote actor uses one
// unit for its entire hull, including its dorsal observation deck.
export function helmCamera(model, deck = 0, unitsPerHull = 10) {
  const eye = eyePoint(model).multiplyScalar(unitsPerHull / 10)
  // Ships use local +X as the bow, +Y as up. Three cameras face -Z.
  const bow = new T.Quaternion(0, -Math.SQRT1_2, 0, Math.SQRT1_2)
  const attitude = new T.Euler(0, 0, 0, 'YZX')
  const angles = new T.Euler(0, 0, 0, 'YXZ')
  const head = new T.Quaternion()
  const recoil = new T.Quaternion()
  const kick = new T.Euler(0, 0, 0, 'YXZ')
  const bearing = new T.Vector3()
  const shock = deckShock()
  const axis = new T.Vector3()
  let panel
  // Half of the largest screen-corner slope, with a small bezel margin.
  // The gallery podium is further down and forward than the pressure cabin.
  const vertical = deck ? 0.275 : 0.209
  const lateral = deck ? 0.22 : 0.249
  const seat = {
    deck,
    shock,
    axis,
    receive(state, flag, actors, body, t, reduced) {
      shock.sample(state, flag, t, reduced, (fx) => {
        const from = actors.get(fx.source)?.obj
        if (!from) return 0
        // The bow is +X and starboard is +Z. The impact side follows
        // the ship, even when the pilot is looking over a shoulder.
        bearing.subVectors(from.position, body.position)
        return bearing.applyQuaternion(recoil.copy(body.quaternion).invert()).normalize().z
      })
    },
    head,
    power: 1,
    screens: [],
    reading: () => !!panel,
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
      if (shock.pitch || shock.roll || shock.yaw) {
        // Keep both projections on the same axis. Reduce the excursion
        // while reading, without modifying the requested head angles.
        const gain = (panel ? 0.32 : 1) / Math.max(1, seat.power)
        kick.set(shock.pitch * gain, shock.yaw * gain, shock.roll * (panel ? 0.35 : 1))
        head.premultiply(recoil.setFromEuler(kick))
      }
      cam.quaternion.setFromEuler(attitude).multiply(bow).multiply(head)
      cam.up.set(0, 1, 0).applyQuaternion(cam.quaternion)
      const room = seat.room
      let aperture = 0.58 * clamp(h / w, 1, 1.75)
      if (room?.bottom) {
        // Leave a window above the instruments and widen the lens only
        // where the HUD needs the clearance.
        const aim = Math.max(room.top + 12, h * 0.325)
        const below = (vertical * h) / Math.max(1, room.bottom - aim)
        const across = (lateral * h) / Math.max(1, room.edge)
        aperture = clamp(Math.max(below, across), aperture, 0.92)
      }
      if (panel) {
        const distance = panel.center.length()
        const span = (aperture * distance) / h
        let power = Math.min(3, (1.55 * aperture * (w / h) * distance) / panel.width)
        // Reduce magnification only if a sidebar reaches the display.
        // Leave space for its bezel without moving the pilot's sightline.
        if (room && power * panel.width > 4 * span * room.edge) power = (3.7 * span * room.edge) / panel.width
        if (room?.bottom) power = Math.min(power, (1.73 * span * (room.bottom - room.top)) / panel.height)
        seat.power = Math.max(power, 0.8)
      }
      if (room?.bottom) {
        const ahead = Math.max(h * 0.22, room.bottom - (vertical * h) / aperture)
        const focus = (room.top + room.bottom) * 0.5
        const y = T.MathUtils.lerp(ahead, focus, panel ? 1 : clamp((seat.power - 1) * 1.5, 0, 1))
        shift = Math.min(shift, y - h * 0.5)
      }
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
