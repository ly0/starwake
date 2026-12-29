// No ship count, disappearing contact, timer or name can create damage.
import assert from 'node:assert/strict'
import { bracketName } from '../web/ui.js'
for (const [kind, label] of [
  ['flotsam', '货柜'],
  ['wreck', '残骸'],
]) {
  const name = '巡防队 · 银翎 · ' + label
  assert.equal(bracketName({ kind, name, livery: 4 }), label + ' · 银翎')
  assert.equal(bracketName({ kind, name, livery: 0 }), name)
  assert.equal(bracketName({ kind: 'player', name, livery: 4 }), name)
  assert.equal(bracketName({ kind, name: '银翎', livery: 4 }), '银翎')
}
import { lostContact, sameLoss, closingDamage, matchesHit } from '../web/targetloss.js'
import { placeContact } from '../web/contactlabels.js'
const e = { id: 'medic', name: '无人艇 · 巡防舰', kind: 'raider' }
const shot = { start: 19, seq: 40, victim: e.id, amount: 15, effect: 'pulse' }
const objective = { id: 7, marks: [{ id: e.id, role: 'medic' }] }
const s = {
  id: 'local',
  scene: { rift: { objective }, sector: { id: 6, orbit: 17 } },
  sensorTrack: () => ({ channel: 2 }),
  impacts: [
    { ...shot, seq: 38, start: 18.8 },
    { ...shot, seq: 39, victim: 'another' },
    shot,
    { ...shot, seq: 41 },
    { ...shot, seq: 42, effect: 'link' },
    { ...shot, seq: 43, detached: true },
    { ...shot, seq: 44, amount: 0 },
    { ...shot, seq: 46 },
  ],
}
const contact = lostContact(s, e, 45, 19)
const loss = { contact, victim: e.id }
assert.equal(contact.channel, 2)
assert.equal(contact.name, '巡防舰')
assert.deepEqual(contact.shots, [
  { n: 40, effect: 'pulse' },
  { n: 41, effect: 'pulse' },
])
assert(!lostContact({ ...s, impacts: [], sensorTrack: null }, e, 45, 19))
assert(!lostContact({ ...s, scene: null }, e, 45, 19))
for (const kind of ['player', 'wreck', 'trader', 'drone'])
  assert(!lostContact(s, { ...e, kind }, 45, 19))
assert(sameLoss(s, loss))
assert(!sameLoss({ ...s, id: 'someone else' }, loss))
for (const sector of [
  { id: 7, orbit: 17 },
  { id: 6, orbit: 18 },
])
  assert(!sameLoss({ ...s, scene: { ...s.scene, sector } }, loss))
assert(!sameLoss({ ...s, scene: { ...s.scene, rift: { objective: { ...objective, id: 3 } } } }, loss))
const r = { way: 1, system: 6, orbit: 17, hp: [4, 6, 5], n: 40, effect: 'pulse', peer: e.id }
const extra = [
  { n: 38 },
  { n: 39 },
  { n: 42 },
  { n: 43 },
  { n: 44 },
  { n: 45 },
  { n: 46 },
  { way: 0 },
  { way: -1 },
  { system: 7 },
  { orbit: 0 },
  { peer: 'another' },
  { effect: 'link' },
  { effect: 'miss', hp: [0, 0, 0] },
  { effect: 'nova' },
  { hp: [0, 0, 0] },
].map((x) => ({ r: { ...r, ...x } }))
assert(!closingDamage(loss, extra))
assert(matchesHit(loss, r))
assert.deepEqual(closingDamage(loss, [{ r }, { r: { ...r, n: 41, hp: [0, 0, 11] } }, { r }, ...extra]), {
  hp: [4, 6, 16],
  total: 26,
})
let pass = 0
for (const [w, h] of [
  [820, 525],
  [1190, 760],
  [1440, 900],
  [1920, 1080],
  [2480, 1280],
]) {
  const bounds = { left: 65, top: 8, right: w - 10, bottom: h - 8 }
  for (let i = 0; i <= 24; i++)
    for (let j = 0; j <= 16; j++)
      for (const clearance of [40, 62, 100, 146]) {
        const p = {
          x: Math.round((i * w) / 24),
          y: Math.round((j * h) / 16),
          traced: true,
          selected: true,
          clearance,
        }
        const blocks = [
          { left: 0, top: 0, right: 292, bottom: h * 0.51 },
          { left: w - 300, top: 0, right: w, bottom: h * 0.72 },
        ]
        const spot = placeContact(p, 194, 46, bounds, blocks)
        if (!spot) continue
        assert(spot.d >= clearance - 2)
        const t = spot.rect
        assert(
          t.left >= bounds.left &&
            t.top >= bounds.top &&
            t.right <= bounds.right &&
            t.bottom <= bounds.bottom,
        )
        for (const b of blocks)
          assert(t.left >= b.right || t.right <= b.left || t.top >= b.bottom || t.bottom <= b.top)
        pass++
      }
}
// 1030 x 720 with the operation card under the wreck. A centred
// notice cannot clear the blast without intersecting the card.
{
  const hud = [
    [775, 11, 1019, 493],
    [338, 366, 706, 507],
    [623, 8, 762, 121],
    [373, 156, 657, 188],
    [588, 230, 608, 250],
    [614, 252, 714, 290],
    [321, 267, 421, 305],
    [425, 243, 449, 267],
  ]
  const bounds = { left: 65, top: 8, right: 1020, bottom: 708 }
  for (const flip of [true, false]) {
    const anchor = { x: flip ? 492 : 538, y: 282, traced: true, selected: true, flip, clearance: 40 }
    const blocked = hud.map(([x1, top, x2, bottom]) => ({
      left: flip ? 1030 - x2 : x1,
      right: flip ? 1030 - x1 : x2,
      top,
      bottom,
    }))
    const spot = placeContact(anchor, 179, 42, bounds, blocked)
    assert(spot && spot.d >= anchor.clearance && spot.d <= 197)
    for (const b of blocked) {
      const r = spot.rect
      assert(Math.max(r.left - b.right, b.left - r.right, r.top - b.bottom, b.top - r.bottom) >= 6)
    }
    assert.equal(placeContact(anchor, 179, 42, bounds, blocked, spot.id).id, spot.id)
    assert.equal(placeContact(anchor, 179, 42, bounds, [bounds]), null)
  }
}

assert(pass > 5000)
console.log(
  'PASS matching impact, scope, no double credit or private damage inference, clear labels',
  pass,
)
