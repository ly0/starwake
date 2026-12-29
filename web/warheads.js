// A confirmed impact has two distinct components. A pressure jet
// travels along the contact normal, while ionised tracks branch in the
// tangent plane. Both have world depth, including in the impact camera.
import * as T from 'three'
import { gasField } from './astralfog.js'

const pressureVertex = `
  varying vec3 eye,volume,axis;
  varying vec4 heat,age;
  void main(){
    float radius=origin.w;
    axis=tip.xyz;
    vec3 local=(cameraPosition-origin.xyz)/radius;
    eye=local+axis*(dot(local,axis)*(1./curve.y-1.));
    volume=position;
    vec3 shell=position+axis*(dot(position,axis)*(curve.y-1.));
    vec4 v=modelViewMatrix*vec4(origin.xyz+radius*shell,1.);
    age=vec4(tip.w,curve.x,curve.zw);
    heat=flux;
    float span=radius*projectionMatrix[1][1]/max(.01,-v.z);
    heat.a*=smoothstep(.002,.009,span)*(1.-smoothstep(.45,1.7,span));
    gl_Position=projectionMatrix*v;
  }
`
const pressurePixel = `
  uniform highp sampler3D grains;
  varying vec3 eye,volume,axis;
  varying vec4 heat,age;
  float density(vec3 p,vec3 flow){
    float a=texture(grains,p+flow).r-.5;
    float b=texture(grains,p*2.79+a*.029-flow).r-.5;
    float c=texture(grains,p*9.12+b*.05+flow).r-.5;
    return a*.71+b*.43+c*.22;
  }
  void main(){
    if(heat.a<.003)discard;
    vec3 ray=normalize(volume-eye);
    vec3 mid=eye-ray*dot(eye,ray);
    float chord=1.-dot(mid,mid);
    if(chord<=0.) discard;
    float halfPath=sqrt(chord),ds=halfPath*.25;
    float phase=age.x,seed=age.y;
    vec3 flow=-axis*phase*.079;
    float start=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 here=mid+ray*(ds*(start*.81+.083)-halfPath);
    vec4 result=vec4(0.);
    for(int i=0;i<8;i++){
      float dist=sqrt(dot(here,here));
      float f=density(here*(.062+.065*phase)+seed,flow);
      float layer=.593+f*1.25-dist+.13*dot(here,axis);
      float alpha=clamp(layer*ds*13.4,0.,.81)*(1.-result.a);
      float energy=clamp(.465+.75*layer+age.w*.32-1.08*phase,0.,1.);
      vec3 ember=heat.rgb*(1.27*smoothstep(.026,.55,energy)+2.19*energy*energy);
      ember+=vec3(2.3,1.66,.82)*pow(energy,4.7);
      vec3 ash=vec3(.051,.058,.072)*(.55+f);
      result+=vec4(ash+ember,1.)*alpha;
      here+=ray*ds;
    }
    gl_FragColor=result*heat.a*vec4(1.,1.,1.,age.z);
  }
`
const leadersVertex = `
  varying vec2 uvLine;
  varying vec4 charge;
  float hash(float x){return fract(sin(x*37.29)*483.834);}
  vec3 knot(float u){
    float sid=curve.w;
    float k=floor(u*20.+.5);
    vec3 v=mix(origin.xyz,tip.xyz,u);
    vec3 lateral=curve.xyz;
    float cusp=4.*u*(1.-u)*smoothstep(0.,.081,abs(u-.5));
    v+=lateral*(hash(k+sid)-.5)*cusp;
    v+=lateral*sin(u*11.+sid)*(.41*cusp);
    return v;
  }
  void main(){
    float u=position.x*.5+.5;
    vec3 p=(viewMatrix*vec4(knot(u),1.)).xyz;
    vec3 direct=mat3(viewMatrix)*(tip.xyz-origin.xyz);
    vec3 crossLine=cross(direct,-p);
    crossLine*=inversesqrt(max(1.e-12,dot(crossLine,crossLine)));
    float w=clamp(-p.z*.005/projectionMatrix[1][1],.00004,origin.w);
    p+=crossLine*position.y*w*(1.-.6*u);
    charge=flux;
    charge.a*=smoothstep(.011,.32,-p.z);
    uvLine=vec2(u,position.y);
    gl_Position=projectionMatrix*vec4(p,1.);
  }
`
const leadersPixel = `
  varying vec2 uvLine;
  varying vec4 charge;
  void main(){
    float u=uvLine.x,r=abs(uvLine.y);
    float a=max(.022,.35*fwidth(uvLine.y));
    float edge=1.-smoothstep(.16,1.,u);
    float core=exp2(-r/(.066+a))*min(1.,.18/a);
    gl_FragColor=vec4(charge.rgb*(exp2(-r*r*6.)+core*1.21)+vec3(1.43,1.66,2.1)*core,edge*charge.a);
  }
`

