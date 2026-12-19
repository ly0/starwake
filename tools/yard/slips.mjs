// Calibrate against the real Blender vertices, not the spherical approach boundary.
// Store one integer convex envelope per scale model. Lengths stay in metres here.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { Group, Mesh } from 'three'
import { support } from '../support.mjs'
import { installationRadius } from '../../web/stationgauge.js'
import { template, unpackCasting, castingBounds } from '../../web/partsweep.js'
import { hasDock, harborLabel } from '../../web/berthspec.js'

const inventory = JSON.parse(readFileSync('internal/sim/territory.json'))
const shelters = inventory.articles.filter((v) => hasDock(v.id))
assert.equal(shelters.length, 14)
const records = []
for (const { id, name, art, stats } of shelters) {
  assert.equal(art, id)
  const rimM = installationRadius(id)
  assert(stats.size >= 2 && stats.size <= 4 && stats.radius > 0 && rimM > 0)
  const hull = new Uint8Array(readFileSync('web/art/mill/' + art + '.bin'))
  const parts = unpackCasting(hull.buffer, 10000 + art).parts
  const geometry = parts.map(template)
  const { center, radius } = castingBounds(geometry)
  const root = new Group()
  const body = new Group()
  for (const g of geometry) body.add(new Mesh(g))
  body.position.copy(center).negate()
  // postCasting mounts Blender's vertical Z along the scene's Y axis.
  // The installation heading is applied later, once a sector is selected.
  root.rotation.x = -Math.PI / 2
  root.scale.setScalar(1 / radius)
  root.add(body)
  const points = support(root, 'yard ' + id)
  let squared = 0
  for (let k = 0; k < points.length; k += 3) {
    for (let j = 0; j < k; j += 3) {
      squared = Math.max(
        squared,
        (points[k] - points[j]) ** 2 +
          (points[k + 1] - points[j + 1]) ** 2 +
          (points[k + 2] - points[j + 2]) ** 2,
      )
    }
  }
  const span = Math.round(Math.sqrt(squared) * rimM * 1e-4) / 1000
  assert(span > rimM && span <= rimM * 2 + 0.01)
  const record = {
    variant: id,
    size: stats.size,
    name: name.split(' · ')[0],
    rimM,
    signatureM: stats.radius,
    span,
    points,
  }
  records.push('  ' + id + ': ' + JSON.stringify(record) + ',')
  console.log(record.name, harborLabel(record), parts.length, 'parts,', span, 'm')
}
const body =
  '// Baked by tools/yard/slips.mjs from flight geometry. Y-up XYZ in 10⁻⁷ of the approach radius.\n' +
  'export const yardAxes = {\n' +
  records.join('\n') +
  '\n}\n'
const file = 'web/yardaxes.js'
if (process.argv.includes('--check')) assert.ok(readFileSync(file, 'utf8') === body, 'Rebuild yard profiles')
else writeFileSync(file, body)
console.log('Verified', shelters.length, 'facilities and', body.length, 'characters')
