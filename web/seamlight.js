// One strip of indices, instanced once per live aperture. Plasma, loose
// incandescent fragments and the cool return stream share the same two
// endpoints. Distances are in km. Depth testing keeps the far side dark.
import * as T from 'three'

const frame = `
  attribute vec4 nozzle, pool, plane, spectrum;
  attribute vec4 grain;
  uniform float clock;
  uniform float calm;
  varying vec3 tint;
  varying float opacity;
  const float tau=6.28318531;
  vec3 tangent(vec3 n) {
    vec3 a = abs(n.y)<.8?vec3(0.,1.,0.):vec3(1.,0.,0.);
    return normalize(cross(a,n));
  }
  // Broken ore first clears the wall, then accelerates into the
  // collector. Its spiral narrows toward the induction collar.
  vec3 pickup(float k,float spin,float R,vec3 along) {
    float a=spin+6.63*k;
    vec3 x=tangent(along);
    vec3 y=cross(along,x);
    float width=R*sin(3.14159265*pow(k,.72))*(1.02-.74*k);
    return mix(pool.xyz,nozzle.xyz,k*(.58+.42*k)) +
           (x*cos(a)+y*sin(a))*width + plane.xyz*(.046*sin(k*3.14159265)*(1.-k));
  }
`

const lightVertex =
  frame +
  `
  varying vec2 v;
  varying float role;
  void main(){
    v=position.xy;
    role=grain.w;
    vec3 direction=nozzle.xyz-pool.xyz;
    float span=max(length(direction),.000001);
    vec3 along=direction/span;
    float time = clock*(1.-calm);
    float phase=time*6.28318+pool.w;
    float flicker=1.+(1.-calm)*(.085*sin(phase*2.)+.04*cos(phase*5.));
    float high=step(2.,spectrum.w);
    float age=spectrum.w-2.*high;
    vec3 core=mix(vec3(.25,.78,1.),vec3(.34,.56,1.),high);
    vec3 warm=spectrum.rgb;
    vec3 aim=pool.xyz+along*.003;
    vec3 center=aim;
    vec3 tip=aim;
    vec2 size=vec2(.112,.112);
    tint=core;
    opacity=plane.w;
    bool streak=false;
    if (role<.5) {
      // A tapered, depth-correct beam. The projected width settles at
      // distance but never expands to a sheet across the field of view.
      center=mix(nozzle.xyz,aim,v.x*.5+.5);
      tip=nozzle.xyz+along;
      float front=.5-.5*v.x-age*1.43;
      float wave=exp(-172.*front*front)*(1.-calm);
      tint+=mix(vec3(.32,.5,.46),warm*.91,high)*wave;
      opacity*=flicker+.45*wave;
      streak=true;
    } else if (role<1.5) {
      // Hot spot and diffraction at the surface.
      size*=.98+.02*flicker;
      opacity*=flicker;
      tint=mix(warm,core,.46);
    } else if (role<2.5) {
      center=nozzle.xyz;
      size=vec2(nozzle.w*.18);
      opacity*=.83*flicker;
    } else if (role<3.5) {
      // Casting fragments leave the actual triangle in a wide cone.
      float k=fract(time*(.7+grain.x*1.67)+grain.y);
      float a=grain.z*tau;
      vec3 x=tangent(plane.xyz);
      vec3 y=cross(plane.xyz,x);
      vec3 d=normalize(plane.xyz*(.55+.79*grain.x) + along*.51+x*cos(a)+y*sin(a));
      float speed=.036+.153*grain.y*grain.y;
      center+=d*speed*k;
      tip=center+d;
      streak=true;
      size=vec2((.0014+grain.x*.006)*(1.-k*.47),.00071+.00071*grain.z);
      tint=mix(vec3(1.,.97,.87),warm,k*.9);
      opacity*=(.38+.61*grain.z)*(1.-k*k);
    } else if (role<4.5) {
      // Backlit spray along the surface normal, outside the dense pool.
      float k=fract(time*(.32+.42*grain.z)+grain.y);
      float a=grain.x*tau;
      vec3 x=tangent(plane.xyz);
      vec3 y=cross(plane.xyz,x);
      center+=(plane.xyz*.10+along*.04+(x*cos(a)+y*sin(a))*.084)*k;
      size=vec2(.014+.071*k);
      tint=mix(warm,vec3(.48,.69,.91),.47+.39*k);
      opacity*=.048*(1.-k)*smoothstep(0.,.24,k);
    } else {
      float k=fract(time*(.44+.84*grain.x)+grain.y);
      float angle=grain.z*tau;
      float r=.012+.063*grain.y;
      center=pickup(k,angle,r,along);
      tip=pickup(k+.005,angle,r,along);
      streak=true;
      size=vec2(.0015+.0031*k,.00082+.00086*grain.z);
      tint=mix(warm,core,.26+.60*k);
      opacity*=.63*smoothstep(0.,.12,k)*(1.-smoothstep(.90,1.,k));
    }
    vec3 p=(viewMatrix*vec4(center,1.)).xyz;
    if (streak) {
      vec3 d=(viewMatrix*vec4(tip,1.)).xyz;
      vec2 axis=d.xy*(-p.z)-p.xy*(-d.z);
      axis/=max(.0000001,length(axis));
      vec2 side=vec2(-axis.y,axis.x);
      if(role<.5) {
        p.xy+=v.y*side*clamp(-p.z*.008,.0038,.041)*(1.+high*.22);
      } else {
        size.y=max(size.y,min(.002,-p.z*.00085));
        p.xy+=v.x*axis*size.x+v.y*side*size.y;
      }
    } else {
      if (role>1.5 && role<2.5) size=max(size,vec2(min(.028,-p.z*.0095)));
      p.xy+=v*size;
    }
    gl_Position=projectionMatrix*vec4(p,1.);
  }
`
const lightFragment = `
  uniform float clock,calm;
  varying vec2 v;
  varying float role, opacity;
  varying vec3 tint;
  void main() {
    float q=dot(v,v);
    float x=abs(v.x),y=abs(v.y);
    vec3 c;
    if (role<.5) {
      float beat=.92+.08*(1.-calm)*cos(v.x*32.-clock*33.);
      float filament=exp(-y*y*192.);
      float sheath=.34*exp(-y*y*5.)+.54*exp(-y*4.);
      c=(tint*sheath+vec3(.86,.97,1.)*filament)*beat*(1.-smoothstep(.67,1.,y));
    } else if (role<2.5) {
      float r=sqrt(q);
      float corona=.34*exp(-8.4*r)+.078*exp(-5.*q);
      float disc=exp(-q*(role<1.5?449.:220.));
      float line=exp(-y*68.-x*4.);
      c=(tint*(corona+line*.41+disc)+vec3(.97,.98,1.)*disc)*(1.-smoothstep(.69,1.,r));
    } else {
      c=tint*exp(-q*3.6)*(1.-smoothstep(.61,1.,q));
    }
    gl_FragColor=vec4(c,opacity);
  }
`

