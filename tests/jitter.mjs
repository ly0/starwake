// Delayed and uneven delivery of real-time frames. Position checks use
// an independent analytic reference in metres and seconds.
import assert from 'node:assert/strict'
import { flightPaths } from '../web/motion.js'
const drive = { mass: 1200000, inertia: 1.5, hotMass: 1700000 }
const delays = [25, 25, 25, 62, 12, 38, 15, 22, 95, 13, 25, 43, 10, 51, 30, 27]
const delay = (i) => delays[i % delays.length]
const vec = (a, k) => a.map((v) => Math.round(v * k))
function receive(paths, t, ms, pos, v, u, d = drive, hot = false, mode = 'cruise') {
  const fix = vec(pos, 1000)
  const ship = {
    kind: 'player',
    id: 'p',
    action: mode,
    x: fix[0] * 1e-6,
    y: fix[1] * 1e-6,
    z: fix[2] * 1e-6,
  }
  const helm = {
    position: fix,
    motion: vec(v, 1000),
    ...(mode === 'idle' ? {} : { command: vec(u, 1000), percent: 100 }),
  }
  const owner = {
    id: 'p',
    action: ship.action,
    speed: Math.round(Math.hypot(...v)),
    boost: Math.ceil(+hot / 5),
    boostTicks: +hot,
    helm,
  }
  const scene = { sector: { id: 0 }, frame: t / 200, entities: [ship], owner }
  paths.receive(scene, ms, owner, d)
  return (at) => paths.at(ship, at)
}
function straight(period, V) {
  const f = flightPaths(),
    speeds = []
  let last
  for (let i = 0; i <= 45; i++) {
    const t = period * i,
      ms = t + delay(i),
      u = [V, 0, 0]
    const plot = receive(f, t, ms, [(V * t) / 1000, 0, 0], u, u)
    for (let j = ms; j < t + period + delay(i + 1); j++) {
      const x = plot(j).x
      if (i > 5) speeds.push((x - last) * 1e6)
      last = x
    }
  }
  const rms = Math.sqrt(speeds.reduce((a, b) => a + (b - V) ** 2, 0) / speeds.length)
  const lo = Math.min(...speeds),
    hi = Math.max(...speeds)
  console.log('cruise', period, V, speeds.length, lo.toFixed(4), hi.toFixed(4), rms.toExponential(3))
  assert(rms < 0.001 && Math.max(V - lo, hi - V) < 0.001)
}
for (const period of [200, 400, 1000]) for (const v of [1800, 18, -2487]) straight(period, v)

const go = (p, v, u, t, k) => ({
  v: v.map((r, j) => u[j] + (r - u[j]) * Math.exp(-t / k)),
  p: p.map((r, j) => r + u[j] * t + (v[j] - u[j]) * k * (1 - Math.exp(-t / k))),
})
const zero = [0, 0, 0]
const xyz = (point) => [point.x, point.y, point.z || 0].map((v) => v * 1000)
const diff = (p, v) => Math.hypot(...p.map((x, i) => x - v[i]))
function curve(period, jitter = false) {
  const order = [
    [[0, 0, 0], 3, 0],
    [[1080, 1440, 0], 5, 0],
    [[0, 0, 1800], 4, 0],
    [[0, 0, -1800], 3, 0],
    [[-1990, 1950, -2200], 6, 1],
    [[-1060, 720, -1240], 4, 0],
    [zero, 17, 0],
  ]
  let p = [0, 8000, 32000],
    v = zero,
    elapsed = 0
  const driveAt = []
  for (const [u, sec, heat] of order) {
    const k = heat ? 2.55 : 1.8
    driveAt.push({ u, start: elapsed, p, v, k, sec, heat })
    elapsed += sec
    ;({ p, v } = go(p, v, u, sec, k))
  }
  const expected = (t) => {
    t = Math.max(0, t)
    const { u, start, p, v, k, heat } = driveAt.findLast((l) => l.start < t) || driveAt[0]
    return { ...go(p, v, u, t - start, k), u, heat }
  }
  const f = flightPaths()
  const delayAt = (i) => (jitter ? delay(i) : 0)
  const lag = period + delayAt(1)
  let last,
    reader,
    maxError = 0,
    maxJump = 0,
    maxSpeedError = 0,
    maxBump = 0,
    old,
    at = 0,
    speedAt = 0,
    peakSpeed = 0
  for (let i = 0; i <= (elapsed * 1000) / period; i++) {
    const t = period * i,
      ms = t + delayAt(i)
    const a = expected(t * 0.001)
    const pre = reader && xyz(reader(ms))
    reader = receive(
      f,
      t,
      ms,
      a.p,
      a.v,
      a.u,
      drive,
      a.heat ? Math.max(0, (21000 - t) / 200) : 0,
      a.u === zero ? 'idle' : 'cruise',
    )
    if (pre) maxJump = Math.max(maxJump, diff(pre, xyz(reader(ms))))
    for (let j = ms; j < t + period + delayAt(i + 1); j++) {
      const actual = xyz(reader(j)),
        ref = expected((j - lag) * 0.001)
      const e = diff(actual, ref.p)
      if (e > maxError) {
        maxError = e
        at = j
      }
      if (last) {
        const v = actual.map((x, k) => (x - last[k]) * 1000)
        const delta = diff(v, expected((j - 0.5 - lag) * 0.001).v)
        if (delta > maxSpeedError) {
          maxSpeedError = delta
          speedAt = j
        }
        peakSpeed = Math.max(peakSpeed, Math.hypot(...v))
        if (old) maxBump = Math.max(maxBump, diff(v, old))
        old = v
      }
      last = actual
    }
  }
  console.log(
    'course',
    JSON.stringify({ period, jitter, at, speedAt, maxJump, maxError, maxSpeedError, maxBump, peakSpeed }),
  )
  return { maxError, maxJump, maxSpeedError, maxBump, peakSpeed }
}
for (const p of [200, 400, 1000])
  for (const jitter of [false, true]) {
    const m = curve(p, jitter)
    assert(m.maxJump < 1e-6)
    assert(m.maxBump < 3.3)
    assert(m.maxError < (jitter ? (p === 1000 ? 8.5 : 2) : p === 400 ? 1 : 0.001))
    assert(m.maxSpeedError < 55)
    assert(m.peakSpeed < 3300)
  }

