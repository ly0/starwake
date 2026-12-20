// Local clearance in kilometres. The reference path used for navigation is
// still the heliocentric chord between catalogue anchors. Here, as in the
// local flight view, only the port has an offset from its beacon.
import { arrivalPoint as physicalArrival } from './clearray.js'
import { finalApproach } from './approachplan.js'
import { linkAxis } from './gateaxis.js'
import { installedYaw, modelOffset, objectScale } from './proportions.js'
import { apronPose } from './shipvista.js'
import { entryLens } from './approachlens.js'
import { gateFraming, receivingPose } from './gateframing.js'
import { structure } from './dimensions.js'
import {
  flightSeat,
  transmitted,
  exitVector,
  trafficPad,
  alongArc,
  pilotTrack,
  courseTangent,
} from './endpoints.js'
import { angles } from './parallax.js'
export { exitVector }

const clamp = (x) => Math.max(0, Math.min(1, x))
function step(a, b, k) {
  const v = clamp((k - a) / (b - a))
  return v * v * v * (10 + v * (-15 + 6 * v))
}
const spin = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const direction = (yaw, pitch) => {
  const c = Math.cos(pitch)
  return [c * Math.sin(yaw), Math.sin(pitch), -c * Math.cos(yaw)]
}
const unit = (v) => {
  const d = Math.hypot(...v)
  return d > 1e-10 ? v.map((q) => q / d) : [0, 0, -1]
}
export function laneEndpoint(id, way, pilot, catalog, ship, rangeKm = 0, from = 0, side = 0) {
  const plan = finalApproach(id, way, pilot, catalog, from, side)
  if (!plan) return null
  const { hub, gate } = plan
  const near = ship || (gate || rangeKm > 0 ? physicalArrival(plan, rangeKm || 7.8) : trafficPad(pilot, hub))
  const beacon = [
    transmitted(hub.x) - transmitted(near.x),
    transmitted(hub.z || 0) - transmitted(near.z || 0),
    transmitted(near.y) - transmitted(hub.y),
  ]
  const offset = modelOffset({ ...hub, x: transmitted(hub.x), y: transmitted(hub.y) })
  const delta = beacon.map((d, i) => d + offset[i])
  const lane = unit(beacon)
  const radius = Math.hypot(...beacon)
  const axis = gate ? linkAxis(id, way) : null
  return {
    id,
    way,
    hub,
    gate,
    delta,
    beacon,
    radius,
    // Framing uses the same arrival bands as the navigator. Geometry,
    // depth and angular size continue to use the actual centre distance.
    gap: Math.max(0, radius - (hub.rimM || 0) / 1000),
    lane,
    axis,
    yaw: gate ? -axis.yaw : installedYaw({ ...hub, x: transmitted(hub.x), y: transmitted(hub.y) }, id, way),
    composed: !ship && (!!side || (gate && rangeKm >= 9.6)),
    estimate: !ship && !gate && !rangeKm,
  }
}
// At a polar arrival there is no useful horizontal sightline. A camera
// looking straight down puts the hull, beacon and arch on top of each
// other. Frame two subjects on separate thirds, without moving either.
// Both the envelope fitter and the actual WebGL camera use this offset.
export function frameOffset(w, h, shoulder) {
  return (w / h < 1.15 ? 0.24 : 0.34) * h * shoulder
}
export function landingPose(site, box) {
  if (site.apron && box.points) return apronPose(site, box)
  if (site.receiving && site.hub.rimM) return receivingPose(site, box)
  const { delta, radius, gap = radius } = site
  const ordinaryGate = site.gate && site.composed && box.hull >= 22 && gap >= 6 && Math.abs(delta[1]) < 0.025
  let yaw = Math.atan2(delta[0], -delta[2])
  if (site.citadel) {
    const small = box.w / box.h < 1.15
    const bank = small ? 0.48 : 0.72
    const pitch = 0.043 - Math.atan2(delta[1], Math.hypot(delta[0], delta[2]))
    return { yaw: yaw + bank, pitch: Math.max(-1.17, Math.min(1.31, pitch)), range: small ? 0.46 : 0.37 }
  }
  if (site.composed && box.points && !ordinaryGate) {
    // At the poles yaw is undefined, so use the installed azimuth.
    const { ratio, ...options } = box
    const run = Math.hypot(delta[0], delta[2])
    const small = box.w / box.h < 1.15
    if (run < 0.01) yaw = -site.yaw
    else yaw += small ? 0.05 : site.gate ? 0.132 : 0.178
    const tilt = -Math.atan2(delta[1], run)
    const pitchLimit = 1.51
    const pole = step(0.57, 1.27, Math.abs(tilt))
    const shoulder = tilt > 0 ? pole : 0
    if (run < 0.01 && site.gate) {
      // Look across the illuminated side when the yaw is unconstrained.
      const normal = site.axis.n
      yaw = Math.atan2(normal[0], -normal[2]) + (normal[1] * delta[1] < 0 ? Math.PI : 0) + 0.15
    }
    const opening = (small ? 0.106 : 0.182) * (1 - pole) - Math.sign(tilt) * pole * (small ? 0.349 : 0.312)
    const pitch = Math.max(-pitchLimit, Math.min(pitchLimit, tilt + opening))
    const fit = gateFraming({
      ...options,
      cy: box.cy - frameOffset(box.w, box.h, shoulder),
      delta,
      yaw,
      pitch,
      range: ((small ? 0.448 : 0.409) + 0.151 * pole) * ratio,
      pitchLimit,
    })
    return { yaw, pitch: fit.pitch, range: fit.range / ratio, shoulder }
  }
  if (!site.gate) return { yaw: yaw + 0.29, pitch: 0.187, range: 0.385 }
  if (gap >= 9.6 && !ordinaryGate) return { yaw: yaw + 0.094, pitch: 0.161, range: 0.406 }
  const u = clamp((gap - 2) / 4),
    close = 1 - u * u * (3 - 2 * u)
  yaw += 0.143 * close
  const pitch = 0.187 - close * (Math.atan2(delta[1], radius) + 0.02)
  const range = 0.385 + 0.61 * close
  const { ratio, ...options } = box
  const frame = { ...options, ratio, delta, yaw, pitch, range: range * ratio }
  const comp = (gap >= 6 && entryLens(frame)) || gateFraming(frame)
  return {
    slide: comp.slide || 0,
    yaw: comp.yaw ?? yaw,
    pitch: comp.pitch,
    range: comp.range / ratio,
  }
}

