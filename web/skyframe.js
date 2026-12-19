// The flight director can change where the constellations fall across
// the hull, but never the size or mutual separation of objects. Work in
// kilometre-relative vectors before reducing the field to a unit sphere.
import * as T from 'three'
import { wayAt, stars, gateDest, inDeep } from './galaxy.js'
import { fieldAt, angles } from './parallax.js'
import { berthPosition } from './installation.js'
import { linkAxis } from './gateaxis.js'
import { initialYaw } from './proportions.js'
import { shadowBoundary } from './deckshadow.js'

const from = (n) => new T.Vector3().fromArray(n)
function ray(yaw, latitude) {
  const c = Math.cos(latitude)
  return new T.Vector3(c * Math.sin(yaw), Math.sin(latitude), -c * Math.cos(yaw))
}
// Make a right-handed orthonormal triad, including at conjunction.
function basis(axis, ref) {
  const z = axis.clone().normalize()
  const y = new T.Vector3().crossVectors(z, ref)
  if (y.lengthSq() < 1e-15)
    y.crossVectors(z, Math.abs(z.y) > 0.94 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0))
  y.normalize()
  return new T.Matrix4().makeBasis(new T.Vector3().crossVectors(y, z), y, z)
}

export function portraitWeight(width, height) {
  return 1 - T.MathUtils.smootherstep(width / height, 0.43, 1.07)
}
// In a tall frame the planet rises behind the gantry. Turn the entire
// celestial sphere once, preserving all angles, radii and occultations.
export function director(field, portrait = 0) {
  // Do not roll a grazing silhouette across the surface when the
  // viewport rotates. Both lenses see the same installed yard.
  if (portrait && shadowBoundary(field)) portrait = 0
  const { id, way, light } = field
  const a = stars[id]
  const host = field.byKey.get(field.home)
  const gate = gateDest(a, way) != null
  const u = Math.sin(way * 47.66 + id * 0.254)
  const v = Math.cos(way * 66.31 + id * 12.199)
  // A berth does not always lie along the starter system's inbound
  // axis. The camera opens 0.29 rad to the right of its bearing.
  const berth = gate ? null : berthPosition(id, way)
  const forward =
    gate || inDeep(way) || (id === 0 && way === 0)
      ? -initialYaw
      : Math.atan2(berth[0], berth[1]) + 0.29
  // Allow the limb of a nearby giant to extend beyond the frame,
  // leaving room for the dock and the pilot. Small bodies fit whole.
  const wide = Math.max(0, host.half - 0.2)
  let az = forward + 0.309 + wide * 0.899 + 0.026 * u
  let alt = 0.106 + 0.047 * v + 0.124 * wide
  let key = ray(forward - 0.056, 0.063)
  if (way === 0) {
    const low = [3, 4, 8, 11, 15].includes(a.region)
    az = forward + 0.297 + 0.846 * wide + 0.031 * u
    alt = low ? -0.237 - 0.33 * wide : 0.106 + 0.055 * v + 0.12 * wide
    key = ray(forward - 0.088, low ? 0.107 : 0.045)
    if (!id) {
      az = -0.286
      alt = 0.145
    }
  } else if (way === 1) {
    az = forward - 0.01
    alt = -0.28 - host.half * 0.67
    key = ray(forward + 0.04, 0.07)
  } else if (way === 2) {
    az = forward + 0.201 + 0.57 * host.half
    alt = 0.135
    key = ray(forward - 0.32, 0.061)
  } else if (gate) {
    az = forward + 0.317 + 0.8 * wide + 0.034 * u
    alt = 0.151 + 0.024 * v + 0.27 * wide
    key = ray(forward - 0.346, 0.127)
  } else if (host.type === 'moon') {
    az = forward + 0.227 + 0.381 * wide
    alt = -0.171 - 0.68 * host.half
    key = ray(forward - 0.083, 0.124)
  }
  if (portrait && (gate || wayAt(a, way)[5])) {
    const yaw = forward - (gate ? 0 : 0.215) * portrait
    const offset = gate ? 0.172 : 0.14
    az = T.MathUtils.lerp(az, yaw + offset + 0.89 * wide, portrait)
    alt = T.MathUtils.lerp(alt, 0.248 + 0.24 * wide, portrait)
    const glow = ray(yaw - 0.19, 0.085)
    key.lerp(glow, portrait).normalize()
  }
  if (gate) {
    // At a gate the receiver is a second, physical anchor. The director
    // may only roll about that line. This is the closest possible position
    // to the desired composition while preserving the exact gate bearing.
    const n = from(linkAxis(id, way).n)
    const start = from(host.n).projectOnPlane(n)
    const finish = (host === light ? key : ray(az, alt)).projectOnPlane(n)
    const cos = start.dot(finish),
      sin = n.dot(start.cross(finish))
    return new T.Quaternion().setFromAxisAngle(n, Math.atan2(sin, cos))
  }
  const star = from(light.n)
  let sky, local
  if (a.star === 5 && way === 0 && !light.shadow?.full) {
    sky = basis(star, from(host.n))
    local = basis(ray(forward + 0.179, 0.111), ray(forward + 0.642, -0.17))
  } else if (host === light) {
    const ref = way === 4 ? ray(forward + 0.201, 0.14) : key
    sky = basis(star, new T.Vector3(0, 1, 0))
    local = basis(ref, new T.Vector3(0, 1, 0))
  } else {
    sky = basis(from(host.n), star)
    local = basis(ray(az, alt), key)
  }
  return new T.Quaternion().setFromRotationMatrix(local.multiply(sky.transpose())).normalize()
}

