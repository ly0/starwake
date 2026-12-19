import * as T from 'three'

// The tangent view uses a single proper rotation for every astronomical
// direction. The distance to the surface and the disc diameter are left to
// the same observer as the telescope. No proxy globe or sliding sky.
export function orbitalPass() {
  const dir = new T.Vector3(),
    toPlanet = new T.Vector3(),
    side = new T.Vector3()
  const x = new T.Vector3(),
    y = new T.Vector3(),
    z = new T.Vector3(),
    look = new T.Vector3()
  const a = new T.Matrix4(),
    b = new T.Matrix4()
  const local = new T.Matrix3(),
    inertial = new T.Matrix3()
  return function framePass(camera, pivot, range, frame, shot, host, portrait, shuttle = false) {
    const { observer, n } = frame.trip
    dir.fromArray(n).normalize()
    toPlanet.set(host[0] - observer[0], host[2] - observer[1], host[1] - observer[2])
    const along = dir.dot(toPlanet)
    toPlanet.addScaledVector(dir, -along)
    const miss = toPlanet.length()
    // A radial transit between ports can depart outward. The foot
    // of the infinite line then lies behind the actual flight segment.
    const distance = Math.hypot(along, miss)
    if (miss < 1e-6 || (shuttle ? distance : miss) <= host[3]) return false
    toPlanet.negate().normalize()
    side.crossVectors(toPlanet, dir).normalize()
    a.makeBasis(dir, side, toPlanet)
    x.fromArray(shot.n).normalize()
    const { yaw, pitch } = shot
    y.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch))
    z.crossVectors(x, y).normalize()
    b.makeBasis(x, y, z)
    local.setFromMatrix4(b.multiply(a.transpose()))
    inertial.copy(local).transpose()
    frame.local = local
    frame.inertial = inertial
    // Pan part way with the primary so its relative motion is visible.
    const turn = Math.atan2(along, miss)
    const lead = shuttle
      ? turn * 0.76 + 0.08
      : turn * (0.56 + 0.22 * portrait) + 0.13 * (1 - 0.6 * portrait)
    // Keep the true limb below the illuminated hull at low altitude.
    // Only the camera moves. The ship, moon and stellar sky retain the
    // same rotation and the radius is never adjusted to fit the viewport.
    const altitude = shuttle ? Math.tan(0.86 * Math.asin(host[3] / distance) - 0.038) : -0.157
    look
      .copy(x)
      .multiplyScalar(Math.sin(lead))
      .addScaledVector(z, -Math.cos(lead))
      .addScaledVector(y, altitude)
      .normalize()
    camera.up.copy(y)
    camera.position.copy(pivot).addScaledVector(look, -range * (1.04 + 0.06 * portrait))
    camera.lookAt(pivot)
    camera.up.set(0, 1, 0)
    camera.fov = 57 + portrait * 12
    return true
  }
}
