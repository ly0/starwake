// Read back the transport texture, independent of the display palette.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1220, 800, 0)
    const pass = await p.evaluate(thermal)
    assert.deepEqual(errors, [])
    if (!pass) {
      assert(!process.argv.includes('--require-device'))
      return
    }
    console.log(pass)
    assert.deepEqual(pass.errors, [])
    for (const s of [pass.initial, pass.flow, pass.restored]) {
      assert(s.peak < 4.6 && s.fast > 1.1)
      assert(s.slow < s.fast * 0.46 && s.chill + 0.13 < s.heat)
      assert.equal(s.bad, 0)
      assert(s.hot > 51000 && s.dry > 1200 && s.shallow > 320)
    }
    assert(pass.changes > 25000)
    assert(pass.shifted > 53000 && pass.crossed > 0 && pass.slip < 0.006)
    assert.equal(pass.inactive, 0)
    assert.equal(pass.empty, 0)
    assert(pass.restored.hot === pass.initial.hot)
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
async function thermal() {
  const { flowSize: n, magmaState, volcanicFrame } = await import('./magma.js')
  const { unitPoint, basis, offsetPoint } = await import('./geodesy.js')
  const { line, stride } = await import('./heightfield.js')
  const { Matrix4 } = await import('three')
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter || adapter.info?.isFallbackAdapter) return
  const d = await adapter.requestDevice(),
    errors = []
  d.addEventListener('uncapturederror', (e) => errors.push(e.error.message))
  try {
    const start = [0.32, Math.PI - 0.000001]
    const R = 7.33e6
    const c = { R, pads: [unitPoint(start, R)], stoneAxes: [basis(start)], seed: 23329 }
    const frame = new Float32Array(128)
    const field = await magmaState(d, c)
    const v = { version: 0, count: line * line, array: new Float32Array(line * line * stride) }
    const sheet = { x: 0, z: 0, geometry: { attributes: { position: { data: v } } } }
    const surface = { matrix: new Matrix4(), bed: () => sheet }
    const read = d.createBuffer({ size: n * n * 8, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST })
    const post = (x, z) => stride * (x + z * line) + 3
    function fill(dry = false) {
      for (let j = 0; j < line; j++)
        for (let i = 0; i < line; i++) {
          const r = Math.hypot(i - 96, j - 96) * 8
          v.array[post(i, j)] = dry ? 43 : Math.max(-122, (93 - r) * 0.39)
        }
      v.version++
    }
    function apply(t, x = 0, z = 0, h = 85) {
      const at = offsetPoint(start, x, -z, R)
      sheet.x = -x
      sheet.z = -z
      const encoder = d.createCommandEncoder()
      field.update(encoder, t, at, h, frame, surface)
      d.queue.submit([encoder.finish()])
      return volcanicFrame(c, at)
    }
    async function sample() {
      const encoder = d.createCommandEncoder()
      encoder.copyTextureToBuffer(
        { texture: field.texture },
        { buffer: read, bytesPerRow: n * 8, rowsPerImage: n },
        [n, n],
      )
      d.queue.submit([encoder.finish()])
      await read.mapAsync(GPUMapMode.READ)
      const a = Float32Array.from(new Float16Array(read.getMappedRange()))
      read.unmap()
      return a
    }
    function summary(a) {
      let dry = 0,
        hot = 0,
        shallow = 0,
        peak = 0,
        fast = 0,
        slow = 0,
        chill = 0,
        heat = 0,
        bad = 0
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const k = (j * n + i) * 4
          const r = Math.hypot(i - 127.5, j - 127.5) * 4
          const v = Math.hypot(a[k], a[k + 1])
          const w = a[k + 3],
            t = a[k + 2]
          if (!Number.isFinite(v + t + w) || t > 1 || t < 0 || (w !== 0 && w !== 1)) bad++
          peak = Math.max(peak, v)
          if (r < 90) {
            dry++
            if (w || v || t) bad++
          }
          if (r > 96 && r < 109) {
            shallow++
            slow += v
            chill += t
            if (!w) bad++
          }
          if (r > 169) {
            hot++
            fast += v
            heat += t
            if (!w) bad++
          }
        }
      return {
        dry,
        hot,
        shallow,
        bad,
        peak,
        slow: slow / shallow,
        chill: chill / shallow,
        fast: fast / hot,
        heat: heat / hot,
      }
    }
    fill()
    apply(0)
    const a = await sample()
    for (let i = 1; i <= 270; i++) apply(i / 60)
    const before = apply(4.55)
    const b = await sample()
    const after = apply(4.55, 27, -19)
    const shifted = await sample()
    const dx = after.x - before.x,
      dy = after.y - before.y
    let changes = 0,
      overlap = 0,
      slip = 0
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = (j * n + i) * 4
        if (Math.abs(b[k + 2] - a[k + 2]) > 0.012) changes++
        const x0 = i + dx,
          y0 = j + dy
        if (x0 < 1 || x0 >= n - 1 || y0 < 1 || y0 >= n - 1) continue
        const r = 4 * Math.hypot(x0 - 127.5, y0 - 127.5)
        if (r < 112) continue
        overlap++
        for (let m = 0; m < 4; m++) slip = Math.max(slip, Math.abs(shifted[k + m] - b[(y0 * n + x0) * 4 + m]))
      }
    apply(5, 0, 0, 3100)
    const inactive = frame[71]
    fill(true)
    apply(6)
    const empty = (await sample()).filter((x) => x !== 0).length
    fill()
    apply(6.1)
    const restored = summary(await sample())
    await d.queue.onSubmittedWorkDone()
    return {
      errors,
      initial: summary(a),
      flow: summary(b),
      changes,
      crossed: Math.abs(dx) + Math.abs(dy),
      slip,
      shifted: overlap,
      inactive,
      empty,
      restored,
    }
  } finally {
    d.destroy()
  }
}
