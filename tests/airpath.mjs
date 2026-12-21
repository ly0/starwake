// Exercise the production scheduler on a reproducible clock. Chrome tests
// cover the real worker, WebGL uploads and pixel continuity separately.
import assert from 'node:assert/strict'
import { groundCourse } from '../web/downlook.js'
import { flightTickMs } from '../web/flightbuffer.js'
import { chartworld } from './chartworld.mjs'
import { Crust } from '../web/crust.js'
import { alternatingHelm, boostTrack, positions, unevenTimes } from './flightpair.mjs'
import { landWindow } from '../web/landwindow.js'
import {
  fromPlane,
  planePoint,
  gridBasis,
  levelCount,
  pitch,
  snapped,
  morphLo,
  shift,
  compactBlockFloats,
} from '../web/heightfield.js'
import {
  bankMargin,
  rapidMargin,
  vergeExtra,
  apron,
  vergeEdge,
  vergeRings,
  vergeSize,
  vergeReach,
  vergeCeiling,
} from '../web/stand.js'

const origin = [0, 0],
  basis = gridBasis(origin)
const world = { R: 6260000, chart: { air: 1 } }
const original = { Worker: globalThis.Worker, performance: globalThis.performance }
let now,
  pending,
  lag,
  ordered,
  peak,
  requested = 0
let bursts = false
const longDelays = process.argv.includes('--tails')
// These tests move only bounds and references. The real blocks and their
// deltas are compared byte for byte in landreserve.mjs.
const marker = { length: compactBlockFloats }
const sheets = (sides) =>
  sides.map((side, i) => ({
    full: true,
    compact: true,
    shore: i > 0,
    rolling: true,
    side,
    blocks: Array(side * side).fill(marker),
  }))
