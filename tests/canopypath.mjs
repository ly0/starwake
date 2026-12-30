import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(854, 536, 0)
    const result = await p.evaluate(profile)
    if (process.argv.includes('--require-device')) assert.ok(result)
    if (result) {
      console.log('Forest scattering against full integration', result)
      assert.ok(result.interior > 6500 && result.border > 9000)
      assert.ok(result.skipped > 70000 && result.sampled > 1800000 && result.clipped > 20000)
      assert.ok(result.dense > 4000 && result.empty > 1000)
      assert.equal(result.invalid, 0)
      assert.ok(result.mass < 0.00001 && result.radiance < 0.00008)
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
async function profile() {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter || adapter.info?.isFallbackAdapter) return null
  const { groveLight, groveFields } = await import('/grovelight.js')
  const device = await adapter.requestDevice()
  const count = 16384
  const samples = new Float32Array(count * 12)
  let seed = 543
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < count; i++) {
    // Paths entirely in the interior, entering and leaving each of the
    // six faces, and paths crossing the feathered borders at a grazing angle.
    const a = [0.21 + 0.58 * rand(), 0.21 + 0.58 * rand(), 0.11 + 0.78 * rand()]
    const b = [0.21 + 0.58 * rand(), 0.21 + 0.58 * rand(), 0.11 + 0.78 * rand()]
    const axis = (i >> 3) % 3
    const edge = i & 64 ? 1 : 0
    const near = axis === 2 ? 0.001 : 0.081
    const boundary = (d) => (edge ? 1 - d : d)
    switch (i % 8) {
      case 1:
        a[axis] = boundary(-0.15)
        break
      case 2:
        b[axis] = boundary(-0.15)
        break
      case 3:
        a[axis] = b[axis] = boundary(near - 0.0003)
        break
      case 4:
        b[axis] = boundary(near + 0.0003)
        break
      case 5:
        a[axis] = b[axis] = boundary(0)
        break
      case 6:
        a[axis] = boundary(0.04)
        b[axis] = boundary(0.07)
        break
    }
    const start = i % 3 === 0 ? rand() * 2.6 : 0
    const upper = start + (i % 9 ? 0.8 + rand() * 41 : rand() * 0.86)
    const stride = 1 / (3.41 + 7 * rand())
    const delta = a.map((v, k) => (b[k] - v) / upper)
    samples.set(
      [...a, start, ...delta, upper, stride, Math.ceil((upper - start) / stride), 0, 0],
      i * 12,
    )
  }
  try {
    device.pushErrorScope('validation')
    const shader = device.createShaderModule({
      code: `
struct Fields {
  ${groveFields}
  eye:vec4f, sky:vec4f, site:vec4f, basis:vec4f, sun:vec4f, haze:vec4f, up:vec4f,
}
var<private> f:Fields;
@group(0) @binding(0) var<storage,read> inputs:array<vec4f>;
@group(0) @binding(1) var<storage,read_write> outputs:array<vec4f>;
@group(0) @binding(2) var weather:texture_2d<f32>;
@group(0) @binding(3) var linearRepeat:sampler;
fn cloudLight(q:vec3f,h:f32)->f32{return 1.;}
${groveLight}
@compute @workgroup_size(64)
fn runTest(@builtin(global_invocation_id) id:vec3u){
  f.grove.z=9.;
  f.sun.y=.4;
  let a=inputs[3u*id.x];
  let b=inputs[3u*id.x+1u];
  let c=inputs[3u*id.x+2u];
  let g=GrovePath(a.xyz,b.xyz,a.w,b.w,i32(c.y),c.x,6.,0.,vec2f(0.),vec2f(0.),vec2f(0.));
  let inside=fullGrove(g);
  var value:vec2f;
  if(inside){
    value=integrateGrove(g,true);
  }else{
    value=integrateGrove(g,false);
  }
  outputs[id.x]=vec4f(value,f32(firstGroveSample(g)),select(f32(lastGroveSample(g)),-1.,inside));
}`,
    })
    const pipe = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: shader, entryPoint: 'runTest' },
    })
    const U = GPUBufferUsage
    const input = device.createBuffer({ size: samples.byteLength, usage: U.COPY_DST | U.STORAGE })
    device.queue.writeBuffer(input, 0, samples)
    const bytes = count * 16
    const output = device.createBuffer({ size: bytes, usage: U.COPY_SRC | U.STORAGE })
    const read = device.createBuffer({ size: bytes, usage: U.COPY_DST | U.MAP_READ })
    function paint(colour) {
      const texture = device.createTexture({
        size: [4, 4],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      })
      const data = new Uint8Array(64)
      for (let i = 0; i < 64; i += 4) data.set(colour, i)
      device.queue.writeTexture({ texture }, data, { bytesPerRow: 16 }, [4, 4])
      return texture.createView()
    }
    const bindings = device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: input } },
        { binding: 1, resource: { buffer: output } },
        { binding: 2, resource: paint([255, 255, 255, 255]) },
        {
          binding: 3,
          resource: device.createSampler({
            addressModeU: 'repeat',
            addressModeV: 'repeat',
            magFilter: 'linear',
            minFilter: 'linear',
          }),
        },
        { binding: 11, resource: paint([125, 20, 244, 255]) },
      ],
    })
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginComputePass()
    pass.setPipeline(pipe)
    pass.setBindGroup(0, bindings)
    pass.dispatchWorkgroups(count / 64)
    pass.end()
    encoder.copyBufferToBuffer(output, 0, read, 0, bytes)
    device.queue.submit([encoder.finish()])
    const problem = await device.popErrorScope()
    if (problem) throw Error(problem.message)
    await read.mapAsync(GPUMapMode.READ)
    const answer = new Float32Array(read.getMappedRange())
    // Reference visits every position from the near plane and clips each
    // sample separately. The weather and depth plates are uniform, so their
    // response can be computed independently with scalar arithmetic.
    const stats = {
      count,
      interior: 0,
      border: 0,
      skipped: 0,
      clipped: 0,
      sampled: 0,
      dense: 0,
      empty: 0,
      invalid: 0,
      mass: 0,
      radiance: 0,
    }
    const fade = (a, b, t) => {
      const f = Math.max(0, Math.min(1, (t - a) / (b - a)))
      return f * f * (3 - 2 * f)
    }
    for (let i = 0; i < count; i++) {
      const [u, v, z0, start, dx, dy, dz, upper, stride, n] = samples.subarray(12 * i, 12 * i + 10)
      const [m, l, first, end] = answer.subarray(4 * i, 4 * i + 4)
      const inside = end === -1
      const last = inside ? n : end
      if (inside) stats.interior++
      else stats.border++
      let through = 1,
        mass = 0,
        lit = 0
      if (
        !Number.isFinite(m + l + first + end) ||
        first < 0 ||
        last < 0 ||
        last > n ||
        (first > 0 && start + (first - 1) * stride >= 0.85)
      )
        stats.invalid++
      for (let j = 0; j < n; j++) {
        const t = start + j * stride
        const edge = Math.max(Math.abs(u + t * dx - 0.5), Math.abs(v + t * dy - 0.5))
        const depth = z0 + t * dz
        const size = Math.max(0, Math.min(stride, upper - t))
        if (j < first) stats.skipped++
        else if (j >= last) {
          stats.clipped++
          if (size > 0 && edge < 0.485 && depth > 0 && depth < 1) stats.invalid++
        } else stats.sampled++
        if (inside && size > 0 && (edge > 0.42 || depth <= 0 || depth >= 1)) stats.invalid++
        if (depth <= 0 || depth >= 1 || edge >= 0.493) continue
        const sun =
          (1 - fade(0.045, 0.27, (depth - (125 * 256 + 20) / 65535) * 9)) *
          (0.054 + 2.84 * (244 / 255) ** 2)
        const w =
          size * 0.0058 * fade(0.85, 13.8, t) * (1 - fade(0.42, 0.485, edge)) * 1.59 * (1 - fade(21, 45, t))
        mass += w
        const absorbed = through * ((2 * w * 2.85) / (2 + w * 2.85))
        through -= absorbed
        const canopy = 1 / (1 + (0.016 * (19 - 6)) / 0.4)
        lit += absorbed * (0.041 * sun + Math.max(0, sun - 1.16) ** 2) * canopy * 0.582
      }
      if (lit > 0.002) stats.dense++
      if (mass === 0) stats.empty++
      stats.mass = Math.max(stats.mass, Math.abs(m - mass))
      stats.radiance = Math.max(stats.radiance, Math.abs(l - lit))
    }
    read.unmap()
    return stats
  } finally {
    device.destroy()
  }
}