// The larger unmelted pieces have faceted silhouettes, independent spin
// and depth writes. They cool and shrink just before entering the lens.
const rockVertex =
  frame +
  `
  void main() {
    float k=fract(clock*(.49+.69*grain.x)+grain.y);
    float spin=grain.z*tau;
    vec3 axis=normalize(grain.xyz-.5);
    float a=k*(4.+12.*grain.x)+spin, c=cos(a), s=sin(a);
    vec3 v=position*c+cross(axis,position)*s+axis*dot(axis,position)*(1.-c);
    vec3 n=normal*c+cross(axis,normal)*s+axis*dot(axis,normal)*(1.-c);
    float radius=(.00087+.00195*grain.x*grain.x)*smoothstep(.0,.05,k)*(1.-smoothstep(.83,1.,k));
    vec3 along=normalize(nozzle.xyz-pool.xyz);
    vec3 p=pickup(k,spin,.026+.041*grain.y,along);
    float light=.45+.36*dot(n,normalize(vec3(.43,.62,.73)));
    float hot=max(0.,1.-k*2.);
    tint=mix(vec3(.39,.41,.47),spectrum.rgb,.57)*light+hot*hot*spectrum.rgb;
    opacity=1.;
    gl_Position=projectionMatrix*viewMatrix*vec4(p+v*radius,1.);
  }
`
const rockFragment = `
  varying vec3 tint;
  void main() { gl_FragColor=vec4(tint,1.); }
`

