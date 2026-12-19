import { KM_AU } from './foldspeed.js'
import { ringScreen } from './ringray.js'
import { solarExposure } from './daylight.js'

// The unit is the irradiance on a normal surface 1 AU from THIS primary.
// This ratio needs neither a bolometric model nor a guessed luminosity.
// Superposed occultations are already integrated by solarExposure.
export function sunlight(field) {
  const light = field.light
  if (light.spectral === 5 || !(light.distance > 0)) return null
  const fraction = solarExposure(field).fraction
  const range = light.distance / KM_AU
  const open = 1 / (range * range)
  return { range, open, fraction, direct: fraction * open }
}
// Only attenuate the visible part of the disk. Keep "fraction" strictly
// geometric, so a clear view through the rings can still read 100%.
export function incidentLight(field) {
  const light = sunlight(field)
  if (!light) return null
  const screen = ringScreen(field)
  if (!screen) return light
  return { ...light, screen, direct: light.direct * screen.factor }
}
// The reflected light comes from the planet's orbit. The observer can
// move past a moon or cross the entire system without changing that range.
// Leave room for the camera's ambient response on faint outer planets.
export function reflectedGain(primary, body) {
  if (primary?.spectral === 5 || !body?.xyz) return 1
  const range = Math.hypot(...body.xyz) / KM_AU
  if (!(range > 0)) return 1
  return 0.55 + 0.45 * rolloff(1 / (range * range), 0.22)
}

export function fluxLabel(value) {
  if (value === 0) return '0'
  if (value >= 1e5 || value < 0.00001) return value.toExponential(2).replace('e-', 'e−')
  return String(Number(value.toPrecision(4)))
}

// Auto exposure operates on the unoccluded value only. It must not
// brighten the missing light back up during a planetary eclipse.
const rolloff = (open, power) => {
  const x = open ** power
  return (2 * x) / (1 + x)
}
export function cameraLight(sun) {
  if (!sun) return { direct: 1, halo: 1, veil: 0, ambient: 1 }
  const direct = rolloff(sun.open, 0.22)
  const halo = rolloff(sun.open, 0.36)
  const ambient = 0.6 + 0.4 * direct
  return { direct, halo, ambient, veil: sun.fraction * halo }
}
