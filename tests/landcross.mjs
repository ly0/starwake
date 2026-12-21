// Deliver real terrain, stand and meadow data in a controlled order. Even
// an already dispatched message from a retired worker may arrive late.
import assert from 'node:assert/strict'
import { Group, MeshBasicMaterial, Vector2 } from 'three'
import { Crust, offsetPoint } from '../web/crust.js'
import { groundReserve } from '../web/landreserve.js'
import { chartSpan, gridBasis, planePoint } from '../web/heightfield.js'
import { forestCache, vergeCache, vergeEdge, vergeSize, vergeExtra, vergeReach, apron } from '../web/stand.js'
import { rangeSheets } from '../web/contours.js'

export function inspectCrossings(chart) {
  const c = new Crust(chart)
  const normalWorker = globalThis.Worker
  const clock = globalThis.performance
  const frames = []
  let index = 0,
    retired = 0,
    busy = 0,
    peak = 0,
    issued = 0
  let due = [],
    sustained = false,
    delayed = false
  class DelayedWorker {
    postMessage({
      ref,
      trees,
      origin,
      x,
      z,
      chart,
      meadowFormat,
      blockFormat,
      contactFormat,
      localRoots,
      ridgeFormat,
      shoreFormat,
      wide,
    }) {
      if (chart) {
        if (trees === 2) {
          assert.equal(meadowFormat, 2)
          assert.equal(localRoots, 1)
        }
        if (trees === true) assert.equal(contactFormat, 1)
        if (!trees) {
          assert.equal(blockFormat, 2)
          assert.equal(ridgeFormat, 1)
          assert.equal(shoreFormat, 1)
        }
        this.source = trees
          ? (trees === 2 ? vergeCache : forestCache)(c, origin)
          : groundReserve(c, origin, blockFormat === 2, true, !sustained)
        peak = Math.max(peak, ++busy)
      }
      // One pass still uses a cached worker which ignores additional buffers.
      const payload = this.source.update(x, z, false, !sustained && wide)
      // Mix 150 and 267 ms, plus a cold start for each channel.
      const wait = delayed ? 39 : sustained || ++issued % 7 === 3 ? 16 : 9
      const lag = wait + (chart ? [8, 5, 9][Number(trees)] : 0)
      due.push({
        frame: index + lag,
        deliver: () => {
          if (this.done) retired++
          this.onmessage?.({ data: { ref, payload } })
        },
      })
    }
    terminate() {
      assert.ok(!this.done)
      busy--
      this.done = true
      this.source = null
    }
  }
  function tick() {
    index++
    for (const q of due) if (q.frame <= index) q.deliver()
    due = due.filter((q) => q.frame > index)
  }
  function cross(heading, cut = false, ravine = false, pause = false) {
    const start = chart.sites[0].at
    const d = chartSpan(chart.radius)
    const mat = new MeshBasicMaterial()
    const root = new Group()
    let origin,
      trees,
      turf,
      swaps = 0
    let gap = 0,
      edge = 0,
      stand = 0,
      overlap = 0,
      samples = 0
    const sheets = rangeSheets(
      c,
      root,
      mat,
      null,
      { clipCenter: { value: new Vector2() } },
      {
        terrain(at) {
          if (origin) swaps++
          origin = at
        },
        plants(at, payload) {
          assert.equal(payload.projected, true)
          trees = at
        },
        grass(p, at) {
          turf = at
          const buffer = p.buffer || 0
          assert.ok(buffer === 0 || buffer === vergeExtra * vergeSize)
          const reach = vergeEdge + buffer
          const count = ((2 * reach) / vergeSize) ** 2
          assert.equal(p.cells.length, count)
          assert.ok(p.cells.every((q) => q.relative))
          assert.equal(new Set(p.cells.map((q) => [q.x, q.z].join())).size, count)
          for (const q of p.cells) assert.ok(Math.abs(q.x - p.x) < reach && Math.abs(q.z - p.z) < reach)
        },
      },
    )
    const run = (range, force = false, i = -1) => {
      tick()
      const at = offsetPoint(start, Math.sin(heading) * range, Math.cos(heading) * range, c.R)
      // Keep crossing strips at cruise while clearance over the valley
      // floor swings outside the old 650 m loading threshold.
      const low = c.level(at) + 54
      const high = ravine && range < d - 40 ? Math.max(810, low) : low
      // Suspend drawing for 19 radio fixes at 500 m/s. The flight crosses
      // a chart boundary with both projections still receiving deltas.
      if (pause && i >= 60 && i < 288) {
        if (i % 12 === 11) sheets.prefetch(at, high, { phase: 'air', speed: 500, course: heading, dt: 0.2 })
        if (busy > 3) overlap++
        return
      }
      const resume = pause && i === 288
      const o = sheets.update(at, high, force, { phase: 'air', speed: 500, dt: resume ? 0.4 : 1 / 60 })
      if (resume) assert.equal(swaps, 1)
      assert.ok(o && sheets.ready() && sheets.survey())
      assert.equal(o, origin)
      assert.equal(o, trees)
      assert.equal(o, turf)
      const state = sheets.state()
      const [x, z] = planePoint(gridBasis(o), c.R, at)
      const distance = (p) => Math.hypot(x - p[0], z - p[1])
      if (busy > 3) overlap++
      if (!force && range > d - 950) {
        samples++
        gap = Math.max(gap, distance(state.center))
        edge = Math.max(edge, Math.abs(x - state.grass[0]), Math.abs(z - state.grass[1]))
        stand = Math.max(stand, distance(state.trees))
      }
    }
    try {
      run(0, true)
      run(d - 1800, true)
      // A forced local rebuild must not spawn and immediately retire
      // workers for the same fix before the first streamed frame.
      assert.equal(due.length, 0)
      const image = () => [
        sheets.state(),
        root.children.map(({ geometry }) => geometry.attributes.position.data.version),
        origin,
        trees,
        turf,
      ]
      let before
      for (let i = 0; i < 360; i++) {
        if (pause && i === 60) before = image()
        if (pause && i === 288) {
          assert.equal(swaps, 0)
          assert.deepEqual(image(), before)
        }
        run(d - 1800 + (i * 500) / 60, false, i)
        if (cut && busy > 3) {
          run(0, true)
          for (let j = 0; j < 45; j++) run(j * 3)
          break
        }
      }
    } finally {
      sheets.dispose()
      mat.dispose()
    }
    assert.equal(busy, 0)
    for (let i = 0; i < 50; i++) tick()
    assert.equal(due.length, 0)
    frames.push({
      gap: +gap.toFixed(2),
      edge: +edge.toFixed(2),
      stand: +stand.toFixed(2),
      overlap,
      swaps,
      samples,
      sustained,
      delayed,
      pause,
    })
    assert.equal(swaps, cut ? 0 : 1)
    if (sustained) assert.ok(gap < 1 && edge < 95, JSON.stringify(frames))
    if (delayed) assert.ok(overlap > 90 && overlap < 134, JSON.stringify(frames))
    else assert.ok(overlap > 0 && overlap < 90, JSON.stringify(frames))
    assert.ok(gap < 76 && edge + vergeReach < vergeEdge && stand < apron, JSON.stringify(frames))
  }
  try {
    globalThis.Worker = DelayedWorker
    globalThis.performance = { now: () => (index * 1000) / 60 }
    for (const heading of [0, (7 * Math.PI) / 6 + 0.134, Math.PI / 4]) cross(heading)
    cross(1.43, true)
    cross(0, false, true)
    sustained = true
    cross(0)
    sustained = false
    // At 650 ms per reply the first image and a replacement strip
    // must both have time to arrive before handing over the chart.
    delayed = true
    cross(0.13)
    cross(0.37, false, true, true)
    assert.equal(peak, 6)
    assert.ok(retired > 0)
    return { crossings: frames, peakWorkers: peak, lateMessages: retired }
  } finally {
    if (normalWorker === undefined) delete globalThis.Worker
    else globalThis.Worker = normalWorker
    globalThis.performance = clock
  }
}

