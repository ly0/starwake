// Heat transport in the volcanic districts. One cell is four metres.
// Both drift and the temperature travelling with it stay on the planet
// when the land renderer moves its tangent plane under the aircraft.
import { Matrix4 } from 'three'
import { basis, dot3, unitPoint, calderaAzimuth } from './crust.js'
import { line, stride } from './heightfield.js'

export const flowSize = 256
const spacing = 4

// Narrow the same outer 8 m lattice the terrain shader uses. Keep the
// signed hydrographic depth instead of the height above the tangent plane.
export function packFloor(bytes, layer) {
  for (let k = 0, i = 3; k < line * line; k++, i += stride) {
    const v = Math.max(0, Math.min(65535, Math.round(layer[i] * 32) + 32768))
    bytes[2 * k] = v >> 8
    bytes[2 * k + 1] = v & 255
  }
}
function rotation(local, v) {
  return [dot3(v, local.e), dot3(v, local.u), -dot3(v, local.n)]
}
export function volcanicFrame(c, at) {
  const q = unitPoint(at, c.R),
    local = basis(at)
  let site = 0,
    nearest = Infinity
  for (const [i, p] of c.pads.entries()) {
    const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2
    if (d < nearest) {
      nearest = d
      site = i
    }
  }
  const origin = c.pads[site]
  const frame = c.stoneAxes[site]
  const angle = calderaAzimuth(c.seed, site)
  const cs = Math.cos(angle),
    sn = Math.sin(angle)
  const a = frame.e.map((e, i) => sn * e + cs * frame.n[i])
  const b = frame.e.map((e, i) => cs * e - sn * frame.n[i])
  const delta = q.map((v, i) => v - origin[i])
  const u = dot3(a, delta),
    v = dot3(b, delta)
  const x = Math.round(u / spacing),
    y = Math.round(v / spacing)
  // The survey axes are well conditioned throughout a landing district.
  // The high-resolution flow stops once the aircraft leaves this district.
  return {
    site,
    x,
    y,
    dist: Math.sqrt(nearest),
    u,
    v,
    along: rotation(local, a),
    across: rotation(local, b),
    east: u - x * spacing,
    north: v - y * spacing,
  }
}

