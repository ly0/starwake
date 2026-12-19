// A public manifest for the exact items used by the market and deployed
// models. Never reads a pilot, save, ledger or live session.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { unpackCasting } from '../../web/partsweep.js'
const source = JSON.parse(readFileSync('internal/sim/territory.json'))
const models = []
for (const item of source.articles) {
  if (item.branch !== 'mobile') continue
  const { id, art, name, maker, role, volume, stats, placement } = item
  assert.equal(art, id)
  const raw = new Uint8Array(readFileSync('web/art/mill/' + art + '.bin'))
  const { parts } = unpackCasting(raw.buffer, 10000 + art)
  const [factory, label, serial] = name.split(' ')
  assert(factory === maker && label && serial && placement.text)
  models.push({
    id,
    role,
    label,
    maker,
    serial,
    volume,
    stats,
    placement,
    parts: parts.map((p) => p.role),
  })
}
const path = 'web/fieldbook.json'
const json = JSON.stringify(models, null, 2) + '\n'
if (process.argv.includes('--check'))
  assert(readFileSync(path, 'utf8') === json, 'refresh ' + path + ' with node tools/ship/fieldbook.mjs')
else writeFileSync(path, json)
console.log(
  models.length,
  'types',
  new Set(models.map((x) => x.role)).size,
  'families',
  models.reduce((n, x) => n + x.parts.length, 0),
  'components',
)
