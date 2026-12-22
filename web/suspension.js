// Dry rotor wash. A 2D solve scatters the pressure footprint of up to
// twelve moving lift fans. Two 3D grids then transport horizontal velocity,
// vertical velocity and suspended material. Altitude is relative to the
// ground, so small relief travels with the terrain through a scroll.
import { wakeGrid } from './cushion.js'
import { hasSand } from './wadi.js'
import { smooth } from './geodesy.js'

export const dustCells = 128,
  layers = 32,
  heightStep = 0.475
const rate = 24,
  limit = 4
const kernel = `
struct Dust {
  shift:vec4f,
  flow:vec4f,
  pulse:vec4f,
  outlets:array<vec4f,12>,
}
@group(0) @binding(0) var<uniform> c:Dust;
`
const force =
  kernel +
  `
@group(0) @binding(1) var jets:texture_storage_2d<rgba16float,write>;

@compute @workgroup_size(8,8)
fn source(@builtin(global_invocation_id) id:vec3u){
  let d=vec2f(textureDimensions(jets));
  let p=vec2f(id.xy)+.5-.5*d;
  var radial=vec2f(0.);
  var up=0.;
  var load=0.;
  for(var i=0;i<i32(c.shift.w);i++){
    let f=c.outlets[i];
    if(f.w<=.0001){continue;}
    let r=(p-f.xy)/f.z;
    let q=dot(r,r);
    if(q>16.){continue;}
    // Impingement turns into an expanding wall jet. The inner bed
    // is swept clear, with a ring of upward flow around the exhaust.
    let lift=sqrt(q);
    let dir=r/max(lift,.092);
    let phase=c.flow.z*6.2-lift*3.74+f32(i)*2.78;
    let drive=f.w*(.854+.146*sin(phase));
    let ring=exp2(-1.53*(lift-1.73)*(lift-1.73));
    let speed=drive*exp2(-q*.284);
    let turn=select(-1.,1.,(i&1)==1);
    radial+=speed*(24.63*r+8.13*turn*vec2f(-dir.y,dir.x));
    up+=drive*(15.66*ring-9.49*exp2(-q*2.66));
    let swept=exp2(-2.23*abs(q-.783));
    load+=drive*(swept+.224*ring);
  }
  textureStore(jets,id.xy,vec4f(radial,up,load));
}
`

const move =
  kernel +
  `
@group(0) @binding(1) var bed:texture_2d<f32>;
@group(0) @binding(2) var history:texture_3d<f32>;
@group(0) @binding(3) var outputGrid:texture_storage_3d<rgba16float,write>;
@group(0) @binding(4) var filterGrid:sampler;

@compute @workgroup_size(4,4,4)
fn transport(@builtin(global_invocation_id) id:vec3u){
  let d=vec3f(textureDimensions(history));
  let cell=vec3f(id)+.5;
  let old=cell+vec3f(c.shift.xy,0.);
  let source=textureLoad(bed,id.xy,0);
  let ht=cell.z*c.pulse.x;
  let dt=c.flow.w;
  let blank=c.shift.z>.5||any(old.xy<vec2f(.5))||any(old.xy>d.xy-.5);
  var prior=vec4f(0.);
  if(!blank){prior=textureLoad(history,vec3i(old),0);}
  let shortJet=exp2(-.98*ht);
  let fountain=exp2(-.354*ht);
  let blast=vec3f(source.xy*shortJet,source.z*fountain);
  let driven=min(1.,.077*length(source.xyz)*fountain);
  let speed=mix(prior.xyz,blast,driven*.39);
  let weather=c.flow.xy;
  let position=cell.xy+c.pulse.zw;
  let a=position.x*.378+sin(.76*position.y+ht*.5)+c.flow.z*1.17;
  let b=position.y*.617+sin(.45*position.x+ht*.62)-c.flow.z*.97;
  let whirl=vec3f(cos(b+.88*ht),sin(a-.58*ht),cos(a-b)-sin(b+ht))*.791;
  let swirl=whirl*(min(4.8,.271*length(speed))+.46);
  let drift=vec3f(weather*(.273+.66*smoothstep(0.,5.,ht)),-.576)+swirl;
  let before=old-(speed+drift)*dt*vec3f(1.,1.,1./c.pulse.x);
  var traced=vec4f(0.);
  if(!blank&&all(before.xy>vec2f(0.))&&all(before<d)){
    traced=textureSampleLevel(history,filterGrid,vec3f(before.xy,max(.5,before.z))/d,0.);
  }

  let grad=length(source.xy)*.04*fountain;
  // Damp with altitude. A fraction of vertical momentum is retained
  // past the jet ring, then the heavier material settles.
  let relax=1.-exp(-dt*(1.53+driven*16.8));
  var v=mix(traced.xyz,blast,relax);
  v.z+=dt*(traced.w*1.11+grad*.41);
  v.z=max(-.414*ht,v.z);
  v=clamp(v,vec3f(-30.,-30.,-4.),vec3f(30.,30.,13.));
  let raised=source.w*(.604+.383*sin(a+b))*exp2(-2.2*ht)*4.74;
  let strength=exp(-dt*(.397+.294*ht*.1+max(0.,-source.z)*shortJet));
  let density=min(1.26,traced.w*strength+raised*dt);
  let margin=min(cell.xy,d.xy-cell.xy);
  let keep=smoothstep(.0,4.11,min(margin.x,margin.y))*(1.-smoothstep(d.z-5.,d.z,cell.z));
  textureStore(outputGrid,id,vec4f(v,density)*keep);
}
`