function change(steps) {
  const f = flightPaths()
  let sample,
    time = 0,
    last,
    list = [],
    peak = 0
  for (let i = 0; i < steps.length; i++) {
    const ms = time + delay(i),
      next = time + steps[i] * 200 + delay(i + 1),
      u = [1800, 0, 0]
    const before = sample?.(ms).x
    sample = receive(f, time, ms, [1.8 * time, 0, 0], u, u)
    if (before !== undefined) peak = Math.max(peak, Math.abs(before - sample(ms).x) * 1000)
    for (let j = ms; j < next; j++) {
      const pos = sample(j).x
      if (i > 5) list.push((pos - last) * 1e6)
      last = pos
    }
    time += steps[i] * 200
  }
  const worst = Math.max(...list),
    slowest = Math.min(...list)
  console.log('cadence', steps.slice(0, 8).join(''), slowest, worst, 'max jump', peak)
  assert(Math.max(worst - 1800, 1800 - slowest) < 0.001 && peak < 1e-8)
  return { worst, slowest, peak }
}
const repeat = (p, n) => Array(n).fill(p)
change([
  ...repeat(1, 12),
  2,
  1,
  2,
  1,
  3,
  1,
  1,
  4,
  1,
  5,
  ...repeat(1, 15),
  ...repeat(5, 11),
  ...repeat(1, 20),
])
change([...repeat(5, 8), ...repeat(1, 28), ...repeat(2, 28), ...repeat(5, 11)])

// If the next packet is late, a six-second pulse may expire between
// frames. The plotted advance consumes only its remaining ticks.
for (const remaining of [0, 1, 2, 3, 4, 5])
  for (const action of ['cruise', 'idle']) {
    const d = { ...drive, peak: 3638, cruise: 1800 }
    const command = action === 'idle' ? zero : [3638, 0, 0],
      cold = action === 'idle' ? zero : [1800, 0, 0]
    const pos = [4000, 0, 0],
      speed = [2550, 0, 0]
    const previous = go(pos, speed, command, -0.2, 2.55)
    const old = go(pos, speed, command, -0.4, 2.55)
    // Prime the cached pulse count with an actual moving segment.
    const track = flightPaths()
    receive(track, 0, 0, old.p, old.v, command, d, remaining + 2, action)
    receive(track, 200, 200, previous.p, previous.v, command, d, remaining + 1, action)
    const read = receive(track, 400, 400, pos, speed, command, d, remaining, action)
    const before = go(pos, speed, command, remaining * 0.2, 2.55)
    let error = 0
    for (let ms = 600; ms <= 1600; ms += 10) {
      const sec = (ms - 600) * 0.001
      const ref =
        sec <= remaining * 0.2
          ? go(pos, speed, command, sec, 2.55)
          : go(before.p, before.v, cold, sec - remaining * 0.2, 1.8)
      error = Math.max(error, diff(ref.p, xyz(read(ms))))
    }
    assert(error < 1e-6, JSON.stringify({ action, remaining, error }))
    assert.equal(read(2600).x, 4)
  }
console.log('PASS pulse boundary, 3D turns, per-frame continuity and bounded extrapolation')
