import * as T from 'three'
import { offsetPoint } from './geodesy.js'

const { sin, cos, max, min, sqrt } = Math
const clip = (x, lo, hi) => min(hi, max(lo, x))
const up = new T.Vector3(0, 1, 0)
const side = new T.Vector3(0, 0, 1)
const right = new T.Vector3(1, 0, 0)

// Solve three long bones between a moving hip and a planted ankle.
// Place the upper joint within reach of both distal bones. Intersect
// their circles in the bend plane, using opposite poles fore and aft.
function limb(bones, i) {
  const chain = Array.from({ length: 4 }, (_, j) => bones['leg' + i + '.' + j])
  const parent = chain[0].parent
  const root = chain[0].position.clone()
  const lengths = chain.slice(1).map((b) => b.position.length())
  const length = lengths.reduce((s, d) => s + d, 0)
  const directions = chain.slice(1).map((b) => b.position.clone().normalize())
  const [a, b, c] = lengths
  const axis = new T.Vector3(),
    bend = new T.Vector3(),
    tmp = new T.Vector3()
  const absolute = new T.Quaternion(),
    delta = new T.Quaternion()
  const joints = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()]
  const [hip, knee, hock, toe] = joints
  const pad = new T.Vector3(),
    sole = new T.Quaternion(),
    local = new T.Quaternion()
  const flip = i < 2 ? 1 : -1
  function ankle(row, v, inverseSize, field, contact) {
    const x = row[0] * 0.001,
      z = row[2] * 0.001
    const h = row[1] * 0.001,
      k = row[4] * 0.001
    const arc = 16 * k * k * (1 - k) * (1 - k)
    const height = arc * row[5] * 0.001
    release = height * inverseSize
    const yaw = v.yaw || 0
    pad
      .set(x, h + height, z)
      .multiplyScalar(inverseSize)
      .applyAxisAngle(up, yaw)
    sole.setFromAxisAngle(up, yaw - row[3] * 0.001)
    if (field) {
      // Match each cloven sole to the tangent under it. Measure
      // across the hoof to damp normals at terrain sample boundaries.
      const d = 0.181 / inverseSize
      const level = (e, s) => field.level(offsetPoint(v.at, x + e, -z - s, field.R))
      // Subframes can bend away from a planted neighbour. Re-sample
      // that arc without ever retargeting a planted foot.
      if (arc > 0) pad.y += max(0, level(0, 0) - v.height - h) * contact * inverseSize
      const normal = tmp
        .set((level(-d, 0) - level(d, 0)) * contact, 2 * d, (level(0, -d) - level(0, d)) * contact)
        .normalize()
        .applyAxisAngle(up, yaw)
      sole.premultiply(delta.setFromUnitVectors(up, normal))
    }
    // The toes extend farther past the ankle than the hoof. A paw
    // rolls off the ground only after there is room to tuck its toes.
    const flex = bones.withers ? 0.469 * min(1, height * 5.42) : 0.546
    sole.multiply(delta.setFromAxisAngle(right, -flex * arc * (1.41 - 1.8 * k)))
    toe.copy(up).multiplyScalar(0.245).applyQuaternion(sole).add(pad)
    return h * inverseSize
  }
  function available() {
    // Inverse kinematics run in unscaled bind space, independent of
    // the viewer, planet transform and the juvenile's global scale.
    // The shoulder blade slides under the hide as the leg reaches.
    // Only allow a small lateral motion to avoid separating the hips.
    const sweep = clip((toe.z - (i < 2 ? -1.34 : 1.27)) * 0.409, -0.574, 0.574)
    chain[0].position.copy(root)
    chain[0].position.z += sweep
    chain[0].position.x += clip((toe.x - root.x) * 0.164, -0.107, 0.107)
    hip.copy(chain[0].position)
    if (parent !== bones.heart) {
      hip.applyQuaternion(parent.quaternion).add(parent.position)
    }
    hip.applyQuaternion(bones.heart.quaternion).add(bones.heart.position)
    const span = (hip.x - toe.x) ** 2 + (hip.z - toe.z) ** 2
    travel = toe.y - hip.y + sqrt(max(0.01, (length - 0.009) ** 2 - span))
    // The leg folds off the supporting plane. Do not let the lift
    // of the hoof release the pelvis the instant that it leaves a bank.
    return travel + (i < 2 ? 0.247 : 0.156) - (bones.withers ? 0 : release * 0.84)
  }
  const compression = new T.Vector3(),
    basis = new T.Quaternion()
  let travel = 0
  let release = 0
  function solve(drop) {
    hip.y += drop
    const sag = min(0, travel - drop)
    // Floating shoulder and compliant hip. Resolve the suspension in
    // body space before solving the articulated legs in the gravity frame.
    basis.copy(bones.heart.quaternion)
    if (parent !== bones.heart) basis.multiply(parent.quaternion)
    chain[0].position.add(compression.set(0, sag, 0).applyQuaternion(basis.invert()))
    hip.y += sag
    axis.subVectors(toe, hip)
    const d = axis.length()
    axis.normalize()
    bend.copy(side).addScaledVector(axis, -axis.z).normalize().multiplyScalar(flip)
    // Carry the elbow or stifle close to the body. A folding carpus
    // or hock absorbs the remainder of a high swing. Intersecting the
    // middle joint first can otherwise rotate the leg into the chest.
    const desired = tmp.copy(directions[0])
    absolute.copy(bones.heart.quaternion)
    if (parent !== bones.heart) absolute.multiply(parent.quaternion)
    desired.applyQuaternion(absolute)
    const limit = Math.acos(clip((d * d + a * a - (b + c - 0.007) ** 2) / max(0.0001, 2 * d * a), -1, 1))
    const aim = Math.atan2(desired.dot(bend), desired.dot(axis))
    const flex = clip(aim * 0.682 + limit * 0.291, limit * 0.092, limit)
    knee
      .copy(hip)
      .addScaledVector(axis, a * cos(flex))
      .addScaledVector(bend, a * sin(flex))
    axis.subVectors(toe, knee)
    const span = axis.length()
    axis.normalize()
    const proj = clip((b * b + span * span - c * c) / max(0.0001, 2 * span), -b, b)
    bend.addScaledVector(axis, -bend.dot(axis)).normalize()
    hock
      .copy(knee)
      .addScaledVector(axis, proj)
      .addScaledVector(bend, -sqrt(max(0, b * b - proj * proj)))
    absolute.copy(bones.heart.quaternion)
    if (parent !== bones.heart) absolute.multiply(parent.quaternion)
    for (let j = 0; j < 3; j++) {
      local.setFromUnitVectors(directions[j], tmp.subVectors(joints[j + 1], joints[j]).normalize())
      chain[j].quaternion.copy(absolute).invert().multiply(local)
      absolute.copy(local)
    }
    chain[3].quaternion.copy(absolute).invert().multiply(sole)
  }
  return { ankle, available, solve }
}
export function strides(bones, small) {
  const legs = Array.from({ length: 4 }, (_, i) => limb(bones, i))
  const heights = new Float64Array(4)
  const feline = !!bones.withers
  const pivot = new T.Vector3(0, feline ? 2.25 : 2.91, 0)
  const inverse = small ? 1 / 0.59 : 1
  const heart = bones.heart,
    back = bones.haunch
  return (v, wave, field, contact = 1) => {
    if (!v.feet) return
    const cycle = v.stroke || 0
    const pace = Math.min(1, (v.speed * inverse) / 9)
    let y = 0
    for (let i = 0; i < 4; i++) {
      heights[i] = legs[i].ankle(v.feet[i], v, inverse, field, contact)
      y += heights[i] * 0.25
    }
    const [a, b, c, d] = heights
    // Weight shifts from one diagonal pair to the other. Use the
    // supporting terrain as the reference, excluding swing lift.
    let rake = (a + b - c - d) / 5.22,
      bank = (b + d - a - c) / 2.1
    if (field) {
      // The feet do not form a rectangle on bends. A level
      // measured on either side of the spine avoids transmitting
      // a hoof moving down a bank into a spurious body roll.
      const span = 1.84 / inverse
      const dx = sin(v.yaw) * span,
        dn = cos(v.yaw) * span
      const level = (e, n) => field.level(offsetPoint(v.at, e, n, field.R))
      const f = level(dx, dn),
        r = level(-dx, -dn),
        l = level(-dn, dx),
        s = level(dn, -dx)
      rake += ((f - r) / (2 * span) - rake) * contact
      bank += ((s - l) / (2 * span) - bank) * contact
      y += (((f + r + l + s) * 0.25 - v.height) * inverse - y) * contact
    }
    const tilt = clip(Math.atan(rake), -0.414, 0.414)
    const roll = clip(Math.atan(bank), -0.241, 0.241)
    const bound = feline ? v.power || 0 : 0
    const curve = feline ? v.curl || 0 : 0
    // The forefeet release before the hind pair on a full bound.
    // Alternate spinal flexion with extension, and keep the sternum
    // close to the ground when stalking at a walking pace.
    const extension = sin(cycle + 1.09) * bound
    heart.rotation.set(
      tilt + 0.028 * pace * sin(2 * cycle) + extension * 0.067,
      0.031 * sin(cycle) * pace,
      roll * 0.46 + 0.019 * pace * cos(cycle) - 0.082 * curve,
      'YXZ',
    )
    heart.position.copy(pivot).applyQuaternion(heart.quaternion).negate().add(pivot)
    heart.position.y +=
      y + 0.013 * wave - (0.206 + 0.272 * Math.abs(tilt)) * pace - 0.043 * pace * cos(2 * cycle)
    if (feline) {
      heart.position.y += 0.099 * bound - 0.127 * (1 - pace) + 0.083 * extension
      back.position.z = 0.29 - 0.113 * extension
    }
    back.rotation.set(
      0.044 * pace * cos(cycle) - 0.194 * extension,
      -0.057 * pace * sin(cycle) + 0.092 * curve,
      0,
    )
    let drop = 0
    for (const leg of legs) {
      const limit = leg.available()
      // Soften the transfer of weight while respecting every reach limit.
      const band = feline ? 0 : max(0, 0.154 - Math.abs(drop - limit))
      drop = min(drop, limit) - (band * band) / 0.616
    }
    heart.position.y += drop
    for (const leg of legs) leg.solve(drop)
  }
}