const narrow = sheets([12, 10, 8, 8, 8, 6])
const deep = sheets([16, 12, 8, 8, 8, 6])
const extended = sheets([22, 14, 10, 8, 8, 8])
class DelayedWorker {
  layers = []
  latest = 0
  posted = 0
  outstanding = 0
  postMessage({
    trees,
    x,
    z,
    ref,
    chart,
    blockFormat,
    wide,
    rapid = false,
    ridgeFormat,
    hillFormat,
    fullMargin,
  }) {
    if (chart && !trees) {
      assert.equal(blockFormat, 2)
      assert.equal(ridgeFormat, 1)
      assert.equal(hillFormat, 1)
      assert.equal(fullMargin, 1)
      if (rapid) assert.equal(wide, true)
    }
    const regular = rapid ? extended : wide ? deep : narrow
    const k = Number(trees),
      payload = {
        x,
        z,
        buffer: wide
          ? k === 1
            ? rapid
              ? rapidMargin
              : bankMargin
            : k === 2
              ? vergeSize * (vergeExtra + Number(rapid))
              : 0
          : 0,
      }
    peak[k] = Math.max(peak[k], ++this.outstanding)
    if (!trees) {
      requested++
      // Same delta contract as heightCache. The queue must apply every
      // intermediate parent movement, even if its image is never shown.
      payload.changes = []
      for (let i = 0; i < levelCount; i++) {
        const u = snapped(x, pitch(i)),
          v = snapped(z, pitch(i))
        const prev = this.layers[i]
        if (prev?.x === u && prev.z === v && prev.side === regular[i]?.side) continue
        this.layers[i] = { x: u, z: v, i, ...regular[i] }
        payload.changes.push(this.layers[i])
      }
    } else if (trees === 2) {
      const rings = vergeRings + (wide ? vergeExtra + Number(rapid) : 0)
      payload.cells = []
      for (let i = -rings; i <= rings; i++)
        for (let j = -rings; j <= rings; j++) {
          const u = x + i * vergeSize,
            v = z + j * vergeSize
          if (
            this.prev &&
            Math.max(Math.abs(u - this.prev.x), Math.abs(v - this.prev.z)) < vergeEdge + this.prev.buffer
          )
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

function fly(
  hz,
  velocity,
  course,
  path,
  stats,
  radio = false,
  phase = 0,
  start = origin,
  cadence = 0,
  cold = false,
) {
  const air = landWindow(world, origin)
  const dt = 1 / hz
  const launch = path === 'boost' && boostTrack(hz, 384, course, velocity)
  let [x, z] = start
  let center, previous
  const helm = cadence && alternatingHelm(hz, velocity, course, path, cadence)
  let side = 0
  pending = []
  // A verified cruise pose can be displayed for several frames during
  // reconnection. The first actual strip must still cover that pose.
  const warm = cold || lag > 1000 ? 2 * hz : hz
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
    if (helm) {
      const command = helm(i)
      bearing = command.bearing
      speed = command.speed
      side = command.side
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
    const track = { phase: pose.phase, dt, speed, side, course: groundCourse(pose, world) }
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
    assert.equal(turf.cells.length, (2 * (vergeRings + turf.buffer / vergeSize) + 1) ** 2)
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
    if (
      d > morphLo * pitch(0) ||
      trees > apron + green.buffer ||
      grass > vergeEdge + turf.buffer - vergeReach
    )
      stats.outside++
  }
  stats.flights++
  air.cancel()
  assert.ok(pending.every(({ worker }) => worker.closed))
}

// Replay the same server fixes used in the camera tests. Only worker
// delivery is synthetic. Hold the initial hover for the first survey.
function fromHover(c, frames, hz, preload, result, times) {
  const at = frames[0].at
  const grid = gridBasis(at)
  const air = landWindow(c, at)
  const first = -2 * hz - 2
  let center,
    meadow = 0
  pending = []
  for (let i = first; i < frames.length; i++) {
    const dt = times && i > 0 ? (times[i] - times[i - 1]) / 1000 : 1 / hz
    now = (times && i >= 0 ? times[i] : i * (1000 / hz)) + 1000
    pending = pending.filter(deliver)
    const s = frames[Math.max(i, 0)]
    const track =
      i === first
        ? { preload }
        : {
            preload,
            phase: s.phase,
            boost: s.boost,
            dt: i === first + 1 ? 0 : dt,
            speed: s.groundSpeed,
            side: s.side,
            course: groundCourse(s, c),
          }
    const low = s.height < 2500 && (c.terrain === 7 || c.terrain === 0)
    if (low && (s.height < vergeCeiling + 650 || s.height - c.level(s.at) < 650)) meadow = 1.5
    else meadow = s.height >= 2500 ? 0 : Math.max(0, meadow - dt)
    const page = air.sample(s.at, { track, detail: true, close: meadow > 0 }, center)
    if (!page) {
      assert.ok(i < 0 && !center, 'Lost the ground on departure')
      continue
    }
    const {
      terrain,
      green,
      turf,
      focus: [cx, cz],
    } = page
    const { left, right, top, bottom } = terrain.bounds
    center = { x: Math.max(left, Math.min(right, cx)), y: Math.max(top, Math.min(bottom, cz)) }
    if (i < 0) continue
    const [x, z] = planePoint(grid, c.R, s.at)
    const gap = Math.hypot(center.x - x, center.y - z)
    const margin = apron + green.buffer - Math.hypot(x - green.x, z - green.z)
    result.ground = Math.max(result.ground, gap)
    result.trees = Math.min(result.trees, margin)
    if (low && s.height < vergeCeiling) {
      const radius = Math.max(Math.abs(x - turf.x), Math.abs(z - turf.z))
      result.grass = Math.min(result.grass, vergeEdge + turf.buffer - vergeReach - radius)
    }
    result.frames++
  }
  result.flights++
  air.cancel()
  assert.ok(pending.every(({ worker }) => worker.closed))
}

// Occasional long draws interrupt an otherwise variable render cadence.
function interruptedPasses(c, routes, result) {
  for (const hz of [5, 8, 12, 15, 24, 30, 45, 60]) {
    for (const [id, route] of routes.entries()) {
      for (const pause of [300, 400]) {
        const times = unevenTimes(route, hz, id, 0, pause)
        const frames = positions(route, hz, times)
        bursts = false
        lag = 960
        fromHover(c, frames, hz, 'auto', result, times)
        lag = 1100
        for (const mode of ['auto', 'wide', 'max']) fromHover(c, frames, hz, mode, result, times)
        bursts = true
        fromHover(c, frames, hz, 'auto', result, times)
        lag = 1250
        fromHover(c, frames, hz, 'wide', result, times)
        bursts = false
        fromHover(c, frames, hz, 'auto', result, times)
        fromHover(c, frames, hz, 'max', result, times)
      }
    }
  }
}

// Change when each missed draw falls relative to the turn. The same
// bank can lose its inside edge or the stand at the opposite exit.
function turningPasses(c, routes, result) {
  for (const hz of [10, 15, 24, 30, 45, 60])
    for (const [id, route] of routes.entries())
      for (let trial = 0; trial < 12; trial++) {
        const times = unevenTimes(route, hz, id, trial, 400)
        const frames = positions(route, hz, times)
        bursts = false
        lag = 1100
        fromHover(c, frames, hz, 'auto', result, times)
        lag = 1250
        fromHover(c, frames, hz, 'auto', result, times)
        fromHover(c, frames, hz, 'max', result, times)
        bursts = true
        fromHover(c, frames, hz, 'auto', result, times)
      }
}

async function fieldPasses(all, jitter, stalls) {
  const regular = peak
  peak = [0, 0, 0]
  lag = 1250
  ordered = true
  const sweep = (jitter || stalls) && all
  const rates = sweep
    ? [5, 6, 7, 8, 9, 10, 12, 15, 18, 24, 30, 45, 60, 90]
    : jitter
      ? [5, 6, 7, 8, 10, 12, 15, 18, 24, 30, 48, 60, 90]
      : all
        ? [5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 18, 20, 24, 27, 30, 40, 45, 60, 90, 120]
        : [5, 15, 18, 30, 60]
  // Fast climbs over rock and ice consume the widest reserve.
  const sites = sweep
    ? ['rock', 'ice']
    : ['trail', 'redsalt', 'lava', 'ice', 'ocean', 'rock', 'valley', 'coast']
  for (const name of sites) {
    const { chart, routes } = await chartworld(name === 'trail' ? 'cameraProof' : 'cameraProof/' + name)
    const c = new Crust(chart)
    assert.equal(routes.length, name === 'trail' || name === 'redsalt' ? 192 : 48)
    const result = { flights: 0, frames: 0, ground: 0, trees: Infinity, grass: Infinity }
    if (stalls && sweep) turningPasses(c, routes, result)
    else if (stalls) interruptedPasses(c, routes, result)
    else
      for (const hz of rates) {
        for (const [id, route] of routes.entries()) {
          for (let trial = 0; trial < (sweep ? 18 : 1); trial++) {
            const times = jitter ? unevenTimes(route, hz, id, trial) : undefined
            const frames = positions(route, hz, times)
            bursts = false
            fromHover(c, frames, hz, false, result, times)
            fromHover(c, frames, hz, true, result, times)
            if (!sweep) {
              bursts = true
              fromHover(c, frames, hz, false, result, times)
            }
          }
        }
      }
    console.log({
      name,
      jitter,
      stalls,
      ...result,
      grass: Number.isFinite(result.grass) ? result.grass : null,
      peak,
    })
    assert.ok(result.ground < 1e-6, 'Ground fell behind a departure at ' + name)
    assert.ok(result.trees >= 0 && result.grass >= 0, 'Plant coverage exhausted at ' + name)
    if (name === 'trail') assert.ok(Number.isFinite(result.grass))
    assert.ok(peak[0] <= 36 && peak[1] <= 10 && peak[2] <= 22)
  }
  peak = regular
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
    // The first point of a reconnect can be close to a corner or
    // exactly on the boundary between two 32 m sheets. Vary the offset
    // independently of speed, heading, radio cadence and reply order.
    const edges = counters()
    const starts = full
      ? [origin, [121, 254], [512, 127], [-290, 200], [30, -31], [-2080, 2]]
      : [
          [512, 127],
          [-290, 200],
          [30, -31],
        ]
    for (const hz of full ? [24, 60, 120] : [120])
      for (lag of full ? [110, 475, 820, 1070, 1250] : [110, 1250])
        for (const start of starts)
          for (const v of [300, 510])
            for (const course of full ? [0, 0.58, 1.29, 2.19, 3.6] : [0, 0.58])
              for (const path of full ? paths : ['straight', 'turn', 'orbit', 'brake'])
                for (ordered of [true, false])
                  for (bursts of [true, false]) fly(hz, v, course, path, edges, ordered, 0, start)
    console.log({ edges })
    assert.equal(edges.outside, 0)
    assert.equal(edges.surges, 0)
    assert.ok(edges.ground < morphLo * pitch(0))

    // Turning back over the same hillside should reuse the compact
    // footprint, even with a pending reply and a changing forecast.
    const grove = counters()
    requested = 0
    for (const hz of [30, 60])
      for (lag of [110, 1250])
        for (const start of [origin, [121, 254]])
          for (const v of [30, 45, 60, 75, 96])
            for (const course of [0.12, 2.19])
              for (const path of paths)
                for (ordered of [true, false]) fly(hz, v, course, path, grove, ordered, 0, start)
    console.log({ grove, requested })
    assert.ok(grove.ground < 1e-6)
    assert.equal(grove.surges + grove.outside, 0)
    assert.ok(requested < 18000)

    const steering = counters()
    const lateral = counters()
    ordered = true
    for (const v of [45, 96, 280, 475, 510])
      for (const path of ['rudder', 'slide', 'bank'])
        for (lag of [110, 1250])
          for (const start of [origin, [121, 254]])
            for (const course of [0, 2.19])
              for (const cadence of [1, 2, 3, 4, 7, 10, 16])
                for (bursts of [true, false]) {
                  const stats = path === 'slide' ? lateral : steering
                  fly(60, v, course, path, stats, true, 0, start, cadence)
                }
    console.log({ steering, lateral })
    assert.equal(lateral.outside + lateral.surges, 0)
    assert.equal(steering.outside, 0)
    assert.ok(steering.ground < morphLo * pitch(0))
    assert.equal(steering.surges, 0)
    // A simultaneous turn and sidestep can occupy the final request
    // slot just before a corner. The second route reaches two disjoint
    // snapshots but the component grids overlap across the missing 70 m.
    const crossing = counters()
    lag = 1250
    bursts = false
    for (const hz of [60, 120]) {
      fly(hz, 475, 4.72, 'bank', crossing, true, 0, origin, 10)
      fly(hz, 510, 0.58, 'rudder', crossing, true, 0, [121, 254], 4)
    }
    console.log({ crossing })
    assert.equal(crossing.surges, 0)
    assert.ok(crossing.step < 22)
    assert.ok(crossing.ground < 118)
    // A busy tab may render just one frame per 200 ms server tick.
    // Include a switchback over a valley and a flight across the 64 m
    // sheet boundary, with no changes to the helm or physics clock.
    const slow = counters()
    ordered = true
    lag = 1250
    bursts = true
    fly(5, 510, 4.72, 'bank', slow, true, 0, [121, 254], 3)
    fly(8, 510, 0.58, 'rudder', slow, true, 0, origin, 10)
    bursts = false
    fly(5, 510, 0.58, 'bank', slow, true, 0, [512, 127], 16)
    if (process.argv.includes('--slow')) {
      for (const hz of [5, 6, 7, 8, 9, 10, 12, 15, 20])
        for (lag of [110, 490, 975, 1250])
          for (const start of [origin, [121, 254], [512, 127]])
            for (const course of [0, 0.58, 2.19, 4.72])
              for (const cadence of [1, 2, 3, 4, 7, 10, 16])
                for (bursts of [true, false])
                  for (const v of [45, 96, 280, 475, 510])
                    for (const path of ['rudder', 'slide', 'bank'])
                      fly(hz, v, course, path, slow, true, 0, start, cadence)
    }
    console.log({ slow })
    assert.equal(slow.surges + slow.outside, 0)
    assert.ok(slow.ground < morphLo * pitch(0))
    // Sweep across the server tick at rates on either side of 60 Hz.
    // Report the delayed runs separately: flying beyond the fine area
    // is not the same as a visible discontinuity in the centre.
    if (full) {
      const usual = counters(),
        late = counters()
      for (const hz of [24, 60, 120])
        for (lag of [110, 490, 975, 1250])
          for (const start of [origin, [121, 254], [512, 127]])
            for (const course of [0, 0.58, 2.19, 4.72])
              for (const cadence of [1, 2, 3, 4, 7, 10, 16])
                for (bursts of [true, false])
                  for (const v of [45, 96, 280, 475, 510])
                    for (const path of ['rudder', 'slide', 'bank'])
                      fly(hz, v, course, path, lag > 1000 ? late : usual, true, 0, start, cadence)
      console.log({ usual, late })
      assert.equal(usual.surges, 0)
      assert.equal(late.surges, 0)
      assert.ok(Math.max(usual.ground, late.ground) < morphLo * pitch(0))
      assert.equal(usual.outside + late.outside, 0)
      // Also vary the offsets, angle and cadence independently of the
      // regular sweep. A 200 ms reversal can otherwise hide an entire
      // run of missed strips on an axis-aligned track.
      for (const [seed, count, fast] of [
        [131313, 5200, false],
        [121, 2400, true],
      ]) {
        let state = seed
        const random = () => {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0
          return state / 4294967296
        }
        const pick = (a) => a[Math.floor(random() * a.length)]
        const mixed = counters()
        for (let i = 0; i < count; i++) {
          const hz = pick([24, 30, 45, 59, 60, 90, 120, 144])
          const start = [random() * 2048 - 1024, random() * 2048 - 1024]
          const course = random() * Math.PI * 2
          const cadence = 1 + Math.floor(random() * 20)
          lag = pick([940 + random() * 308, 1250, 1250])
          bursts = random() < 0.5
          const speed = fast ? 520 + 100 * random() : pick([475, 510, 440 + 72 * random()])
          const path = pick(['bank', 'rudder', 'bank', 'slide'])
          fly(hz, speed, course, path, mixed, true, 0, start, cadence, true)
        }
        console.log({ seed, mixed })
        assert.equal(mixed.surges + mixed.outside, 0)
      }
    }
    peak = regular
  }
  const jitter = process.argv.includes('--jitter')
  const stalls = process.argv.includes('--stalls')
  if (jitter || stalls || process.argv.includes('--fields'))
    await fieldPasses(process.argv.includes('--all'), jitter, stalls)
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
