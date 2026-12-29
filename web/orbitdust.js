import * as T from 'three'
import { fireUniforms } from './battlelight.js'

// The four buffers hold integrated radiance and transmission at successive
// distances. Resolve each pixel at its own depth instead of blurring the
// depth buffer across the outline of a ship.
export const suspendedDust = `
uniform bool hasDust;
uniform sampler2D mist0,mist1,mist2,mist3;
vec3 throughDust(vec3 base,vec2 uv){
  if(!hasDust)return base;
  float z=sceneRange(uv);
  vec4 m;
  if(z<9.)m=mix(vec4(0.,0.,0.,1.),texture(mist0,uv),z/9.);
  else if(z<27.)m=mix(texture(mist0,uv),texture(mist1,uv),(z-9.)/18.);
  else if(z<60.)m=mix(texture(mist1,uv),texture(mist2,uv),(z-27.)/33.);
  else m=mix(texture(mist2,uv),texture(mist3,uv),min(1.,(z-60.)/252.));
  return base*m.w+m.rgb;
}
`

const vertex = `
out vec2 coord;
void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
`
const integrate = `
uniform mat3 axes;
uniform vec4 focal;
uniform highp sampler3D strata;
uniform vec3 eye, key, pigment;
uniform float visibility;
uniform mat4 umbra;
uniform sampler2D foreground;
float shafts(vec3 p){
  vec3 t=(umbra*vec4(p,1.)).xyz;
  if (any(greaterThan(abs(t.xy-.5),vec2(.5))) || t.z<0.) return 1.;
  float shade=0.;
  vec2 slope=.0008*vec2(1.,.48);
  for(int j=0;j<4;j++){
    float block=texture(foreground,t.xy+slope).r;
    float penumbra=.04+.66*smoothstep(.013,.47,t.z-block);
    shade+=(1.-penumbra)*step(.0002,t.z-block)*(1.-step(1.,block));
    slope=vec2(-slope.y,slope.x);
  }
  return 1.-shade*.25;
}
in vec2 coord;
layout(location=0) out vec4 firstLayer;
layout(location=1) out vec4 secondLayer;
layout(location=2) out vec4 thirdLayer;
layout(location=3) out vec4 outerLayer;

float flecks(vec3 p){
  return texture(strata,p*(1./64.)).r-.5;
}
float column(vec3 p){
  vec3 q=vec3(.962*p.x+.27*p.y,-.27*p.x+.962*p.y,p.z);
  q.y+=.085*q.z;
  float shape=flecks(p*.026);
  float mass=flecks(q*vec3(.031,.12,.043));
  q.y+=shape*14.+mass*6.;
  float sheet=exp(-.033*q.y*q.y);
  float broad=exp(-.0023*q.y*q.y);
  float ragged=flecks(q*vec3(.086,.33,.081));
  float thin=flecks(q*vec3(.21,.82,.19));
  float thread=flecks(q*vec3(.63,2.15,.47));
  float dust=clamp(.46+shape+mass*1.34+ragged*.77+thin*.42+thread*.23,0.,1.);
  float fold=exp(-.28*abs(q.y+15.+ragged*5.));
  // Long filaments around the clumps of ejecta.
  float y=q.y-6.-.002*q.x*q.x+2.*thin+thread;
  float band=exp(-abs(y)*.17)+exp(-abs(y-4.)*.9)*.63+exp(-abs(y+2.)*.84)*.38;
  float coarse=band*(.002+dust*dust*.012)*smoothstep(41.,108.,length(p.xz));
  return broad*(.00005+.0005*dust)+sheet*dust*dust*.012+fold*(.004+thin*.007)+coarse;
}
vec4 path;
vec3 incident, rayLocal;
float stretch;
void march(float a,float h){
  for(int j=0;j<6;j++){
    vec3 p=eye+rayLocal*(a+h*(float(j)+.5));
    float thickness=column(p);
    float opacity=1.-exp(-thickness*h*stretch);
    vec3 radiance=vec3(.0018,.007,.019)+incident*shafts(p);
    path.rgb+=radiance*path.w*opacity;
    path.w*=1.-opacity;
  }
}

// Fixed spherical strata keep a knot of ejecta at its physical location
// as the camera translates, turns, or crosses between the two fleets.
// All distances and step sizes here are in local kilometres.
float branch(vec3 p){
  vec3 q=vec3(p.x,p.y-.315*p.x+.085*p.z-.00048*p.x*p.x,p.z);
  float flow=flecks(q*vec3(.017,.033,.019));
  float drift=flecks(q*vec3(.041,.092,.044));
  q.y+=flow*19.+drift*4.;
  q.x+=17.*drift;
  float wisp=flecks(q*vec3(.091,.245,.07));
  float fray=flecks(q*vec3(.305,1.04,.153));
  float chip=flecks(q*vec3(.88,3.51,.49));
  float power=flow*.83+drift*.96+wisp*.79+fray*.47+chip*.27;
  float dust=smoothstep(-.26,.52,power);
  float shear=q.y-wisp*3.6-fray*1.4-chip*.51;
  float ribbon=exp2(-abs(shear-8.)*.245)+exp2(-abs(shear-16.)*.92);
  float seam=exp2(-abs(shear-6.)*2.9)+.36*exp2(-abs(shear-3.)*1.98);
  float lower=exp2(-abs(shear+18.)*.87);
  float split=1.-.96*exp2(-abs(shear-11.)*.67);
  float mass=(ribbon*split+seam+lower)*(.17+dust)*dust*dust;
  return mass;
}
void stream(){
  vec3 sight=rayLocal/stretch;
  float mu=dot(sight,key);
  float glare=max(0.,mu);
  float side=.5*(1.-mu);
  vec3 cold=vec3(.046,.095,.143);
  vec3 warm=vec3(.37,.173,.058);
  vec3 tone=mix(cold,warm,glare*glare);
  vec3 back=vec3(.015,.033,.058)*(.88+side*.37);
  vec3 flux=tone*(.47+glare*.84)*visibility+incident*1.32;
  float proj=dot(sight,eye);
  float span=dot(eye,eye)-proj*proj;
  // A ship on the outside can see both crossings of a shell. Visit
  // the nearer surfaces first. Fade at the tangent so the two roots
  // cannot produce a seam while the camera crosses a layer.
  float rr=dot(eye,eye);
  int cuts=(rr>72.*72. && proj<0.)?38:19;
  for(int i=0;i<cuts;i++){
    int k=i+19-cuts;
    float shell=72.+float(k<0?-k-1:k)*12.;
    float disc=shell*shell-span;
    if(disc<=0. || (k<0 && rr<=shell*shell))continue;
    float t=(k<0?-1.:1.)*sqrt(disc)-proj;
    if(t<=0.)continue;
    vec3 p=eye+sight*t;
    float arc=smoothstep(66.,119.,shell)*(1.-smoothstep(205.,298.,shell));
    arc*=smoothstep(0.,16.,t)*smoothstep(0.,.015,disc/(shell*shell));
    float amount=branch(p);
    float op=1.-exp(-amount*arc*.48);
    float facing=exp2(-7.3*branch(p+key*10.));
    vec3 albedo=back+flux*facing;
    path.rgb+=albedo*path.w*op;
    path.w*=1.-op;
  }
}
void main(){
  vec3 dir=vec3((coord*2.-1.+focal.zw)/focal.xy,-1.);
  rayLocal=axes*dir;
  stretch=length(dir);
  float forward=max(0.,dot(rayLocal,key)/stretch);
  float phase=.0058/(1.005-forward);
  incident=pigment*(phase*sqrt(phase)+.0035)*visibility;
  path=vec4(0.,0.,0.,1.);
  march(0.,1.5);
  firstLayer=path;
  march(9.,3.);
  secondLayer=path;
  march(27.,5.5);
  thirdLayer=path;
  stream();
  outerLayer=path;
  // Integrate the contribution from a compact flash along the viewer's
  // ray analytically, so a narrow discharge cannot skip between samples.
  vec3 sight=dir/stretch;
  for(int i=0;i<flashCount;i++){
    vec4 f=flashPos[i];
    float invR=sqrt(f.w);
    float t=dot(sight,f.xyz);
    vec3 difference=sight*t-f.xyz;
    float d2=dot(difference,difference)*f.w;
    float level=exp(-.23*d2)*smoothstep(-1.,1.,t*invR);
    level*=min(1.,max(0.,t)*invR*.23);
    vec3 glow=flashColor[i].rgb*level*.0035;
    vec4 z=(vec4(9.,27.,60.,312.)*stretch-t)*invR;
    vec4 w=smoothstep(vec4(-2.),vec4(2.),z);
    firstLayer.rgb+=glow*w.x;
    secondLayer.rgb+=glow*w.y;
    thirdLayer.rgb+=glow*w.z;
    outerLayer.rgb+=glow*w.w;
  }
}
`

