// Two periodic wind seas. The height coefficients are drawn once per
// planet. The GPU advances their phase with that body's surface gravity.
// Companions at -k are read explicitly before taking the inverse transform.
export const width = 128
export const spans = [64, 8]
export const cycle = 1024
export function seaSpectrum(seed, gravity) {
  let state = (seed ^ 0x87bc92a9) >>> 0
  const rand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return (state + 0.5) / 4294967296
  }
  const g = Math.max(0.1, gravity)
  const result = new Float32Array(width * width * 4 * spans.length)
  const turn = Math.PI * 2
  const wind = (0.16 + 0.14 * rand()) * turn
  const reach = Math.min(28, Math.max(4, 71 / g))
  const axis = (i) => (i < width / 2 ? i : i - width)
  for (const [band, span] of spans.entries()) {
    const offset = band * width * width * 4
    const step = turn / span
    let variance = 0
    for (let y = 0; y < width; y++)
      for (let x = 0; x < width; x++) {
        if ((x === 0 && y === 0) || x === width / 2 || y === width / 2) continue
        const kx = axis(x) * step,
          ky = axis(y) * step
        const k = Math.hypot(kx, ky)
        const travel = (Math.cos(wind) * kx + Math.sin(wind) * ky) / k
        const direction = (0.092 + 0.908 * travel * travel) * (travel < 0 ? 0.16 : 1)
        const cut = band === 0 ? 0.31 : 0.038
        const extent = band === 0 ? reach : 0.261
        const power = (direction * Math.exp(-1 / (k * extent) ** 2 - (k * cut) ** 2)) / k ** 4
        const r = Math.sqrt(-Math.log(rand()) * power)
        const p = turn * rand()
        const index = offset + (y * width + x) * 4
        result[index] = r * Math.cos(p)
        result[index + 1] = r * Math.sin(p)
        result[index + 2] = (Math.round((Math.sqrt(g * k) * cycle) / turn) * turn) / cycle
        variance += 2 * k * k * r * r
      }
    const strength = (band === 0 ? 0.068 : 0.043) / Math.sqrt(variance)
    for (let i = offset; i < offset + width * width * 4; i += 4) {
      result[i] *= strength
      result[i + 1] *= strength
    }
  }
  return result
}

// A row stays in workgroup memory through all seven butterfly stages.
// Pack two real fields into each complex transform. The first pair
// yields the slopes. Height and the Laplacian share the second pair.
const fft = `
@group(0) @binding(0) var<storage,read> modes:array<vec4f>;
@group(0) @binding(1) var<storage,read_write> scratch:array<vec4f>;
@group(0) @binding(2) var<uniform> clock:vec4f;
@group(0) @binding(3) var result:texture_storage_2d_array<rgba16float,write>;
var<workgroup> line:array<vec4f,128>;
fn phase(t:f32)->vec2f{
  return vec2f(cos(t),sin(t));
}
fn product(a:vec2f,b:vec2f)->vec2f{
  return vec2f(a.x*b.x-a.y*b.y,a.y*b.x+a.x*b.y);
}
fn value(x:u32,y:u32,base:u32)->vec4f{
  let a=modes[base+128u*y+x];
  let b=modes[base+128u*((128u-y)&127u)+((128u-x)&127u)];
  let w=phase(-a.z*clock.x);
  let h=product(a.xy,w)+product(b.xy,w)*vec2f(1.,-1.);
  let k=(vec2f((vec2u(x,y)+64u)&vec2u(127u))-64.)*select(.0981747704,.7853981634,base!=0u);
  let turn=vec2f(-h.y,h.x);
  return vec4f(k.x*turn-k.y*h,h-dot(k,k)*turn);
}
fn transform(i:u32){
  for(var halfSpan=1u;halfSpan<128u;halfSpan*=2u){
    let j=i&(halfSpan-1u);
    let a=(i-j)*2u+j;
    let b=a+halfSpan;
    let w=phase(3.14159265359*f32(j)/f32(halfSpan));
    workgroupBarrier();
    let left=line[a];
    let right=line[b];
    let delta=vec4f(product(right.xy,w),product(right.zw,w));
    workgroupBarrier();
    line[a]=left+delta;
    line[b]=left-delta;
  }
  workgroupBarrier();
}
@compute @workgroup_size(64)
fn rows(@builtin(local_invocation_index)i:u32,@builtin(workgroup_id)group:vec3u){
  let base=group.y*16384u;
  let y=group.x;
  let k=reverseBits(i)>>25u;
  line[k]=value(i,y,base);
  line[k+1u]=value(i+64u,y,base);
  transform(i);
  scratch[base+128u*i+y]=line[i];
  scratch[base+128u*(i+64u)+y]=line[i+64u];
}
@compute @workgroup_size(64)
fn columns(@builtin(local_invocation_index)i:u32,@builtin(workgroup_id)group:vec3u){
  let start=group.y*16384u+group.x*128u;
  let k=reverseBits(i)>>25u;
  line[k]=scratch[start+i];
  line[k+1u]=scratch[start+i+64u];
  transform(i);
  textureStore(result,vec2u(group.x,i),group.y,line[i]);
  textureStore(result,vec2u(group.x,i+64u),group.y,line[i+64u]);
}
`

