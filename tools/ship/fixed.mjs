// Fittings, cargo transfer and damage anchors must follow the same
// stationary steel as the online renderer. Keep the full rest index
// available for projections and dimension checks.
import { readFileSync } from 'node:fs'
import { separateDoors } from '../../web/baydoors.js'
import { separateVanes } from '../../web/heatwings.js'
import { separateRotors } from '../../web/rotors.js'

const manifest = JSON.parse(readFileSync(new URL('../../web/media/hulls/manifest.json', import.meta.url)))
export function stationary(layers, model) {
  const kilns = manifest[model]?.kilns
  if (kilns) separateVanes(layers, kilns, true)
  const journals = manifest[model]?.projectors ?? manifest[model]?.vanes
  if (journals) separateVanes(layers, journals)
  if (manifest[model]?.rotors) separateRotors(layers, manifest[model].rotors)
  if (manifest[model]?.shutters) separateDoors(layers, manifest[model].shutters)
}
