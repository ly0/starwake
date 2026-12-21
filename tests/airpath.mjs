// Exercise the production scheduler on a reproducible clock. Chrome tests
// cover the real worker, WebGL uploads and pixel continuity separately.
import assert from 'node:assert/strict'
import { groundCourse } from '../web/downlook.js'
import { flightTickMs } from '../web/flightbuffer.js'
import { boostTrack } from './flightpair.mjs'
import { landWindow } from '../web/landwindow.js'
import {
  fromPlane,
  gridBasis,
  levelCount,
  pitch,
  snapped,
  morphLo,
  shift,
  compactBlockFloats,
} from '../web/heightfield.js'
import { apron, vergeEdge, vergeRings, vergeSize, vergeReach } from '../web/stand.js'

const origin = [0, 0],
  basis = gridBasis(origin)
const world = { R: 6260000, chart: { air: 1 } }
const shape = (2 * vergeRings + 1) ** 2
const original = { Worker: globalThis.Worker, performance: globalThis.performance }
let now, pending, lag, ordered, peak
let bursts = false
const longDelays = process.argv.includes('--tails')
// These tests move only bounds and references. The real blocks and their
// deltas are compared byte for byte in landreserve.mjs.
const marker = { length: compactBlockFloats }
const regular = [12, 10, 8].map((side) => ({
  full: true,
  compact: true,
  side,
  blocks: Array(side ** 2).fill(marker),
}))
class DelayedWorker {
  layers = []
  latest = 0
  posted = 0
  outstanding = 0
  postMessage({ trees, x, z, ref, chart, blockFormat }) {
    if (chart && !trees) assert.equal(blockFormat, 2)
    const k = Number(trees),
      payload = { x, z }
    peak[k] = Math.max(peak[k], ++this.outstanding)
    if (!trees) {
      // Same delta contract as heightCache. The queue must apply every
      // intermediate parent movement, even if its image is never shown.
      payload.changes = []
      for (let i = 0; i < levelCount; i++) {
        const u = snapped(x, pitch(i)),
          v = snapped(z, pitch(i))
        const prev = this.layers[i]
        if (prev?.x === u && prev.z === v) continue
        this.layers[i] = { x: u, z: v, i, ...regular[i] }
        payload.changes.push(this.layers[i])
      }
    } else if (trees === 2) {
      payload.cells = []
      for (let i = -vergeRings; i <= vergeRings; i++)
        for (let j = -vergeRings; j <= vergeRings; j++) {
          const u = x + i * vergeSize,
            v = z + j * vergeSize
          if (this.prev && Math.max(Math.abs(u - this.prev.x), Math.abs(v - this.prev.z)) < vergeEdge)
            continue
          payload.cells.push({ x: u, z: v })
        }
    } else if (!this.prev) payload.soundings = { ref }
    this.prev = payload
    let delay
    if (bursts) {
      // A low-latency stream suddenly stalls. First all three queues,
      // later only ground and canopy. Resume within the same turn.
      const t = (now - 1000) % 5250
      if (t >= 1500 && t <= 2200) delay = k === 2 ? lag : lag - 2 * k
      else if (t >= 3700 && t <= 4390 && k !== 2) delay = lag - 70
      else delay = this.posted++ % 7 === 3 ? 250 : 110
    } else delay = lag >= 800 ? lag : lag * (this.posted++ % 7 === 3 ? 1.8 : 0.93)
    const arrival = now + delay + [0, 3, 1][k]
    const due = ordered ? Math.max(arrival, this.latest) : arrival
    this.latest = due
    pending.push({ worker: this, due, data: { ref, payload } })
  }
  terminate() {
    this.closed = true
  }
}
function deliver(job) {
  if (job.due > now + 1e-8) return true
  job.worker.outstanding--
  if (!job.worker.closed) job.worker.onmessage({ data: job.data })
  return false
}

