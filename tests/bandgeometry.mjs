import assert from 'node:assert/strict'
import fs from 'node:fs'
import { resolveDrive } from '../web/propulsion.js'
import {
  reading,
  returnPath,
  transition,
  bandRings,
  flyHome,
  homeStrip,
  claimStrip,
  claimCrew,
} from '../web/claimband.js'

const catalog = JSON.parse(fs.readFileSync(new URL('../internal/sim/catalog.json', import.meta.url)))
const combinations = [[], [5], [17], [18], [19], [20], [5, 17], [17, 18, 19]]
let seed = 0x4738b2
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}
const vector = (scale) => [0, 1, 2].map(() => Math.round(scale * (random() * 2 - 1)))
let checks = 0,
  samples = 0,
  outer = 0,
  inner = 0,
  inward = 0,
  outward = 0,
  max = 0

// Independent closed-form velocity response split only at the moment
// of boost expiry. Truncate at the first sub-0.5 m/s simulation tick.
function fractions(d, hot, tick) {
  const a = (d.hotMass * d.inertia) / 1e6
  const b = (d.mass * d.inertia) / 1e6
  const glow = Math.min(hot, tick) / 5,
    cold = Math.max(0, tick - hot) / 5
  const warm = Math.exp(-glow / a),
    rest = Math.exp(-cold / b)
  return { speed: warm * rest, length: a * (1 - warm) + warm * b * (1 - rest) }
}
for (const hull of catalog.hulls) {
  for (const devices of combinations) {
    const ranks = []
    ranks[12] = devices.length === 3 ? 4 : 0
    ranks[13] = devices.length === 3 ? 3 : 0
    const d = resolveDrive(hull.drive, hull.speed, devices, catalog.modules, ranks)
    for (const lit of [0, 1, 2, 3, 5, 10, 15, 20, 29, 30]) {
      for (let j = 0; j < 32; j++) {
        const p = vector(23000000)
        const norm = Math.hypot(...p)
        const radius = 21000000 + Math.round(random() * 14500000)
        const offset = p.map((v) => Math.round((v / norm) * radius))
        const motion =
          j < 3
            ? [
                [0, 0, 500],
                [0, 0, -2300000],
                [947000, 0, 0],
              ][j]
            : vector(4800000)
        const b = { offset, range: Math.ceil(Math.hypot(...offset) / 1000) }
        const speed = Math.hypot(...motion) / 1000
        const m = {
          action: ['idle', 'approach', 'attack', 'orbit', 'hold', 'cruise'][j % 6],
          boostTicks: lit,
          speed: Math.round(speed),
          helm: { position: offset, motion },
        }
        const f = returnPath(d, m, {}, b)
        assert(!f.cut && f.points.length === 31)
        let stopped
        const truth = []
        for (let t = 0; t <= 30; t++) {
          const k = stopped || fractions(d, lit, t)
          if (k.speed * speed < 0.5) stopped = k
          const range = Math.hypot(...offset.map((v, i) => (v + motion[i] * k.length) / 1000))
          const delta = Math.abs(range - f.points[t].range)
          max = Math.max(max, delta)
          truth.push(range)
          samples++
        }
        for (const limit of [26000, 30000]) {
          const above = truth[0] > limit
          const first = truth.findIndex((v, i) => i > 0 && (Math.abs(v - limit) <= 0.1 || v > limit !== above))
          const cue = transition(f, b, limit)
          assert.equal(cue?.tick ?? -1, first)
          if (first > 0) {
            const label = Math.abs(truth[first] - limit) <= 0.1 ? '临界' : above ? '回到圈内' : '越界'
            assert.equal(cue.edge, label)
            if (limit === 30000) outer++
            else inner++
            if (above) inward++
            else outward++
          }
        }
        checks++
      }
    }
  }
}
assert(
  max < 1e-7 && outer > 0 && inner > 0 && inward > 0 && outward > 0,
  JSON.stringify({ max, outer, inner, inward, outward }),
)
console.log('PASS coast range', JSON.stringify({ checks, samples, outer, inner, inward, outward, max }))

const site = { x: 20, y: -33, z: 3, id: 'test', kind: 'breach' }
const b = {
  site: site.id,
  system: 0,
  offset: [0, 0, 32100000],
  range: 32100,
  state: 'outside',
  points: 141,
  repairs: 62,
}
const m = {
  id: 'p',
  speed: 1210,
  action: 'cruise',
  claim: b,
  helm: { motion: [0, 0, -1210000], position: [20000000, -33000000, 35100000] },
}
const h = catalog.hulls[0],
  d = resolveDrive(h.drive, h.speed, [], catalog.modules, [])
const s = {
  id: 'p',
  self: m,
  me: { x: 20, y: -33, z: 35.1 },
  scene: { sector: { id: 0 }, rift: { id: site.id } },
  entities: [site],
  brief: { stats: { drive: d } },
}
assert.equal(reading(s), b)
assert(transition(returnPath(d, m, s.me, b), b)?.edge === '回到圈内')
const stopped = returnPath(d, { ...m, helm: { ...m.helm, strike: { until: 4 } } }, s.me, b)
assert.equal(stopped.cut, '擦碰')
assert.equal(stopped.points.length, 4)
assert.equal(transition(stopped, b), null)
assert.equal(returnPath(d, { ...m, helm: {} }, s.me, b), null)
assert.equal(returnPath(d, { ...m, action: 'cross' }, s.me, b), null)
assert.equal(returnPath(d, { ...m, action: 'slip' }, s.me, b), null)
assert.equal(transition({ speed: 22, points: [{ range: 32100 }, { range: 30000.02, tick: 1 }] }, b).edge, '临界')
let rings = 0
for (let i = -135; i <= 135; i++) {
  const arcs = []
  const c = new Proxy({ arc: (x, y, r) => arcs.push(r) }, { get: (a, k) => a[k] || (() => {}) })
  const level = i / 4
  bandRings(c, s, { z: site.z + level }, 3, 4, 7, 48)
  const expected = [30, 26].filter((r) => r > Math.abs(level))
  assert.equal(arcs.length, expected.length)
  for (let j = 0; j < arcs.length; j++) assert(Math.abs(Math.hypot(arcs[j] / 7, level) - expected[j]) < 1e-9)
  rings++
}
const events = []
const hooks = {
  route: { interrupt: () => events.push('interrupt') },
  send: (op, v) => events.push([op, v.target]),
  toast: () => {},
}
const data = { homeSite: 'test', homeSystem: '0' }
assert(homeStrip(s).includes('接近观测站'))
assert(claimStrip(s).includes('贡献 141'))
assert.equal(claimCrew(s), '')
flyHome(s, { ...data, homeSystem: '1' }, hooks)
flyHome(s, { ...data, homeSite: 'expired' }, hooks)
flyHome({ ...s, nearArray: true }, data, hooks)
for (const action of ['slip', 'cross', 'approach']) {
  const v = { ...s, self: { ...m, action, target: 'test' } }
  flyHome(v, data, hooks)
}
for (const v of [
  { ...s, self: { ...m, claim: null } },
  { ...s, scene: { ...s.scene, sector: { id: 2 } } },
  { ...s, scene: { ...s.scene, rift: { id: 'next' } } },
]) {
  assert.equal(reading(v), null)
  assert.equal(homeStrip(v) + claimStrip(v) + claimCrew(v), '')
  flyHome(v, data, hooks)
}
assert.deepEqual(events, [])
flyHome(s, data, hooks)
assert.deepEqual(events, ['interrupt', ['approach', 'test']])
console.log('PASS', rings, 'altitude sections, old server, stale site, crossing and manual return')
