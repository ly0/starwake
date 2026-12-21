import assert from 'node:assert/strict'
import { packMist, weatherMap, windLevels } from '../web/mistmap.js'

// Decode the 3-bit selectors independently of the encoder. Exercise
// both channels, all straddling selectors and the constant palette.
export function verifyPacking() {
  const size = 256
  const pixels = weatherMap(45763, size)
  assert.deepEqual(weatherMap(45763, size), pixels)
  assert.notDeepEqual(weatherMap(45764, size), pixels)
  const levels = windLevels(45763)
  assert.equal(levels.length, 7)
  assert.deepEqual(levels[0], pixels)
  for (let j = 1; j < levels.length; j++) {
    const a = levels[j - 1],
      b = levels[j],
      n = size >> j
    assert.equal(b.byteLength, 2 * n * n)
    assert.equal(packMist(b, n).byteLength, n * n)
    for (let i = 0; i < b.length; i++) {
      const col = (i >> 1) % n,
        row = Math.floor(i / (2 * n))
      const src = (row * (n * 2) + col) * 4 + (i % 2)
      const avg = (a[src] + a[src + 2] + a[src + 4 * n] + a[src + 4 * n + 2]) / 4
      assert.equal(b[i], Math.round(avg))
    }
  }
  pixels.fill(77, 0, size * 8)
  const blocks = packMist(pixels, size)
  assert.equal(blocks.byteLength, 65536)
  let worst = 0,
    sum = 0
  for (let pos = 0; pos < blocks.length; pos += 8) {
    const top = blocks[pos],
      bottom = blocks[pos + 1]
    const palette = [top, bottom]
    for (let n = 1; n <= 6; n++) palette.push(((7 - n) * top + n * bottom) / 7)
    const block = pos >> 4
    const x = (block % (size / 4)) * 4,
      y = Math.floor(block / (size / 4)) * 4
    const codes = new DataView(blocks.buffer, pos).getBigUint64(0, true) >> 16n
    for (let i = 0; i < 16; i++) {
      const index = Number((codes >> BigInt(i * 3)) & 7n)
      if (top === bottom) assert.equal(index, 0)
      const actual = pixels[2 * ((y + Math.floor(i / 4)) * size + x + (i % 4)) + ((pos >> 3) % 2)]
      const error = Math.abs(palette[index] - actual)
      assert.ok(error <= (top - bottom) / 14 + 1e-6)
      worst = Math.max(worst, error)
      sum += error
    }
  }
  console.log('BC5', { worst, mean: sum / pixels.length })
}

// This test alone reads back the GPU copy. Game frames stay on the GPU.
export async function verifyBridge() {
  if (!navigator.gpu) return null
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter || adapter.info?.isFallbackAdapter) return null
  const device = await adapter.requestDevice()
  const T = await import('three'),
    { reliefPass } = await import('./reliefpass.js')
  const { uploadMist, weatherMap } = await import('./mistmap.js')
  const mist = uploadMist(device, 68)
  if (mist.format !== 'rg8unorm' || mist.mipLevelCount !== 7 || weatherMap(68).length !== 131072)
    throw Error('uncompressed fallback')
  const renderer = new T.WebGLRenderer({
    alpha: false,
    stencil: true,
    antialias: true,
    logarithmicDepthBuffer: true,
  })
  const gl = renderer.getContext()
  const bridge = reliefPass(renderer, device)
  try {
    let reads = 0,
      largest = 0
    for (const [w, h] of [
      [1024, 640],
      [211, 317],
    ]) {
      renderer.setSize(w, h, false)
      bridge.resize(w, h)
      const tex = () =>
        device.createTexture({
          size: [w, h],
          format: 'rgba8unorm',
          usage:
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.COPY_SRC |
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT,
        })
      const color = tex(),
        depth = tex()
      const buf = device.createBuffer({
        size: 1024,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      })
      for (const low of [0.015, 0.2897, 0.999999]) {
        const high = 0.78247
        gl.enable(gl.SCISSOR_TEST)
        gl.scissor(0, 0, w, h >> 1)
        gl.clearColor(0.25, 0.85, 1, 1)
        gl.clearDepth(low)
        gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
        gl.scissor(0, h >> 1, w, h - (h >> 1))
        gl.clearColor(1, 0, 0.15, 1)
        gl.clearDepth(high)
        gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
        gl.disable(gl.SCISSOR_TEST)
        bridge.capture(color, depth)
        const raw = new Uint8Array(4)
        gl.readPixels(64, 12, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, raw)
        const enc = device.createCommandEncoder()
        let off = 0
        for (const texture of [color, depth])
          for (const y of [12, h - 13]) {
            enc.copyTextureToBuffer({ texture, origin: [64, y] }, { buffer: buf, offset: off }, [1, 1])
            off += 256
          }
        device.queue.submit([enc.finish()])
        await buf.mapAsync(GPUMapMode.READ)
        const bytes = buf.getMappedRange()
        const [top, bottom, z0, z1] = [0, 256, 512, 768].map((k) => [...new Uint8Array(bytes, k, 4)])
        buf.unmap()
        if (top[0] !== 255 || top[1] !== 0 || bottom[2] !== 255 || raw.some((c, i) => c !== bottom[i]))
          throw Error('canvas colour lost')
        if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error after restore')
        const from = ([r, g, b]) => (r * 65536 + g * 256 + b) / 16777215
        largest = Math.max(largest, Math.abs(from(z0) - high), Math.abs(from(z1) - low))
        reads += 2
      }
      color.destroy()
      depth.destroy()
      buf.destroy()
    }
    return { reads, largest }
  } finally {
    bridge.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    device.destroy()
  }
}
