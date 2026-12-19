// The first 76 part IDs, and every ID in these families, are save keys.
// Append new families only. Local listings use packaged cubic metres.
// Added mass applies to an installed plate independently of its volume.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
const out = new URL('../internal/sim/catalog.json', import.meta.url)
const raw = readFileSync(out, 'utf8')
const source = JSON.parse(raw)
const parts = source.hardware.slice(0, 77)
const workshops = [
  ['星潮领航局', '鹞风', 'boost', '#6bcee6'],
  ['环港重工', '砧星', 'industry', '#e6ba7b'],
  ['回声学会', '回声', 'radar', '#96b2ec'],
  ['曙光守备队', '曙光', 'shield', '#ceabec'],
  ['远岫商盟', '远岫', 'cargo', '#f1b28e'],
  ['无垠救助会', '白帆', 'repair', '#6ed6c7'],
].map(([name, brand, icon, color]) => ({ name, brand, icon, color }))
for (let i = 1; i < parts.length; i++) {
  const g = parts[i]
  g.volume =
    g.position === 3
      ? [0, 5, 10, 20][g.size]
      : g.position === 4
        ? 15
        : [5, 19, 31, 42, 44].includes(i)
          ? 10
          : 5
}
function series(parent, title, skill, unit, named, grades) {
  const base = parts[parent]
  assert.equal(grades.length, 6)
  for (const [k, row] of grades.entries()) {
    const [rank, cpu, pg, cost, effect, corp, lp] = row
    const { burn, mass, energy, ...stats } = effect
    const edition = ['one', 'compact', named[0], 'two', 'fleet', 'fleet'][k]
    const name = [
      title + ' I',
      '紧凑型' + title,
      named[1] + title,
      title + ' II',
      ...grades.slice(4).map((r) => workshops[r[5] - 1].brand + ' · ' + title),
    ][k]
    const part = {
      name,
      position: base.position,
      category: base.category,
      icon: base.icon,
      series: parent,
      edition,
      volume: unit,
      cpu,
      pg,
      cost,
      requires: [skill, rank],
    }
    if (corp) Object.assign(part, { corp, lp })
    for (const key of ['active', 'mount', 'limit', 'group', 'shieldExt', 'ticks'])
      if (base[key]) part[key] = base[key]
    if (burn) part.burn = burn
    if (mass) part.mass = mass
    if (energy || base.energy) part.energy = energy || base.energy
    if (Object.keys(stats).length) part.effect = stats
    parts.push(part)
  }
}
// AB values are percentages of the hull's thrust bonus before skills.
series(
  32,
  '导流加力燃烧器',
  13,
  5,
  ['enduring', '持久型'],
  [
    [1, 13, 7, 2650, { burn: 109, energy: 29 }],
    [1, 8, 5, 4300, { burn: 109, energy: 29 }],
    [1, 13, 7, 4500, { burn: 109, energy: 22 }],
    [4, 16, 9, 8700, { burn: 128, energy: 31 }],
    [2, 12, 7, 15800, { burn: 133, energy: 28 }, 1, 160],
    [1, 10, 6, 14600, { burn: 118, energy: 19 }, 6, 110],
  ],
)
series(
  5,
  '蜂巢附甲板',
  3,
  10,
  ['restrained', '轻量型'],
  [
    [1, 13, 11, 4600, { armor: 102, mass: 360000 }],
    [1, 8, 8, 6350, { armor: 102, mass: 360000 }],
    [2, 13, 11, 6900, { armor: 102, mass: 210000 }],
    [4, 18, 14, 12200, { armor: 152, mass: 395000 }],
    [2, 11, 11, 22500, { armor: 154, mass: 315000 }, 2, 160],
    [3, 16, 12, 24600, { armor: 180, mass: 445000 }, 4, 200],
  ],
)
series(
  42,
  '弧光护盾扩展装置',
  16,
  10,
  ['restrained', '低辐射型'],
  [
    [1, 35, 26, 6200, { shield: 150, signature: 14 }],
    [1, 28, 22, 7600, { shield: 150, signature: 14 }],
    [2, 35, 26, 8150, { shield: 150, signature: 8 }],
    [4, 44, 34, 13600, { shield: 210, signature: 18 }],
    [2, 33, 26, 22600, { shield: 202, signature: 10 }, 6, 140],
    [2, 39, 30, 25200, { shield: 237, signature: 15 }, 4, 210],
  ],
)
series(
  30,
  '波谱测绘阵列',
  8,
  5,
  ['focused', '聚焦型'],
  [
    [1, 28, 4, 3750, { scan: 2, resolution: 5 }],
    [1, 21, 2, 5900, { scan: 2, resolution: 5 }],
    [2, 30, 4, 6100, { scan: 2, resolution: 13 }],
    [4, 39, 6, 11400, { scan: 4, resolution: 17 }],
    [2, 28, 4, 20800, { scan: 5, resolution: 16 }, 3, 150],
    [1, 24, 3, 19100, { scan: 3, resolution: 14, lockRange: 8 }, 1, 120],
  ],
)
series(
  28,
  '辉脉采集器',
  6,
  5,
  ['optimized', '增效型'],
  [
    [1, 31, 10, 4050, { mine: 6 }],
    [1, 23, 8, 5300, { mine: 6 }],
    [2, 33, 12, 7200, { mine: 8 }],
    [4, 40, 14, 12800, { mine: 10 }],
    [3, 34, 12, 21200, { mine: 11 }, 2, 150],
    [2, 28, 9, 20750, { mine: 9 }, 5, 125],
  ],
)
series(
  17,
  '矢量惯性稳定器',
  12,
  5,
  ['restrained', '低辐射型'],
  [
    [1, 14, 2, 3350, { agility: 18, signature: 7 }],
    [1, 9, 1, 4700, { agility: 18, signature: 7 }],
    [2, 14, 2, 6100, { agility: 18, signature: 3 }],
    [4, 19, 3, 9350, { agility: 23, signature: 8 }],
    [2, 13, 2, 18900, { agility: 24, signature: 6 }, 1, 145],
    [1, 11, 1, 17350, { agility: 21, signature: 2 }, 5, 120],
  ],
)
series(
  37,
  '磁流反应堆控制单元',
  15,
  5,
  ['optimized', '增效型'],
  [
    [1, 14, 0, 2900, { grid: 11 }],
    [1, 9, 0, 4180, { grid: 11 }],
    [3, 16, 0, 6000, { grid: 13 }],
    [5, 20, 0, 13500, { grid: 16 }],
    [2, 14, 0, 24300, { grid: 17 }, 2, 195],
    [2, 11, 0, 21200, { grid: 15 }, 3, 165],
  ],
)
series(
  39,
  '星标信号放大器',
  5,
  5,
  ['scoped', '远距型'],
  [
    [1, 16, 1, 3350, { resolution: 12, lockRange: 22 }],
    [1, 11, 1, 4900, { resolution: 12, lockRange: 22 }],
    [2, 16, 1, 6100, { resolution: 12, lockRange: 28 }],
    [4, 25, 3, 11700, { resolution: 19, lockRange: 32 }],
    [1, 15, 1, 18100, { resolution: 22, lockRange: 26 }, 3, 145],
    [3, 18, 1, 19500, { resolution: 16, lockRange: 37 }, 4, 175],
  ],
)
assert.equal(parts.length, 125)
// The registered shipyards append XL rigs. The shipyard compiler checks
// their complete definitions, while this compiler owns the base series.
assert.equal(source.hardware.length,128)
parts.push(...source.hardware.slice(125))
const block = (k, list) => '  "' + k + '": ' + JSON.stringify(list, null, 2).replaceAll('\n', '\n  ') + ',\n'
const fresh =
  raw.slice(0, raw.indexOf('  "hardware": [')) +
  block('hardware', parts) +
  block('workshops', workshops) +
  raw.slice(raw.indexOf('  "recipes": ['))
assert.equal(JSON.parse(fresh).workshops.length, 6)
if (process.argv.includes('--check')) {
  assert.deepEqual(source.hardware, parts, 'Run node tools/chandlery.mjs to refresh variants')
  assert.deepEqual(source.workshops,workshops)
} else writeFileSync(out, fresh)
console.log('PASS', parts.length - 1, 'parts, 8 variant families, 6 manufacturers')
