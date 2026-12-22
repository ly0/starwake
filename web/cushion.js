// Lift-fan footprints travel over a fixed patch of water. Two substeps
// per tick let the presentation shader keep one bind group as we scroll.
// Channels hold displacement, vertical velocity, foam and turbulence.
import { basis, dot3, unitPoint } from './geodesy.js'

export const pitch = 0.375,
  side = 256
const rate = 48,
  limit = 5
const compute = `
struct Pressure {
  scroll:vec4f,
  time:vec4f,
  fan:array<vec4f,30>,
}
@group(0) @binding(0) var<uniform> drive:Pressure;
@group(0) @binding(1) var old:texture_2d<f32>;
@group(0) @binding(2) var field:texture_storage_2d<rgba16float,write>;

fn sampleAt(p:vec2i)->vec4f{
  if(drive.scroll.z!=0. || any(p<vec2i(0)) || any(p>=vec2i(textureDimensions(old)))){return vec4f(0.);}
  return textureLoad(old,p,0);
}

@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) i:vec3u) {
  let width=f32(textureDimensions(old).x);
  let dt=drive.time.x;
  let cell=drive.time.y;
  let xy=vec2i(i.xy)+vec2i(drive.scroll.xy);
  let p=(vec2f(i.xy)+.5-width*.5)*cell;
  let oldValue=sampleAt(xy);
  let x=sampleAt(xy+vec2i(1,0)).x+sampleAt(xy-vec2i(1,0)).x;
  let y=sampleAt(xy+vec2i(0,1)).x+sampleAt(xy-vec2i(0,1)).x;
  let laplace=(x+y-4.*oldValue.x)/(cell*cell);
  var impulse=0.;
  var aeration=0.;
  for(var j=0;j<i32(drive.scroll.w);j++){
    let s=drive.fan[j];
    if(s.w<.001){continue;}
    let rel=(p-s.xy)/s.z;
    let q=dot(rel,rel);
    if(q>=9.){continue;}
    let r=sqrt(q);
    if(j>=12){
      // Travel of a submerged body lifts a shallow bow wave. The
      // alternating thrust of the tail sheds a narrower band of foam.
      let tail=(j&1)!=0;
      let pulse=exp(-1.51*q)*(1.-1.51*q);
      let scatter=cos(6.18*rel.x+3.07*rel.y+13.3*drive.time.z);
      let air=select(.32,.97,tail);
      impulse+=s.w*(select(.93,-.86,tail)+scatter*.19)*pulse/(s.z*s.z);
      aeration+=s.w*air*(1.+.26*scatter)*exp(-.89*q);
      continue;
    }
    // A pressure sink and a compensating ring displace water outwards.
    // Modulated by blade passage and turbulence, never by display fps.
    let phase=drive.time.z+f32(j)*7.17;
    let ripple=sin(phase*11.-r*12.+.73*sin(rel.x*4.+phase*2.));
    let cross=cos(phase*6.+rel.y*8.4-rel.x*3.);
    let force=exp(-1.82*q)*(1.82*q-1.);
    let edge=exp2(-4.63*(r-1.01)*(r-1.01));
    impulse+=s.w*((1.34+.218*cross)*force/(s.z*s.z)+edge*(.099*ripple+.044*cross));
    aeration+=s.w*edge*(.84+.127*cross+.219*ripple);
  }
  // The Courant number stays below 0.29 at the strongest gravity.
  let accel=drive.time.w*(laplace+impulse)-.81*oldValue.x;
  let clip=smoothstep(.72,1.,2.*max(abs(p.x),abs(p.y))/(width*cell));
  let damp=exp(-dt*(1.39+12.*clip));
  let velocity=clamp((oldValue.y+dt*accel)*damp,-4.,4.);
  let h=(oldValue.x+velocity*dt)*exp(-clip*dt*2.5);
  let aerated=clamp(aeration*.84+.34*smoothstep(.16,.82,abs(velocity)),0.,1.);
  let froth=mix(oldValue.z,aerated,1.-exp(-dt*select(.87,4.86,aerated>oldValue.z)));
  let spread=mix(oldValue.w,aeration,1.-exp(-dt*5.8));
  textureStore(field,vec2i(i.xy),vec4f(clamp(h,-.78,.78),velocity,froth,spread));
}
`

