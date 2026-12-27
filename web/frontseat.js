import { flightDeck } from './flightdeck.js'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))

// Left seat of the Sandpiper, in the same local coordinates as the
// pressure hull. The head turns around the eyes, not around the ship.
export function pilotHead() {
  let yaw = 0,
    pitch = 0,
    power = 1
  return {
    centre() {
      yaw = pitch = 0
      power = 1
    },
    turn(x, y) {
      yaw = clamp(yaw + x / power, -1.94, 1.94)
      pitch = clamp(pitch + y / power, -1.18, 1.08)
    },
    zoom(k) {
      power = clamp(power / k, 0.84, 2.35)
    },
    pose(cam, scale, s) {
      cam.rotation.set(s.pitch, -s.yaw, s.bank, 'YXZ')
      cam.position.set(-0.435, 1.125, -2.57).multiplyScalar(scale).applyQuaternion(cam.quaternion)
      cam.rotateY(-yaw)
      // Leave room below the panel for touch instruments in portrait.
      const down = 0.231 + clamp((0.72 - cam.aspect) * 0.45, 0, 0.09)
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
export function pilotStation(craft) {
  const head = pilotHead()
  let panel,
    active = false
  function set(value) {
    if (value === undefined || active === value) return active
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
    draw(cam, state, t) {
      panel.update(state, t)
      return head.pose(cam, craft.node.scale.x, state)
    },
    dispose() {
      panel?.dispose()
    },
  }
}
