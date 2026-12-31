import * as T from 'three'
import { tracer } from './foundry.js'
import { V, port, ringAngle, cutStart, portBreak, smooth } from './course.js'

// The turret servo sweeps one plane. Only the *direction* is scheduled.
// At every instant intersect the frontmost material on the actual ray.
export const dwell = portBreak - 0.446
const samples = 1024
const origin = V(-11.232, -6.243, 0.343)
const end = V(-2.151, -1.264, 0.275)
const path = end.clone().sub(origin)
const world = (p) => p.clone().applyQuaternion(ringAngle).add(port)
function position(t) {
  const u = T.MathUtils.clamp((t - cutStart) / (dwell - cutStart), 0, 1)
  return u * (0.68 + u * (0.96 - 0.64 * u))
}
function timeAt(k) {
  let a = cutStart,
    b = dwell
  for (let i = 0; i < 19; i++) {
    const mid = (a + b) * 0.5
    if (position(mid) < k) a = mid
    else b = mid
  }
  return (a + b) * 0.5
}

export function incision(grid, pivot) {
  const gun = pivot.clone().sub(port).applyQuaternion(ringAngle.clone().invert())
  const first = origin.clone().sub(gun)
  const hit = tracer(grid)
  const track = path.clone().multiplyScalar(1 / path.lengthSq())
  const normal = first.clone().addScaledVector(path, -first.dot(track)).normalize()
  const altitude = first.dot(normal)
  const direction = V()
  const data = new Float32Array(samples * 4)
  function sample(k) {
    direction.copy(first).addScaledVector(path, k).normalize()
    return hit(gun, direction)
  }
  // Project the first visible point of each ray back onto the deformed
  // solids in their rest pose. Never interpolate over a missing section.
  const contacts = []
  for (let i = 0; i < samples; i++) {
    const k = i / (samples - 1)
    const h = sample(k)
    if (!h) {
      data[4 * i + 3] = -1
      continue
    }
    h.point.toArray(data, 4 * i)
    const at = timeAt(k)
    data[4 * i + 3] = at
    if (i % 3 === 0) contacts.push({ ...h, at, incident: direction.clone() })
  }
  for (let i = 0; i < 55; i++) {
    const h = sample(1)
    if (h) contacts.push({ ...h, at: dwell + (i * (portBreak - dwell)) / 55, incident: direction.clone() })
  }
  const texture = new T.DataTexture(data, samples, 1, T.RGBAFormat, T.FloatType)
  texture.needsUpdate = true
  const uniforms = {
    gun: { value: gun },
    track: { value: track },
    perpendicular: { value: normal },
    altitude: { value: altitude },
    first: { value: first },
    contactSheet: { value: texture },
    strikeSpot: { value: new T.Vector4() },
    cutPower: { value: 0 },
  }
  function ray(t) {
    const k = position(t)
    const h = sample(k)
    const axis = direction.clone().applyQuaternion(ringAngle)
    const point = h ? world(h.point) : pivot.clone().addScaledVector(axis, 530)
    return { h, axis, point }
  }
  function aim(t) {
    const h = sample(position(t))
    return h ? world(h.point) : world(origin.clone().addScaledVector(path, position(t)))
  }
  function update(t, head, coil) {
    const { h, axis, point } = ray(t)
    const hot = t >= cutStart && t < portBreak
    const power = hot
      ? (1 + 0.237 * smooth(t, dwell, portBreak)) * (1 - 0.26 * smooth(t, portBreak - 0.064, portBreak))
      : 0
    const current = smooth(t, 62.24, cutStart) * (1 - smooth(t, portBreak, portBreak + 0.68))
    const from = head.aim(axis, current)
    uniforms.cutPower.value = h ? power : 0
    if (power > 0) {
      coil.laser(from, point, 0.036, 0xff6323, power * 1.163, t, !!h)
      if (h) {
        const p = h.point.clone().addScaledVector(h.normal, 0.187)
        uniforms.strikeSpot.value.set(p.x, p.y, p.z, h.part)
        coil.light(world(p), 0.691, 0xffac55, 0.978 * power)
      }
    } else if (current > 0) coil.light(from, 0.236 + 0.19 * current, 0xff5927, 0.392 * current)
  }
  const inverse = ringAngle.clone().invert()
  function blocks(from, to) {
    const start = from.clone().sub(port).applyQuaternion(inverse)
    const path = to.clone().sub(from).applyQuaternion(inverse)
    return !!hit(start, path, path.length())
  }
  return { uniforms, contacts, aim, ray, update, blocks }
}
