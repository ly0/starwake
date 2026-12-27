// Drive the same WebGPU kernel that lights the valley. An inclined sheet
// stays flat no matter how little of its area each pixel covers.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p } = await pilot(928, 638, 0)
    const stats = await p.evaluate(sample)
    if (!stats) {
      assert(!process.argv.includes('--require-device'))
      return
    }
    console.log('Close focus', stats)
    assert.ok(stats.points > 150000)
    assert.ok(stats.worst < 0.025)
    assert.ok(stats.dark < 0.001)
    assert.equal(stats.distant, 0)
    assert.ok(stats.edge < 0.001)
    assert.equal(stats.switched, 0)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function sample() {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) return null
  const { contact, lightFrameFloats } = await import('/suntrace.js')
  const device = await adapter.requestDevice()
  try {
    device.pushErrorScope('validation')
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: device.createShaderModule({ code: contact }), entryPoint: 'main' },
    })
    const w = 128,
      h = 96,
      size = [w, h],
      fill = new Float32Array(lightFrameFloats)
    const input = device.createBuffer({
      size: fill.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    const source = device.createTexture({
      size,
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    })
    const out = device.createTexture({
      size,
      format: 'rgba16float',
      usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    })
    const receipt = device.createBuffer({
      size: 8 * w * h,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    })
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ buffer: input }, source.createView(), out.createView()].map((resource, binding) => ({
        resource,
        binding,
      })),
    })
    const data = new Uint8Array(w * h * 4)
    const log = Math.log2(460001)
    fill.set([0, 0, 0, log, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, -1, 0, 0, -1, 0, 1], 4)
    async function run(close) {
      fill[51] = close
      device.queue.writeBuffer(input, 0, fill)
      const enc = device.createCommandEncoder()
      const pass = enc.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group)
      pass.dispatchWorkgroups(w / 8, h / 8)
      pass.end()
      enc.copyTextureToBuffer({ texture: out }, { buffer: receipt, bytesPerRow: w * 8 }, size)
      device.queue.submit([enc.finish()])
      await receipt.mapAsync(GPUMapMode.READ)
      const result = new Float16Array(receipt.getMappedRange().slice())
      receipt.unmap()
      return result
    }
    let points = 0,
      worst = 0,
      dark = 0,
      original = 0,
      edge = 0,
      distant = 0,
      switched = 0
    for (const [x, y] of [
      [0.21, 0.67],
      [-0.58, 0.76],
      [0, -1.53],
    ]) {
      const upright = Math.abs(y) / Math.hypot(x, y, 1)
      for (const pitch of [0.0001, 0.00016, 0.00021, 0.00027, 0.00038, 0.00057, 0.0012]) {
        const z = 0.86
        fill.set([w, h, (pitch * w) / (2 * z), (pitch * h) / (2 * z)])
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const u = (pitch * (i + 0.5 - w / 2)) / z,
              v = (pitch * (h / 2 - j - 0.5)) / z
            const depth = z / (1 - x * u - y * v)
            const code = Math.round((16777215 * Math.log2(1 + depth)) / log)
            data.set([code >>> 16, code >>> 8, code, 255], 4 * (j * w + i))
          }
        device.queue.writeTexture({ texture: source }, data, { bytesPerRow: w * 4 }, size)
        const a = await run(0),
          b = await run(1),
          c = await run(0)
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const k = 4 * (j * w + i)
            if (a[k] !== c[k] || a[k + 2] !== c[k + 2]) switched++
            if (i === 0 || j === 0 || i === w - 1 || j === h - 1) {
              // The shorter tangent has zero length at a clamped texture edge.
              const u = (pitch * (i + 0.5 - w / 2)) / z,
                v = (pitch * (h / 2 - j - 0.5)) / z
              edge = Math.max(edge, Math.abs(b[k + 2] - Math.abs(v) / Math.hypot(u, v, 1)))
            } else {
              if (pitch >= 0.00057 && (a[k] !== b[k] || a[k + 2] !== b[k + 2])) distant++
              worst = Math.max(worst, Math.abs(b[k + 2] - upright))
              original = Math.max(original, Math.abs(a[k + 2] - upright))
              dark = Math.max(dark, b[k])
              points++
            }
          }
      }
    }
    const error = await device.popErrorScope()
    if (error) throw Error(error.message)
    return { points, worst, dark, original, edge, distant, switched }
  } finally {
    device.destroy()
  }
}
