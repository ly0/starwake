// Deliver real terrain, stand and meadow data in a controlled order. Even
// an already dispatched message from a retired worker may arrive late.
import assert from 'node:assert/strict'
import { Group, MeshBasicMaterial, Vector2 } from 'three'
import { Crust, offsetPoint } from '../web/crust.js'
import { groundReserve } from '../web/landreserve.js'
import { chartSpan, gridBasis, planePoint } from '../web/heightfield.js'
import { forestCache, vergeCache, vergeEdge, apron } from '../web/stand.js'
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
    postMessage({ ref, trees, origin, x, z, chart, meadowFormat, blockFormat }) {
      if (chart) {
        if (trees === 2) assert.equal(meadowFormat, 1)
        if (!trees) assert.equal(blockFormat, 2)
        this.source = trees
          ? (trees === 2 ? vergeCache : forestCache)(c, origin)
          : groundReserve(c, origin, blockFormat === 2)
        peak = Math.max(peak, ++busy)
      }
      const payload = this.source.update(x, z)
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
  function cross(heading, cut = false, ravine = false) {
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
        plants(at) {
          trees = at
        },
        grass(p, at) {
          turf = at
          assert.equal(p.cells.length, 169)
          assert.equal(new Set(p.cells.map((q) => [q.x, q.z].join())).size, 169)
          for (const q of p.cells)
            assert.ok(Math.abs(q.x - p.x) < vergeEdge && Math.abs(q.z - p.z) < vergeEdge)
        },
      },
    )
    const run = (range, force = false) => {
      tick()
      const at = offsetPoint(start, Math.sin(heading) * range, Math.cos(heading) * range, c.R)
      // Keep crossing strips at cruise while clearance over the valley
      // floor swings outside the old 650 m loading threshold.
      const low = c.level(at) + 54
      const high = ravine && range < d - 40 ? Math.max(810, low) : low
      const o = sheets.update(at, high, force, { phase: 'air', speed: 500, dt: 1 / 60 })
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
      for (let i = 0; i < 360; i++) {
        run(d - 1800 + (i * 500) / 60)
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
    })
    assert.equal(swaps, cut ? 0 : 1)
    if (sustained) assert.ok(gap < 1 && edge < 95, JSON.stringify(frames))
    if (delayed) assert.ok(overlap > 90 && overlap < 134, JSON.stringify(frames))
    else assert.ok(overlap > 0 && overlap < 90, JSON.stringify(frames))
    assert.ok(gap < 76 && edge + 79 < vergeEdge && stand < apron, JSON.stringify(frames))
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
    assert.equal(peak, 6)
    assert.ok(retired > 0)
    return { crossings: frames, peakWorkers: peak, lateMessages: retired }
  } finally {
    if (normalWorker === undefined) delete globalThis.Worker
    else globalThis.Worker = normalWorker
    globalThis.performance = clock
  }
}
