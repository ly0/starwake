// A known asymmetric pattern makes an upside down, clipped, gamma-corrected
// or one-frame late mask detectable. Use the real canvas and both drivers.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1216, 806, 0)
    const stats = await p.evaluate(measure)
    if (process.argv.includes('--require-device')) assert(stats)
    if (stats)
      for (const row of stats) {
        console.log('beams', row)
        assert.equal(row.gl, 0)
        assert(row.samples >= 40000)
        assert(row.largest < 1.6 && row.mean < 0.4)
        assert.equal(row.early, 0)
        assert(row.sunError < 2)
      }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function measure() {
  const api = navigator.gpu
  const adapter = api && (await api.requestAdapter())
  if (!adapter) return null
  const device = await adapter.requestDevice()
  const T = await import('three')
  const { ridgeMatrix } = await import('./hillshade.js')
  const { cloudFrame } = await import('./skyprint.js')
  const { beamPlate, beamTarget } = await import('./beamtransfer.js')
  const { beamStart, beamFields, sunColumn } = await import('./beamcode.js')
  const { basis } = await import('./crust.js')
  const gl = new T.WebGLRenderer({ antialias: true, alpha: false })
  const pass = beamPlate(gl, device)
  const viewport = new T.Vector4()
  device.pushErrorScope('validation')
  const shader = device.createShaderModule({
    code: `
  struct TestFrame { ${beamFields} }
  @group(0) @binding(0) var<uniform> f:TestFrame;
  @group(0) @binding(1) var linear:sampler;
  ${sunColumn(2, 'linear')}
  @group(0) @binding(3) var<storage,read_write> output:array<vec2f>;
  @group(0) @binding(4) var<storage,read> probes:array<vec4f>;
  @compute @workgroup_size(8,8)
  fn inspect(@builtin(global_invocation_id) p:vec3u) {
    let dims=textureDimensions(sunFields);
    if(any(p.xy>=dims)){return;}
    let idx=p.y*dims.x+p.x;
    output[idx]=textureLoad(sunFields,p.xy,0).rg;
    if(idx<arrayLength(&probes)){
      let value=probes[idx];
      output[dims.x*dims.y+idx]=vec2f(cloudLight(value.xyz,value.w),1.);
    }
  }`,
  })
  const kernel = await device.createComputePipelineAsync({
    layout: 'auto',
    compute: { module: shader, entryPoint: 'inspect' },
  })
  const sampler = device.createSampler({
    addressModeU: 'repeat',
    addressModeV: 'repeat',
    magFilter: 'linear',
    minFilter: 'linear',
  })
  const receiver = new T.PerspectiveCamera(61, 1.61, 0.1, 42000)
  const results = []
  const n = 512
  const pixels = new Uint8Array(4 * n * n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (y * n + x)
      // Four distinct gradients and two steps. Use every source texel.
      pixels[i] = Math.floor(x * 0.4375)
      pixels[i + 1] = Math.floor(y * 0.453125)
      pixels[i + 2] = y > x * 0.753 + 19 ? 190 : 15
      pixels[i + 3] = x > 384 || y < 36 ? 34 : 96
    }
  const pattern = new T.DataTexture(pixels, n, n, T.RGBAFormat)
  pattern.needsUpdate = true
  pattern.magFilter = pattern.minFilter = T.LinearFilter
  const v = new T.Vector4(),
    axis = new T.Vector4(),
    across = new T.Vector3(),
    up = new T.Vector3()
  const sun = basis([0.283, 1.1])
  const u = {
    beamPhase: { value: v },
    beamAmount: { value: 0.924 },
    cloudLoss: { value: pattern },
    hillView: { value: new T.Matrix4() },
    beamSize: { value: new T.Vector2(3584, 14500) },
  }
  const data = new Float32Array(beamStart + 12)
  const count = 4096,
    U = GPUBufferUsage
  try {
    for (const [w, h, ratio, at, radius] of [
      [1440, 822, 1, [0.31, 1.4], 7e6],
      [703, 441, 1, [-1.53, -3.14], 9e5],
      [651, 384, 2, [1.47, 0.58], 85200123],
      [471, 265, 1.25, [0.93, 2.314], 2154476],
    ]) {
      gl.setPixelRatio(ratio)
      gl.setSize(w, h)
      gl.setViewport(0, 0, w, h)
      gl.getViewport(viewport)
      const target = beamTarget(device, gl.domElement.width, gl.domElement.height)
      const tw = target.width,
        th = target.height,
        half = tw / 2
      const params = device.createBuffer({ size: 48, usage: U.UNIFORM | U.COPY_DST })
      const size = (tw * th + count) * 8
      const result = device.createBuffer({ size, usage: U.STORAGE | U.COPY_SRC })
      const verify = device.createBuffer({ size, usage: U.MAP_READ | U.COPY_DST })
      const probes = device.createBuffer({ size: 16 * count, usage: U.STORAGE | U.COPY_DST })
      const positions = new Float32Array(4 * count)
      const expected = []
      const beam = ridgeMatrix(at, 871, radius, sun)
      cloudFrame(beam, 3584, 14500, radius, 871, v, axis, across, up)
      receiver.position.set(-22, 5, -12.4)
      receiver.rotation.set(0.23, -1.14, -0.12)
      receiver.updateMatrixWorld()
      u.hillView.value.multiplyMatrices(beam, receiver.matrixWorld)
      u.beamAmount.value = 0.924
      pass.send(receiver, u, target, data)
      if (!gl.getViewport(new T.Vector4()).equals(viewport)) throw Error('camera viewport changed')
      function tap(x, y, k) {
        const X = ((x + 0.5) * n) / half - 0.5,
          Y = ((y + 0.5) * n) / th - 0.5
        const value = (a, b) => pixels[4 * (Math.min(n - 1, b) * n + Math.min(n - 1, a)) + k]
        const tx = Math.floor(X),
          ty = Math.floor(Y)
        const blend = (j) => value(tx, j) * (1 - X + tx) + value(tx + 1, j) * (X - tx)
        return blend(ty) * (1 - Y + ty) + blend(ty + 1) * (Y - ty)
      }
      for (let j = 0; j < count; j++) {
        const x = Math.floor(half * (0.12 + (0.76 * (j % 64)) / 63))
        const y = Math.floor(th * (0.12 + (0.76 * Math.floor(j / 64)) / 63))
        const a = across
          .clone()
          .multiplyScalar(((x + 0.5) / half - 0.5) * 28672 - v.z)
          .addScaledVector(up, ((y + 0.5) / th - 0.5) * 28672 - v.w)
        a.y -= 871
        const k = j % 4
        positions.set([a.x, a.y, a.z, [3000, 3750, 4750, 5750][k]], 4 * j)
        expected.push(255 - 0.924 * tap(x, y, k))
      }
      device.queue.writeBuffer(params, 0, data.subarray(beamStart))
      device.queue.writeBuffer(probes, 0, positions)
      u.beamAmount.value = 0
      pass.send(receiver, u, target, data)
      const early = data[beamStart + 8]
      const op = device.createCommandEncoder()
      const execute = op.beginComputePass()
      execute.setPipeline(kernel)
      execute.setBindGroup(
        0,
        device.createBindGroup({
          layout: kernel.getBindGroupLayout(0),
          entries: [
            { buffer: params },
            sampler,
            target.createView(),
            { buffer: result },
            { buffer: probes },
          ].map((resource, binding) => ({ resource, binding })),
        }),
      )
      execute.dispatchWorkgroups(Math.ceil(tw / 8), Math.ceil(th / 8))
      execute.end()
      op.copyBufferToBuffer(result, 0, verify, 0, size)
      device.queue.submit([op.finish()])
      await verify.mapAsync(GPUMapMode.READ)
      const buf = new Float32Array(verify.getMappedRange())
      let largest = 0,
        sum = 0,
        sunError = 0
      for (let y = 0; y < th; y++)
        for (let x = 0; x < tw; x++)
          for (let k = 0; k < 2; k++) {
            const got = buf[(y * tw + x) * 2 + k] * 255
            const err = Math.abs(tap(x % half, y, k + (x >= half ? 2 : 0)) - got)
            largest = Math.max(largest, err)
            sum += err
          }
      for (let j = 0; j < count; j++)
        sunError = Math.max(sunError, Math.abs(255 * buf[(tw * th + j) * 2] - expected[j]))
      const samples = tw * th * 2
      results.push({
        tw,
        th,
        samples,
        early,
        largest,
        mean: sum / samples,
        sunError,
        gl: gl.getContext().getError(),
      })
      verify.unmap()
      for (const item of [target, probes, result, params, verify]) item.destroy()
    }
    const bad = await device.popErrorScope()
    if (bad) throw Error(bad.message)
    return results
  } finally {
    pattern.dispose()
    pass.dispose()
    gl.dispose()
    device.destroy()
  }
}
