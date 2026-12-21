// Verify the optical transition separately from guidance and collisions.
import assert from 'node:assert/strict'
import { groundLimit, reliefCeiling, surfaceCover, surfaceReveal } from '../web/aircolumn.js'
import { half, pitch, levelCount, chartSpan, fromPlane, gridBasis } from '../web/heightfield.js'
import { unitPoint, smooth } from '../web/crust.js'

export function checkCoverage() {
  let count = 0,
    legs = 0,
    step = 0
  for (const radius of [504000, 1069000, 5665000, 9663000]) {
    const span = chartSpan(radius)
    const size = half * pitch(levelCount - 1)
    for (const centre of [
      [0, 0],
      [Math.PI / 2 - 1e-5, 1],
      [-0.22, Math.PI - 1e-7],
    ]) {
      const frame = gridBasis(centre)
      const xyz = (x, z) => unitPoint(fromPlane(frame, radius, x, z), radius)
      for (const [x, z, cx, cz] of [
        [0, 0, 0, 0],
        [span * 0.95, span / 2, 65536, 0],
        [span * 1.82, 0, 0, 0],
        [0, -span * 1.84, 65536, 0],
      ]) {
        const p = xyz(x, z)
        const gap = groundLimit(radius, x, z, cx, cz)
        assert.ok(gap > 78000 && gap <= 131500)
        for (const sign of [-1, 1])
          for (let j = -16; j <= 16; j++) {
            const t = (j * size) / 16
            for (const v of [xyz(cx + sign * size, cz + t), xyz(cx + t, cz + sign * size)]) {
              assert.ok(gap + 3000 < Math.hypot(...p.map((a, k) => a - v[k])))
              count++
            }
          }
      }
    }
    // Project the guided approach of flyLeg, including the smallest moon.
    for (const run of [0, Math.min(radius * 0.094, 122000) + 4200]) {
      let last = 0
      for (let j = 0; j <= 900; j++) {
        const left = 1 - smooth(j / 900)
        const h = 215 + 239785 * left ** 3.58
        const range = run * left ** 2.94
        const a = surfaceCover(h, range, span)
        assert.ok(a >= 0 && a <= 1 && a >= last)
        if (h >= reliefCeiling || range >= span * 1.88) assert.equal(a, 0)
        step = Math.max(step, a - last)
        last = a
      }
      assert.equal(last, 1)
      legs++
    }
  }
  assert.ok(step < 0.026, step)
  const reveal = surfaceReveal()
  assert.equal(reveal(42000, true, 1), 1)
  reveal(42000, false, 1.01)
  assert.equal(reveal(41900, true, 1.02), 0)
  assert.ok(reveal(41600, true, 2.02) < 0.02)
  assert.equal(reveal(1890, true, 2.07), 1)
  reveal(230, false, 3)
  assert.equal(reveal(230, true, 4), 1)
  return { count, legs, step }
}

// Return raw framebuffer changes at a fixed heading. Advancing only the
// eye by centimetres through a layer must not exchange a whole screen.
export async function airSweep(chart) {
  const { landscape } = await import('./landscape.js')
  const { reliefCeiling } = await import('./aircolumn.js')
  const canvas = document.createElement('canvas')
  const w = 480,
    h = 270
  const view = await landscape(canvas, chart)
  view.resize(w, h, 1)
  const ctx = view.gl.getContext()
  view.craft.node.visible = false
  await new Promise((ok) =>
    view.startAtlas((_, width) => {
      if (width === 2048) ok()
    }, 2048),
  )
  const at = chart.home
  const heading = {
    phase: 'entry',
    auto: true,
    at,
    yaw: 0,
    pitch: 0,
    bank: 0,
    vs: 0,
    groundSpeed: 0,
    thrust: 0,
    lift: 0,
    tilt: 0,
    gear: 0,
    target: 0,
    focus: { at, h: 100 },
  }
  function draw(alt, angle, clock = 44, force = true) {
    view.render({ ...heading, height: alt - 8 }, clock, {
      camera: [0, 8, 0],
      target: [0, 8 - angle, -60],
      force,
      cut: true,
    })
    const out = new Uint8Array(w * h * 4)
    ctx.readPixels(0, 0, w, h, ctx.RGBA, ctx.UNSIGNED_BYTE, out)
    if (ctx.getError() !== ctx.NO_ERROR) throw Error('sky readback')
    return out
  }
  function difference(a, b) {
    let n = 0,
      s = 0
    for (let i = 0; i < a.length; i += 4) {
      const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]))
      n += d > 24
      s += d
    }
    return { share: n / (w * h), avg: s / (w * h) }
  }
  // Keep the initial land packet pending until the orbital map has
  // already been painted. Its arrival should not change the first frame.
  async function lateJoin() {
    const Native = window.Worker
    let send,
      hold = true
    const packet = new Promise((resolve) => {
      send = resolve
    })
    const pending = []
    window.Worker = class extends Native {
      constructor(url, options) {
        super(url, options)
        if (!String(url).endsWith('/landworker.js')) return
        this.addEventListener('message', (event) => {
          if (!hold) return
          event.stopImmediatePropagation()
          pending.push(() => this.onmessage?.(event))
          send()
        })
      }
    }
    let timeout
    try {
      draw(8518, 218, 41, false)
      await Promise.race([
        packet,
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(Error('terrain packet timeout')), 9000)
        }),
      ])
      const first = draw(8518, 218, 43, false)
      if (view.terrainStatus().origin) throw Error('terrain published before release')
      hold = false
      for (const ready of pending) ready()
      let last = first,
        peak = 0,
        worst = 0
      for (let j = 0; j < 60; j++) {
        const next = draw(8518, 218, 43 + j / 60, false)
        const { share, avg } = difference(next, last)
        peak = Math.max(peak, share)
        worst = Math.max(worst, avg)
        last = next
      }
      if (!view.terrainStatus().origin) throw Error('terrain never published')
      return { peak, worst, total: difference(first, last).share }
    } finally {
      clearTimeout(timeout)
      window.Worker = Native
    }
  }
  try {
    const arrival = await lateJoin()
    draw(170000, 45, 44)
    const pairs = []
    for (const edge of [
      153000,
      reliefCeiling + 8,
      82000,
      40500,
      34508,
      31800 + 8,
      9120,
      7460,
      4870,
      2770,
      1760,
    ]) {
      for (const angle of [11, 61]) {
        const d = difference(draw(edge + 0.05, angle), draw(edge - 0.05, angle))
        pairs.push({ edge, angle, ...d })
      }
    }
    return { pairs, arrival }
  } finally {
    view.dispose()
  }
}