// Use a logarithmic window. A 900 km transfer never reaches the bright
// field of an AU-long one. Local structures do not ride along at cruise.
export function transitPower(trip) {
  if (!trip || trip.fraction == null) return 0
  const d = Math.min(trip.remaining, trip.travelled)
  const e = Math.log10(1 + Math.max(0, d))
  return (
    (0.065 + 0.935 * step(4.8, 7.9, Math.log10(trip.km))) *
    step(1.15, Math.min(5.8, Math.log10(0.34 * trip.km)), e)
  )
}
function lensFor(site, shape) {
  let box, aim
  return function pose(viewport) {
    if (!site) return null
    const { w, h, ratio, hull, cx, cy } = viewport
    if (
      box?.w === w &&
      box?.h === h &&
      box?.ratio === ratio &&
      box?.fov === viewport.fov &&
      box?.hull === hull &&
      box?.cx === cx &&
      box?.cy === cy
    )
      return aim
    box = viewport
    aim = landingPose(site, { ...viewport, points: shape?.points })
    return aim
  }
}
// A reconnect or a short return under thrust has no incoming warp track.
// Resolve the very same composition from the reported ship position.
export function localFrame(s, id, way, composed = true) {
  const b = laneEndpoint(id, way, s.id, s.catalog, s.me)
  if (!b) return null
  b.composed = composed
  const length = s.catalog?.hulls?.[s.self?.class]?.length / 1000
  if (!b.gate && length >= 0.875 && b.radius <= (s.me?.rimM || 0) * 0.001 + 1.7) {
    b.apron = true
    b.length = length
    b.face = s.me.face
  }
  b.receiving = b.gate && !!s.scene?.reception?.[s.id] && b.radius > 11.95
  if (b.receiving) {
    const hull = s.catalog?.hulls?.[s.self?.class]
    b.hullRadius = Math.max((hull?.radiusMM || 0) / 1e6, (s.me?.rimM || 0) / 1000)
  }
  return { apron: b.apron, pose: lensFor(b, structure(id, way, s.catalog)) }
}
function citadelEndpoint(id, way, flight, fix) {
  const port = flight?.port
  if (!port || !fix || !Array.isArray(port.pad)) return null
  const [x, y, z] = port.pad
  const hub = { kind: 'habitat', id: port.id, variant: port.variant, rimM: port.rimM, ...(port.face ? {face:port.face} : {}), x, y, z }
  const delta = [
    transmitted(x) - transmitted(fix.x),
    transmitted(z) - transmitted(fix.z || 0),
    transmitted(fix.y) - transmitted(y),
  ]
  const radius = Math.hypot(...delta)
  return {
    id,
    way,
    hub,
    delta,
    beacon: delta,
    lane: unit(delta),
    radius,
    yaw: installedYaw(hub, id, way),
    citadel: true,
    composed: true,
    gate: false,
    gap: radius - hub.rimM / 1000,
  }
}
export function makeTrack(s, id, from, to, departure, arrival) {
  const { me, id: pilot, catalog, self } = s
  const path = pilotTrack(s, from, to)
  const seat = flightSeat(self, pilot)
  const a = laneEndpoint(id, from, pilot, catalog, me)
  const b =
    citadelEndpoint(id, to, self.inbound, self.fix) ||
    laneEndpoint(id, to, pilot, catalog, seat || self.fix || null, self.orbitKm || 0, from, self.lane || 0)
  if (b && (seat || self.fix)) b.composed = true
  // Local meshes share the simulation basis even when the sky has been
  // rotated for a wide shot. Match the other pilots' view at both ends.
  const localDirection = ([x, y, z]) => [x, z, y]
  const away = path
    ? localDirection(courseTangent(path, 0))
    : a
      ? exitVector(departure.n, a.delta, a.gate ? 2.66 : objectScale(a.hub) + 2.8)
      : departure.n
  const toward = path ? localDirection(courseTangent(path, 1)) : b?.lane || arrival.n
  const start = angles(away),
    finish = angles(toward)
  const endInfo = !b?.citadel && (b?.composed || (b?.gate && b.gap < 9.6)) ? structure(id, to, catalog) : null
  const pose = lensFor(b, endInfo)
  return {
    id,
    from,
    to,
    path,
    fix: self.fix,
    drop: self.drop,
    side: self.lane || 0,
    km: self.orbitKm || 0,
    a,
    b,
    away,
    toward,
    pose,
    frame(trip, phase) {
      const departing = self.inbound ? trip.fraction < 0.5 : phase < 0.5,
        site = departing ? a : b
      const distance = (departing ? trip.travelled : trip.remaining) || 0
      const inside = step(0.19, 0.73, phase)
      const yaw = start.yaw + spin(start.yaw, finish.yaw) * inside
      const pitch = start.pitch + (finish.pitch - start.pitch) * inside
      const n = direction(yaw, pitch)
      let shift = null
      if (site) {
        const pos = trip.place ?? (path && trip.fraction != null ? alongArc(path, trip.fraction) : null)
        if (path && pos && pos.way === site.way) {
          const start = departing ? path.a : path.b
          const [x, y, z] = start.map((v, i) => v - pos.offset[i])
          shift = [site.delta[0] + x, site.delta[1] + z, site.delta[2] + y]
        } else shift = site.delta.map((x, i) => x + distance * (departing ? -away[i] : toward[i]))
      }
      return { departing, site, distance, shift, yaw, pitch, n, power: transitPower(trip) }
    },
  }
}
