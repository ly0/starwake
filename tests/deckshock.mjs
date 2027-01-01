// Server-reported layers and impact receipts drive one seat. Check the
// angular response in radians without a renderer, timers or a live pilot.
import assert from 'node:assert/strict'
import * as T from 'three'
import { deckShock } from '../web/deckshock.js'
import { helmCamera } from '../web/spacehelm.js'
import { capsuleClass } from '../web/capspec.js'

const camera = new T.PerspectiveCamera()
const ship = new T.Group()
const source = new T.Group()
const actors = new Map([['other', { obj: source }]])
const report = (band = 0) => ({
  id: 'pilot',
  self: {
    class: 13,
    shield: band ? 0 : 75,
    maxShield: 100,
    hull: band === 2 ? 36 : 100,
    maxHull: 100,
    breach: band === 2 ? 4 : 0,
  },
  scene: { frame: 12, sector: { id: 7 } },
  impacts: [],
})
const strike = (seq, start, band = 0, extra = {}) => ({
  victim: 'pilot',
  source: 'other',
  effect: 'tide',
  seq,
  start,
  parts: [0, 1, 2].map((i) => (i === band ? 5 : 0)),
  ...extra,
})
const norm = (k) => Math.hypot(k.pitch, k.yaw, k.roll)
function excursion(band, side, quiet = false, reading = false, hz = 60) {
  const pilot = helmCamera(0, 5)
  const s = report(band)
  source.position.set(0, 0, side * 24)
  const frame = (t) => {
    pilot.receive(s, null, actors, ship, t, quiet)
    pilot.apply(camera, ship, 0, 1920, 1080, 0)
  }
  if (reading) pilot.inspect({ center: new T.Vector3(-0.3, -0.31, -1), width: 0.22, height: 0.18 })
  else pilot.drag(44, 22)
  frame(3)
  const aim = pilot.head.clone(),
    lens = camera.quaternion.clone(),
    original = ship.quaternion.clone()
  s.impacts.push(strike(1, 3.2, band))
  let peak = 0,
    delay = 0,
    first,
    roll
  for (let j = 0; j <= hz * 1.5; j++) {
    frame(3.2 + j / hz)
    const d = aim.angleTo(pilot.head)
    if (!j) {
      first = d
      roll = pilot.shock.roll
    }
    if (d > peak) {
      peak = d
      delay = j / hz
    }
    assert(Math.abs(d - lens.angleTo(camera.quaternion)) < 1e-6)
    assert(original.equals(ship.quaternion))
  }
  assert(pilot.head.angleTo(aim) < 1e-6)
  assert(norm(pilot.shock) === 0)
  return { peak, delay, first, roll }
}

const response = [0, 1, 2].map((k) => excursion(k, 1))
assert(response[0].peak > 0.002 && response[0].peak < 0.011)
assert(response[1].peak > response[0].peak * 3.5)
assert(response[2].peak > 1.45 * response[1].peak)
assert(response[0].first < 0.00001 && response[0].delay > 0)
assert(response[1].first > 0.014 && response[2].first > response[1].first * 1.45)
assert.equal(excursion(2, -1).roll, -response[2].roll)
assert(excursion(2, 1, true).peak < 1e-6)
assert(excursion(2, 1, false, true).peak < response[2].peak * 0.4)
for (const k of [0, 1, 2]) {
  const a = excursion(k, 1, false, false, 30)
  const b = excursion(k, 1, false, false, 120)
  assert(a.peak / b.peak > 0.69)
}

// Ordinary incoming shield impacts sometimes throw an arc. Holding a
// rapid-fire stream cannot leave either bank stuck in a shower.
const spray = deckShock()
const salvo = report()
spray.sample(salvo, null, 0, false)
const shortCircuits = new Set()
for (let i = 1; i <= 61; i++) {
  const t = i * 0.1
  salvo.impacts = [strike(i, t)]
  spray.sample(salvo, null, t, false)
  if (Number.isFinite(spray.arcAt)) shortCircuits.add(spray.arcAt)
}
assert(shortCircuits.size >= 2 && shortCircuits.size <= 3)
assert.equal(spray.stage, 0)
const audio = []
const s = report()
s.damageDesk = { general: (n) => audio.push(n) }
const k = deckShock()
const at = (t, quiet = false) => k.sample(s, null, t, quiet)
s.impacts = [strike(1, 0)]
at(0)
for (const effect of ['miss', 'link', 'supply', 'limit', 'immune', 'shatter'])
  s.impacts.push(strike(2, 0.12, 1, { effect }))
