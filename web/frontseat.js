import { Quaternion, Vector3 } from 'three'
import { wingContact } from './wingcontact.js'
import { flightDeck } from './flightdeck.js'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))

// Left seat of the Sandpiper, in the same local coordinates as the
// pressure hull. A small lift over the sill in the upper starboard
// turn keeps the overhead crossbar below the line of sight.
export function pilotHead() {
  const eye = new Vector3(-0.435, 1.125, -2.57)
  const aim = new Vector3()
  const inverse = new Quaternion()
  let mask,
    panel,
    yaw = 0,
    pitch = 0,
    power = 1,
    lift = 0,
    lead = 0,
    lean = 0,
    framed = false
  return {
    centre() {
      panel = mask = undefined
      yaw = pitch = 0
      lift = lead = lean = 0
      framed = false
      power = 1
    },
    reading: () => !!panel,
    inspect(value) {
      if (panel === value) return this.centre()
      panel = value
    },
    turn(x, y) {
      if (x || y) {
        panel = undefined
        // Preserve exactly where the pilot is looking on takeover.
        yaw += lead
        pitch -= lift
        lift = lead = 0
        framed = true
      }
      yaw = clamp(yaw + x / power, -1.94, 1.94)
      pitch = clamp(pitch + y / power, Math.min(-1.18, pitch), 1.08)
    },
    zoom(k) {
      if (k !== 1) panel = undefined
      power = clamp(power / k, 0.84, 2.35)
    },
    pose(cam, scale, s, contact, dt = 0, glance) {
      cam.rotation.set(s.pitch, -s.yaw, s.bank, 'YXZ')
      // A manual look takes over at the current position. Ease back to
      // the normal eye point without dragging the view off the new bearing.
      const over = !framed && !panel && !contact && Math.abs(s.circuit) === 5 && glance
      lean += ((over ? glance.weight : 0) - lean) * (1 - Math.exp(-3.6 * clamp(dt, 0, 0.28)))
      if (panel || contact || lean < 1e-6) lean = 0
      cam.position.copy(eye)
      cam.position.y += lean * 0.093
      cam.position.z += lean * 0.061
      cam.position.multiplyScalar(scale).applyQuaternion(cam.quaternion)
      // Leave room below the panel for touch instruments in portrait.
      const down = 0.231 + clamp((0.72 - cam.aspect) * 0.45, 0, 0.09)
      const tangent = clamp(0.92 / cam.aspect, 0.803, 1.1)
      if (panel && contact) this.centre()
      if (panel) {
        // Recompute the fit on rotation, even when the ship is parked.
        const { x, y, z } = aim.subVectors(panel, eye)
        yaw = Math.atan2(x, -z)
        pitch = -Math.atan2(y, Math.hypot(x, z)) - down
        const span = Math.hypot(x, y, z) * tangent * cam.aspect
        power = clamp((1.47 * span) / panel.width, 0.84, 2.35)
      }
      if (contact) {
        // Find the line from the left seat, not the aircraft origin.
        aim
          .set(contact.x, contact.y, contact.z)
          .sub(cam.position)
          .applyQuaternion(inverse.copy(cam.quaternion).invert())
        const flat = Math.hypot(aim.x, aim.z)
        // The pressure hull hides a target under the floor or behind
        // both seats. Keep tracking it on the right instrument until it
        // clears the blind sector. Hysteresis prevents edge chatter.
        const overhead = aim.y > flat * 3.7
        const bearing = overhead ? 0 : Math.atan2(aim.x, -aim.z)
        const depression = -Math.atan2(aim.y, flat)
        const low = depression > (mask === 'LOW' ? 0.21 : 0.3)
        const aft = Math.abs(bearing) > (mask === 'AFT' ? 1.83 : 1.97)
        mask = contact.near ? 'NEAR' : low ? 'LOW' : aft ? 'AFT' : undefined
        contact.mask = mask
        const az = mask ? 0.512 : clamp(bearing, -1.94, 1.94)
        const el = mask ? 0.554 : depression
        const rate = 1 - Math.exp(-7.5 * clamp(dt, 0, 0.2))
        yaw += (az - yaw) * rate
        pitch += (clamp(el - down, -1.67, 1.08) - pitch) * rate
      } else mask = undefined
      // Lift the gaze off the instruments during inspection and lead
      // a banking turn slightly. A look gesture takes priority until
      // the player recentres, including while the controller is paused.
      if (panel || contact) lift = lead = 0
      const tour = !framed && !panel && !contact && !!s.circuit
      const response = 1 - Math.exp(-3.8 * clamp(dt, 0, 0.28))
      let raise = tour ? 0.149 : 0
      let bearing = tour ? -0.252 * s.bank : 0
      if (tour && glance) {
        aim.copy(glance.point).sub(cam.position).applyQuaternion(inverse.copy(cam.quaternion).invert())
        const angle = Math.atan2(aim.x, -aim.z)
        const vertical = Math.atan2(aim.y, Math.hypot(aim.x, aim.z))
        // Aim through the upper half of the side window. The turn is
        // optically independent of ship heading, pitch, bank and zoom.
        bearing += (clamp(angle, glance.symmetric ? -1.54 : 0, 1.54) - bearing) * glance.weight
        raise += (clamp(vertical + down, 0.07, 1.07) - raise) * glance.weight
      }
      lift += (raise - lift) * response
      lead += (bearing - lead) * response
      cam.rotateY(-yaw - lead)
      cam.rotateX(lift - down - pitch)
      // Keep the horizon and the primary display in view on short screens.
      // Use the regular perspective matrix so the terrain, shadows and
      // lighting compositor all see the same rays.
      return (Math.tan((cam.fov * Math.PI) / 360) * power) / tangent
    },
  }
}

// Build the close detail on demand. Only the local pilot sees this deck.
export function pilotStation(craft, radius) {
  const head = pilotHead()
  const radar = { traffic: true }
  let last = -Infinity,
    tracking,
    contact,
    panel,
    active = false
  function prepare() {
    if (panel) return
    panel = flightDeck(craft.node, !!craft.joints)
    panel.visible(active)
  }
  function set(value) {
    if (value === undefined || active === value) return active
    contact = tracking = undefined
    last = -Infinity
    active = value
    if (value) {
      head.centre()
      prepare()
    }
    craft.inCabin.value = active
    if (panel) panel.visible(active)
    return active
  }
  return {
    set,
    prepare,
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
    panelGuard(cam, w, h) {
      if (active) return panel.guard(cam, w, h)
    },
    panelAt(cam, x, y) {
      if (!active) return
      const plate = panel.panelAt(cam, x, y)
      // A pilot on the compass still takes priority over magnification.
      return contact && plate?.compass ? radar : plate
    },
    inspect(plate) {
      if (!active || !plate || plate === radar) return
      tracking = undefined
      head.inspect(plate)
    },
    draw(cam, state, t, glance, height = 0, saver = false) {
      const dt = t - last
      last = t
      contact = wingContact(state, radius, tracking)
      if (!contact && tracking != null) {
        tracking = undefined
        head.centre()
      }
      const watching = tracking != null
      const zoom = head.pose(cam, craft.node.scale.x, state, watching && contact, dt, glance)
      panel.update(state, t, contact, watching, height, cam.fov, zoom, saver)
      return zoom
    },
    dispose() {
      panel?.dispose()
    },
  }
}