// Use the same bounded draw allocator as the weapon batteries. The
// contact remains on the original surface even on mixed damage.
export function warheads(allocate, sample) {
  const cloud = allocate(
    'Impact jets',
    168,
    pressureVertex,
    pressurePixel,
    new T.IcosahedronGeometry(1.069, 1),
    {
      uniforms: { grains: { value: gasField() } },
      side: T.FrontSide,
      premultipliedAlpha: true,
      blending: T.NormalBlending,
    },
  )
  const tracks = allocate('Flashover', 512, leadersVertex, leadersPixel, new T.PlaneGeometry(2, 2, 20, 1))
  const shape = new T.Vector4()
  const normal = new T.Vector3(),
    offset = new T.Vector3(),
    ray = new T.Vector3()
  const base = new T.Vector3(),
    tip = new T.Vector3(),
    fork = new T.Vector3()
  const hot = new T.Color(),
    ion = new T.Color(0x52caff)
  function arc(p, n, x, y, s, t, seed) {
    const power = 1 - T.MathUtils.smoothstep(t, 0.059, 0.417)
    if (power < 0.01) return
    for (let i = 0; i < 7; i++) {
      const k = seed + 33 * i
      const d = t - 0.068 * sample(k + 1)
      if (d < 0) continue
      const phi = sample(seed) * 6.28 + i * 0.896 + sample(k + 4) * 0.45
      const reach = s * (1 - Math.exp(-26 * d)) * (0.68 + sample(k + 3) * 1.21)
      ray.copy(x).multiplyScalar(Math.cos(phi)).addScaledVector(y, Math.sin(phi))
      offset
        .crossVectors(n, ray)
        .multiplyScalar(reach * 0.337)
        .addScaledVector(n, reach * 0.079)
      tip
        .copy(p)
        .addScaledVector(ray, reach)
        .addScaledVector(n, reach * 0.079)
      shape.set(offset.x, offset.y, offset.z, sample(k) * 47)
      const energy = power * (1 + Math.cos(t * 57 + k) * 0.41)
      tracks.add(p, 0.016 * s, tip, 0, ion, energy * 1.89, shape)
      base.lerpVectors(p, tip, 0.5)
      fork
        .copy(base)
        .addScaledVector(ray, 0.29 * reach)
        .addScaledVector(offset, -1.1)
      shape.multiplyScalar(0.472)
      tracks.add(base, 0.011 * s, fork, 0, ion, energy, shape)
    }
  }
  function strike(fx, p, n, x, y, extent, t, skin, force) {
    const seed = (fx.seq % 65521) * 237
    const explosive = fx.effect === 'tide'
    const thermal = fx.effect === 'prism'
    const slug = fx.effect === 'shard'
    if (skin) {
      if (explosive) arc(p, n, x, y, extent * 1.19, t, seed)
      else if (fx.effect === 'pulse') arc(p, n, x, y, extent * 0.433, t * 2.33, seed)
      if (!explosive) return
    }
    const life = explosive ? 0.655 : thermal ? 0.421 : slug ? 0.397 : 0.272
    if (t > life) return
    const amount = explosive ? 9 : slug ? 3 : 1
    const s = extent * (explosive ? (skin ? 0.94 : 1.16) : slug ? 0.61 : 0.46)
    const launch = 1 - Math.exp(-13 * t)
    const age = t / life
    const gain = (1 - T.MathUtils.smoothstep(age, 0.565, 1)) * Math.min(force * 0.7, skin ? 0.61 : 0.93)
    hot.setHex(explosive ? 0xff6019 : thermal ? 0xffb73b : slug ? 0xff8733 : 0x559dff)
    for (let i = 0; i < amount; i++) {
      const k = seed + i * 13
      const phi = sample(seed) * 6.28 + sample(k) * 0.842 + Math.floor(i / 3) * 2.271 + age * 0.163
      normal.copy(n).multiplyScalar(0.34 + sample(k + 4) * 0.79)
      if (i) normal.addScaledVector(x, Math.cos(phi)).addScaledVector(y, Math.sin(phi))
      normal.normalize()
      const dist = i ? 0.27 + 0.56 * sample(k + 1) + 0.32 * age : 0.124
      const radius = (i ? 0.051 + 0.137 * sample(k + 2) : 0.68) * (0.237 + 0.68 * launch + 0.52 * age) * s
      base.copy(p).addScaledVector(normal, dist * launch * s)
      shape.set(
        sample(k + 7),
        i ? 1.48 + 2.52 * sample(k + 3) : 1.06,
        skin ? 0.72 : 0.97,
        i ? sample(k + 8) : 1,
      )
      cloud.add(base, radius, normal, age, hot, gain * (i ? 0.93 : 0.67), shape)
    }
  }
  function finish() {
    tracks.flush()
    cloud.flush()
  }
  return { strike, finish }
}
