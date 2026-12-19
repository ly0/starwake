import { strict as assert } from 'node:assert'
import {
  allKinds,
  byField,
  decodePlan,
  encodePlan,
  extraFields,
  fieldInfo,
  formatMeasurement,
  getPlan,
  groups,
  measurement,
  patterns, securityPattern,
  protectedMark,
  readLibrary,
  watchMark,
  watchMatch,
} from '../web/watchplan.js'
import { changeOrder, fieldHeaders } from '../web/watchcells.js'
import { components } from '../web/relative.js'

const keys = extraFields.map((f) => f[0])
assert.equal(new Set(keys).size, 21)
assert.deepEqual(groups.flatMap((g) => g[1]).sort(), [...allKinds].sort())
for (const p of patterns) {
  const copy = getPlan(p)
  assert.deepEqual(decodePlan(encodePlan(copy)), p)
  assert.notEqual(copy.fields, p.fields)
  assert.notEqual(copy.types, p.types)
  assert.deepEqual(copy, p)
  assert.deepEqual(getPlan({ ...p, ignored: 99 }), p)
  assert.throws(() => encodePlan({}), /参数/)
}
const blank = { plans: [], active: -1 }
for (const value of [null, {}, '[]', 'null', '{}', 'x', '[', undefined, ' '.repeat(40000)]) {
  assert.deepEqual(readLibrary(value), blank)
  assert.equal(decodePlan(value), null)
}
const first = patterns[0],
  pack = (more) => JSON.stringify({ plans: patterns, active: 1, ...more })
assert.deepEqual(readLibrary(pack({})), { plans: patterns, active: 1 })
for (const active of [-1, 4, null, 1.5, '1', false]) assert.equal(readLibrary(pack({ active })).active, -1)
for (const plans of [[first, first], [...patterns, first], ['x'], {}, null, [false]])
  assert.deepEqual(readLibrary(pack({ plans })), blank)
for (const invalid of [
  { types: ['player', 'player'] },
  { types: ['station', 'x'] },
  { types: [] },
  { fields: [] },
  { fields: ['speed', 'driveSpeed', 'radial', 'cross', 'angular'] },
  { fields: ['driveSpeed', 'driveSpeed'] },
  { name: '\u202eabc' },
  { name: ' ' },
  { name: 123 },
  { name: '12345678901' },
  { name: 'a\nb' },
  { range: -1 },
  { range: 501 },
  { range: 1.5 },
  { range: '1' },
  { range: NaN },
  { sort: 'angular' },
  { sort: 'constructor' },
  { showDocked: 1 },
  { marks: null },
  { keepLocks: 'false' },
  { relation: [] },
  { ascending: 0 },
  { destination: 'unknown' },
  { types: ['__proto__'] },
  { fields: ['toString'] },
]) {
  const broken = { ...first, ...invalid }
  assert.equal(getPlan(broken), null)
  assert.deepEqual(readLibrary(pack({ plans: [broken] })), blank)
}
const file = encodePlan({ ...first, randomState: { id: 'example' } })
assert.equal(file.includes('randomState'), false)
assert.equal(decodePlan(file.replace('starwake-overview/1', 'starwake-overview/2')), null)
assert.equal(decodePlan(file + ' '.repeat(9000)), null)
const self = { id: 'me', x: 0, y: 0, z: -1 },
  s = {
    id: 'me',
    me: self,
    features: { justice:true, safety:true },
    catalog: { hulls:[{family:'护卫舰',name:'巡光者',length:164},{family:'截击舰',name:'雨燕',length:128}] },
    scene: { sampled: 1000, sector: { security:0.9 } },
    entities: [{ id:'patrol',kind:'guard',target:'p',flag:'marshal' }],
    contactNotices: new Map([['p','lock']]),
    self: { ...self, target: 't', fire: 'f' },
    fleet: { members: [{ id: 'wing' }] },
    pinned: (id) => id === 'held',
    route: { selected: () => 'course' },
    selected: 'chosen',
  }
const q = {
  id: 'p',
  name: '成员12',
  kind: 'player',
  z: 2,
  x: 4,
  y: 0,
  distance: 5,
  shield: 20,
  hp: 90,
  maxHp: 120,
  action: 'approach',
  driveSpeed: 400,
  speedChange: -3.3,
  vector: components(4, 0, 3, -325, 0, -120),
}
const mineral = { kind: 'asteroid', hp: 123, id: 'ore', name: '矿', distance: 0.1 }
const fleet = { ...q, id: 'wing' }
const sample = { ...first, range: 5 }
assert.deepEqual(decodePlan(encodePlan(securityPattern)),securityPattern)
for (const invalid of [{interest:1},{interest:'constructor'},{shading:[]},{shading:'invalid'}])
  assert.equal(getPlan({...sample,...invalid}),null)