// The course is fixed in heliocentric space. Blend the two cinematic
// sky frames in a basis aligned with that course. Interpolating arbitrary
// quaternions directly can send the heading over a pole and whip the helm
// through 180 degrees. Here only roll remains for the quaternion slerp.
function aligned(yaw, pitch) {
  return new T.Quaternion().setFromEuler(new T.Euler(pitch, -yaw, 0, 'YXZ'))
}
function endpoint(rotation, n) {
  const { yaw, pitch } = angles(from(n).applyQuaternion(rotation).toArray())
  const roll = aligned(yaw, pitch).invert().multiply(rotation)
  return { yaw, pitch, roll }
}
function crossing(a, b, t) {
  const delta = b.yaw - a.yaw
  const yaw = a.yaw + t * Math.atan2(Math.sin(delta), Math.cos(delta))
  const pitch = a.pitch + (b.pitch - a.pitch) * t
  return aligned(yaw, pitch).multiply(a.roll.clone().slerp(b.roll, t)).normalize()
}
export function flightDirector(portrait = 0) {
  const last = new Map()
  let transfer = null
  const turn = new T.Quaternion(),
    rot = new T.Matrix4(),
    axis = new T.Vector3()
  const local = new T.Matrix3(),
    inertial = new T.Matrix3()
  function visit(id, way) {
    const index = id + '-' + way
    if (!last.has(index)) {
      if (last.size >= 3) last.delete(last.keys().next().value)
      last.set(index, director(fieldAt(id, way), portrait))
    }
    return last.get(index)
  }
  return (id, way, instrument, trip, destination, phase) => {
    if (instrument) turn.identity()
    else {
      turn.copy(visit(id, way))
      if (trip?.observer) {
        if (!transfer || transfer.id !== id || transfer.from !== way || transfer.to !== destination) {
          transfer = {
            id,
            from: way,
            to: destination,
            a: endpoint(turn, trip.n),
            b: endpoint(visit(id, destination), trip.n),
          }
        }
        const t = T.MathUtils.smoothstep(phase, 0.195, 0.71)
        if (t >= 1) turn.copy(visit(id, destination))
        else if (t > 0) turn.copy(crossing(transfer.a, transfer.b, t))
      }
    }
    local.setFromMatrix4(rot.makeRotationFromQuaternion(turn))
    inertial.copy(local).transpose()
    let course = trip
    if (trip && !instrument) {
      const n = axis.fromArray(trip.n).applyMatrix3(local).toArray()
      course = { ...trip, ...angles(n), n }
    }
    return { id, way, instrument, local, inertial, trip: trip?.observer ? trip : null, course }
  }
}

// A landing can place the beacon almost directly behind the incoming
// trajectory. Take a smooth arc to it. The axis is fixed when the
// manoeuvre starts, so crossing the +/-180 seam cannot flip direction.
export function openingSlew(at, yaw, pitch, goal, alt) {
  const spin = Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw))
  const rise = alt - pitch
  const duration = Math.min(1.72, 0.65 + 0.358 * Math.hypot(spin, rise))
  return (time) => {
    const q = T.MathUtils.smoothstep(time - at, 0, duration)
    if (q >= 1) return null
    return { yaw: yaw + spin * q, pitch: pitch + rise * q }
  }
}
