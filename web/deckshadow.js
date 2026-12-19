// Finite-source shadows measured in km relative to the installation.
// The observer may see the whole sun while the yard is in darkness.
import * as T from 'three'
import { transmission, solarExposure } from './daylight.js'

import { stationRadii } from './stationgauge.js'

const V = (a) => new T.Vector3().fromArray(a)
// The observer is at the service beacon, not at the model centre.
export const reachKM = Math.ceil(2 * Math.max(...stationRadii) / 1000)
export const steps = 256
const clamp = (v) => Math.max(-1, Math.min(1, v))
// Integrate the same rings as the optical instrument. Sample only
// within the penumbra and store 16-bit fractions in filterable RG.
function sample(alpha, beta, i) {
  if (i === 0) return 0
  if (i === steps) return 65535
  const delta = beta + alpha * ((2 * i) / steps - 1)
  const mask = { delta, half: beta, span: Math.sin(delta), bearing: 0, edge: Math.sin(beta / 2) ** 2 }
  return Math.round(65535 * transmission(alpha, [mask]))
}
function gradient(alpha, beta) {
  const pixels = new Uint8Array((steps + 1) * 2)
  for (let i = 0; i <= steps; i++) {
    const u = sample(alpha, beta, i)
    pixels[2 * i] = u >> 8
    pixels[2 * i + 1] = u & 255
  }
  return pixels
}
const boundaries = new WeakMap()
export function shadowBoundary(field) {
  if (!boundaries.has(field)) boundaries.set(field, resolve(field))
  return boundaries.get(field)
}
function resolve(field) {
  const star = field.light
  if (!star || star.spectral === 5 || !star.distance) return null
  const axis = V(star.n)
  const masks = solarExposure(field).list
  for (const body of field.bodies) {
    if (body.distance >= star.distance || body.half <= star.half * 2) continue
    const direction = V(body.n).multiplyScalar(body.distance)
    const along = axis.dot(direction)
    if (along <= 0) continue
    const radius = body.radius
    const arm = direction.clone().cross(axis)
    const clearance = arm.length() - radius
    const pen = along * Math.tan(star.half)
    // Retain the full multi-body reading for slowly varying shadows,
    // distant transits and overlapping foreground disks.
    if (
      pen > 500 ||
      Math.abs(clearance) > pen + reachKM + radius * (1 - Math.cos(star.half)) ||
      masks.some((m) => m.body !== body)
    )
      continue
    const inv = 1 / star.distance
    const bend = direction.clone().multiplyScalar(inv).sub(axis)
    const discriminant = arm.lengthSq() - radius * radius
    let ramp
    return {
      body,
      axis,
      arm,
      along,
      radius,
      clearance,
      pen,
      alpha: star.half,
      inv,
      bend,
      discriminant,
      // Search needs at most four samples. Build the full ramp only at
      // the displayed installation.
      read(i) {
        return (ramp ? ramp[2 * i] * 256 + ramp[2 * i + 1] : sample(star.half, body.half, i)) / 65535
      },
      get curve() {
        return (ramp ??= gradient(star.half, body.half))
      },
    }
  }
  return null
}
// Exact signed impact offset squared, as a polynomial in the offset x.
// Subtracting two ~5000 km radii after converting to float would erase
// the centimetre penumbra of a distant pulsar.
export function fieldShift(s, x) {
  const { axis, arm, radius, inv, along, bend, discriminant } = s
  const t = x.clone().cross(bend)
  const c = x.dot(axis)
  const scale = (2 * c - inv * x.lengthSq()) * inv
  const g = (discriminant + 2 * arm.dot(t) + t.lengthSq() + radius * radius * scale) / (1 - scale)
  const run = (along - 2 * c - x.dot(bend) + x.lengthSq() * inv) / Math.sqrt(1 - scale)
  const perp = Math.sqrt(Math.max(0, g + radius * radius))
  const contact = perp * Math.sqrt(Math.max(0, run * run + g)) + run * radius
  const ratio = g / contact
  return {
    clearance: g / (perp + radius),
    frac: Math.asin(clamp(ratio)) / (s.alpha / Math.sqrt(1 - scale)),
  }
}
export function exposureAt(s, point) {
  const u = (1 + clamp(fieldShift(s, point).frac)) * 0.5 * steps
  const i = Math.min(steps - 1, Math.floor(u)),
    k = u - i
  return (1 - k) * s.read(i) + k * s.read(i + 1)
}