// Two semi-Lagrangian half steps. Constrain the transport velocity to
// the tangent of a bank before backtracing, never wrap around an island.
const transfer = `
struct Melt {
  local:mat4x4f,
  along:vec4f,
  across:vec4f,
  centre:vec4f,
  shift:vec4f,
  pace:vec4f,
}
@group(0) @binding(0) var<uniform> m:Melt;
@group(0) @binding(1) var heights:texture_2d<f32>;
@group(0) @binding(2) var history:texture_2d<f32>;
@group(0) @binding(3) var smoothFlow:sampler;
@group(0) @binding(4) var current:texture_storage_2d<rgba16float,write>;
fn floorLevel(st:vec2f)->f32 {
   let p=textureSampleLevel(heights,smoothFlow,st,0.).rg;
   return dot(p,vec2f(65280.,255.))/32.-1024.;
}
fn previous(p:vec2f)->vec4f{
  return textureSampleLevel(history,smoothFlow,p,0.);
}
@compute @workgroup_size(8,8) fn advect(@builtin(global_invocation_id) id:vec3u){
   let cell=vec2i(id.xy);
   let uv=(vec2f(cell)+.5)/256.;
   let offset=(uv-.5)*1024.;
   let horizontal=(offset.x-m.along.w)*m.along.xyz+(offset.y-m.across.w)*m.across.xyz;
   let local=m.local*vec4f(horizontal.x,-m.centre.z,horizontal.z,1.);
   let scale=m.centre.w/(m.centre.w+local.y);
   let bed=vec2f(.5)+(local.xz*scale-m.centre.xy)/(193.*8.);
   let h=floorLevel(bed);
   if(h>=0.){
      textureStore(current,cell,vec4f(0.));
      return;
   }
   let stepA=(m.local*vec4f(m.along.xyz,0.)).xz*(1./193.);
   let stepB=(m.local*vec4f(m.across.xyz,0.)).xz*(1./193.);
   let dh=vec2f(floorLevel(bed+stepA)-floorLevel(bed-stepA),
                floorLevel(bed+stepB)-floorLevel(bed-stepB));
   let turn=length(dh);
   let bank=dh/max(.013,turn);
   let d=-h;
   let edge=smoothstep(0.,13.,d);
   let veil=(1.-smoothstep(3.,26.,d))*smoothstep(.12,6.5,turn);
   let p=offset+m.shift.zw;
   let t=m.pace.x;
   let shear=sin(.02454369*p.y+.191*t+.72*cos(.012271846*p.x));
   let whirl=cos(.01840777*p.x-.103*t-.5*sin(.03067962*p.y));
   var drive=vec2f(1.86+.78*edge+.746*shear,.76*whirl+.367*shear);
   drive-=bank*dot(drive,bank)*veil;
   drive+=vec2f(-bank.y,bank.x)*.34*whirl*veil;
   drive*=.18+.82*edge;
   let origin=uv+m.shift.xy;
   let prior=previous(origin);
   let dt=m.pace.y;
   let velocity=mix(drive,prior.xy,.73*prior.w*m.pace.z);
   let adv=origin-velocity*(dt/1024.);
   let crossed=previous(adv);
   let marked=step(.001,min(min(adv.x,adv.y),min(1.-adv.x,1.-adv.y)))*m.pace.z;
   let fresh=clamp(.355+.302*edge+.089*shear+.084*whirl-.144*veil,.12,.934);
   let kept=min(prior.w,crossed.w)*marked;
   let temp=mix(fresh,crossed.z/max(crossed.w,.00001),kept);
   let n=vec2f(1./256.,0.);
   let a=previous(adv+n);
   let b=previous(adv-n);
   let c=previous(adv+n.yx);
   let d0=previous(adv-n.yx);
   let neighbours=(a+b+c+d0)*.25;
   let strain=length(a.xy-b.xy)+length(c.xy-d0.xy);
   let overturn=smoothstep(.24,1.31,strain)*edge;
   let chill=(.187+.34*veil)*temp;
   let upwell=(.172+.144*edge+.204*overturn+.14*whirl)*edge;
   let spread=neighbours.z-neighbours.w*temp;
   let equilibrium=(fresh-temp)*.485;
   let energy=clamp(temp+dt*(.214*spread+equilibrium+upwell*(1.-temp)-chill),.038,1.);
   // At zero dt an integer translation must preserve every surviving
   // cell. In particular damping cannot be constant per dispatch.
   let blur=1.-exp(-dt*4.44);
   let carried=mix(drive,mix(crossed.xy/max(.00001,crossed.w),neighbours.xy,blur),kept);
   let force=mix(carried,drive,1.-exp(-dt*2.6));
   let damp=1.-exp(-dt*14.);
   let drift=(force-bank*dot(force,bank)*veil*damp)*exp(-dt*(1.-edge)*4.7);
   textureStore(current,cell,vec4f(drift,energy,1.));
}
`