function fly(hz, velocity, course, path, stats, radio = false, phase = 0) {
  const air = landWindow(world, origin)
  const dt = 1 / hz
  const launch = path === 'boost' && boostTrack(hz, 384, course, velocity)
  let x = 0,
    z = 0,
    center,
    previous
  pending = []
  // A verified cruise pose can be displayed for several frames during
  // reconnection. The first actual strip must still cover that pose.
  const warm = lag > 1000 ? 2 * hz : hz
  const frames = launch ? 384 : 12 * hz + 1
  for (let i = -warm; i < frames; i++) {
    // Exercise both a held first burst and an already-running clock.
    now = i * (1000 * dt) + (longDelays ? 1000 : 0) + phase
    pending = pending.filter(deliver)
    // Include tracks made of one straight segment per server tick,
    // at render rates that do and do not divide that interval.
    const tick = flightTickMs / 1000
    const t = radio && i > 0 ? tick * (Math.ceil((i * dt) / tick - 1e-7) - 0.5) : Math.max(0, i) * dt
    let bearing = course,
      speed = velocity
    switch (path) {
      case 'slalom':
        bearing += 0.52 * Math.sin(1.2 * t)
        break
      case 'turn':
        bearing += 0.87 * Math.sin(0.88 * t)
        break
      case 'orbit':
        bearing += 0.74 * t
        break
      case 'climb':
        speed *= (1 - 0.57 * Math.exp(-t / 2)) * (0.82 + 0.18 * Math.cos(0.881 * t))
        bearing += 0.53 * Math.sin(1.2 * t)
        break
      case 'brake':
        speed *= Math.min(1, Math.exp(-(t - 4) / 0.985))
        bearing += Math.PI * (1 + Math.tanh(t - 5)) * 0.5
        if (t > 6.3) speed = velocity * (1 - Math.exp(-(t - 6.3) * 0.63))
    }
    if (launch) {
      // The flight profile uses north-positive coordinates. The chart
      // is south-positive. Use the interpolated ground speed on the dial.
      const sample = launch[Math.max(0, i)]
      x = sample.x
      z = -sample.y
      speed = sample.speed
      bearing = Math.PI - sample.yaw
    } else if (i > 0) {
      x += speed * dt * Math.sin(bearing)
      z += speed * dt * Math.cos(bearing)
    }
    const at = fromPlane(basis, world.R, x, z)
    // Positive Z in the grid points south. Run half the passes in
    // reverse thrust and use the same ground bearing as the compass.
    const reverse = !ordered
    const pose = {
      phase: 'air',
      height: 180,
      yaw: (reverse ? 0 : Math.PI) - bearing,
      groundSpeed: speed,
      speed: reverse ? -speed : speed,
    }
    const track = { phase: pose.phase, dt, speed, course: groundCourse(pose, world) }
    const frame = air.sample(at, { track, detail: true, close: true }, center)
    if (!frame) {
      assert.ok(i < 0 && !center, 'Missing terrain during a pass')
      continue
    }
    const {
      terrain,
      green,
      turf,
      focus: [cx, cz],
    } = frame
    const { left, right, top, bottom } = terrain.bounds
    center = { x: Math.max(left, Math.min(right, cx)), y: Math.max(top, Math.min(bottom, cz)) }
    assert.equal(turf.cells.length, shape)
    assert.ok(green.soundings)
    if (i < 0) continue
    const d = Math.hypot(center.x - x, center.y - z)
    const trees = Math.hypot(x - green.x, z - green.z)
    const grass = Math.max(Math.abs(x - turf.x), Math.abs(z - turf.z))
    if (previous) {
      const moved = Math.hypot(previous.x - center.x, previous.y - center.y)
      stats.step = Math.max(stats.step, moved)
      if (moved > 2.5 * speed * dt + pitch(0)) stats.surges++
    }
    previous = center
    stats.ground = Math.max(stats.ground, d)
    stats.trees = Math.max(stats.trees, trees)
    stats.grass = Math.max(stats.grass, grass)
    stats.frames++
    if (d > morphLo * pitch(0) || trees > apron || grass > vergeEdge - vergeReach) stats.outside++
  }
  stats.flights++
  air.cancel()
  assert.ok(pending.every(({ worker }) => worker.closed))
}