function anchor(at, radius) {
  const b = basis(at)
  return { e: b.e, south: b.n.map((v) => -v), start: unitPoint(at, radius) }
}

// Use an Earth-fixed tangent, including on longitude wrap and a pole.
// Only the integral pixel delta moves the field. Subpixel travel and
// change of bearing are handled when mapping the surface to this grid.
export function wakeGrid(radius, options = {}) {
  // The same world-locked transport also carries suspended dust.
  // Each field supplies its own clock, resolution and exposure mask.
  const {
    pitch: cell = pitch,
    side: size = side,
    rate: hz = rate,
    limit: cap = limit,
    duration = 5.25,
    mask = 'jetWater',
    swimmers = false,
  } = options
  let place,
    col,
    row,
    prior = -Infinity,
    keep = -Infinity,
    time
  const capacity = swimmers ? 30 : 12
  const previousId = new Int32Array(capacity)
  const last = new Float64Array(capacity * 4),
    now = new Float64Array(capacity * 4)
  const { min, max, abs, round, floor } = Math
  return (at, t, out, write, commit) => {
    write[0] = 1e6
    if (!Number.isFinite(t)) return
    const fans = out?.jets?.value,
      exposure = out?.[mask]?.value,
      count = out?.jetCount?.value || 0
    const marine = swimmers && out?.surfaceContacts?.value
    const scope = marine ? 2 * (out?.schoolCount?.value || 0) : 0
    const active =
      scope > 0 &&
      marine.points.some(
        (v, i) =>
          i < scope && v.w > 0.001 && Math.max(Math.abs(v.x), Math.abs(v.y)) < size * cell * 0.5 + v.z * 3,
      )
    const live =
      active ||
      (count > 0 && fans.some((f, i) => i < count && f.w * exposure[i >> 2].getComponent(i & 3) > 0.001))
    if (!live && (t >= keep || t < prior || t - prior > 0.25)) {
      place = null
      return
    }
    const snap = !place || t < prior || t - prior > 0.25
    if (snap) place = anchor(at, radius)
    const delta = unitPoint(at, radius).map((v, i) => v - place.start[i])
    const b = basis(at)
    let x = dot3(delta, place.e),
      z = dot3(delta, place.south)
    let cx = round(x / cell),
      cz = round(z / cell)
    let reset =
      snap ||
      Math.abs(cx - col) >= size / 2 ||
      Math.abs(cz - row) >= size / 2 ||
      abs(x) > 2048 ||
      abs(z) > 2048 ||
      dot3(b.u, place.start) < radius * 0.99
    if (reset && !live) {
      place = null
      return
    }
    if (reset && !snap) {
      place = anchor(at, radius)
      cx = cz = x = z = 0
    }
    prior = t
    if (live) keep = t + duration
    const cos = dot3(b.e, place.e),
      sin = dot3(b.e, place.south)
    if (reset) {
      col = row = 0
      time = t - 1 / hz
    }
    const ticks = floor((t - time) * hz + 1e-6)
    if (ticks > 0) {
      const steps = min(cap, ticks) * 2
      const dx = cx - col,
        dz = cz - row
      x -= cx * cell
      z -= cz * cell
      for (let i = 0; i < capacity; i++) {
        const id = i >= 12 && i < 12 + scope ? marine.ids[(i - 12) >> 1] : 0
        const changed = previousId[i] !== id
        previousId[i] = id
        const f = i < 12 ? (i < count ? fans[i] : null) : id && active ? marine.points[i - 12] : null
        const k = i * 4
        const power = f ? f.w * (id ? 1 : exposure[i >> 2].getComponent(i & 3)) : 0
        if (!live || power < 0.001) {
          now[k] = last[k] - dx * cell
          now[k + 1] = last[k + 1] - dz * cell
          now[k + 2] = max(1, last[k + 2])
          now[k + 3] = 0
        } else {
          now[k] = x + cos * f.x - sin * f.y
          now[k + 1] = z + sin * f.x + cos * f.y
          now[k + 2] = max(f.z, 0.6)
          now[k + 3] = power
        }
        if (
          reset ||
          (changed && id !== 0) ||
          last[k + 3] < 0.001 ||
          ticks > cap ||
          (i >= 4 && Math.hypot(last[k] - dx * cell - now[k], last[k + 1] - dz * cell - now[k + 1]) > 4)
        ) {
          last.set(now.subarray(k, k + 4), k)
        } else {
          last[k] -= dx * cell
          last[k + 1] -= dz * cell
        }
      }
      col = cx
      row = cz
      time += ticks / hz
      for (let i = 0; i < steps; i++) {
        const u = (i + 1) / steps
        commit(
          i,
          i === 0 ? dx : 0,
          i === 0 ? dz : 0,
          i === 0 && reset,
          time - (steps - i - 1) / (2 * hz),
          last,
          now,
          u,
        )
      }
      last.set(now)
    } else {
      x -= col * cell
      z -= row * cell
    }
    write[0] = x
    write[1] = z
    write[2] = cos
    write[3] = sin
  }
}

