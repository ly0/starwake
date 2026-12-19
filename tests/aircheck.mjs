import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { airGuide } from '../web/airscript.js'
import { airTrace, coasting } from '../web/airplot.js'
import { resolveDrive } from '../web/propulsion.js'
import { stars } from '../web/galaxy.js'

const body = (kind, distance, id = kind, variant = 0) => ({ kind, distance, id, name: id, hp: 8, variant })
const entities = [
  body('asteroid', 1, 'ice', 2),
  body('asteroid', 12, 'oreFar'),
  body('asteroid', 7, 'ore'),
  { ...body('asteroid', 0.1, 'gone'), hp: 0 },
  body('pirate', 20),
  body('raider', 15),
  body('echo', 5),
  body('breach', 3),
  body('wreck', 6),
  body('station', 9),
]
const dock = [2, 7, 9, 10]
const source = (chapter, overrides = {}, list = entities, more = {}) => ({
  catalog,
  self: {
    energy: 90,
    speed: 0,
    docked: dock.includes(chapter),
    capacity: 120,
    cargo: 20,
    action: 'idle',
    ...overrides,
  },
  brief: { career: { chapter, achieved: 0, jobs: [], items: [], ...more } },
  me: { x: 0, y: 0, z: 0 },
  features: { lightRun: true },
  entities: list,
  scene: { frame: 0, sector: { id: 0, orbit: 0 } },
})
const events = [
  'mine',
  'dock',
  'design',
  'scanPulse',
  'recover',
  'raider',
  'map',
  'desk',
  'salvage',
  'fleet',
  'offers',
  'recover',
  'raider',
  'rift',
  'dock',
]
const what = (b) => b.op || b.pick || b.options?.tab || b.page
const check = (chapter, expected, extra, list, career) => {
  const s = source(chapter, extra, list, career)
  const { buttons } = airGuide(s)
  assert.equal(what(buttons[0]), expected, JSON.stringify({ chapter, expected, got: buttons[0] }))
  return buttons[0]
}
assert.equal(events.length, catalog.campaign.length)
let cases = 0
for (const [i, q] of catalog.campaign.entries()) {
  check(i, events[i])
  for (const docked of [false, true])
    for (const energy of [9, 18, 100])
      for (const cargo of [0, 19, 20, 120])
        for (const es of [[], entities, entities.slice(0, 3)])
          for (const achieved of [0, q.qty - 1, q.qty]) {
            const s = source(i, { docked, energy, cargo }, es, { achieved })
            const before = JSON.stringify([s.self, s.brief, s.entities])
            const g = airGuide(s)
            assert.equal(g.idx, i)
            assert.ok(g.text && !g.text.includes('undefined') && !g.text.includes('NaN'))
            assert.ok(g.buttons.length > 0 && g.buttons.length <= 2)
            assert.equal(!!g.ready, achieved === q.qty)
            assert.equal(g.buttons[0].claim, g.ready ? i : undefined)
            for (const b of g.buttons) {
              if (b.target || b.pick) assert.ok(es.some((e) => e.id === (b.target || b.pick)))
              if (b.desk) assert.ok(es.some((e) => e.kind === 'station'))
              if (b.op === 'dock') assert.equal(es.find((e) => e.id === b.target)?.kind, 'station')
              if (b.op === 'scanPulse') assert.ok(energy >= 18)
              if (docked) assert.ok(!b.op || b.op === 'undock')
              if (b.op === 'mine') assert.ok(cargo < 120)
              if (b.op) assert.ok(!['produce', 'buy', 'sell', 'refit', 'attack', 'jump', 'tune'].includes(b.op))
            }
            assert.equal(JSON.stringify([s.self, s.brief, s.entities]), before)
            cases++
          }
}
assert.equal(airGuide(source(events.length)).end, true)
assert.equal(check(0, 'mine').target, 'ore')
assert.equal(check(0, 'mine', {}, entities.slice(0, 1)).target, 'ice')
check(0, 'stop', { action: 'mine', target: 'ore' })
check(1, 'undock', { docked: true })
check(1, 'orbits', {}, [])
check(2, 'vault', { cargo: 19 })
check(2, 'jobs', {}, entities, { jobs: [{ recipe: 0, count: 1, ready: true, dock: 0 }] })
check(2, 'vault', { cargo: 117 }, entities, { jobs: [{ recipe: 0, count: 1, ready: true, dock: 0 }] })
check(2, 'jobs', {}, entities, { jobs: [{ recipe: 0, count: 1, ready: false, dock: 1 }] })
check(3, 'scan', { sectorScan: 5 })
check(4, 'stop', { action: 'recover', target: 'echo', signal: 2 })
check(5, 'cease', { fire: 'raider' })
check(0, 'oreTrip', {}, [body('station', 8.6)])
for (const chapter of [5, 8, 12]) {
  check(chapter, 'scanPulse', {}, [body('station', 8.6)])
  check(chapter, 'scan', { sectorScan: 5 }, [])
  check(chapter, 'rift', {}, [body('breach', 39)])
  check(chapter, 'stop', { action: 'breach' }, [body('breach', 39)])
}
check(7, 'vault', { cargo: 0 })
check(8, 'stop', { action: 'salvage' })
check(10, 'active', {}, entities, { task: { event: 'deliver', dest: 0, required: 1 } })
check(13, 'scanPulse', {}, [])
check(14, 'stop', { action: 'dock' })
// The same sector can have several station and gate grids. Only a grid
// without a station should send F5 toward that system's primary port.
const gate = source(7, { docked: false }, [])
gate.scene.sector = { id: 64, orbit: 27 }
assert.match(airGuide(gate).text, /9\.37 AU/)
assert.equal(airGuide(gate).buttons[0].label, '折航回主港')
gate.entities = [body('station', 8.6)]
assert.equal(airGuide(gate).buttons[0].target, 'station')
const event = source(13)
for (const [wave, next] of [[0, 15], [0, 1], [1, 20], [2, 1]]) {
  event.scene.rift = { wave, next }
  const g = airGuide(event)
  assert.doesNotMatch(g.text, /第 0 波/)
  assert.match(g.text, wave ? new RegExp('第 ' + (wave + 1) + ' 波') : /集结/)
  assert.equal(g.buttons[0].label, '裂隙行动')
  assert.equal(g.buttons[0].pick, undefined)
}
event.scene.rift = { wave: 3 }
event.entities = [...entities, body('warden', 19)]
assert.equal(airGuide(event).buttons[0].pick, 'warden')
event.self.fire = 'warden'
assert.equal(airGuide(event).buttons[0].op, 'cease')
assert.equal(stars[0].id, 0)
const s = source(0),
  drive = resolveDrive(catalog.hulls[0].drive, 1800, [0, 0, 0], catalog.modules, [])
s.brief.stats = { drive }
const plot = airTrace()
assert.match(plot.render(s), /75%/)
s.self.helm = { motion: [1080000, 1440000, 0] }
s.scene.frame++
assert.equal(coasting(s).speed, 1800)
assert.match(plot.render(s), /滑行剩余/)
s.self.helm.position = [0, 0, 0]
s.self.helm.strike = { first: [100, 200, 300], end: [300, 100, 200], steps: 3, until: 1, distance: 720000 }
s.scene.frame++
assert.equal(coasting(s).drift.metres, 720)
const crossing = plot.render(s)
assert.match(crossing, /可能擦碰/)
assert.match(crossing, /d="" stroke="#f6ca8b"/)
delete s.self.helm.strike
s.scene.frame += 3
const packet = plot.render(s)
assert.match(packet, /M100 /)
assert.doesNotMatch(packet, /L100 /)
s.self.action = 'cross'
assert.equal(plot.render(s), '')
s.self.docked = true
s.self.action = 'idle'
assert.equal(plot.render(s), '')
console.log('PASS all campaign orders,', cases, 'conditions, receipts, full holds, drift, contact and packet gaps')
