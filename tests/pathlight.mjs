// A foreground object truncates a shaft. It must not concentrate the
// light of the entire column onto the outline of the object.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(924, 612, 0)
    const result = await p.evaluate(lengths)
    if (process.argv.includes('--require-device')) assert(result)
    if (result) {
      console.log('Light paths', result)
      assert.equal(result.samples, 12288)
      assert(result.drop < 0.00002 && result.reversals === 0)
      assert(result.growth > 240 && result.peak > 0.12)
      assert.equal(result.dark, 0)
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function lengths() {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter || adapter.info?.isFallbackAdapter) return null
  const device = await adapter.requestDevice()
  const { groveFields, groveLight } = await import('./grovelight.js')
  const U = GPUBufferUsage,
    n = 1024
  const buffer = (size, usage) => device.createBuffer({ size, usage })
  const uniforms = buffer(176, U.UNIFORM | U.COPY_DST)
  const output = buffer(n * 8, U.STORAGE | U.COPY_SRC)
  const read = buffer(n * 8, U.MAP_READ | U.COPY_DST)
  const texture = (w) =>
    device.createTexture({
      size: [w, 1],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    })
  const layer = texture(640),
    mist = texture(1)
  try {
    device.pushErrorScope('validation')
    const program = device.createShaderModule({
      code: `
    struct Frame { eye:vec4f, site:vec4f, basis:vec4f, sky:vec4f, haze:vec4f, sun:vec4f, ${groveFields} up:vec4f, }
    @group(0) @binding(0) var<uniform> f:Frame;
    @group(0) @binding(1) var linearRepeat:sampler;
    @group(0) @binding(2) var weather:texture_2d<f32>;
    @group(0) @binding(3) var<storage,read_write> paths:array<vec2f>;
    fn cloudLight(p:vec3f,h:f32)->f32{return 1.;}
    ${groveLight}
    @compute @workgroup_size(64)
    fn march(@builtin(global_invocation_id) i:vec3u){
      paths[i.x]=canopyAir(vec3f(1.,0.,0.),f32(i.x)/20.);
    }`,
    })
    const pipe = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: program, entryPoint: 'march' },
    })
    const group = device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniforms } },
        { binding: 1, resource: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }) },
        { binding: 2, resource: mist.createView() },
        { binding: 3, resource: { buffer: output } },
        { binding: 11, resource: layer.createView() },
      ],
    })
    device.queue.writeTexture({ texture: mist }, new Uint8Array([128, 128, 128, 255]), {}, [1, 1])
    const pixels = new Uint8Array(640 * 4)
    const frame = new Float32Array(44)
    frame[1] = 2
    frame.set([0.98, 0.199, 0, 0], 20)
    frame.set([0, 0, 0, 0.5, 0, 0, 0, 0.5, 1, 2, 780, 1], 28)
    let drop = 0,
      peak = 0,
      reversals = 0,
      growth = 0,
      dark = 0,
      samples = 0
    const paths = [0.005, 0.0091, 0.0127, 0.0168, 0.0183, 0.019]
    for (let index = 0; index < paths.length * 2; index++) {
      const j = index % paths.length
      const spacing = paths[j]
      frame[43] = index < paths.length ? 2 : 4
      frame.set([spacing, 0, 0, 0.06], 24)
      // A bright opening followed by a long shadow and a second
      // clearing. The final ray stays blocked from start to finish.
      for (let x = 0; x < 640; x++) {
        const d = (x / 640 - 0.06) / spacing
        const sun = j < 5 && (d < 7 + j || (d > 24 && d < 32))
        pixels.set([sun ? 218 : 37, 0, 235, 255], x * 4)
      }
      device.queue.writeTexture({ texture: layer }, pixels, {}, [640, 1])
      device.queue.writeBuffer(uniforms, 0, frame)
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginComputePass()
      pass.setPipeline(pipe)
      pass.setBindGroup(0, group)
      pass.dispatchWorkgroups(n / 64)
      pass.end()
      encoder.copyBufferToBuffer(output, 0, read, 0, n * 8)
      device.queue.submit([encoder.finish()])
      await read.mapAsync(GPUMapMode.READ)
      const values = new Float32Array(read.getMappedRange())
      let last = 0
      for (let i = 1; i < values.length; i += 2) {
        const value = values[i]
        if (!Number.isFinite(value) || value < 0) throw Error('Invalid shaft')
        drop = Math.max(drop, last - value)
        if (last > value + 0.00002) reversals++
        if (value > last + 0.0005) growth++
        if (j === 5) dark = Math.max(dark, value)
        peak = Math.max(peak, value)
        last = value
        samples++
      }
      read.unmap()
    }
    const error = await device.popErrorScope()
    if (error) throw Error(error.message)
    return { samples, drop, peak, reversals, growth, dark }
  } finally {
    for (const obj of [uniforms, output, read, layer, mist]) obj.destroy()
    device.destroy()
  }
}
