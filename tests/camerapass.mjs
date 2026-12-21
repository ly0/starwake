import assert from 'node:assert/strict'
import { availableParallelism } from 'node:os'
import { Worker, parentPort, workerData } from 'node:worker_threads'
import { chartworld } from './chartworld.mjs'
import { chaseCamera } from '../web/chase.js'
import { flightBuffer, flightTickMs } from '../web/flightbuffer.js'
import { Crust, offsetPoint, rangeBearing } from '../web/crust.js'
import { forestCache, surveyRadius } from '../web/stand.js'

// Scale, azimuth offset and pitch offset. The first six cover the trail
// and side views. Include low, forward and close views in the second set.
const views = [
  [1, 0, 0],
  [4.55, 0, 0],
  [4.55, 1.47, 0],
  [2.7, -1.2, -0.34],
  [1.7, 2.5, 0],
  [4.55, -1.47, 0],
  [0.54, 1.43, -0.64],
  [1, Math.PI, -0.5],
  [4.55, Math.PI, 0],
  [2.5, -2.31, -0.22],
  [4.55, 1.62, -0.46],
  [2.4, 0.47, -0.31],
]
const trail = [
  [65, 3],
  [63, 3],
  [31, 3],
  [77, 6],
  [33, 10],
  [51, 6],
  [59, 7],
]

// Four key sequences for each bearing, twelve views per sequence.
const sites = {
  trail: { bearings: 48, clips: trail },
  redsalt: {
    bearings: 48,
    clips: [
      // This pillar once induced a smooth but unnecessary 31° lift.
      // Keep the distant rim in view after the initial overhead shot.
      [181, 3, 15],
      [181, 6],
      [159, 9],
    ],
  },
  lava: {
    clips: [
      [43, 9],
      [27, 9],
      [3, 3],
      [41, 7],
    ],
  },
  ice: {
    clips: [
      [41, 3],
      [37, 10],
      [41, 9],
      [7, 9],
    ],
  },
  valley: { clips: [[23, 6]] },
  ocean: { clips: [[5, 3]] },
  rock: { clips: [[5, 10]] },
  coast: { clips: [[3, 6]] },
}

// Cross the pole at 300 m/s. Local north reverses, but the hull is
// flying straight even if the pilot is dragging the camera at the time.
function polarPass() {
  const R = 6300000
  const start = [Math.PI / 2 - 2 / R, 1.3]
  const at = offsetPoint(start, 0, 5, R)
  for (const drag of [0, 0.04, -0.04]) {
    const probes = []
    const camera = chaseCamera({
      solid: true,
      R,
      levelXYZ: () => 0,
      level(p) {
        probes.push(p)
        return 0
      },
    })
    camera.solve(start, 170, 0, 140, 0.2, null, 1 / 60, true, 0)
    const next = camera.solve(at, 170, Math.PI + drag, 140, -0.38, null, 1 / 60, false, Math.PI)
    assert.equal(next, -0.38)
    assert.ok(probes.length > 1)
    for (const p of probes.slice(1)) {
      const { az, range } = rangeBearing(at, p, R)
      assert.ok(range > 0 && Math.abs(Math.abs(az) - Math.PI) < 1e-5)
    }
  }
}

function positions(route, hz) {
  const buffer = flightBuffer()
  const frames = []
  let tick = 0
  for (let i = 0; i <= ((route.length - 1) * flightTickMs * hz) / 1000; i++) {
    const ms = (1000 * i) / hz
    while (tick < route.length && tick * flightTickMs <= ms + 1e-7) {
      buffer.record(route[tick], tick * flightTickMs)
      tick++
    }
    frames.push(buffer.pose(ms))
  }
  return frames
}

function run({ chart, batches, hz }) {
  const c = new Crust(chart)
  const results = []
  for (const { route, id, modes } of batches) {
    // A long pass on a small world can exceed the forest survey radius.
    // Keep enough trees around all predicted camera rays, including
    // the turn in the middle, without generating a survey every frame.
    const middle = route[32].at
    const split = route.some((p) => rangeBearing(middle, p.at, c.R).range + 1600 >= surveyRadius)
    const origin = split ? route[16].at : middle
    const end = split ? route[48].at : middle
    const startField = forestCache(c, origin).update(0, 0, true).soundings
    const endField = split ? forestCache(c, end).update(0, 0, true).soundings : startField
    for (const [i, p] of route.entries()) {
      assert.ok(rangeBearing(i < 32 ? origin : end, p.at, c.R).range + 1600 < surveyRadius)
    }
    const frames = positions(route, hz)
    for (const mode of modes) {
      const camera = chaseCamera(c)
      const [scale, look, tilt] = views[mode]
      let peak = 0,
        at = 0,
        jumps = 0,
        changes = 0,
        last,
        previous = 0
      for (const [i, s] of frames.entries()) {
        const { beta, dist, slope } = camera.frame(s, s, look, tilt, scale, 16 / 9, 1 / hz, i === 0)
        const survey = i < frames.length / 2 ? startField : endField
        const elevation = camera.solve(s.at, s.height, beta, dist, slope, survey, 1 / hz, i === 0, s.yaw, s)
        assert.ok(elevation >= slope && elevation <= 1.547)
        const step = i ? ((elevation - last) * 180) / Math.PI : 0
        if (Math.abs(step) > peak) {
          peak = Math.abs(step)
          at = i
        }
        if (Math.abs(step) > 120 / hz) jumps++
        if (Math.abs(step - previous) > 1) changes++
        last = elevation
        previous = step
      }
      results.push({ id, mode, at, peak, jumps, changes })
    }
  }
  return results
}

