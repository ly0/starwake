// Match ship identifier, displayed scale and catalogue figures to the
// same model. No player, market or fitted-ship state in this public list.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { shipModel } from '../../../web/shipkeys.js'
import { flightGroup } from '../../../web/flightgroups.js'
const data = JSON.parse(readFileSync('internal/sim/catalog.json'))
const fleet = JSON.parse(readFileSync('web/media/hulls/manifest.json'))
const path = 'web/flightline.json'
const labels = ['烛塔王朝', '游弋诸部', '翡港联邦', '衡枢协约']
const ships = []
for (const [i, hull] of data.hulls.entries()) {
  if (!flightGroup(hull.line)) continue
  const { name, code, yard, line, role, family, length, beam, height } = hull
  const model = shipModel(i)
  const { drives, triangles, color } = fleet[model]
  assert.equal(fleet[model].yard, yard)
  assert.equal(fleet[model].length, length)
  assert.ok(drives.length && labels[yard - 1])
  ships.push({
    name,
    code,
    line,
    role,
    family,
    yard,
    model,
    length,
    beam,
    height,
    drives,
    triangles,
    color,
  })
}
const json = JSON.stringify({ labels, ships }, null, 2) + '\n'
if (process.argv.includes('--check'))
  assert.ok(readFileSync(path, 'utf8') === json, 'Rebuild recognition data')
else writeFileSync(path, json)
console.log('Recognition table', ships.length, 'hulls')