const counters = () => ({
  flights: 0,
  frames: 0,
  ground: 0,
  trees: 0,
  grass: 0,
  step: 0,
  surges: 0,
  outside: 0,
})
const stats = counters()
const paths = ['straight', 'slalom', 'turn', 'orbit', 'climb', 'brake']
peak = [0, 0, 0]
try {
  globalThis.Worker = DelayedWorker
  globalThis.performance = { now: () => now }
  const full = process.argv.includes('--sweep')
  // Peak delays of 720, 765 and 801 ms, then sustained 800 ms.
  const delays = longDelays ? [400, 425, 445, 800] : full ? [34, 135, 205, 275, 326, 345] : [135, 345]
  for (const hz of full ? [24, 30, 60, 120] : [24, 60])
    for (lag of delays)
      for (const v of longDelays ? [280, 425, 510] : [280, 510])
        for (const course of full ? [0, 0.12, 0.58, 1.29, 2.19, 3.6] : [0.12, 1.29])
          for (const path of paths)
            for (ordered of [true, false]) {
              fly(hz, v, course, path, stats)
              if (longDelays) fly(hz, v, course, path, stats, true)
            }
  // A diagonal orbit can use more than nine meadow requests while the
  // worker stalls for almost a second. Check the whole visible range
  // (including the blade fade) and turns in both thrust directions.
  if (longDelays) {
    const stalled = counters()
    for (const hz of full ? [30, 75] : [30])
      for (lag of full ? [430, 493, 539, 825, 900, 975] : [975])
        for (const v of full ? [340, 438, 510] : [510])
          for (const course of full ? [0.51, 1.71, 3.6, 4.72] : [0.51, 3.6])
            for (const path of full ? paths : ['orbit', 'turn', 'slalom'])
              for (ordered of [true, false]) {
                fly(hz, v, course, path, stalled)
                fly(hz, v, course, path, stalled, true)
              }
    console.log({ stalled })
    assert.equal(stalled.outside, 0)
    assert.equal(stalled.surges, 0)
    assert.ok(stalled.ground <= pitch(0) * shift)
    assert.ok(stalled.step <= pitch(0) * shift)

    // Check the two 24 Hz turns that exhausted the trees, and rotate
    // through the grid to vary the phase of a corner crossing.
    const angles = full
      ? [
          0,
          0.12,
          0.58,
          1.29,
          2.19,
          3.6,
          0.51,
          1.71,
          4.72,
          ...Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 32 + 0.048),
        ]
      : [0.58, 2.19]
    for (bursts of [false, true]) {
      const passes = counters()
      const rates = bursts ? [24, 30, 60, 120] : [24, 30, 45, 60, 75, 120]
      const waits = bursts ? [480, 800, 940] : [539, 900, 975]
      for (const hz of full ? rates : [24])
        for (lag of full ? waits : waits.slice(-1))
          for (const v of bursts && full ? [425, 510] : [510])
            for (const course of angles)
              for (const path of ['slalom', 'orbit', 'turn'])
                for (ordered of [true, false]) {
                  fly(hz, v, course, path, passes)
                  fly(hz, v, course, path, passes, true)
                }
      console.log(bursts ? { bursts: passes } : { turns: passes })
      assert.equal(passes.outside, 0)
      assert.equal(passes.surges, 0)
      assert.ok(passes.ground <= (bursts ? 1e-6 : pitch(0) * shift * 1.5))
      assert.ok(passes.step <= pitch(0) * shift)
    }

    // A long stall may open extra slots. Check the old budget separately
    // so even an infrequent increase on a regular flight fails this test.
    const regular = peak
    lag = 1250
    const sample = full ? angles : [0.048, 0.51, 2.19, Math.PI / 4 + 0.048]
    for (const fast of [false, true]) {
      for (bursts of [false, true]) {
        peak = [0, 0, 0]
        const passes = counters()
        for (const hz of full ? [24, 30, 45, 60, 75, 120] : [24, 120])
          for (const v of fast ? [570, 620] : [425, 510])
            for (const course of sample)
              for (const path of paths)
                for (ordered of [true, false]) {
                  fly(hz, v, course, path, passes)
                  fly(hz, v, course, path, passes, true)
                }
        console.log({ reserve: passes, lag, bursts, fast, peak })
        assert.equal(passes.outside, 0)
        assert.equal(passes.surges, 0)
        assert.ok(passes.ground < morphLo * pitch(0))
        assert.ok(passes.step <= pitch(0) * shift)
        const limits = fast ? [36, 10, 22] : [32, 8, 18]
        assert.ok(peak.every((n, i) => n <= limits[i]))
      }
    }
    // Start from a hover. Move the stall through an entire boost and
    // change of bank. These are speed targets, not attained velocities.
    const takeoff = counters()
    bursts = true
    peak = [0, 0, 0]
    const bearings = full
      ? Array.from({ length: 16 }, (_, k) => 2.19 + (k * Math.PI) / 32)
      : [2.29, 2.19 + (7 * Math.PI) / 32]
    const shifts = full ? Array.from({ length: 30 }, (_, i) => i * 175) : [0, 1750, 3850]
    for (const v of full ? [476, 510, 540, 565, 590, 620] : [510, 540, 620])
      for (const course of bearings)
        for (const shiftMs of shifts)
          for (ordered of [true, false]) fly(60, v, course, 'boost', takeoff, true, shiftMs)
    console.log({ takeoff, peak })
    assert.equal(takeoff.outside, 0)
    assert.equal(takeoff.surges, 0)
    assert.ok(takeoff.ground < morphLo * pitch(0))
    assert.ok(peak[0] <= 36 && peak[1] <= 10 && peak[2] <= 22)
    peak = regular
  }
} finally {
  globalThis.performance = original.performance
  if (original.Worker === undefined) delete globalThis.Worker
  else globalThis.Worker = original.Worker
}
console.log({ ...stats, peak })
assert.equal(stats.outside, 0)
// Keep at least half a fine strip of tolerance on the recorded paths.
// Catch-up must stay bounded even when delayed replies arrive together.
assert.ok(stats.ground <= pitch(0) * shift * 0.5)
assert.equal(stats.surges, 0)
assert.ok(stats.step <= pitch(0) * shift)
if (longDelays) assert.ok(stats.ground < 1e-6, 'late terrain on the delayed turn')
assert.ok(peak[0] <= 22 && peak[1] <= 5 && peak[2] <= (longDelays ? 12 : 9))
