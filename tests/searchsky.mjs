// Cross-check the catalogue against the physical survey rather than a
// screenshot. A planet with two stations must have exactly one body card.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { chartIndex, makeSearch, kinds, skyCard, parseTerm } from '../web/starseek.js'
import { soundKeys, plainName } from '../web/namesound.js'
import { validArrival, inSpace } from '../web/destination.js'
import {
  stars,
  starNumber,
  groups,
  regions,
  portList,
  stationName,
  gateWay,
  portAt,
  gateDest,
  bodyCode,
} from '../web/galaxy.js'
import { leg, separation } from '../web/astrometry.js'
import { route } from '../web/graph.js'
import { routeTarget, destinations, personal, library } from '../web/docksearch.js'
import { preview } from '../web/searchpreview.js'
import c from '../internal/sim/catalog.json' with { type: 'json' }
const start = performance.now()
const index = chartIndex()
const built = performance.now() - start
const search = makeSearch()
let runs = 0
const times = []
function run(text, options = {}) {
  const t = performance.now()
  const r = search({ text, ...options })
  times.push(performance.now() - t)
  runs++
  return r
}
const state = {
  scene: { sector: { id: 0 } },
  catalog: c,
  features: { rescue: true, inertia: true, pilotage: true },
  self: { class: 0, cargo: 32 },
  brief: {
    titles: c.honors.map((h, i) => h.tag + i),
    career: {
      items: [0, 7, 8],
      active: 0,
      ranks: [],
      devices: 1,
      markers: [{ id: 0, orbit: 6, name: '<b>我的港口 & 测点</b>' }],
    },
  },
}
const verifyArt = new Set()
function picture(row) {
  const html = preview(state, row)
  assert.ok(!html.includes('undefined') && !html.includes('NaN'), row.key + ' ' + html.slice(-190))
  for (const [, path] of html.matchAll(/(media\/[a-z0-9/.-]+\.webp)/gi)) {
    if (verifyArt.has(path)) continue
    assert.ok(existsSync(join('web', path)), path)
    verifyArt.add(path)
  }
  return html
}
for (const a of [...stars, ...groups, ...regions]) {
  const keys = soundKeys(plainName(a.name))
  assert.ok(
    keys.every((k) => /^[a-z0-9]+$/.test(k)),
    a.name,
  )
}
for (const [name, expected] of [
  ['朝钟', 'zhaozhong'],
  ['薄暮', 'bomu'],
  ['雁行岭', 'yanhangling'],
  ['朝圣道', 'chaoshengdao'],
  ['长夜', 'changye'],
  ['行情', 'hangqing'],
])
  assert.equal(soundKeys(name)[0], expected)
assert.equal(index.systems.length, stars.length)
const expected = {
  region: regions.length,
  group: groups.length,
  star: stars.length,
  gate: 0,
  port: 0,
  planet: 0,
  moon: 0,
  landmark: stars.length * 4,
}
for (const a of stars) {
  expected.gate += a.links.length
  expected.port += portList(a.id).length
  expected.planet += a.planets
  expected.moon += a.bodies.length - a.planets
}
assert.equal(index.berths.size, expected.port)
for (const a of stars)
  for (const way of portList(a.id)) {
    const name = stationName(a.id, way)
    const resolved = search({ text: name })
    assert.equal(resolved.at(0)?.key, 'w' + a.id + '-' + way, name)
    assert.equal(resolved.size, 1, name)
  }
console.log('PASS all printed dock addresses', expected.port)
const universe = run('', { section: 'site' }),
  seen = new Set()
assert.equal(
  universe.size,
  Object.entries(expected)
    .slice(3)
    .reduce((n, [, m]) => n + m, 0),
)
const local = run('本星系')
const counters = {}
let last = 0,
  repeated = 0
for (let i = 0; i < universe.size; i++) {
  const entry = universe.at(i)
  const { id, way, kind, key, name } = entry
  const q = stars[id],
    w = q.ways[way]
  assert.ok(w, key)
  assert.ok(entry.hops >= last)
  last = entry.hops
  assert.ok(!seen.has(key), key)
  seen.add(key)
  counters[kind] = (counters[kind] || 0) + 1
  const a = destinations(entry)
  assert.equal(a[0].opts.system, id)
  assert.equal(a[0].opts.way, way)
  assert.equal(a[0].opts.tab, 'orbits')
  assert.equal(a[1].opts.item, id)
  const landing = routeTarget(entry)
  assert.deepEqual(a[1].opts.arrival, landing)
  assert.ok(validArrival(id, landing))
  assert.equal(inSpace(landing), kind !== 'port')
  if (kind === 'gate') {
    assert.equal(gateDest(q, way), entry.exit)
    assert.equal(a[2].opts.system, entry.exit)
    assert.equal(a[2].opts.way, gateWay(entry.exit, id))
    assert.equal(name, q.name + ' → ' + stars[entry.exit].name)
  } else if (kind === 'port') {
    assert.ok(w[5])
    assert.equal(stationName(id, way), entry.name)
    assert.equal(landing, way)
  } else if (kind === 'planet' || kind === 'moon') {
    assert.equal(kind, w[3] ? 'moon' : 'planet')
    assert.ok(way >= 5 && way < q.gates[0])
    assert.ok(name.includes(bodyCode(w)))
    if (w[5]) repeated++
  } else assert.ok(way >= 1 && way <= 4 && kind === 'landmark')
  if (i % 271 === 0 || id === 0 || (entry.body && i % 91 === 0)) picture(entry)
}
for (const [kind, count] of Object.entries(expected)) {
  assert.equal(run('类型:' + kinds[kind]).size, count, kind)
  if (!['star', 'region', 'group'].includes(kind)) assert.equal(counters[kind], count)
}
console.log('PASS complete survey', expected, 'local hits', local.size, 'duplicate body/port grids', repeated)
assert.equal(run('星系:黑洞').size, stars.filter((a) => a.star === 5).length)
assert.equal(
  run('安等>=0.7 跳数≤2 类型:空间站').size,
  stars
    .filter((a) => a.security >= 0.7 && route(0, a.id).length <= 2)
    .reduce((n, a) => n + portList(a.id).length, 0),
)
for (const [i, t] of [
  [0, 'SHUgUAng'],
  [0, 'sgxx'],
  [0, '雨帆-001'],
  [0, '#0000'],
  [1, '白鹿径'],
  [64, '＃００６４'],
  [64, '№0064'],
  [64, '0064'],
  [64, '星系:64'],
  [64, 'jinhai'],
  [4095, 'id:4095'],
]) {
  const q = run(t)
  assert.equal(q.at(0)?.key, 's' + i, t)
}
for (const t of [
  '-17',
  '类型:不存在',
  'id:65535',
  '星系:4096',
  '0→',
  '跳数<<1',
  '#0001 #0000',
  '本星系 #0064',
  '->1',
  '!',
  '类型:',
])
  assert.equal(run(t).size, 0, t)