const mips = `
@group(0) @binding(0) var prior:texture_2d_array<f32>;
@group(0) @binding(1) var linear:sampler;
@group(0) @binding(2) var next:texture_storage_2d_array<rgba16float,write>;
@compute @workgroup_size(8,8)
fn smoothSea(@builtin(global_invocation_id)g:vec3u){
  let dims=textureDimensions(next);
  if(any(g.xy>=dims)){return;}
  let uv=(vec2f(g.xy)+.5)/vec2f(dims);
  textureStore(next,g.xy,g.z,textureSampleLevel(prior,linear,uv,g.z,0.));
}
`

export async function seaState(device, chart) {
  const wet = chart.terrain === 0 || chart.terrain === 7
  const n = wet ? width : 1
  const mipLevelCount = 1 + Math.log2(n)
  const texture = device.createTexture({
    label: 'Sea slope, height and curvature',
    size: [n, n, 2],
    mipLevelCount,
    format: 'rgba16float',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
  })
  const view = texture.createView({ dimension: '2d-array' })
  if (!wet) return { view }
  const levels = Array.from({ length: mipLevelCount }, (_, baseMipLevel) =>
    texture.createView({
      baseMipLevel,
      mipLevelCount: 1,
      dimension: '2d-array',
    }),
  )
  function allocate(label, size, usage) {
    return device.createBuffer({ label, size, usage: usage | GPUBufferUsage.COPY_DST })
  }
  const data = seaSpectrum(chart.seed, chart.gravity)
  const modes = allocate('Travelling waves', data.byteLength, GPUBufferUsage.STORAGE)
  device.queue.writeBuffer(modes, 0, data)
  const scratch = allocate('Transposed sea coefficients', data.byteLength, GPUBufferUsage.STORAGE)
  const clock = allocate('Sea time', 16, GPUBufferUsage.UNIFORM)
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' })
  const spectrum = device.createShaderModule({ label: 'Sea transform', code: fft })
  const mip = device.createShaderModule({ label: 'Sea reduction', code: mips })
  for (const module of [spectrum, mip]) {
    const { messages } = await module.getCompilationInfo()
    const error = messages.find((m) => m.type === 'error')
    if (error) throw Error(module.label + ' ' + error.lineNum + ' ' + error.message)
  }
  const task = (module, entryPoint) =>
    device.createComputePipelineAsync({ label: entryPoint, layout: 'auto', compute: { module, entryPoint } })
  const [rows, cols, average] = await Promise.all([
    task(spectrum, 'rows'),
    task(spectrum, 'columns'),
    task(mip, 'smoothSea'),
  ])
  function group(pipeline, entries) {
    return device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: entries.map(([binding, resource]) => ({ binding, resource })),
    })
  }
  const fromModes = group(rows, [
    [0, { buffer: modes }],
    [1, { buffer: scratch }],
    [2, { buffer: clock }],
  ])
  const fromRows = group(cols, [
    [1, { buffer: scratch }],
    [3, levels[0]],
  ])
  const mipGroups = levels.slice(1).map((v, i) =>
    group(average, [
      [0, levels[i]],
      [1, sampler],
      [2, v],
    ]),
  )
  const stamp = new Float32Array(4)
  function update(encoder, t) {
    stamp[0] = t % cycle
    device.queue.writeBuffer(clock, 0, stamp)
    const pass = encoder.beginComputePass({ label: 'Wind waves' })
    pass.setPipeline(rows)
    pass.setBindGroup(0, fromModes)
    pass.dispatchWorkgroups(width, 2)
    pass.setPipeline(cols)
    pass.setBindGroup(0, fromRows)
    pass.dispatchWorkgroups(width, 2)
    pass.setPipeline(average)
    for (let i = 0; i < mipGroups.length; i++) {
      const count = Math.ceil((n >> (i + 1)) / 8)
      pass.setBindGroup(0, mipGroups[i])
      pass.dispatchWorkgroups(count, count, 2)
    }
    pass.end()
  }
  return { view, update, texture }
}