function particles(light, uniforms, channels) {
  const g = new T.InstancedBufferGeometry()
  const vertex = [],
    normal = [],
    grain = [],
    index = []
  const chip = light ? null : new T.IcosahedronGeometry(1, 0)
  const random = (i) => ((Math.imul(2246822519, i ^ 1734762303) >>> 0) + 0.5) / 4294967296
  const span = light ? [1, 1, 1, 41, 13, 75] : [39]
  for (let role = 0; role < span.length; role++)
    for (let j = 0; j < span[role]; j++) {
      const k = vertex.length / 3
      const a = random(k * 1237 + 37),
        b = random(k * 367 + 5),
        c = random(k * 75 + 13)
      if (light) {
        vertex.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0)
        for (let v = 0; v < 4; v++) grain.push(a, b, c, role)
        index.push(k, k + 1, k + 2, k, k + 2, k + 3)
      } else {
        const p = chip.attributes.position,
          n = chip.attributes.normal
        for (let v = 0; v < p.count; v++) {
          vertex.push(p.getX(v), p.getY(v) * (0.49 + b * 0.5), p.getZ(v) * 0.67)
          normal.push(n.getX(v), n.getY(v), n.getZ(v))
          grain.push(a, b, c, 0)
        }
      }
    }
  chip?.dispose()
  if (light) g.setIndex(index)
  else g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('position', new T.Float32BufferAttribute(vertex, 3))
  g.setAttribute('grain', new T.Float32BufferAttribute(grain, 4))
  for (const [k, v] of Object.entries(channels)) g.setAttribute(k, v)
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: light ? lightVertex : rockVertex,
      fragmentShader: light ? lightFragment : rockFragment,
      ...(light
        ? {
            transparent: true,
            blending: T.AdditiveBlending,
            side: T.DoubleSide,
            depthWrite: false,
            forceSinglePass: true,
          }
        : {}),
    }),
  )
  m.frustumCulled = false
  m.visible = false
  if (light) m.renderOrder = 8
  return m
}

const stream = [
  [1, 0.51, 0.18],
  [0.77, 0.86, 1],
  [0.31, 0.95, 1],
  [0.86, 0.52, 1],
]
export function seamLight(scene, limit) {
  const channels = {}
  for (const k of ['nozzle', 'pool', 'plane', 'spectrum'])
    channels[k] = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4).setUsage(T.DynamicDrawUsage)
  const uniforms = { clock: { value: 0 }, calm: { value: 0 } }
  const glow = particles(true, uniforms, channels),
    stone = particles(false, uniforms, channels)
  scene.add(glow, stone)
  let count = 0,
    near = 0
  return {
    begin(t, calm) {
      count = near = 0
      uniforms.clock.value = t
      uniforms.calm.value = calm ? 1 : 0
      // The first three quads are the two apertures and the actual beam.
      glow.geometry.setDrawRange(0, calm ? 18 : Infinity)
    },
    light(source, hit, length, ore, phase, detail, age, high, gain) {
      const { point, normal } = hit
      const color = stream[ore] || stream[0]
      channels.nozzle.setXYZW(count, source.x, source.y, source.z, length)
      channels.pool.setXYZW(count, point.x, point.y, point.z, phase)
      channels.plane.setXYZW(count, normal.x, normal.y, normal.z, gain * (detail ? 1 : 0.72))
      channels.spectrum.setXYZW(count, color[0], color[1], color[2], age + (high ? 2 : 0))
      if (detail) near++
      count++
    },
    end() {
      glow.visible = count > 0
      glow.geometry.instanceCount = count
      stone.visible = near > 0 && !uniforms.calm.value
      stone.geometry.instanceCount = near
      if (count) for (const a of Object.values(channels)) a.needsUpdate = true
      return count
    },
  }
}
