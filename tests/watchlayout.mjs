import assert from 'node:assert/strict'
import { readLibrary, patterns, tabLimit, tabShortcut, allKinds, getPlan } from '../web/watchplan.js'
import {
  readDesk,
  planKey,
  filters,
  reconcileDesk,
  moveTab,
  ownerOf,
  resetPanelPositions,
} from '../web/watchlayout.js'
import { guideBoxes } from '../web/windowguides.js'

const plans = Array.from({ length: tabLimit }, (_, i) =>
  getPlan({ ...patterns[i % 4], types: allKinds, name: '收听区域' + String(i + 1) }),
)
assert.equal(tabLimit, 20)
const removed = new Set()
resetPanelPositions({ removeItem: (k) => removed.add(k) })
assert.deepEqual(
  removed,
  new Set([
    'swPanel.radio',
    'swPanel.overview',
    ...Array.from({ length: tabLimit + filters.length }, (_, i) => 'swPanel.overview-' + (i + 1)),
  ]),
)
const library = readLibrary(JSON.stringify({ plans, active: 19 }))
assert.deepEqual(library, { plans, active: 19 })
assert.deepEqual(readLibrary(JSON.stringify({ plans: [...plans, { ...plans[0], name: '多余' }] })).plans, [])
assert.equal(tabShortcut(0), 'Alt+1')
assert.equal(tabShortcut(9), 'Alt+0')
assert.equal(tabShortcut(10), '')
const first = planKey(plans[0]),
  last = planKey(plans.at(-1))
const keys = [...filters, ...plans.map(planKey)]
const layout = readDesk(
  JSON.stringify({
    main: { locked: 1, compact: true },
    windows: [
      null,
      [],
      { id: -1, tabs: [first] },
      { id: 1, tabs: ['unknown', first, first], active: last, rate: '#' },
      { id: 1, tabs: [last] },
      { id: 2, tabs: [first, last], directory: 6, folded: { port: 'false' } },
      { id: 3, tabs: [{ key: 'p:lure' }, '__proto__'] },
    ],
  }),
  library,
)
assert.equal(layout.windows.length, 2)
assert.equal(layout.windows[0].active, first)
assert.equal(layout.windows[0].rate, '')
assert.equal(layout.windows[1].directory, 0)
assert.equal(layout.windows[1].folded.port, true)
assert.deepEqual(layout.main, { compact: true, locked: false })
assert.deepEqual(readDesk('0'.repeat(32768), library).windows, [])
assert.deepEqual(readDesk(undefined, library).windows, [])
moveTab(layout, first, 2, last)
assert.deepEqual(layout.windows[0].tabs, [first, last])
assert.equal(layout.windows.length, 1)
const amended = plans.map((p, i) => (i === 0 ? { ...p, name: '更名' } : p))
reconcileDesk(layout, plans, amended, 0)
assert.equal(layout.windows[0].active, planKey(amended[0]))
reconcileDesk(layout, amended, amended.slice(1), 0)
assert.deepEqual(layout.windows[0].tabs, [last])
assert.equal(layout.windows[0].active, last)
moveTab(layout, last, 0)
assert.equal(layout.windows.length, 0)
// Randomized tab transfers on a reproducible stream. No duplicated, empty,
// orphaned or out-of-range windows may survive a reload.
let seed = 112358
const draw = (n) => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) % n
for (let i = 0; i < 3000; i++) {
  const key = keys[draw(keys.length)]
  const to = [undefined, 0, ...layout.windows.map((w) => w.id)]
  const id = to[draw(to.length)]
  moveTab(layout, key, id, keys[draw(keys.length)])
  const names = layout.windows.flatMap((w) => w.tabs)
  assert.equal(names.length, new Set(names).size)
  for (const w of layout.windows) assert(w.tabs.includes(w.active))
  if (id == 0) assert(!ownerOf(layout, key))
  else assert(ownerOf(layout, key))
  assert.deepEqual(readDesk(JSON.stringify(layout), library), layout)
}
const box = (x, y, w = 300, h = 200) => ({
  rect: { left: x, right: x + w, top: y, bottom: y + h, width: w, height: h },
  h,
  minW: 244,
  minH: 120,
})
const a = box(90, 75),
  b = box(394, 75),
  c = box(394, 279),
  d = box(698, 279)
const limits = { left: 50, top: 4, right: 1300, bottom: 670 }
const near = (...args) => guideBoxes(a, [b, c, d], limits, ...args)
const snap = near('', false, 6, 4)
assert.deepEqual(snap.get(a), { x: 90, y: 75, w: 300, h: 200 })
assert.equal(snap.size, 1)
assert.equal(near('', false, 6, 4, true).get(a).x, 96)
const group = near('', true, 1500, 240)
assert.equal(group.size, 4)
assert.equal(group.get(a).x, 392)
assert.equal(group.get(d).x + group.get(d).w, limits.right)
assert.equal(group.get(c).y + group.get(c).h, limits.bottom)
const divider = near('se', true, 65, 90)
assert.equal(divider.get(a).w, 356)
assert.equal(divider.get(b).w, 244)
assert.equal(divider.get(c).x, 450)
assert.equal(divider.get(b).h, 280)
assert.equal(divider.get(d).h, 120)
b.locked = true
assert.equal(near('', true, 30, 29).size, 1)
assert.equal(near('se', true, 11, 20).size, 1)
console.log(
  'PASS 20 saved plans, malformed state, 3000 tab moves, edge snapping, Shift movement and seam resizing',
)