for (const t of ['0 -> 1', '曙光星系→白鹿径', '0000 → 0001', 'sgxx → blj']) {
  const r = run(t)
  assert.equal(r.size, 1, t)
  assert.equal(r.at(0).key, 'w0-' + gateWay(0, 1))
}
assert.equal(run('白鹿径 → 曙光星系').at(0).key, 'w1-' + gateWay(1, 0))
assert.equal(run('0→4095').size, 0)
assert.equal(run('本星系 星门', { from: 0 }).size, stars[0].links.length)
for (let i = 0; i < stars.length; i += 137) {
  const a = stars[i],
    ports = portList(i)
  const hits = run('本星系 类型:空间站', { from: i, way: a.gates[0] })
  assert.equal(hits.size, ports.length)
  const distances = ports.map((w) => leg(i, a.gates[0], w).au).sort((a, b) => a - b)
  for (const [n, item] of hits.slice().entries()) {
    assert.equal(item.hops, 0)
    assert.equal(item.measure, separation(distances[n]))
    const found = run(stationName(i, item.way))
    assert.equal(found.at(0)?.key, item.key, item.name + ' -> ' + found.at(0)?.name)
  }
  const choose = run('星系:' + a.name)
  assert.equal(choose.at(0)?.id, i, a.name)
  const from = (i + 97) % stars.length
  assert.equal(run('星系:' + starNumber(i), { from }).at(0)?.hops, route(from, i).length)
}
const examples = library(state, [])
for (const row of examples) {
  picture(row)
  const go = destinations(row)
  for (const v of go) {
    assert.ok(v.page || v.view)
    if (v.page) assert.ok(v.opts.tab)
    assert.ok(v.label)
  }
}
state.exchange = {
  sector: 0,
  assets: [
    { id: portAt(0, 6), items: [0, 0, 3] },
    { id: 64, items: [0, 5] },
  ],
}
const privateRows = personal(state)
assert.equal(privateRows.length, 6)
const extras = [...examples, ...privateRows]
for (const [query, key] of [
  ['雨燕', 'hull1'],
  ['v-04', 'hull1'],
  ['tt-41', 'npc10'],
  ['鲸灯', 'npc10'],
  ['类型:装备 惯性', 'mod17'],
  ['模块:惯性', 'mod17'],
  ['仓库:蓝冰', 'stock24576-2'],
  ['货舱:蓝冰', 'hold-2'],
  ['类型:航标 我的港口', 'mark0'],
]) {
  const hits = run(query, { extras })
  assert.equal(hits.at(0)?.key, key, query + ' -> ' + hits.at(0)?.key)
}
const mark = privateRows[0]
const text = preview(state, mark)
assert.ok(text.includes('&lt;b&gt;我的港口 &amp; 测点&lt;/b&gt;'))
for (const row of privateRows) assert.ok(destinations(row).length)
const left = library({ ...state, features: {} }, [])
assert.ok(!left.some((row) => ['v-track', 'v-launch'].includes(row.key)))
const stable = run('本星系 星门')
const later = run('本星系 星门', { from: 17 })
assert.equal(stable.at(0).id, 0)
assert.equal(later.at(0).id, 17)
assert.equal(stable.slice(0, 5000).length, stable.size)
assert.deepEqual(stable.slice(stable.size, 4), [])
console.log(
  'PASS aliases, directional endpoints, route addresses, private assets, chart labels and equipment',
  examples.length,
  verifyArt.size,
)
console.log('Node timing (ms)', {
  queries: runs,
  build: built.toFixed(2),
  terms: index.dictionary.length,
  median: times.sort((a, b) => a - b)[Math.floor(runs * 0.5)].toFixed(2),
  p95: times[Math.floor(runs * 0.95)].toFixed(2),
  max: Math.max(...times).toFixed(2),
})