export async function settleDust(device, c) {
  const T = GPUTextureUsage,
    U = GPUBufferUsage
  const wide = hasSand(c.chart) ? dustCells : 1
  const size = [wide, wide, wide === 1 ? 1 : layers]
  const usage = T.TEXTURE_BINDING | T.STORAGE_BINDING | T.COPY_SRC
  function volume(label) {
    return device.createTexture({ label, dimension: '3d', size, format: 'rgba16float', usage })
  }
  const texture = volume('Suspended sand')
  const view = texture.createView()
  if (wide === 1)
    return {
      view,
      update(_, at, t, U, map) {
        map[0] = 1e6
      },
    }
  const next = volume('Lift advection').createView()
  const floor = device
    .createTexture({ label: 'Sand jets', size: [wide, wide], format: 'rgba16float', usage })
    .createView()
  const sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear' })
  async function shader(label, code, entryPoint) {
    const module = device.createShaderModule({ label, code })
    for (const m of (await module.getCompilationInfo()).messages)
      if (m.type === 'error') throw Error(label + ' ' + m.lineNum + ' ' + m.message)
    return device.createComputePipelineAsync({ label, layout: 'auto', compute: { module, entryPoint } })
  }
  const [emit, transport] = await Promise.all([
    shader('Spread fan pressure', force, 'source'),
    shader('Disperse sand', move, 'transport'),
  ])
  const bytes = 240
  const align = device.limits.minUniformBufferOffsetAlignment
  const stride = Math.ceil(bytes / align) * align
  const buffer = device.createBuffer({
    label: 'Dust timesteps',
    size: limit * stride * 2,
    usage: U.UNIFORM | U.COPY_DST,
  })
  const inputs = new Float32Array((limit * stride * 2) / 4)
  function bind(pipeline, items) {
    return device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: items.map((resource, binding) => ({ resource, binding })),
    })
  }
  const batches = Array.from({ length: limit * 2 }, (_, i) => {
    const params = { buffer, offset: stride * i, size: bytes }
    return [
      bind(emit, [params, floor]),
      bind(transport, [params, floor, i % 2 ? next : view, i % 2 ? view : next, sampler]),
    ]
  })
  const drive = wakeGrid(c.R, { pitch: 1, side: wide, rate, limit, mask: 'jetSoil', duration: 5.8 })
  let ox = 0,
    oz = 0,
    lastJet = -Infinity
  function update(encoder, at, t, uniforms, map) {
    let count = 0
    drive(at, t, uniforms, map, (i, dx, dz, reset, time, last, now, u) => {
      const j = (i * stride) / 4
      if (reset) {
        ox = oz = 0
      }
      ox += dx
      oz += dz
      inputs.set([dx, dz, +reset, 0, 0, 0, time % (Math.PI * 200), 1 / (rate * 2), heightStep, 0, ox, oz], j)
      for (let k = 0; k < 48; k++) {
        const v = last[k] + (now[k] - last[k]) * u
        inputs[j + 12 + k] = v
        if ((k & 3) === 3 && v > 0.001) {
          inputs[j + 3] = (k + 1) / 4
          lastJet = t
        }
      }
      count++
    })
    if (map.length >= 8) {
      map[6] = map[0] > 10000 ? 0 : 1 - smooth((t - lastJet - 3.71) / 2.08)
      map[7] = heightStep
    }
    if (!count) return 0
    const [e, n] = uniforms.sandLayer?.value?.sky?.wind || [0, 0]
    const [, , cos, sin] = map
    for (let i = 0; i < count; i++) {
      inputs.set([cos * e + sin * n, sin * e - cos * n], (i * stride) / 4 + 4)
      const pass = encoder.beginComputePass()
      pass.setPipeline(emit)
      pass.setBindGroup(0, batches[i][0])
      pass.dispatchWorkgroups(wide / 8, wide / 8)
      pass.setPipeline(transport)
      pass.setBindGroup(0, batches[i][1])
      pass.dispatchWorkgroups(wide / 4, wide / 4, layers / 4)
      pass.end()
    }
    device.queue.writeBuffer(buffer, 0, inputs, 0, (count * stride) / 4)
    return count
  }
  return { view, texture, update }
}
