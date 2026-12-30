import * as T from 'three'

export const wildlifeStandoff = 0.54
export const maxEyeZoom = 5

// Corneal centres measured in metres from their animated joint in
// the six naturalist meshes. A closed helmet has no visible eyeballs.
// The last row is the eye line just behind the curved faceplate.
const pupils = [
  ['heart', 2.088, 0.548, -4.866],
  ['heart', 0.691, 0.253, -3.268],
  ['heart', 4.815, -0.024, -8.434],
  ['poll', 0.349, -0.124, -0.434],
  ['mask', 0.34, 0.105, -0.789],
  ['cowl', 0.451, 0.156, -1.005],
  ['visor', 0.032, 0.128, -0.177],
]

// Keep film ownership stable across bone poses. Meter a spatial point
// in view space, not its slant range, nor a pixel through the head.
export function eyeLens() {
  const eyes = [new T.Vector3(), new T.Vector3()]
  const [left, right] = eyes
  const middle = new T.Vector3(), projected = new T.Vector3()
  const incoming = new T.Vector3()
  const film = { mode: 1, plane: 0, fNumber: 1.2 }
  let enabled = true
  function aim(head, row) {
    const [, x, y, z] = row
    head.updateWorldMatrix(true, false)
    left.set(-x, y, z).applyMatrix4(head.matrixWorld)
    right.set(x, y, z).applyMatrix4(head.matrixWorld)
    middle.lerpVectors(left, right, 0.5)
  }
  function animal(unit, kind, target, power) {
    const row = pupils[kind]
    const head = unit?.node.visible && row && unit.bones[row[0]]
    if (!head) return false
    aim(head, row)
    // Finish centring the head before narrowing the field any further.
    target.lerp(middle, T.MathUtils.smoothstep(power, 1, 2.35))
    return true
  }
  function helmet(head, rider, progress = 0) {
    if (!head && !rider) return false
    const suit = pupils[6]
    aim(head || rider, suit)
    if (head && rider && progress > 0) {
      // Pull focus with the continuous camera move to the shuttle door.
      const weight = T.MathUtils.smoothstep(progress, 0.12, 0.88)
      const [, x, y, z] = suit
      rider.updateWorldMatrix(true, false)
      left.lerp(incoming.set(-x, y, z).applyMatrix4(rider.matrixWorld), weight)
      right.lerp(incoming.set(x, y, z).applyMatrix4(rider.matrixWorld), weight)
      middle.lerpVectors(left, right, 0.5)
    }
    return true
  }
  function framing(cam, power) {
    if (power <= 1) return 1
    // At full zoom a whale's eyes can be wider than a phone display.
    // Limit the optical range for this angle before either eye is cut
    // off. Use the unzoomed gate so the last frame cannot feed back.
    const tangent = Math.tan(cam.fov * Math.PI / 360)
    let extent = 0
    for (const p of eyes) {
      projected.copy(p).applyMatrix4(cam.matrixWorldInverse)
      const span = Math.max(Math.abs(projected.x) / cam.aspect, Math.abs(projected.y))
      extent = Math.max(extent, span / (tangent * Math.max(cam.near, -projected.z)))
    }
    const limit = T.MathUtils.clamp(0.76 / Math.max(0.01, extent), 1, maxEyeZoom)
    return 1 + (power - 1) * (limit - 1) / (maxEyeZoom - 1)
  }
  function expose(cam) {
    if (!enabled || film.failed) return
    // The nearer eye changes continuously as the head turns. Feather
    // out the aperture at the gate when a helmet leaves the frame.
    const a = -projected.copy(left).applyMatrix4(cam.matrixWorldInverse).z
    const b = -projected.copy(right).applyMatrix4(cam.matrixWorldInverse).z
    const plane = Math.min(a, b)
    if (!(plane > cam.near && plane < cam.far)) return
    projected.copy(middle).project(cam)
    const edge = Math.max(Math.abs(projected.x), Math.abs(projected.y))
    const weight = 1 - T.MathUtils.smoothstep(edge, 0.87, 1.31)
    if (!(weight > 0.01)) return
    film.plane = Math.max(0.56, plane)
    film.fNumber = 1.2 / weight
    return film
  }
  return {
    animal, helmet, framing, expose,
    retry() {
      // A fresh graphics device gets a fresh chance to compile the lens.
      film.failed = false
      film.warming = false
      film.mode = 1
    },
    get active() { return film.failed ? null : enabled },
    toggle() { enabled = !enabled },
  }
}
