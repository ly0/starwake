import assert from 'node:assert/strict'
import { coastFix, isWaterWorld } from '../web/coastfix.js'
import { rangeBearing } from '../web/crust.js'
import { seaSpectrum, cycle, spans, width } from '../web/seastate.js'

export function geography() {
  const R = 4220000
  for (const from of [
    [1.57074, 1.78],
    [-1.57076, -3.14153],
    [0, 3.14158],
    [0.64, -3.14158],
  ]) {
    const chart = { terrain: 7 }
    const island = {
      R,
      chart,
      solid: true,
      at: (p) => Math.sin(rangeBearing(from, p, R).az) * 0.01 + (500 - rangeBearing(from, p, R).range) * 0.2,
    }
    for (const factor of [1, -1]) {
      const c = { ...island, at: (p) => factor * island.at(p) }
      const v = coastFix(c, from)
      assert.ok(v && v.depth >= 2.5 && v.range < 730 && v.range > 260)
      assert.equal(v.depth, -c.at(v.at))
      assert.ok(c.at(v.shore) >= 0 && c.at(v.shore) < 0.1)
      assert.deepEqual(coastFix(c, from), v)
    }
    for (const height of [0, 360, -900]) assert.equal(coastFix({ ...island, at: () => height }, from), null)
  }
  for (const terrain of [1, 2, 3, 4, 5, 6, 7, 0]) {
    assert.equal(isWaterWorld({ terrain }), [0, 7].includes(terrain))
    assert.equal(isWaterWorld({ terrain, broken: true }), false)
  }
  const waves = seaSpectrum(7123, 12)
  assert.deepEqual(waves, seaSpectrum(7123, 12))
  assert.notDeepEqual(waves, seaSpectrum(7124, 12))
  assert.notDeepEqual(waves, seaSpectrum(7123, 3.6))
  for (const [layer, length] of spans.entries()) {
    let slope = 0
    for (let y = 0; y < width; y++)
      for (let x = 0; x < width; x++) {
        const k = (layer * width * width + y * width + x) * 4
        const d = (i) => (Math.min(i, width - i) * 2 * Math.PI) / length
        const f = Math.hypot(d(x), d(y))
        if (f === 0 || x === width / 2 || y === width / 2) assert.equal(waves[k + 2], 0)
        else assert.ok(Math.abs(Math.sqrt(12 * f) - waves[k + 2]) < Math.PI / cycle + 0.00001)
        slope += 2 * (waves[k] ** 2 + waves[k + 1] ** 2) * f * f
      }
    assert.ok(Math.abs(Math.sqrt(slope) - [0.068, 0.043][layer]) < 1e-6)
  }
}

// Direct sum of all individual travelling waves. This does not use the
// FFT, its packing layout, conjugate table or butterfly order.
export async function waveCheck() {
  if (!navigator.gpu) return null
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter || adapter.info?.isFallbackAdapter) return null
  const device = await adapter.requestDevice()
  try {
    const { seaState, seaSpectrum, spans, width, cycle } = await import('./seastate.js')
    const chart = { terrain: 7, seed: 391041, gravity: 15.24 }
    const { texture, update } = await seaState(device, chart)
    const modes = seaSpectrum(chart.seed, chart.gravity)
    const sum = (x, y, layer, time) => {
      const spacing = (2 * Math.PI) / spans[layer]
      const axis = (k) => (k >= width / 2 ? k - width : k)
      const phase = (2 * Math.PI) / width
      let h = 0,
        sx = 0,
        sy = 0,
        curvature = 0
      for (let j = 0; j < width; j++)
        for (let i = 0; i < width; i++) {
          const a = axis(i),
            b = axis(j)
          const index = 4 * (layer * width * width + j * width + i)
          const theta = phase * (a * x + b * y) - Math.fround(modes[index + 2] * (time % cycle))
          const c = Math.cos(theta),
            s = Math.sin(theta)
          const height = 2 * (modes[index] * c - modes[index + 1] * s)
          const grad = -2 * (modes[index] * s + modes[index + 1] * c)
          sx += spacing * a * grad
          sy += spacing * b * grad
          h += height
          curvature -= height * spacing ** 2 * (a * a + b * b)
        }
      return [sx, sy, h, curvature]
    }
    const points = [
      [0, 0, 0],
      [3, 111, 0],
      [78, 80, 0],
      [11, 17, 0],
      [127, 127, 0],
      [37, 29, 1],
      [0, 0, 7],
    ]
    const buffer = device.createBuffer({
      size: 256 * points.length * 2,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    })
    let count = 0,
      maxError = 0,
      movement = 0
    let initial
    for (const t of [0, 0.375, 73.12, cycle]) {
      const encoder = device.createCommandEncoder()
      update(encoder, t)
      let offset = 0
      for (const layer of [0, 1])
        for (const [x, y, mipLevel] of points) {
          encoder.copyTextureToBuffer(
            { texture, mipLevel, origin: [x, y, layer] },
            { buffer, offset },
            [1, 1],
          )
          offset += 256
        }
      device.queue.submit([encoder.finish()])
      await buffer.mapAsync(GPUMapMode.READ)
      const data = new DataView(buffer.getMappedRange())
      const samples = []
      offset = 0
      for (const layer of [0, 1])
        for (const [x, y, mip] of points) {
          const ref = mip === 7 ? [0, 0, 0, 0] : sum(x << mip, y << mip, layer, Math.fround(t))
          if (mip === 1) {
            for (const [a, b] of [
              [0, 1],
              [1, 0],
              [1, 1],
            ]) {
              const v = sum(2 * x + a, 2 * y + b, layer, Math.fround(t))
              ref.forEach((_, i) => (ref[i] += v[i]))
            }
            ref.forEach((v, i) => (ref[i] = v / 4))
          }
          for (let i = 0; i < 4; i++) {
            const got = data.getFloat16(offset + i * 2, true)
            const error = Math.abs(ref[i] - got) / Math.max(1, Math.abs(ref[i]))
            if (!(error < 0.0016))
              throw Error('Ocean discrepancy ' + [t, layer, x, y, mip, i, ref[i], got, error])
            samples.push(got)
            maxError = Math.max(error, maxError)
            count++
          }
          offset += 256
        }
      buffer.unmap()
      if (t === 0) initial = samples
      if (t === 0.375) movement = samples.reduce((v, x, i) => v + Math.abs(x - initial[i]), 0)
      if (t === cycle && samples.some((v, i) => v !== initial[i])) throw Error('Sea phase wrap')
    }
    return { maxError, count, movement }
  } finally {
    device.destroy()
  }
}
