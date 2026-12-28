// A single instanced quad stream per active site. Positions are analytic
// in local metres. Project the preceding point too, so fast fragments turn
// into short streaks in the direction of travel, even in a banked cockpit.
import * as T from 'three'

const motes = `
 #include <common>
 #include <logdepthbuf_pars_vertex>
 attribute vec4 source, flight, sag, lamp;
 uniform float seconds, pixels, sunlight;
 varying vec2 taper;
 varying vec4 tint;
 varying float depthAt;
 void main(){
  float seed=source.w, kind=lamp.a;
  float phase=fract(seconds*flight.w+seed);
  float dt=phase-.030*flight.w;
  vec3 delta=flight.xyz+phase*sag.xyz;
  vec3 p=source.xyz+phase*delta;
  vec3 earlier=source.xyz+dt*(flight.xyz+dt*sag.xyz);
  float life=smoothstep(.0,.063,phase)*(1.-smoothstep(.63,1.,phase));
  float gain=.75+.25*sin(seed*512.+seconds*1.7);
  if(kind<.5){
    float window=seconds*.343+seed*.063;
    float flash=smoothstep(.28,.35,fract(window))*(1.-smoothstep(.49,.78,fract(window)));
    gain*=flash*(.61+.39*sin(seconds*43.+seed*13.));
  }
  if(kind>2.5){
    float swing=seed*31.41+seconds*1.29;
    float drift=sin(phase*3.14159)*min(16.,abs(flight.y)*.133);
    vec3 wind=vec3(sin(swing),.12*cos(swing),.59*cos(swing*1.46))*drift;
    p+=wind;
    earlier+=wind;
    gain*=.14+.95*sunlight;
  }
  vec4 at=modelViewMatrix*vec4(p,1.);
  vec3 end=(modelViewMatrix*vec4(earlier,1.)).xyz;
  float depth=max(.8,-at.z);
  float footprint=depth/(pixels*projectionMatrix[1][1]);
  vec2 speed=at.xy-end.xy*depth/max(.8,-end.z);
  vec2 right=normalize(speed+vec2(.00013,.0001));
  float size=sag.w*mix(1.,.39,phase);
  float radius=max(footprint*1.21,min(footprint*6.3,size));
  float width=radius+.61*min(12.,length(speed));
  at.xy+=right*position.x*width+vec2(-right.y,right.x)*position.y*radius;
  taper=position.xy;
  float fade=(1.-smoothstep(2450.,6600.,depth))*smoothstep(3.,33.,depth);
  float coverage=min(1.,1.7*size/radius);
  float hot=1.-step(2.5,kind);
  vec3 colour=lamp.rgb*(.74+hot*1.42);
  if(kind<2.5)colour=mix(colour,vec3(1.,.12,.01),phase*phase*.89);
  tint=vec4(colour,fade*life*coverage*gain);
  depthAt=depth;
  gl_Position=projectionMatrix*at;
  #include <logdepthbuf_vertex>
 }
`

const glow = `
 #include <common>
 #include <logdepthbuf_pars_fragment>
 varying vec2 taper;
 varying vec4 tint;
 varying float depthAt;
 uniform sampler2D limitMap;
 uniform float masked,scaleLog;
 void main(){
  #include <logdepthbuf_fragment>
  float r=dot(taper,taper);
  float alpha=tint.a*(.26*exp(-r*3.7)+.86*exp(-r*8.7));
  if(masked>.5){
   float z=texelFetch(limitMap,ivec2(gl_FragCoord.xy),0).r;
   alpha*=smoothstep(0.,2.,exp2(z*scaleLog)-1.-depthAt);
  }
  if(alpha<.009)discard;
  gl_FragColor=vec4(tint.rgb,alpha);
  #include <colorspace_fragment>
 }
`