assert.equal(measurement('permit', s, q), '保护')
assert.equal(measurement('pursuit', s, q), '被巡缉')
assert.equal(measurement('identity', s, q), '中立')
assert.equal(measurement('attention', s, q), '锁定')
assert(watchMatch(securityPattern, s, q))
assert(!watchMatch(securityPattern, s, fleet))
assert(watchMatch({...sample,interest:'incoming'}, s, q))
assert(!watchMatch({...sample,interest:'lawful'}, s, q))
assert(watchMatch({...sample,interest:'lawful'}, s, {...q,flag:'criminal'}))
assert(!watchMatch({...sample,interest:'incoming'}, s, {...fleet,flag:'criminal'}))
assert(!watchMatch({...sample,interest:'lawful'}, {...s,scene:{...s.scene,reception:{p:1}}}, {...q,flag:'criminal'}))
assert(watchMatch(sample, s, q))
assert(!watchMatch(sample, s, { ...q, distance: 5.0001 }))
assert(!watchMatch(sample, s, { ...q, id: 'me' }))
assert(!watchMatch(sample, s, { ...q, docked: true }))
assert(watchMatch({ ...sample, showDocked: true }, s, { ...q, docked: true }))
assert(!watchMatch(sample, s, { ...q, id: 'held', action: 'cross' }))
assert(watchMatch(sample, s, { ...mineral, id: 'held', distance: 78 }))
assert(!watchMatch({ ...sample, keepLocks: false }, s, { ...mineral, id: 'held' }))
assert(watchMatch(patterns[2], s, fleet))
assert(!watchMatch(patterns[2], s, q))
assert(watchMatch({ ...sample, relation: 'outside' }, s, q))
assert(!watchMatch({ ...sample, relation: 'outside' }, s, fleet))
assert(watchMatch({ ...sample, relation: 'fleet' }, s, { ...q, kind: 'pirate' }))
assert.equal(watchMark(sample, s, q, false), true)
assert(!watchMark(sample, s, mineral, false))
assert(watchMark({ ...sample, marks: 'normal' }, s, mineral, false))
assert(!watchMark({ ...sample, marks: 'focus' }, s, q, false))
for (const e of [
  ...['held', 'chosen', 'course', 't', 'f'].map((id) => ({ id })),
  { target: 'me' },
  { fire: 'me' },
]) {
  assert(protectedMark(s, e))
  assert(watchMark({ ...sample, marks: 'focus' }, s, e, true))
}
assert(!protectedMark(s, mineral))
assert.equal(measurement('stock', s, mineral), 123)
assert.equal(measurement('integrity', s, mineral), undefined)
assert.equal(measurement('action', s, q), '接近中')
assert.equal(measurement('action', s, { ...q, docked: true }), '已停靠')
assert.equal(measurement('action', s, { ...q, action: 'constructor' }), undefined)
assert.equal(measurement('integrity', s, q), 75)
assert.equal(formatMeasurement('integrity', 75), '75%')
assert.equal(formatMeasurement('height', measurement('height', s, q)), '+3.00')
assert.equal(formatMeasurement('speedChange', measurement('speedChange', s, q)), '-3')
assert.equal(formatMeasurement('radial', measurement('radial', s, q)), '-332')
for (const key of [...keys, 'name', 'distance']) {
  assert(fieldInfo[key].label)
  assert.equal(formatMeasurement(key, NaN), '—')
  if (key !== 'stock') assert.notEqual(formatMeasurement(key, measurement(key, s, q)), '—')
  const values = Array.from({ length: 83 }, (_, i) => ({
    ...q,
    id: 'x' + i,
    name: '巡航舰' + i,
    distance: 75 - i * 0.1,
    driveSpeed: i % 13 ? Math.abs(41 - i) : undefined,
    speedChange: 6 * (i % 3) - 6,
    kind: i % 3 === 0 ? 'asteroid' : 'player',
    class: i % 2,
    hp: 100 - i,
    shield: i % 11,
    z: 5 - (i % 9),
    vector: i % 4 ? components(i, -2, 1, -3 - i, i, 7) : null,
  }))
  for (const ascending of [true, false]) {
    const plan = { ...sample, sort: key, ascending }
    const compare = byField(plan, s)
    const result = values.slice().sort(compare)
    assert.deepEqual(result, values.slice().reverse().sort(compare))
    let missing = false
    for (const [i, e] of result.entries()) {
      const value = measurement(key, s, e)
      if (value == null) missing = true
      else assert(!missing)
      if (i) assert(compare(result[i - 1], e) < 0)
    }
    if (key === 'name') assert.equal(result[0].name, ascending ? '巡航舰0' : '巡航舰82')
  }
}
for (const key of keys) {
  const plan = { ...first, fields: [key], sort: 'distance' }
  changeOrder(plan, key)
  assert.equal(plan.sort, key)
  const up = plan.ascending
  assert.equal((fieldHeaders(plan).match(/aria-pressed="true"/g) || []).length, 1)
  changeOrder(plan, key)
  assert.notEqual(plan.ascending, up)
  changeOrder(plan, 'bad')
  assert.equal(plan.sort, key)
}
console.log(
  'PASS watch library, file round trips, filters, protected contacts, 21 measurements, deterministic 23-key sorting in both directions',
)
