// The camera and the sky must use the same topocentric directions. Keep
// the observer offset in kilometres and delay all rotations until after
// subtracting it from each body. Zoom never changes these directions.
import { Vector3 } from 'three'
import { basis, dot3, headingDelta } from './geodesy.js'
import { skyDirection } from './satellites.js'
import { ringPole } from './annuli.js'
import { cloudFix } from './cloudfinder.js'
import { pitchStop } from './gimbal.js'

const { min, max, asin, acos, atan2, hypot } = Math

function observer(at, height, radius) {
  const frame = basis(at)
  const eye = new Vector3(...frame.u).multiplyScalar((radius + height) * 0.001)
  return { ...frame, eye, dip: acos(radius / (radius + max(0, height))) }
}

// Orthographic glyph in the same upright frame as the camera. Project
// the primary and, for a giant, the polar axis onto the tangent plane.
function glyph(q, frame) {
  const ray = new Vector3(...q.ray)
  const right = new Vector3().crossVectors(ray, new Vector3(...frame.u)).normalize()
  const up = new Vector3().crossVectors(right, ray)
  const angle = (v) => (atan2(-up.dot(v), right.dot(v)) * 180) / Math.PI
  q.sunAngle = angle(new Vector3(...q.body.light))
  if (q.dust) {
    const axis = new Vector3(...ringPole(q.body.host, q.body.way))
    q.roll = angle(axis) + 90
    q.opening = axis.dot(ray)
  }
  return q
}
function target(body, frame) {
  const { n, distance, radius, phase } = skyDirection(body, frame.eye)
  const ray = n.toArray()
  const vertical = dot3(frame.u, ray)
  const x = dot3(frame.e, ray)
  const z = dot3(frame.n, ray)
  const elevation = atan2(vertical, hypot(x, z))
  const half = asin(radius)
  const altitude = elevation + frame.dip
  return {
    key: body.key,
    code: body.code,
    name: body.name,
    kind: body.kind,
    dust: !!body.dust,
    bearing: atan2(x, z),
    elevation,
    half,
    phase,
    distance,
    horizon: altitude < 0,
    high: -elevation < pitchStop(-elevation),
    // Give the list the angular footprint of the globe, not its
    // rings or the texture's halo.
    visible: altitude + half >= 0,
    ray,
    body,
  }
}

// A nearer moon can occult a more distant planet. Test the line to
// the centre, not its whole disc. A thin foreground ring is not solid.
function foreground(family, frame, q) {
  const b = frame.eye
  let front,
    range = q.distance - q.body.radius
  for (const other of family.bodies) {
    if (other === q.body) continue
    const dx = other.offset.x - b.x,
      dy = other.offset.y - b.y,
      dz = other.offset.z - b.z
    const t = q.ray[0] * dx + q.ray[1] * dy + q.ray[2] * dz
    if (t <= 0 || t - other.radius > range) continue
    const h =
      other.radius ** 2 - ((dx - q.ray[0] * t) ** 2 + (dy - q.ray[1] * t) ** 2 + (dz - q.ray[2] * t) ** 2)
    if (h > 0 && t - Math.sqrt(h) < range) {
      range = t - Math.sqrt(h)
      front = other.code
    }
  }
  return front
}

export function candidates(family, eye, radius, eyes) {
  if (!eye) return []
  const f = observer(eye.at, eye.height, radius)
  const rows = (family?.bodies || []).map((b) => target(b, f)).filter((q) => q.visible)
  for (const q of rows) {
    glyph(q, f)
    q.foreground = foreground(family, f, q)
  }
  // Keep the largest accessible targets first, even on the far side of
  // a longitude seam. Moving the ship must not change the focused key.
  const local =
    eyes
      ?.map((b) => cloudFix(b, f, radius))
      .filter((q) => q.visible)
      .sort((a, b) => a.distance - b.distance) || []
  return local.concat(
    rows.sort(
      (a, b) =>
        Number(a.high || a.horizon) - Number(b.high || b.horizon) ||
        b.half - a.half ||
        a.body.way - b.body.way,
    ),
  )
}

export function acquire(optic, family, radius, key, eyes) {
  if (!optic) return false
  if (key == null || optic.aim?.key === key) {
    optic.aim = undefined
    return true
  }
  const q = candidates(family, optic.reading, radius, eyes).find((b) => b.key === key)
  if (!q || q.high || q.horizon) return false
  const from = optic.reading
  const angle = hypot(headingDelta(q.bearing, from.bearing), q.elevation + from.tilt)
  optic.tracking = false
  optic.aim = {
    key,
    body: q.body,
    start: NaN,
    bearing: from.bearing,
    tilt: from.tilt,
    duration: min(1.65, 0.36 + 0.42 * angle + 0.094 * Math.log2(optic.power)),
  }
  return true
}

export function pointOrb(optic, family, at, height, radius, yaw, t) {
  const a = optic.aim
  if (!a) return
  const f = observer(at, height, radius)
  const q = a.body.cloud ? cloudFix(a.body, f, radius) : target(a.body, f)
  if (q.high || q.horizon) {
    optic.aim = undefined
    return
  }
  // Track the moving point from the current geodetic position. Ease on
  // the short arc around north. Begin in the previous *world* bearing
  // so yawing the hull does not kick the camera.
  if (!Number.isFinite(a.start)) {
    a.start = t
    a.arc = headingDelta(q.bearing, a.bearing)
  }
  const u = max(0, min(1, (t - a.start) / a.duration))
  const weight = u * u * u * (10 - 15 * u + 6 * u * u)
  const arc = a.arc + headingDelta(q.bearing, a.bearing + a.arc)
  a.arc = arc
  const bearing = a.bearing + arc * weight
  optic.yaw = headingDelta(bearing, yaw)
  const tilt = (1 - weight) * a.tilt - weight * q.elevation
  optic.tilt = q.cloud ? min(Math.PI / 2 - 1e-7, tilt) : pitchStop(tilt)
  if (u < 1) q.slewing = true
  else if (!q.cloud) q.foreground = foreground(family, f, q)
  return q
}
