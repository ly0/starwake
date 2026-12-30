// Exercise the shipping WGSL against known sight lines, including
// two paths with the same length and a different altitude profile.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(816, 564, 0)
    const samples = await p.evaluate(columns)
    if (process.argv.includes('--require-device')) assert.ok(samples)
    if (samples) {
      const [near, hill, bank, ridge, far, climb, vacuum, orbit, dawn, hot, thin, storm] = samples
      assert.ok(samples.flat().every((v) => Number.isFinite(v) && v >= 0 && v <= 1))
      for (const empty of [near, vacuum, orbit]) assert.deepEqual(empty, [0, 0, 0, 0])
      assert.ok(hill[3] > 0 && hill[3] < bank[3] && bank[3] < ridge[3] && ridge[3] < far[3])
      assert.ok(bank[3] < 0.1 && far[3] > 0.35 && far[3] < 0.58)
      assert.ok(ridge[2] > ridge[1] && ridge[1] > ridge[0])
      assert.ok(climb[3] < ridge[3] * 0.62 && climb[3] > 0)
      assert.ok(thin[3] < ridge[3] * 0.6 && thin[3] > ridge[3] * 0.45)
      assert.ok(dawn[0] > dawn[1] && dawn[1] > dawn[2] && hot[0] > hot[2])
      assert.ok(storm[0] < dawn[0] && storm[3] === dawn[3])
      console.log('PASS height, range, airless, orbital, thin air, dawn, ash and cloud', samples)
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function columns() {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter || adapter.info?.isFallbackAdapter) return null
  const device = await adapter.requestDevice()
  try {
    const { aerialPerspective } = await import('./valleyair.js')
    const code = `
struct Scene { planet:vec4f, sun:vec4f, storm:vec4f, haze:vec4f, sky:vec4f, eye:vec4f }
var<private> f:Scene;
@group(0) @binding(0) var<storage,read_write> ray:array<vec4f>;
${aerialPerspective}
@compute @workgroup_size(1)
fn main(){
  f.planet=vec4f(6371000.,1.,7.,1.);
  f.sun=vec4f(0.,.68,0.,1.);
  f.haze=vec4f(.68,.74,.82,0.);
  f.sky=vec4f(.31,.54,.8,170.);
  f.eye=vec4f(0.,5.,20.,0.);
  let d=vec3f(0.,0.,-2000.);
  ray[0]=valleyAir(d*.015,0.);
  ray[1]=valleyAir(d*.06,0.);
  ray[2]=valleyAir(d*.26,0.);
  ray[3]=valleyAir(d,0.);
  ray[4]=valleyAir(d*3.,0.);
  ray[5]=valleyAir(vec3f(0.,1600.,-1200.),0.);
  f.planet.y=0.;
  ray[6]=valleyAir(d,0.);
  f.planet.y=1.;
  f.sky.w=12500.;
  ray[7]=valleyAir(d,0.);
  f.sky.w=170.;
  f.planet.y=.5;
  ray[10]=valleyAir(d,0.);
  f.planet.y=1.;
  f.sun.y=.08;
  ray[8]=valleyAir(d,1.);
  f.storm.y=1.;
  ray[11]=valleyAir(d,1.);
  f.planet.z=2.;
  f.haze=vec4f(.82,.55,.32,0.);
  ray[9]=valleyAir(d,0.);
}`
    const pipe = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: device.createShaderModule({ code }), entryPoint: 'main' },
    })
    const size = 12 * 16
    const U = GPUBufferUsage
    const dst = device.createBuffer({ size, usage: U.STORAGE | U.COPY_SRC })
    const read = device.createBuffer({ size, usage: U.COPY_DST | U.MAP_READ })
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginComputePass()
    pass.setPipeline(pipe)
    pass.setBindGroup(
      0,
      device.createBindGroup({
        layout: pipe.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: dst } }],
      }),
    )
    pass.dispatchWorkgroups(1)
    pass.end()
    encoder.copyBufferToBuffer(dst, 0, read, 0, size)
    device.queue.submit([encoder.finish()])
    await read.mapAsync(GPUMapMode.READ)
    const result = new Float32Array(read.getMappedRange())
    const values = Array.from({ length: 12 }, (_, i) => Array.from(result.subarray(4 * i, 4 * i + 4)))
    read.unmap()
    return values
  } finally {
    device.destroy()
  }
}
