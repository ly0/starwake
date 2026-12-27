import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1224, 800, 0)
    const readings = await p.evaluate(bench)
    if (!readings) {
      assert(!process.argv.includes('--require-device'))
      return
    }
    for (const r of readings) {
      console.log(r)
      assert(r.focusError < 0.001 && r.lockError < 0.001 && r.returnError < 0.001)
      assert(r.macroError < 1e-5)
      assert(r.sharp > 8000 && r.sharpDelta === 0)
      assert(r.tint === 0)
      assert(r.farContrast < 0.39 && r.nearContrast < 0.39)
      assert(r.lockedContrast < 0.45)
      assert(r.repeat === 0 && r.recovered === 0)
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function bench() {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) return null
  const device = await adapter.requestDevice()
  const { lensKernels, lensPlate } = await import('/telephoto.js')
  device.pushErrorScope('validation')
  const format = 'rgba8unorm'
  const kernels = await lensKernels(device, format)
  const sensor = device.createBuffer({ size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC })
  const results = []
  let t = 0
  for (const [w, h] of [
    [522, 348],
    [957, 527],
    [441, 313],
    [776, 412],
  ]) {
    const row = Math.ceil(w / 64) * 256
    const output = device.createTexture({
      size: [w, h],
      format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    })
    const depth = device.createTexture({
      size: [w, h],
      format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    })
    const dst = device.createBuffer({
      size: row * h,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    })
    const settings = new Float32Array([w, h, 0.049, 0.03125, 0, 0, 0, Math.log2(99001)])
    const data = new Uint8Array(w * h * 4),
      z = new Uint8Array(w * h * 4)
    const film = lensPlate(device, format, kernels, depth, sensor)
    function prepare(s) {
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const offset = 4 * (x + w * y)
          const mid = x >= w * 0.31 && x < w * 0.69
          const field = mid ? 0 : x < w * 0.31 ? 1 : 2
          data[offset + field] = (Math.floor(x / 3) + Math.floor(y / 3)) % 2 ? 255 : 27
          data[offset + 3] = 255
          const d = field === 0 ? s : field === 1 ? 4 : 104
          const code = Math.round((16777215 * Math.log2(d + 1)) / settings[7])
          z.set([code >>> 16, code >>> 8, code, 255], offset)
        }
      for (const [texture, pixels] of [
        [film.image, data],
        [depth, z],
      ]) {
        device.queue.writeTexture({ texture }, pixels, { bytesPerRow: w * 4 }, [w, h])
      }
    }
    async function expose(mode) {
      t += 1
      const encoder = device.createCommandEncoder()
      film.expose(encoder, output.createView(), settings, t, mode)
      encoder.copyTextureToBuffer({ texture: output }, { buffer: dst, bytesPerRow: row }, [w, h])
      device.queue.submit([encoder.finish()])
      const [, distance] = await Promise.all([dst.mapAsync(GPUMapMode.READ), film.read()])
      const pixels = new Uint8Array(dst.getMappedRange()).slice()
      dst.unmap()
      return { pixels, distance }
    }
    prepare(14)
    let lockError = 0
    if (results.length) lockError = Math.abs((await expose(2)).distance - 29)
    const first = await expose(1)
    const still = await expose(1)
    prepare(29)
    const locked = await expose(2)
    const released = await expose(1)
    // A grass blade at the centre should not drag a specified plane
    // back to the middle layer, even immediately after a focus lock.
    let macroError = 0
    for (const range of [0.72, 1.28, 2.25]) {
      const fixed = await expose(-1 / range)
      macroError = Math.max(macroError, Math.abs(fixed.distance - range))
    }
    const normal = await expose(1)
    macroError = Math.max(macroError, Math.abs(normal.distance - 29))
    lockError = Math.max(lockError, Math.abs(locked.distance - 14))
    const focusError = Math.abs(first.distance - 14),
      returnError = Math.abs(released.distance - 29)
    let sharp = 0,
      sharpDelta = 0,
      repeat = 0,
      recovered = 0,
      tint = 0
    const low = [255, 255, 255],
      high = [0, 0, 0]
    for (let y = 9; y < h - 9; y++)
      for (let x = 10; x < w - 10; x++) {
        const p = y * row + x * 4
        for (let i = 0; i < 4; i++) if (first.pixels[p + i] !== still.pixels[p + i]) repeat++
        const middle = x > 0.38 * w && x < w * 0.62
        const face = middle ? 0 : x < 0.24 * w ? 1 : x > 0.76 * w ? 2 : -1
        if (face < 0) continue
        if (middle) {
          sharp++
          sharpDelta = Math.max(sharpDelta, Math.abs(first.pixels[p] - data[4 * (y * w + x)]))
          recovered = Math.max(recovered, Math.abs(released.pixels[p] - data[4 * (y * w + x)]))
        }
        if (first.pixels[p + ((face + 1) % 3)] || first.pixels[p + ((face + 2) % 3)]) tint++
        const value = face === 0 ? locked.pixels[p] : first.pixels[p + face]
        low[face] = Math.min(low[face], value)
        high[face] = Math.max(high[face], value)
      }
    const [lockedContrast, nearContrast, farContrast] = high.map((x, i) => (x - low[i]) / 228)
    results.push({
      w,
      h,
      focusError,
      macroError,
      lockError,
      returnError,
      sharp,
      sharpDelta,
      tint,
      repeat,
      nearContrast,
      farContrast,
      lockedContrast,
      recovered,
    })
    film.dispose()
    depth.destroy()
    output.destroy()
    dst.destroy()
  }
  sensor.destroy()
  const error = await device.popErrorScope()
  device.destroy()
  if (error) throw Error(error.message)
  return results
}
