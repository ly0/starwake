// Independent projections in metres from public 10 m cells and dm/s.
// No command, thrust envelope, or millimetre fix goes to the spectator.
import assert from 'node:assert/strict'
import { flightPaths } from '../web/motion.js'
import { encounter } from '../web/relative.js'
import { readWakes, exhaustVector } from '../web/waketrack.js'
const delays = [25, 25, 25, 62, 12, 38, 15, 22, 95, 13, 25, 43, 10, 51, 30, 27]
const jitter = (i) => delays[i % delays.length]
const axes = [0, 1, 2]
const dist = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]))
const diff = (a, b, m) => a.map((x, i) => (x - b[i]) * m)
const zero = [0, 0, 0]
function sample(paths, t, ms, p, v, u, contact) {
  const [x, y, z] = p.map((n) => Math.round(n / 10) / 100)
  const light = (Math.hypot(...u) > 0 ? 15 : 0) + (contact ? 65536 : 0)
  const ship = { id: 'b', kind: 'player', action: Math.hypot(...u) > 0 ? 'cruise' : 'idle', x, y, z }
  const vector = v.map((n) => Math.round(n * 10))
  const extra = {}
  if (light || vector.some((n) => n)) extra.wakes = [[0, ...vector, light]]
  if (contact) extra.contacts = [[0, ...contact.map((n) => Math.round(n / 10))]]
  const entities = [ship]
  readWakes(extra, entities)
  assert.deepEqual(extra, {})
  const owner = { id: 'a', action: 'idle' }
  const old = JSON.stringify(ship)
  paths.receive({ sector: { id: 4 }, frame: t / 200, entities, owner }, ms, owner)
  const plot = (at) => {
    const pos = paths.at(ship, at)
    return [pos.x * 1000, pos.y * 1000, (pos.z || 0) * 1000]
  }
  assert.equal(JSON.stringify(ship), old)
  return { plot, ship }
}
const origin = [14387.3, -16744.961, 25006.8]
let samples = 0,
  backsteps = 0