// Types 0–2 are hot. Speeds and flight times are chosen from drop height
// and the planet's own gravity. Cold mist, grit and pollen drift in air.
const rates = {
  weld: [0, 180, 1.8],
  embers: [1, 155, 1.9],
  fountain: [2, 130, 2.3],
  foam: [3, 188, 2.4],
  snow: [4, 211, 2.1],
  pollen: [5, 192, 1.7],
  sand: [6, 192, 2.5],
  drip: [7, 74, 1.4],
  curtain: [7, 152, 1.8],
  ore: [8, 213, 4.1],
}
export function sprayField(rows, gravity, seed) {
  const source = [],
    flight = [],
    sag = [],
    lamp = []
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const jitter = () => random() - 0.5
  const spin = new T.Vector3(),
    tone = new T.Color()
  for (const { kind, pos, w, h, d, rot, col } of rows) {
    const profile = rates[kind]
    if (!profile) continue
    const [id, count, radius] = profile
    for (let i = 0; i < count; i++) {
      const a = random() * Math.PI * 2
      let t,
        dx,
        dy,
        dz,
        x = 0,
        y = 0,
        z = 0,
        fall = 0
      if (id === 0 || id === 2 || id === 3) {
        const rise = id === 3 ? 24 + random() * 62 : h * (id === 0 ? 0.23 : 0.72)
        t = Math.sqrt((8 * rise) / gravity) * (0.48 + 0.52 * random())
        dy = 0.5 * gravity * t * t
        fall = -dy - (id === 0 ? h * 0.89 : 0)
        dx = w * 0.58 * Math.cos(a)
        dz = d * 0.58 * Math.sin(a)
        if (id !== 0) {
          x = jitter() * w * 0.41
          z = jitter() * d * 0.35
        } else {
          y = h * 0.12 * jitter()
          z = d * 0.19
        }
      } else if (id === 1 || id === 7 || id === 8) {
        t = Math.sqrt((2 * h) / gravity) * (0.44 + 0.49 * random())
        x = jitter() * w * 0.91
        z = jitter() * d * 0.49
        dx = jitter() * w * 0.68
        dz = jitter() * d * 0.34
        fall = -0.5 * gravity * t * t
        dy = -h - fall
      } else {
        t = 13 + 22 * random()
        x = jitter() * w
        z = jitter() * d
        y = height(id, h)
        dx = (0.63 + random() * 0.5) * w
        dz = jitter() * d
        dy = id === 5 ? h * jitter() * 0.7 : -h * (0.49 + 0.5 * random())
        if (id === 6) dx = -w
      }
      spin.set(x, y, z).applyQuaternion(rot).add(pos)
      source.push(spin.x, spin.y, spin.z, random())
      spin.set(dx, dy, dz).applyQuaternion(rot)
      flight.push(spin.x, spin.y, spin.z, 1 / t)
      spin.set(0, fall, 0).applyQuaternion(rot)
      sag.push(spin.x, spin.y, spin.z, radius * (0.36 + 0.76 * random()))
      tone.set(col).multiplyScalar(0.61 + 0.62 * random())
      if (id === 0) tone.setRGB(1.54, 0.81 + 0.68 * random(), 0.38)
      lamp.push(tone.r, tone.g, tone.b, id)
    }
  }
  function height(id, h) {
    return id === 5 ? jitter() * h : h * 0.4 * random()
  }
  if (!source.length) return
  const geo = new T.InstancedBufferGeometry()
  geo.setIndex([0, 1, 2, 2, 3, 0])
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  for (const [key, values] of Object.entries({ source, flight, sag, lamp }))
    geo.setAttribute(key, new T.InstancedBufferAttribute(new Float32Array(values), 4))
  geo.instanceCount = source.length / 4
  const u = {
    seconds: { value: 0 },
    pixels: { value: 540 },
    sunlight: { value: 1 },
    limitMap: { value: null },
    masked: { value: 0 },
    scaleLog: { value: 0 },
  }
  const mat = new T.ShaderMaterial({
    vertexShader: motes,
    fragmentShader: glow,
    uniforms: u,
    depthWrite: false,
    blending: T.AdditiveBlending,
    transparent: true,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  mesh.name = 'Works / falling particles'
  return {
    mesh,
    draw(t, sun, depth, log, height) {
      u.seconds.value = t
      u.pixels.value = height * 0.5
      u.sunlight.value = sun
      u.limitMap.value = depth || null
      u.masked.value = +!!depth
      u.scaleLog.value = log
      mat.depthTest = !depth
    },
    dispose() {
      geo.dispose()
      mat.dispose()
    },
  }
}
