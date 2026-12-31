import * as T from 'three'
import { revealAt } from '../portflash.js'
import { V, smooth, towerBreak, altar, coreFlight } from './course.js'
import { siege, optics, classLength } from './ships.js'

const forward = altar.clone().sub(siege).normalize()
export const aperture = siege.clone().addScaledVector(forward, classLength.get(213) * optics.end.x)

export function singularity() {
  const corePosition = { value: new T.Vector4() },
    coreTime = { value: 0 }
  const discFrame = { value: new T.Matrix3() }
  const centre = V(),
    right = V(),
    up = V(),
    ahead = V(),
    view = V()
  function update(camera, t) {
    const elapsed = t - towerBreak
    const birth = smooth(t, 105.74, 109.98)
    const travel = T.MathUtils.clamp(1 + elapsed / coreFlight, 0, 1)
    const rupture = 1 - smooth(elapsed, 0.085, revealAt)
    const r = birth * (0.824 + 5.86 * travel + 4.7 * smooth(elapsed, -0.11, 0.54)) * rupture
    corePosition.value.w = r
    centre
      .copy(aperture)
      .addScaledVector(forward, birth * 2.24)
      .lerp(altar, travel)
    if (r < 0.006) return
    view.copy(centre).applyMatrix4(camera.matrixWorldInverse)
    corePosition.value.set(view.x, view.y, view.z, r)
    coreTime.value = t
    up.set(0.148 + 0.044 * Math.sin(t * 1.18), 1, 0.151 + 0.082 * Math.cos(t * 0.61)).normalize()
    right.set(0, 0, 1).cross(up).normalize()
    ahead.crossVectors(right, up)
    for (const v of [right, up, ahead]) v.transformDirection(camera.matrixWorldInverse)
    discFrame.value.set(right.x, right.y, right.z, up.x, up.y, up.z, ahead.x, ahead.y, ahead.z)
  }
  return {
    centre,
    update,
    uniforms: { corePosition, coreTime, discFrame },
    fragment,
    active: () => corePosition.value.w > 0.005,
  }
}

const fragment = `
// Local screen-space lens around the travelling core. The viewing ray is
// bent in the core's own units. Integrate over a rotating, finite disk,
// including its far side. Discard the displaced sample behind a nearer hull.
uniform vec4 corePosition;
uniform float coreTime;
uniform mat3 discFrame;
vec2 bendRay(vec2 uv,out vec4 response){
  response=vec4(0.,0.,0.,1.);
  float size=corePosition.w;
  if(size<.006)return uv;
  vec3 sight=normalize(vec3((2.*uv-1.+lens.zw)/lens.xy,-1.));
  float along=dot(sight,corePosition.xyz);
  if(along<=1.3*size)return uv;
  vec3 delta=(along*sight-corePosition.xyz)/size;
  float b=length(delta);
  if(b>7.)return uv;
  float z=max(.001,-sight.z*(along-.43*size));
  float visibility=smoothstep(z-.03*size,z+.07*size,sceneRange(uv))*(1.-smoothstep(4.8,7.,b));
  if(visibility<=0.)return uv;
  vec3 ray=discFrame*sight;
  vec3 p=discFrame*delta-ray*min(along/size,6.);
  float t=coreTime;
  float trans=1.;
  float captured=0.;
  vec3 fire=vec3(0.), foreground=vec3(0.);
  for(int j=0;j<32;j++){
    float r=length(p);
    if(r<.56){captured=1.;break;}
    if(r>6.&&dot(p,ray)>0.)break;
    float stepLength=clamp(r*.255,.136,1.18);
    vec3 bend=p-ray*dot(p,ray);
    ray=normalize(ray-bend*(.415*stepLength/(r*r*r)));
    vec3 q=p+ray*stepLength;
    float w=.013+.016*r;
    float h=min(abs(p.y),abs(q.y));
    float u=p.y*q.y<0.?abs(p.y)/(abs(q.y-p.y)+.00001):.5;
    vec3 point=mix(p,q,u);
    float d=length(point.xz);
    if(d>.94&&d<5.6&&(h<7.7*w||p.y*q.y<0.)){
      float turn=(t-105.)*1.43/pow(d,1.35)-.83*d;
      vec2 disc=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*point.xz;
      vec3 grain=vec3((disc/d)*.038,.064*d+.006*t);
      float f=textureLod(shellGrain,grain,0.).r-.5;
      float g=textureLod(shellGrain,grain*2.7+f*.03,0.).r-.5;
      float h2=textureLod(shellGrain,grain*5.92+g*.04,0.).r-.5;
      float turbulence=clamp(.52+.98*f+.57*g+.32*h2,.036,1.);
      float path=exp2(-abs(point.y-f*.057)/w);
      float taper=smoothstep(.94,1.74,d)*(1.-smoothstep(2.4,5.36,d));
      float sampleDepth=min(.84,stepLength)*path*taper*turbulence*1.91;
      float depth=1.-exp2(-sampleDepth*1.16);
      float shift=dot(normalize(point.xz),vec2(ray.z,-ray.x));
      float warm=1.-smoothstep(1.06,3.86,d);
      vec3 bright=mix(vec3(.38,.045,1.24),vec3(.92,.59,1.38),warm);
      bright=mix(bright,vec3(.38,.59,1.4),smoothstep(.32,.81,shift));
      float density=(.06+1.21*turbulence*turbulence)*(.93+.8*shift)*(.44+warm*1.4);
      vec3 emission=trans*depth*bright*density;
      if(dot(p,ray)<0.&&r>1.4)foreground+=emission;
      fire+=emission;
      trans*=1.-depth*.79;
    }
    p=q;
  }
  float penumbra=smoothstep(1.01,1.24,b);
  float photon=exp2(-abs(b-1.226)*55.);
  fire=mix(min(vec3(1.26),foreground)*.63,fire,penumbra);
  fire+=vec3(.93,.86,1.62)*photon*(.53+.27*ray.x);
  fire+=vec3(.086,.022,.33)*exp2(-abs(b-1.26)*5.3);
  trans*=penumbra;
  vec2 pull=delta.xy*vec2(lens.x,lens.y)*size/max(.001,-2.*corePosition.z);
  vec2 revised=clamp(uv-pull*(1.87/max(.92,b*b)),unit,1.-unit);
  float clear=smoothstep(z-.1*size,z+.05*size,sceneRange(revised));
  response=vec4(fire*visibility,mix(1.,trans*(1.-captured),visibility));
  return mix(uv,revised,clear*visibility);
}`
