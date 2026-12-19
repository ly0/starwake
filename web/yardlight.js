// Installations are tied to a heliocentric address. Translating the
// camera, or changing an object's draw distance, must not move its shadow.
import * as T from 'three'
import { fieldAt } from './parallax.js'
import { modelOffset } from './proportions.js'
import { incidentLight, cameraLight } from './solarflux.js'
import { reflection, fillGain, bounceGain } from './yardfill.js'
import { shadowBoundary } from './deckshadow.js'

const models = new WeakMap()
export function registerYard(model, e, id, way, old = false) {
  if (e.kind !== 'station' && e.kind !== 'gate') return
  const solid = model.userData.solid
  const offset = new T.Vector3(...modelOffset(e, model.userData.stationDesign))
  const scale = model.scale.x * 0.001
  models.set(solid, { id, way, old, offset, scale, light: undefined })
}
export function yardLight(mesh, mode) {
  if (!mode || mode.trip || mode.instrument) return
  const yard = models.get(mesh.parent?.parent)
  if (!yard || yard.id !== mode.id || yard.way !== mode.way) return
  if (yard.light === undefined) {
    const { id, way, old, offset, scale } = yard
    const field = fieldAt(id, way, undefined, old === true ? 'port' : old)
    const sun = incidentLight(field)
    const exposure = cameraLight(sun)
    const sky = sun ? reflection(field) : null
    const amount = sun?.screen?.remaining ?? sun?.fraction
    yard.light = sun
      ? {
          key: fillGain(amount, exposure.ambient),
          bounce: bounceGain(amount, exposure.ambient),
          planet: sky.color.clone().multiplyScalar(sky.power * exposure.direct),
          side: new T.Vector3(...sky.n),
          offset,
          scale,
          axis: new T.Vector3(...field.light.n),
          full: 2.92 * exposure.direct * (sun.screen?.factor ?? 1),
          fraction: sun.fraction,
          half: field.light.half,
          boundary: shadowBoundary(field),
        }
      : null
  }
  return yard.light
}
