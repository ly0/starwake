import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { condition, frameCapacity, reserve, layerSummary, layerTitle } from '../web/plating.js'
import {
  amount,
  append,
  archiveSize,
  blank,
  channels,
  direction,
  encounters,
  flow,
  loadSalvos,
  selectedRows,
  summarize,
  weapon,
} from '../web/salvos.js'

let checks = 0
for (const [j, h] of catalog.hulls.entries()) {
  const f = catalog.frames[j]
  for (const increase of [0, 35, 101]) {
    const maxHull = h.armor + increase
    const core = frameCapacity(h, f.role, maxHull)
    assert(core > 0 && core < maxHull)
    assert.equal(core, frameCapacity(h, f.role, h.armor))
    for (const hull of [1, core - 1, core + 1, maxHull]) {
      for (const breach of [0, 3, core - 2, core, maxHull + 10]) {
        const b = condition(
          { catalog },
          { class: j || undefined, maxHull, hull, maxShield: 140, shield: 39, breach },
        )
        assert.equal(b.left[1] + b.left[2], hull)
        assert(b.left[2] > 0 && b.left.every((v, n) => v >= 0 && v <= b.max[n]))
        assert.equal(b.max[1] + b.max[2], maxHull)
        assert.equal(b.max[2], core)
        if (!breach) assert.equal(b.left[2], Math.min(core, hull))
        if (hull === maxHull) assert.equal(b.left[2], core)
        checks++
      }
    }
  }
}
assert.deepEqual(
  [reserve(0, 0), reserve(1, 900000), reserve(899999, 900000), reserve(900000, 900000)],
  [0, 1, 99, 100],
)
assert.equal(layerSummary([12, 0, 19]), '护盾 12 · 结构 19')
assert.equal(layerTitle({ left: [0, 5, 1], max: [0, 7, 3] }), '装甲 5 / 7 · 结构 1 / 3')
assert.equal(channels(1 | 128 | 256), 'F1 + F8 + 无人机')
const sample = {
  n: 1,
  frame: 47,
  meters: 1230,
  at: 1777777777000,
  system: 0,
  orbit: 1,
  peer: 'ship-01',
  name: '云雀',
  way: 1,
  kind: 'player',
  effect: 'pulse',
  hp: [5, 7, 11],
  fire: { group: 1, emitter: 0 },
}
const row = (dt, q = {}) => ({ ...sample, n: 1 + dt, frame: 47 + dt, at: sample.at + dt, ...q })
const list = [
  sample,
  row(1, { effect: 'link', way: 0, hp: [0, 7, 0], fire: undefined }),
  row(3, { effect: 'immune', way: 1, hp: [0, 0, 0] }),
  row(4, { effect: 'limit', way: -1, hp: [0, 0, 0] }),
  row(12, { effect: 'miss', way: 1, hp: [0, 0, 0] }),
  row(9998, { effect: 'link', way: -1, hp: [19, 0, 0] }),
  row(9999, { way: -1, hp: [0, 18, 0], name: '卯星' }),
  row(10000, { effect: 'tide', fire: { emitter: 2, lens: 1, group: 6, delay: 800 }, hp: [26, 14, 22] }),
]
assert.deepEqual(list.map(flow), ['out', 'aid', 'denied', 'denied', 'denied', 'aid', 'into', 'out'])
assert.deepEqual(list.map(direction), ['造成', '自修', '免疫', '防护阻断', '未命中', '受援', '承受', '造成'])
assert.equal(weapon(catalog, list.at(-1)), catalog.emitters[2].name)
assert.equal(selectedRows(list, catalog, 'f2').length, 1)
assert.equal(selectedRows(list, catalog, ' 卯星 ').length, 1)
assert.equal(selectedRows(list, catalog, catalog.lenses[1].name).length, 1)
const report = summarize(list)
assert.deepEqual(report.sums, { out: 85, into: 18, aid: 26 })
assert.deepEqual(report.ten, { out: 62, into: 18, aid: 26 })
assert.deepEqual(report.layers.out, [31, 21, 33])
assert.equal(report.hits.denied, 3)
assert.equal(
  report.bars.reduce((total, r) => total + r.out + r.into + r.aid, 0),
  list.reduce((total, r) => total + amount(r), 0),
)
const log = blank()
assert.equal(append(log, { rows: list }), 8)
append(log, {
  rows: [
    row(56000),
    row(56001, { orbit: 4 }),
    row(56002, { system: 23, orbit: 4 }),
    row(56003, { system: 23, orbit: 4, frame: 0, n: 1 }),
  ],
})
assert.equal(encounters(log.rows).length, 5)
assert.equal(
  append(log, { rows: [null, {}, row(2, { hp: [0, 0, -1] }), row(2, { effect: '__proto__' })], skipped: 4 }),
  0,
)
assert.equal(log.skipped, 8)
assert.equal(
  append(log, { rows: Array.from({ length: archiveSize + 20 }, (_, i) => row(60000 + i)) }),
  archiveSize + 20,
)
assert.equal(log.rows.length, archiveSize)
assert.equal(log.pruned, 32)
const reloaded = loadSalvos(JSON.stringify(log))
assert.equal(reloaded.rows.length, archiveSize)
assert.deepEqual(summarize(reloaded.rows), summarize(log.rows))
assert.equal(reloaded.pruned, log.pruned)
assert.deepEqual(loadSalvos('not a cache'), blank())
console.log(
  'PASS',
  catalog.hulls.length,
  'hull frames,',
  checks,
  'damage states, attack/defence/repair accounting, ten-second window, filtering, rollover and session reload',
)
