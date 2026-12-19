// Bake the same calibrated rigid silhouettes used by the flight renderer.
import { modelCount } from '../../web/shipkeys.js'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Group, Mesh } from 'three'
import { createShip } from '../../web/ship.js'
import { decode } from '../../web/keel.js'
import { calibrate } from '../../web/keelscale.js'
import { support } from '../support.mjs'

const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const all = []
for (let i = 0; i < modelCount(catalog); i++) {
  const model = i ? new Group() : createShip()
  const buffer = new Uint8Array(
    readFileSync('web/media/' + (i ? 'hulls/' + i + '.bin' : 'keel.bin')),
  ).buffer
  const { layers } = decode(buffer, i ? null : model.children[0].geometry.attributes.position.count)
  for (const geo of layers) model.add(new Mesh(geo))
  calibrate(model)
  all.push(support(model, 'hull' + i))
}
const body =
  '// Generated from calibrated 3D meshes by tools/ship/axes.mjs. Local XYZ × 10^7.\nexport const hullAxes=[\n' +
  all.map((q) => '  ' + JSON.stringify(q) + ',\n').join('') +
  ']\n'
const file = 'web/hullaxes.js'
if (process.argv.includes('--check'))
  assert.equal(readFileSync(file, 'utf8') === body, true, 'Rebuild the hull profiles')
else writeFileSync(file, body)