export async function magmaState(device, c) {
  const usage = GPUTextureUsage.TEXTURE_BINDING
  const terrain = device.createTexture({
    label: 'Caldera bed',
    size: [line, line],
    format: 'rg8unorm',
    usage: usage | GPUTextureUsage.COPY_DST,
  })
  const bytes = new Uint8Array(line * line * 2)
  const fields = [0, 1].map((i) =>
    device.createTexture({
      label: 'Melt heat ' + i,
      size: [flowSize, flowSize],
      format: 'rgba16float',
      usage: usage | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    }),
  )
  const module = device.createShaderModule({ label: 'Advect melt between cooled banks', code: transfer })
  const pipeline = await device.createComputePipelineAsync({
    layout: 'auto',
    compute: { module, entryPoint: 'advect' },
  })
  const input = new Float32Array(36)
  const buffer = device.createBuffer({ size: 512, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const sample = device.createSampler({ magFilter: 'linear', minFilter: 'linear' })
  const groups = [0, 1].map((i) =>
    device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { buffer, offset: i * 256, size: input.byteLength },
        terrain.createView(),
        fields[i].createView(),
        sample,
        fields[1 - i].createView(),
      ].map((resource, binding) => ({ binding, resource })),
    }),
  )
  let prev, version, last, seconds
  const local = new Matrix4()
  function update(encoder, t, at, h, frame, surface) {
    const a = volcanicFrame(c, at)
    const base = [(a.x * spacing) % 16384, (a.y * spacing) % 16384]
    frame.set([...a.along, a.east, ...a.across, a.north, 0, ...base, 0], 60)
    const sheet = surface.bed()
    const v = sheet?.geometry.attributes.position?.data
    if (!v || v.count < line * line || a.dist > 18000 || h > 2450) {
      last = null
      return
    }
    const dx = last ? a.x - last.x : 0,
      dy = last ? a.y - last.y : 0
    const elapsed = t - (seconds ?? t)
    const reuse =
      !!last &&
      last.site === a.site &&
      elapsed >= 0 &&
      elapsed < 0.5 &&
      Math.abs(dx) < flowSize &&
      Math.abs(dy) < flowSize
    frame[71] = Math.min(1, (18000 - a.dist) / 1100, (2450 - h) / 470)
    if (reuse && dx === 0 && dy === 0 && elapsed < 1 / 30) return
    if (v !== prev || v.version !== version) {
      packFloor(bytes, v.array)
      device.queue.writeTexture({ texture: terrain }, bytes, { bytesPerRow: line * 2 }, [line, line])
      prev = v
      version = v.version
    }
    local.copy(surface.matrix).invert().toArray(input, 0)
    input.set(frame.subarray(60, 68), 16)
    input.set([sheet.x, sheet.z, h, c.R], 24)
    input.set(
      [
        dx / flowSize,
        dy / flowSize,
        ...base,
        t,
        reuse ? Math.min(0.067, Math.max(0, elapsed)) * 0.5 : 0,
        Number(reuse),
        0,
      ],
      28,
    )
    for (const i of [0, 1]) {
      if (i) {
        input[28] = input[29] = 0
        input[34] = 1
      }
      device.queue.writeBuffer(buffer, 256 * i, input)
      const pass = encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, groups[i])
      pass.dispatchWorkgroups(flowSize / 8, flowSize / 8)
      pass.end()
    }
    last = a
    seconds = t
  }
  return { view: fields[0].createView({ dimension: '2d-array' }), update, texture: fields[0] }
}

// Reuse the two hot layers already fetched for the crust. Write full BC3
// blocks even at the smallest mip, where the virtual size is below 4.
export function meltTexture(device, levels) {
  const bc = levels?.length === 11 && device.features.has('texture-compression-bc')
  const size = bc ? 1024 : 1
  const texture = device.createTexture({
    label: 'Hot folds of the caldera',
    size: [size, size, 2],
    mipLevelCount: bc ? 11 : 1,
    format: bc ? 'bc3-rgba-unorm' : 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  })
  if (bc)
    for (const [mipLevel, { width, data }] of levels.entries()) {
      const blocks = Math.ceil(width / 4)
      const offset = blocks * blocks * 16 * 2
      device.queue.writeTexture(
        { texture, mipLevel },
        data.subarray(offset),
        { bytesPerRow: 16 * blocks, rowsPerImage: blocks },
        [blocks * 4, blocks * 4, 2],
      )
    }
  return texture.createView({ dimension: '2d-array' })
}