function shard(data) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: data })
    worker.once('message', resolve)
    worker.once('error', reject)
    worker.once('exit', (code) => {
      if (code !== 0) reject(new Error('flight replay worker ' + code))
    })
  })
}

if (parentPort) {
  parentPort.postMessage(run(workerData))
} else {
  polarPass()
  const name = process.argv.find((v) => v.startsWith('--site='))?.slice(7) ?? 'trail'
  for (const selected of process.argv.includes('--all') ? Object.keys(sites) : [name])
    await checkSite(selected)
}

async function checkSite(name) {
  assert.ok(Object.hasOwn(sites, name), 'unknown site ' + name)
  const { clips, bearings = 12 } = sites[name]
  const { chart, routes } = await chartworld(name === 'trail' ? 'cameraProof' : 'cameraProof/' + name)
  assert.equal(routes.length, bearings * 4)
  assert.ok(routes.every((route) => route.length === 65))
  const full = process.argv.includes('--sweep')
  const hz = Number(process.argv.find((v) => v.startsWith('--hz='))?.slice(5) ?? 60)
  assert.ok(Number.isInteger(hz) && hz >= 15 && hz <= 240)
  const batches = full
    ? routes.map((route, id) => ({ route, id, modes: views.map((_, k) => k) }))
    : clips.map(([id, mode]) => ({ id, route: routes[id], modes: [mode] }))
  const n = full ? Math.min(8, availableParallelism()) : 1
  const parts = Array.from({ length: n }, (_, i) => ({
    chart,
    hz,
    batches: batches.filter((_, j) => j % n === i),
  }))
  const results = n === 1 ? run(parts[0]) : (await Promise.all(parts.map(shard))).flat()
  assert.equal(results.length, full ? routes.length * views.length : clips.length)
  const worst = results.sort((a, b) => b.peak - a.peak)[0]
  const failed = results.filter((x) => x.jumps)
  console.log('Low flight', name, {
    hz,
    passes: results.length,
    worst,
    failed: failed.length,
    jumps: results.reduce((n, r) => n + r.jumps, 0),
    changes: results.reduce((n, r) => n + r.changes, 0),
  })
  assert.equal(failed.length, 0, JSON.stringify(failed.slice(0, 5)))
  if (!full) await checkRendering(chart, routes, hz, clips)
}

async function checkRendering(chart, routes, hz, clips) {
  const { game } = await import('./harness.mjs')
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1200, 760, 0)
      for (const [id, mode, ceiling] of clips) {
        const clipFrames = Math.floor(((routes[id].length - 1) * flightTickMs * hz) / 1000) + 1
        const result = await p.evaluate(renderPass, {
          chart,
          route: routes[id],
          viewpoint: views[mode],
          frames: clipFrames,
          hz,
        })
        console.log('Chrome low flight', id, mode, result)
        assert.ok(result.peak < 120 / hz)
        assert.ok(result.gap > 0)
        if (ceiling != null) assert.ok(result.afterTakeoff <= ceiling, JSON.stringify(result))
        assert.ok(result.frames === clipFrames)
      }
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}

async function renderPass({ chart, route, viewpoint, frames, hz }) {
  const { landscape } = await import('./landscape.js')
  const { flightBuffer, flightTickMs } = await import('./flightbuffer.js')
  const { offsetPoint } = await import('./crust.js')
  const buffer = flightBuffer()
  const view = await landscape(document.createElement('canvas'), chart)
  const [scale, look, tilt] = viewpoint
  view.zoom(scale)
  view.drag(look, tilt)
  view.resize(896, 512, 1)
  const gl = view.gl.getContext()
  try {
    const atlas = new Promise((done) => view.startAtlas(done, 512))
    await view.prepare(route[0], true)
    await atlas
    let previous,
      tick = 0,
      peak = 0,
      afterTakeoff = -Infinity,
      gap = Infinity,
      drawn = 0
    for (let i = 0; i < frames; i++) {
      const ms = (1000 * i) / hz
      while (tick < route.length && tick * flightTickMs <= ms + 1e-7) {
        buffer.record(route[tick], tick * flightTickMs)
        tick++
      }
      const state = buffer.pose(ms)
      if (view.render(state, 90 + i / hz, { preload: true, force: i === 0 }) === false)
        throw new Error('unexpected held frame')
      drawn++
      const eye = view.cam.position
      const elevation = (Math.asin(eye.y / eye.length()) * 180) / Math.PI
      if (ms >= 2000) afterTakeoff = Math.max(afterTakeoff, elevation)
      if (i) peak = Math.max(peak, Math.abs(elevation - previous))
      previous = elevation
      // Independently check the rendered boom at non-march distances.
      for (let j = 1; j <= 19; j++) {
        const u = j / 19
        const p = offsetPoint(state.at, eye.x * u, -eye.z * u, view.c.R)
        gap = Math.min(gap, state.height + eye.y * u - view.c.level(p))
      }
      if (i % 3 === 0) await new Promise(requestAnimationFrame)
    }
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw new Error('WebGL low flight')
    return { peak, gap, afterTakeoff, frames: drawn }
  } finally {
    view.dispose()
  }
}
