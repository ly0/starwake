// Photographic environment lights at one observer. A moving camera
// and a fixed port share the optics but not necessarily the observer.
import * as T from 'three'
import { planetshine } from './planetshine.js'
const pigment = new T.Color(),
  spectrum = new T.Color(),
  neutral = new T.Color(0xf9fbff)
const cache = new WeakMap()
export function reflection(field) {
  if (cache.has(field)) return cache.get(field)
  const { flux, n, sources } = planetshine(field)
  const color = new T.Color(0)
  let power = 0
  if (flux >= 1e-7) {
    // The atmospheric component of the reflected light is close to neutral.
    let weight = 0
    for (const item of sources) {
      color.add(pigment.set(item.body.tint).multiplyScalar(item.flux))
      weight += item.flux
    }
    color.multiplyScalar(1 / weight).lerp(neutral, 0.084)
    spectrum.set(field.light.tint).lerp(neutral, 0.78)
    color.multiply(spectrum)
    power = 2.92 * (1 - Math.exp(-7.2 * Math.sqrt(flux))) * T.MathUtils.smoothstep(flux, 1e-7, 1.3e-5)
  }
  const result = { color, power, n }
  cache.set(field, result)
  return result
}
export const fillGain = (amount, ambient) => (0.27 + 0.48 * Math.sqrt(amount)) * ambient
export const bounceGain = (amount, ambient) => (1.21 - 0.3 * amount) * Math.sqrt(ambient)