export async function wakeWaves(device, c) {
  const U = GPUTextureUsage,
    usage = U.TEXTURE_BINDING | U.STORAGE_BINDING | U.COPY_SRC
  const n = c.liquid && c.terrain !== 2 ? side : 1
  const texture = () =>
    device.createTexture({ label: 'Landing waves', size: [n, n], format: 'rgba16float', usage })
  const first = texture(),
    view = first.createView()
  if (n === 1)
    return {
      view,
      update(encoder, at, t, U, m) {
        m[0] = 1e6
      },
    }
  const next = texture().createView()
  const program = device.createShaderModule({ label: 'Jet pressure and gravity waves', code: compute })
  const pipeline = await device.createComputePipelineAsync({
    label: 'Downwash and trailing wakes',
    layout: 'auto',
    compute: { module: program, entryPoint: 'main' },
  })
  const stride = maxStride(device.limits.minUniformBufferOffsetAlignment)
  const data = new Float32Array((limit * 2 * stride) / 4)
  const drive = device.createBuffer({
    label: 'Jet and swimmer pressure',
    size: data.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  const batches = Array.from({ length: limit * 2 }, (_, i) =>
    device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: drive, size: 512, offset: i * stride } },
        { binding: 1, resource: i % 2 ? next : view },
        { binding: 2, resource: i % 2 ? view : next },
      ],
    }),
  )
  const step = wakeGrid(c.R, { swimmers: true })
  const speedSq = Math.max(4, Math.min(100, c.chart.gravity * 3.41))
  function update(encoder, at, t, U, m) {
    let used = 0
    step(at, t, U, m, (i, dx, dz, reset, time, last, now, u) => {
      const k = (i * stride) / 4
      data.set([dx, dz, +reset, 0, 1 / (rate * 2), pitch, time % 6283.18530718, speedSq], k)
      for (let v = 0; v < 120; v++) {
        const amount = last[v] * (1 - u) + now[v] * u
        data[k + 8 + v] = amount
        if (v % 4 === 3 && amount > 0.001) data[k + 3] = (v + 1) / 4
      }
      used = k + 128
      const pass = encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, batches[i])
      pass.dispatchWorkgroups(side / 8, side / 8)
      pass.end()
    })
    if (used) device.queue.writeBuffer(drive, 0, data, 0, used)
  }
  return { view, texture: first, update }
}
function maxStride(unit) {
  return Math.ceil(512 / unit) * unit
}
