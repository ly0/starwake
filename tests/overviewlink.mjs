import assert from 'node:assert/strict'
import {
  patterns,
  securityPattern,
  allKinds,
  extraFields,
  getPlan,
  holdKey,
  encodePlan,
} from '../web/watchplan.js'
import { readDesk, deskKey, planKey, filters } from '../web/watchlayout.js'
import {
  encodeOverview,
  decodeOverview,
  overviewFile,
  readOverviewFile,
  historyKey,
  backupKey,
  rememberOverview,
  readRecent,
} from '../web/overviewlink.js'
import { previousDesk, snapshotDesk, appendPlans, writeDesk } from '../web/overviewtransfer.js'

for (const types of [['bomb'],['defender'],['defender','bomb'],['fieldProbe','bomb','silo','defender','signalNode'],['fieldProbe'], ['silo'], ['signalNode'], ['fieldProbe', 'silo', 'signalNode']]) {
  const packed = encodeOverview({ plans: [{ ...patterns[0], types }], active: 0 })
  assert.deepEqual(decodeOverview(packed).library.plans[0].types.slice().sort(), types.slice().sort())
}

const library = { plans: patterns, active: 1 }
const layout = readDesk(
  JSON.stringify({
    main: { locked: true },
    windows: [{ id: 4, tabs: ['base', 'p:追踪'], active: 'base', locked: true }],
  }),
  library,
)
const sample = encodeOverview(library, layout)
assert.equal(
  sample,
  'SWO1.BAIBAAbov73ouKoAADA_AgMEAAAFAAAABumHh-efvwAABkAMBAAAAgQQAAAG5oqk6IiqAAAwOwsKDQAADQAyAAbov5vmuK8AOMAgBAkAAAAlIAAAAgAKAAADBw',
)
assert.equal(decodeOverview(sample).layout.main.locked, false)
assert.equal(decodeOverview(sample).layout.windows[0].locked, false)
assert.equal(readOverviewFile(overviewFile(sample)), sample)
assert.equal(readOverviewFile(encodePlan(patterns[0])), encodeOverview({ plans: [patterns[0]], active: 0 }))
const empty = readDesk(null, { plans: [] })
for (let n = 0; n < sample.length; n++) assert.equal(decodeOverview(sample.slice(0, n)), null)
for (const raw of [
  NaN,
  {},
  1,
  '',
  '.',
  'SWO1.AAAAAA',
  'SWO1.' + 'x'.repeat(2000),
  sample + 'AB',
  'SWO2.' + sample.slice(5),
  sample + '\n',
]) {
  assert.equal(decodeOverview(raw), null)
  assert.equal(readOverviewFile(raw), null)
}
assert.throws(() => encodeOverview({ plans: [patterns[0], patterns[0]] }))
assert.throws(() => encodeOverview(library, { windows: [{ tabs: ['other', 'other'], active: 'other' }] }))
const plans = Array.from({ length: 20 }, (_, i) =>
  getPlan({
    ...securityPattern,
    types: allKinds,
    name: String.fromCodePoint(0x20000 + i).repeat(10),
    range: i === 19 ? 500 : i * 10,
    fields: Array.from({ length: 4 }, (_, j) => extraFields[(i + j) % extraFields.length][0]),
    sort: extraFields[i % extraFields.length][0],
    keepLocks: !!(i % 2),
    showDocked: !!(i % 3),
    interest: ['police', 'all', 'lawful', 'incoming'][i % 4],
    shading: ['incoming', 'none', 'identity', 'permit'][i % 4],
    marks: ['normal', 'match', 'focus'][i % 3],
    relation: ['all', 'fleet', 'outside'][i % 3],
    destination: ['belts', 'ports', 'none'][i % 3],
  }),
)
assert(plans.every(Boolean))
const keys = [...filters, ...plans.map(planKey)]
const windows = keys.map((key, id) => ({
  id: id + 1,
  tabs: [key],
  active: key,
  rate: 'angular',
  compact: true,
  ascending: false,
  folded: { port: true, far: true },
  directory: id % 4,
}))
const huge = { plans, active: 19 }
const code = encodeOverview(huge, { windows, main: { compact: true } })
const length = JSON.stringify({ op: 'union', overview: code }).length
assert(length < 2048)
const full = decodeOverview(code)
assert.deepEqual(full.library, huge)
assert.equal(full.layout.windows.length, 27)
assert.equal(readOverviewFile(overviewFile(code)), code)
let log = []
for (let i = 0; i < 20; i++) log = rememberOverview(log, encodeOverview({ plans: [plans[i]] }), i)
assert.equal(log.length, 15)
assert.equal(log[14].time, 5)
const recall = log[11].code
log = rememberOverview(log, recall, 42)
assert.equal(log[0].code, recall)
assert.equal(log.filter((q) => q.code === recall).length, 1)
assert.deepEqual(readRecent(JSON.stringify(log)), log)
assert.deepEqual(readRecent('{bad'), [])
assert.equal(new Set([historyKey, deskKey, holdKey, backupKey]).size, 4)
const box = { x: 511, y: 79, w: 301, h: 201 }
const values = new Map([
  ['swPanel.overview-4', JSON.stringify(box)],
  [deskKey, JSON.stringify(layout)],
  [holdKey, JSON.stringify(library)],
])
let fail
const storage = {
  getItem: (k) => values.get(k) ?? null,
  removeItem: (k) => values.delete(k),
  setItem: (k, v) => {
    if (k === fail) throw Error('quota')
    values.set(k, v)
  },
}
const original = new Map(values)
const prior = snapshotDesk(library, layout, storage)
const merged = appendPlans(prior, [patterns[0]])
assert.equal(merged.library.plans[4].name, '追踪2')
assert.equal(prior.library.plans.length, 4)
assert.equal(appendPlans(prior, plans), undefined)
fail = deskKey
assert.equal(writeDesk(storage, prior, full), false)
assert.deepEqual(values, original)
fail = undefined
assert(writeDesk(storage, prior, full))
assert.deepEqual(previousDesk(storage), prior)
assert.equal(storage.getItem('swPanel.overview-4'), null)
assert(writeDesk(storage, full, previousDesk(storage)))
assert.deepEqual(JSON.parse(storage.getItem('swPanel.overview-4')), box)
assert.deepEqual(JSON.parse(storage.getItem(deskKey)), layout)
assert.equal(
  decodeOverview(encodeOverview({ plans: [] }, { windows: [{ tabs: ['other'], active: 'other' }] })).library
    .plans.length,
  0,
)
assert.throws(() => encodeOverview({ plans: [] }, empty))
console.log(
  'PASS overview wire, malformed inputs, settings files, 15-link recall, reversible replace and rollback. Largest message',
  length,
)