s.impacts.push(strike(3, 0.12, 0, { victim: 'other' }), strike(4, 0.12, 2, { detached: true }))
at(0.14)
assert.equal(k.at, -Infinity)
s.impacts.push(strike(5, 0.2, 1, { bloom: 0.154, parts: [35, 7, 0] }))
Object.assign(s.self, { shield: 0, hull: 93 })
at(0.2)
assert.equal(k.stage, 1)
assert.equal(k.at, -Infinity)
at(0.32)
assert.equal(k.at, -Infinity)
at(0.355)
assert.equal(k.strike, 1)
assert.equal(k.at, 0.355)
at(0.48)
assert.equal(k.at, 0.355)
assert.deepEqual(audio, [1])
s.self.shield = 1
at(0.58)
assert.equal(k.stage, 1)
s.self.shield = 0
at(0.73)
assert.equal(k.stage, 1)
s.impacts.push(strike(6, 1.1, 2, { parts: [1, 53, 4] }), strike(7, 1.1, 0))
Object.assign(s.self, { hull: 36, breach: 4 })
at(1.1)
assert.equal(k.stage, 2)
assert.equal(k.strike, 2)
assert.deepEqual(audio, [1, 2])
for (let i = 1; i < 420; i++) {
  if (i % 3 === 1) s.impacts.push(strike(8 + i, 1.1 + i / 120, 2))
  at(1.1 + i / 120)
  assert(norm(k) < 0.11)
}
assert.deepEqual(audio, [1, 2, 2, 2])
// Armour repaired over the still-damaged structure. A recharge and a
// subsequent cut must release all emitters without replaying the hit.
Object.assign(s.self, { hull: 69 })
at(4.7)
assert.equal(k.stage, 1)
s.self.shield = 25
at(4.8)
assert.equal(k.stage, 0)
assert.equal(audio.at(-1), 0)
at(5.45)
assert.equal(k.breach + k.alarm, 0)
s.self.class = capsuleClass
s.self.shield = 0
s.self.hull = 17
at(5.5)
assert.equal(k.stage, 0)
assert.equal(norm(k), 0)
assert.equal(k.arcAt, -Infinity)
s.self = report(2).self
s.scene.frame = 1
at(5.6, true)
assert.equal(k.stage, 2)
assert.equal(k.breach, 1)
const steady = k.lamp
s.impacts.push(strike(500, 5.63, 2))
at(5.66, true)
assert.equal(k.lamp, steady)
assert.equal(k.at, -Infinity)
assert.equal(norm(k), 0)
at(5.68)
assert.equal(k.at, -Infinity)
s.self.docked = true
at(5.7)
assert.equal(k.stage, 0)

// No event was visible in this sample. A confirmed loss can still move
// the deck once. A late subscription to a prior hit stays quiet.
const lost = report(1)
const lone = deckShock()
lone.sample(lost, null, 1, false)
lost.self.hull -= 12
lone.sample(lost, null, 1.04, false)
lone.sample(lost, null, 1.11, false)
assert.equal(lone.strike, 1)
assert(lone.at > 1)
lone.sample(lost, null, 1.4, false)
assert.equal(lone.at, 1.11)
lost.self.hull += 3
lone.sample(lost, null, 1.6, false)
assert.equal(lone.at, 1.11)
const flag = { id: 'ally', shield: 12, hp: 320, maxHp: 380 }
const guest = deckShock()
guest.sample(s, flag, 1, false)
guest.sample(s, flag, 1.1, false)
assert.equal(guest.stage, 0)
assert.equal(guest.at, -Infinity)
flag.shield = 0
flag.hp = 230
s.impacts = [strike(30, 1.2, 2, { victim: 'ally' })]
guest.sample(s, flag, 1.2, false)
assert.equal(guest.stage, 1)
assert.equal(guest.strike, 1)
assert.equal(guest.breach, 0)
console.log(
  'PASS independent helm, three contact responses, sustained fire, repair, alert cadence and reset',
  response,
)
