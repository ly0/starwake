import { Quaternion, Vector3 } from 'three'
import { wingContact } from './wingcontact.js'
import { flightDeck } from './flightdeck.js'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))

// Left seat of the Sandpiper, in the same local coordinates as the
// pressure hull. The head turns around the eyes, not around the ship.
export function pilotHead() {
  const aim = new Vector3()
  const inverse = new Quaternion()
  let mask,
    yaw = 0,
    pitch = 0,
    power = 1
  return {
    centre() {
      mask = undefined
      yaw = pitch = 0
      power = 1
    },
    turn(x, y) {
      yaw = clamp(yaw + x / power, -1.94, 1.94)
      pitch = clamp(pitch + y / power, Math.min(-1.18, pitch), 1.08)
    },
    zoom(k) {
      power = clamp(power / k, 0.84, 2.35)
    },
    pose(cam, scale, s, contact, dt) {
      cam.rotation.set(s.pitch, -s.yaw, s.bank, 'YXZ')
      cam.position.set(-0.435, 1.125, -2.57).multiplyScalar(scale).applyQuaternion(cam.quaternion)
      // Leave room below the panel for touch instruments in portrait.
      const down = 0.231 + clamp((0.72 - cam.aspect) * 0.45, 0, 0.09)
      if (contact) {
        // Find the line from the left seat, not the aircraft origin.
        aim.set(contact.x, contact.y, contact.z)
          .sub(cam.position)
          .applyQuaternion(inverse.copy(cam.quaternion).invert())
        const flat = Math.hypot(aim.x, aim.z)
        // The pressure hull hides a target under the floor or behind
        // both seats. Keep tracking it on the right instrument until it
        // clears the blind sector. Hysteresis prevents edge chatter.
        const overhead = aim.y > flat * 3.7
        const bearing = overhead ? 0 : Math.atan2(aim.x, -aim.z)
        const depression = -Math.atan2(aim.y, flat)
        const low = depression > (mask === 'LOW' ? 0.21 : 0.30)
        const aft = Math.abs(bearing) > (mask === 'AFT' ? 1.83 : 1.97)
        mask = contact.near ? 'NEAR' : low ? 'LOW' : aft ? 'AFT' : undefined
        contact.mask = mask
        const az = mask ? 0.512 : clamp(bearing, -1.94, 1.94)
        const el = mask ? 0.554 : depression
        const rate = 1 - Math.exp(-7.5 * clamp(dt, 0, 0.2))
        yaw += (az - yaw) * rate
        pitch += (clamp(el - down, -1.67, 1.08) - pitch) * rate
      } else mask = undefined
      cam.rotateY(-yaw)
      cam.rotateX(-down - pitch)
      // Keep the horizon and the primary display in view on short screens.
      // Use the regular perspective matrix so the terrain, shadows and
      // lighting compositor all see the same rays.
      const tangent = clamp(0.92 / cam.aspect, 0.803, 1.1)
      return (Math.tan((cam.fov * Math.PI) / 360) * power) / tangent
    },
  }
}

// Build the close detail on demand. Only the local pilot sees this deck.
export function pilotStation(craft, radius) {
  const head = pilotHead()
  let last = -Infinity,
    tracking,
    contact,
    panel,
    active = false
  function set(value) {
    if (value === undefined || active === value) return active
    contact = tracking = undefined
    last = -Infinity
    active = value
    if (value) {
      head.centre()
      panel ??= flightDeck(craft.node)
    }
    craft.inCabin.value = active
    if (panel) panel.visible(active)
    return active
  }
  return {
    set,
    head,
    centre() {
      tracking = undefined
      head.centre()
    },
    turn(dx, dy) {
      if (dx || dy) tracking = undefined
      head.turn(dx, dy)
    },
    look(state) {
      if (!active) return
      if (tracking != null) {
        tracking = undefined
        head.centre()
      } else {
        // The shortcut can arrive before the first frame from the seat.
        tracking = (contact ?? (state && wingContact(state, radius)))?.key
      }
    },
    dialAt(cam, x, y) {
      return !!(active && contact && panel.dialAt(cam, x, y))
    },
    draw(cam, state, t) {
      const dt = t - last
      last = t
      contact = wingContact(state, radius, tracking)
      if (!contact && tracking != null) {
        tracking = undefined
        head.centre()
      }
      const watching = tracking != null
      const zoom = head.pose(cam, craft.node.scale.x, state, watching && contact, dt)
      panel.update(state, t, contact, watching)
      return zoom
    },
    dispose() {
      panel?.dispose()
    },
  }
}
