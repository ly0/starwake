import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1220, 800, 0)
    const pass = await p.evaluate(enclosure)
    assert.deepEqual(errors, [])
    if (!pass) {
      assert(!process.argv.includes('--require-device'))
      return
    }
    console.log(pass)
    assert.deepEqual(pass.errors, [])
    assert.equal(pass.opacity, 1)
    assert.equal(pass.settledOpacity, 0)
    assert.equal(pass.cold.dust, 0)
    assert(pass.full.dust > pass.initial.dust * 7 && pass.full.layer > pass.initial.layer)
    assert(Math.abs(pass.moved.x - pass.full.x + 9) < 0.33)
    assert(
      pass.settle.dust > 0 && pass.settle.dust < pass.full.dust && pass.settle.velocity < pass.full.velocity,
    )
    assert.equal(pass.idle, 1e6)
    assert(pass.quad.dust > pass.initial.dust * 2.3)
    assert(Math.max(Math.abs(pass.quad.x), Math.abs(pass.quad.z)) < 9)
    assert(Math.abs(pass.peer.x + 24) < 0.7 && Math.abs(pass.peer.z - 17) < 0.7)
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function enclosure() {
  const { settleDust, dustCells: n, layers } = await import('./suspension.js')
  const { washGroup } = await import('./downwash.js')
  const { offsetPoint } = await import('./geodesy.js')
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter || adapter.info?.isFallbackAdapter) return
  const device = await adapter.requestDevice()
  const errors = []
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message))
  try {
    const c = { chart: { terrain: 5, air: 0.42 }, R: 6384000 }
    const rig = washGroup()
    const U = rig.spread
    U.sandLayer = { value: { sky: { wind: [2, 0.3] } } }
    const field = await settleDust(device, c)
    const bytes = n * n * layers * 8
    const read = device.createBuffer({
      size: bytes,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    })
    const delta = new Float32Array(8)
    let at = [0.37, Math.PI - 1e-7],
      t = 300,
      steps = 0
    function apply(jets, seconds = 1 / 24) {
      t += seconds
      U.jetCount.value = jets
      const enc = device.createCommandEncoder()
      steps += field.update(enc, at, t, U, delta) || 0
      device.queue.submit([enc.finish()])
    }
    async function measure() {
      const e = device.createCommandEncoder()
      e.copyTextureToBuffer(
        { texture: field.texture },
        { buffer: read, bytesPerRow: n * 8, rowsPerImage: n },
        [n, n, layers],
      )
      device.queue.submit([e.finish()])
      await read.mapAsync(GPUMapMode.READ)
      const data = new Float16Array(read.getMappedRange())
      let peak = 0,
        dust = 0,
        velocity = 0,
        x = 0,
        z = 0,
        spread = 0,
        top = 0,
        high = 0
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3],
          j = i >> 2
        const u = (j % n) - n * 0.5 + 0.5,
          v = (Math.floor(j / n) % n) - n * 0.5 + 0.5
        const speed = Math.abs(data[i]) + Math.abs(data[i + 1]) + Math.abs(data[i + 2])
        if (!Number.isFinite(speed + a) || a < 0) throw Error('Invalid rotor wash at ' + j)
        if (a > 0) {
          peak = Math.max(peak, a)
          dust += a
          top = Math.max(top, Math.floor(j / (n * n)))
          high += a * Math.floor(j / (n * n))
          spread += a * (u * u + v * v)
          velocity = Math.max(velocity, speed)
          x += u * a
          z += v * a
        }
      }
      read.unmap()
      return {
        dust,
        peak,
        velocity,
        x: x / dust || 0,
        z: z / dust || 0,
        rms: Math.sqrt(spread / dust) || 0,
        top,
        layer: high / dust || 0,
      }
    }
    U.jets.value[0].set(0, 0, 4, 0.9)
    apply(4)
    const cold = await measure()
    U.jetSoil.value[0].x = 1
    apply(4)
    const initial = await measure()
    for (let i = 0; i < 24; i++) apply(4)
    const opacity = delta[6]
    const full = await measure()
    at = offsetPoint(at, 9, 0, c.R)
    apply(0)
    const moved = await measure()
    for (let i = 0; i < 25; i++) apply(0)
    const settle = await measure()
    for (let i = 0; i < 120; i++) apply(0)
    const idle = delta[0],
      settledOpacity = delta[6]
    U.jets.value[4].set(-24, 17, 4, 0.9)
    U.jetSoil.value[1].x = 1
    U.jetSoil.value[0].x = 0
    apply(8, 2)
    const peer = await measure()
    // In a fresh patch all four fans must survive the time interpolation.
    U.jetSoil.value[0].set(1, 1, 1, 1)
    for (let i = 0; i < 4; i++) U.jets.value[i].set((i & 1 ? 1 : -1) * 21, (i & 2 ? 1 : -1) * 22, 4, 0.9)
    apply(4, 2)
    const quad = await measure()
    read.destroy()
    await device.queue.onSubmittedWorkDone()
    return { opacity, settledOpacity, initial, cold, full, moved, settle, idle, peer, quad, steps, errors }
  } finally {
    device.destroy()
  }
}
