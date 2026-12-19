// Generate the offline terminal directory from the same catalogue and
// rule functions that run on the bridge. No game save or account is used.
import { strict as assert } from 'node:assert'
import { readFile, writeFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { stars, portList, portAt, portRating, atShelter } from '../../web/galaxy.js'
import { structure, structureType } from '../../web/dimensions.js'
import { vehicleSpec, capsuleClass } from '../../web/capspec.js'
import { stationFit } from '../../web/stationfit.js'
import { stationIssue } from '../../web/stationpass.js'
import { stationTypes, stationRadii, serviceBay } from '../../web/stationgauge.js'
import { launchOnly, sizeRestriction, harborLabel } from '../../web/berthspec.js'
import catalog from '../../internal/sim/catalog.json' with { type: 'json' }
import reference from './haven.json' with { type: 'json' }
import { yardAxes } from '../../web/yardaxes.js'
const out = new URL('../../docs/terminal-170/', import.meta.url)
const check = process.argv.includes('--check')
const facilities = [
  [2, 5332],
  [3, 5333],
  [4, 5334],
  [2, 5341],
  [3, 5342],
  [4, 5343],
  [2, 5344],
  [3, 5345],
].map(([size, variant]) => ({ size, variant }))
const ships = Array.from({ length: capsuleClass + 1 }, (_, i) => {
  const h = vehicleSpec(catalog, i)
  const { name, code, family, capital } = h
  const { length, beam, height, span, side, end, fits } = stationFit(h, i)
  const docks = facilities.map((b) => (launchOnly(b, h) ? 2 : sizeRestriction(b, h) ? 0 : 1))
  const base = { catalog, self: { class: i }, scene: { sector: { id: 1 } } }
  const low = stationIssue(base)
  base.scene.sector.id = 0
  const high = stationIssue(base)
  return {
    i,
    name,
    code,
    family,
    capital: capital || 0,
    length,
    beam,
    height,
    span,
    side,
    end,
    fits,
    docks,
    low,
    high,
  }
})
const ports = [],
  models = []
const locations = new Set()
for (const star of stars) {
  const id = star.id
  for (const way of portList(id)) {
    const p = structureType(id, way, catalog)
    assert(!p.gate)
    const { title, style, design } = p
    const port = portAt(id, way)
    assert(!locations.has(port))
    locations.add(port)
    ports.push([id, way, style, portRating(port), star.name, title, atShelter(port) ? 1 : 0])
    if (!models[style]) {
      const { span } = structure(id, way, catalog)
      const seed = stationTypes[style]
      const radius = stationRadii[style]
      assert.equal(reference.stations.find((row) => row[0] === seed)[1], radius)
      models[style] = { style, design, seed, radius, span: span * 1000 }
    }
  }
}
assert.equal(ports.length, 15206)
assert.equal(ships.length, 215)
assert.equal(ships.filter((x) => x.fits).length, 201)
assert.equal(models.filter(Boolean).length, stationRadii.length)
// Numeric reference groups stay in the guide. The server never infers
// eligibility or ship length from a category's range of type radii.
const families = [
  '太空舱',
  '穿梭机',
  '护卫艇',
  '护卫舰',
  '截击舰',
  '突击护卫舰',
  '后勤护卫舰',
  '隐秘行动舰',
  '潜袭舰',
  '驱逐舰',
  '战术驱逐舰',
  '指挥驱逐舰',
  '拦截驱逐舰',
  '巡洋舰',
  '后勤巡洋舰',
  '重型突击巡洋舰',
  '侦察巡洋舰',
  '战略巡洋舰',
  '重型拦截巡洋舰',
  '战列巡洋舰',
  '攻击战列巡洋舰',
  '指挥舰',
  '战列舰',
  '重装战列舰',
  '特勤战列舰',
  '运输舰',
  '深空运输舰',
  '突破封锁运输舰',
  '采矿驳船',
  '高级采掘舰',
  '工业指挥舰',
  '货舰与运输货舰',
  '跳跃货舰',
  '工业旗舰',
  '无畏舰（含远征型）',
  '长轴无畏舰',
  '航空母舰',
  '指挥航母',
  '旗舰辅助舰',
  '超级航母',
  '泰坦',
]
assert.equal(reference.categories.length, families.length)
const groups = reference.categories.map(([codes, sde, count, min, max], i) => {
  const local = ships
    .filter((h) => codes.split(' ').includes(h.code.split('-')[0]))
    .sort((a, b) => b.span - a.span)
  assert(local.length > 0)
  const checks = new Set(local.map((h) => JSON.stringify([h.high, h.low, h.docks])))
  assert.equal(checks.size, 1, 'Split mixed berth permissions in ' + codes)
  return { family: families[i], sde, count, min, max, codes, members: local.map((h) => h.i) }
})
assert.deepEqual(
  groups.flatMap((row) => row.members).sort((a, b) => a - b),
  ships.map((v) => v.i),
)
const yards = reference.facilities.map(([type, radius, signature], i) => {
  const spec = yardAxes[5332 + i]
  assert.equal(spec.rimM, radius)
  assert.equal(spec.signatureM, signature)
  const { variant, size, name, span } = spec
  const key = facilities.findIndex(
    (v) => v.variant === variant || (v.variant <= 5334 && variant <= 5340 && v.size === size),
  )
  assert(key >= 0)
  return { variant, name, span, type, radius, signature, key }
})
const name = new URL('directory.js', out)
const doc =
  'window.terminalDirectory=' +
  JSON.stringify({
    ships,
    ports,
    models,
    groups,
    yards,
    berths: facilities.map(harborLabel),
    bay: serviceBay,
    edition: reference.release,
  }) +
  '\n'
if (check) {
  assert.equal(await readFile(name, 'utf-8'), doc)
  const inspect = async (stem) => {
    const path = new URL(stem + '.webp', out)
    const b = await readFile(path)
    assert(
      b.length > 1024 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP',
      fileURLToPath(path),
    )
  }
  for (const { i } of ships) for (const part of ['', '-nose']) await inspect('v' + i + part)
  for (const { style } of models) for (const part of ['', '-face', '-cut']) await inspect('p' + style + part)
} else await writeFile(name, doc)
console.log('Terminal directory', ships.length, ports.length, models.length, (await stat(name)).size)