// A worker timing check can miss a visible change if both flights switch
// on the same tick. Hold one camera at the boundary and draw it separately
// from each chart, including the actual landscape materials and shadows.
export async function compareCharts({ chart, leg }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const { chartSpan, transportGrid } = await import('./heightfield.js')
  const heading = (leg * Math.PI) / 6 + 0.26
  const start = chart.sites[0].at
  const point = (d) => offsetPoint(start, d * Math.sin(heading), d * Math.cos(heading), chart.radius)
  const limit = chartSpan(chart.radius),
    at = point(limit - 8)
  const charts = [start, transportGrid(start, point(limit - 630), chart.radius)]
  const w = 1024,
    h = 576
  const pixels = charts.map(() => new Uint8Array(w * h * 4))
  const tiles = new Uint16Array((w * h) / 1024)
  const state = {
    phase: 'air',
    pitch: -0.04,
    bank: 0.232,
    speed: 125,
    groundSpeed: 125,
    thrust: 0.38,
    gear: 0,
    lift: 0.37,
    tilt: 0.3,
  }
  const views = [],
    results = []
  try {
    for (const origin of charts) {
      const v = await landscape(document.createElement('canvas'), chart)
      views.push(v)
      v.resize(w, h, 1)
      v.craft.node.visible = false
      await new Promise((done) =>
        v.startAtlas((_, width) => {
          if (width === 2048) done()
        }, 2048),
      )
      v.render({ ...state, at: origin, height: v.c.level(origin) + 124, yaw: heading }, 102, {
        force: true,
        cut: true,
      })
    }
    const height = Math.max(0, views[0].c.level(at)) + 52
    for (const [k, [d, u]] of [
      [45, 1.16],
      [34, 0.82],
      [84, 0.32],
      [46, 0.62],
    ].entries()) {
      const yaw = heading + (k * Math.PI) / 2
      const camera = [-d * Math.sin(yaw) * Math.cos(u), d * Math.sin(u), d * Math.cos(yaw) * Math.cos(u)]
      for (const [i, view] of views.entries()) {
        view.render({ ...state, at, yaw, height }, 113, {
          camera,
          target: [0, 0, 0],
          force: k === 0,
          cut: true,
        })
        if (view.terrainStatus().origin !== charts[i]) throw Error('Lost chart separation')
        const gl = view.gl.getContext()
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels[i])
        if (gl.getError() || gl.isContextLost()) throw Error('Missing chart frame')
      }
      const [a, b] = pixels
      tiles.fill(0)
      let changed = 0,
        cluster = 0,
        lo = 255,
        hi = 0
      for (let j = 0; j < a.length; j += 4) {
        lo = Math.min(lo, a[j + 1])
        hi = Math.max(hi, a[j + 1])
        if (
          Math.max(Math.abs(a[j] - b[j]), Math.abs(a[j + 1] - b[j + 1]), Math.abs(a[j + 2] - b[j + 2])) <= 12
        )
          continue
        const n = j / 4
        const bin = ((n % w) >> 5) + ((n / w) >> 5) * (w / 32)
        cluster = Math.max(cluster, ++tiles[bin])
        changed++
      }
      results.push({ changed, cluster, contrast: hi - lo })
    }
    return results
  } finally {
    for (const v of views) v.dispose()
  }
}