for (const period of [200, 400, 1000]) {
  for (const velocity of [
    [18, 0, 0],
    [-18, 0, 0],
    [10.8, 0, 14.4],
    [0, -1800, 0],
    [1100, -1590, 197.7],
  ]) {
    const tracks = flightPaths()
    let last,
      error = 0,
      rem = 0
    for (let i = 0; i < 48; i++) {
      const t = i * period,
        ms = t + jitter(i)
      const pos = origin.map((s, k) => s + (velocity[k] * t) / 1000)
      const { plot, ship } = sample(tracks, t, ms, pos, velocity, velocity)
      for (let j = ms; j < t + period + jitter(i + 1); j++) {
        const p = plot(j)
        if (i > 7) {
          const v = diff(p, last, 1000)
          const delta = dist(v, velocity)
          if (v.reduce((sum, n, k) => sum + n * velocity[k], 0) <= 0) backsteps++
          error = Math.max(error, delta)
          samples++
        }
        last = p
      }
      // Accessing the track at arbitrary times cannot alter server ranges.
      const stale = plot(ms + 3000),
        raw = [ship.x * 1000, ship.y * 1000, (ship.z || 0) * 1000]
      rem = Math.max(rem, ...diff(stale, raw, 1).map(Math.abs))
    }
    console.log(
      'straight',
      period,
      velocity,
      'max speed error',
      error.toFixed(4),
      'stale cell',
      rem.toFixed(3),
    )
    assert(rem <= 5.000001 && error < 0.2)
  }
}
assert.equal(backsteps, 0)
console.log('straight samples', samples, backsteps)
function forward(p, v, u, s) {
  const g = Math.exp(-s / 1.8)
  return {
    p: p.map((x, i) => x + u[i] * s + (v[i] - u[i]) * 1.8 * (1 - g)),
    v: v.map((x, i) => u[i] + (x - u[i]) * g),
  }
}
const commands = [zero, [1080, 0, 1440], [-1800, 0, 0], [0, 1800, 0], zero]
function oracle(ms) {
  let { p, v } = { p: origin, v: zero },
    u = zero
  for (let i = 0; i < commands.length; i++) {
    if (ms <= 0) break
    u = commands[i]
    const seconds = Math.min(ms / 1000, i < commands.length - 1 ? 4 : 25)
    ;({ p, v } = forward(p, v, u, seconds))
    ms -= seconds * 1000
  }
  if (Math.hypot(...v) < 0.5) v = zero
  return { p, v, u }
}
for (const period of [200, 400, 1000]) {
  const paths = flightPaths()
  let last,
    prev,
    peak = 0,
    err = 0,
    jump = 0,
    reverse = 0,
    coast = 0
  for (let t = 0; t <= 36000; t += period) {
    const n = t / period
    const { p, v, u } = oracle(t)
    const ms = t + jitter(n)
    const previous = prev?.(ms)
    const { plot, ship } = sample(paths, t, ms, p, v, u)
    if (previous) jump = Math.max(jump, dist(previous, plot(ms)))
    if (t >= 16800 && t <= 19000) assert(ship.action === 'idle' && ship.wake[1] > 0 && !ship.wake[3])
    for (let j = ms; j < t + period + jitter(n + 1); j++) {
      const pos = plot(j)
      const expected = oracle(j - period - jitter(1))
      err = Math.max(err, dist(expected.p, pos))
      if (last) {
        const vel = diff(pos, last, 1000)
        const speed = Math.hypot(...vel)
        peak = Math.max(peak, speed)
        if (j > 9500 + period && j < 11900 + period && vel[0] > 0) reverse++
        if (j > 16800 + period && j < 19000 + period && vel[1] > 280) coast++
      }
      last = pos
    }
    prev = plot
  }
  console.log('turn, reverse, coast', period, { err, jump, peak, reverse, coast })
  assert(jump < 1e-6 && reverse === 0 && coast > 2000 && peak < 2070 && err < (period === 1000 ? 90 : 36))
}
const tracks = flightPaths()
// Coarse-grid contact followed by a second forced sample while the
// first turn is still on screen. The path must visit both corners.
let track
for (const [ms, x, v, corner] of [
  [0, 0, 1500],
  [1000, 1500, 1500],
  [1200, 1640, -120, 1660],
  [1400, 1630, 10, 1620],
  [2000, 1640, 10],
]) {
  const prev = track?.(ms)
  const { plot } = sample(tracks, ms, ms, [x, 0, 0], [v, 0, 0], zero, corner && [corner, 0, 0])
  if (prev) assert(dist(prev, plot(ms)) < 1e-8)
  track = plot
}
const path = Array.from({ length: 1001 }, (_, i) => track(2000 + i)[0])
const high = Math.max(...path),
  low = Math.min(...path.slice(path.indexOf(high)))
console.log('two corner path', high, low)
assert(Math.abs(high - 1660) < 1 && Math.abs(low - 1620) < 1)
const own = { id: 'a', action: 'cruise', helm: { motion: [40000, 0, -30000] } }
const me = { id: 'a', action: 'cruise', x: 0, y: 0 }
const e = { x: 10, y: 0, id: 'b', wake: [-130, 120, 0, 0] }
const rel = encounter(e, me, {}, me, 200, own)
assert.equal(rel.radial, -53)
assert(Math.abs(rel.speed - Math.hypot(53, 12, 30)) < 1e-9)
assert.equal(encounter({ ...e, action: 'slip' }, me, e, me, 200, own), null)
assert.deepEqual(exhaustVector(15 | (17 << 5) | (3 << 10) | 65536 | 32768), [1, -1, 0.04])
const row = [0, 11, 5, -20, 0]
for (const data of [
  { wakes: null },
  { wakes: 5 },
  { wakes: [row, row] },
  { wakes: [[1, ...row.slice(1)]] },
  { wakes: [[0, null, 0, 1, 1]] },
  { wakes: [[0, 400001, 2, 3, 0]] },
  { wakes: [[0, 1, 2, 3, 131072]] },
  { wakes: [row], contacts: [[0, 51, 7, 0]] },
  { contacts: [] },
  { wakes: [[0, 0, 0, 0, 65536]], contacts: [[0, -30401, 42, 0]] },
])
  assert.throws(() => readWakes(data, [{}]))
for (const hidden of [{ docked: true }, { action: 'cross' }, { action: 'slip' }])
  assert.throws(() => readWakes({ wakes: [row] }, [hidden]))
console.log('PASS public heading, light, speed, contact, turn and coast')