export function orbitalMist(renderer) {
  const uniforms = {
    hasDust: { value: false },
    mist0: { value: null },
    mist1: { value: null },
    mist2: { value: null },
    mist3: { value: null },
  }
  let field,
    layer,
    lights,
    enabled = false
  const u = {
    strata: { value: null },
    focal: { value: new T.Vector4() },
    axes: { value: new T.Matrix3() },
    key: { value: new T.Vector3() },
    pigment: { value: new T.Color() },
    eye: { value: new T.Vector3() },
    visibility: { value: 1 },
    foreground: { value: null },
    umbra: { value: new T.Matrix4() },
  }
  const origin = new T.Vector3()
  const tint = new T.Color(1, 0.64, 0.48)
  function clear() {
    enabled = uniforms.hasDust.value = false
    field?.dispose()
    field = null
    for (let i = 0; i < 4; i++) uniforms['mist' + i].value = null
  }
  function configure(focus, primary, sun, noise) {
    enabled = !!(focus && sun && noise)
    u.strata.value = noise
    u.foreground.value = sun?.atlas || null
    if (!enabled) return
    origin.set(focus[0], focus[2], -focus[1])
    u.umbra.value.copy(sun.fromCentre)
    u.key.value.copy(primary.position).normalize()
    u.pigment.value.copy(primary.color).multiply(tint)
    u.visibility.value = sun.strength
  }
  function render(scene, camera, target, ortho) {
    if (!layer) {
      lights = fireUniforms()
      const spec = { uniforms: u, fragmentShader: integrate }
      lights.wire(spec)
      const material = new T.ShaderMaterial({
        ...spec,
        vertexShader: vertex,
        glslVersion: T.GLSL3,
        depthTest: false,
        depthWrite: false,
      })
      layer = new T.Mesh(new T.PlaneGeometry(2, 2), material)
      layer.frustumCulled = false
    }
    const scale = Math.min(0.42, 735 / target.width, 435 / target.height)
    const w = Math.ceil(target.width * scale),
      h = Math.ceil(target.height * scale)
    if (!field) {
      field = new T.WebGLRenderTarget(w, h, { count: 4, type: T.HalfFloatType, depthBuffer: false })
      for (let j = 0; j < 4; j++) uniforms['mist' + j].value = field.textures[j]
    } else field.setSize(w, h)
    const m = camera.projectionMatrix.elements
    u.focal.value.set(m[0], m[5], m[8], m[9])
    u.axes.value.setFromMatrix4(camera.matrixWorld)
    u.eye.value.subVectors(camera.position, origin)
    lights.use(scene)
    renderer.setRenderTarget(field)
    renderer.render(layer, ortho)
    renderer.setRenderTarget(null)
    uniforms.hasDust.value = true
  }
  return { uniforms, clear, configure, render, active: () => enabled }
}
