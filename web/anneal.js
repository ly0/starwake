// Metal beneath the paint. The same optical pass is used at ship scale
// and frigate scale. All procedural patterns are evaluated in local space.
import * as T from 'three'
import { platingPosition } from './hullpass.js'
import { breaksPerHull } from './bulkheads.js'
const stamp = `
  uniform vec4 wounds[${breaksPerHull}], outlets[${breaksPerHull}];
  uniform float clock, service;
  uniform int count;
  vec3 transverse(vec3 n) {
    return normalize(cross(n, abs(n.x) < .953 ? vec3(1,0,0) : vec3(0,0,1)));
  }
  float hash(float p) {
    p = fract(p * .1031);
    p *= p + 33.33;
    return fract(p * (p + p));
  }
`

const steel = `
  #include <morphtarget_pars_vertex>
  uniform mat4 deck;
  varying vec3 skin, facing, toEye;
  void main(){
    ${platingPosition}
    vec4 eye = modelViewMatrix * vec4(transformed,1.);
    mat4 rigid = deck * modelMatrix;
    skin = (rigid * vec4(transformed,1.)).xyz;
    facing = normalize(mat3(rigid)*normal);
    toEye = (deck * vec4(cameraPosition, 1.)).xyz - skin;
    gl_Position = projectionMatrix * eye;
  }
`

const cracks = `
  ${stamp}
  varying vec3 skin, facing, toEye;
  uniform vec3 lit;
  vec2 jumble(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.xx+q.yz)*q.zy);
  }
  float noise(vec2 at){
    vec2 c=floor(at), u=fract(at);
    u=u*u*(3.-2.*u);
    return mix(mix(jumble(c).x,jumble(c+vec2(1,0)).x,u.x),
               mix(jumble(c+vec2(0,1)).x,jumble(c+vec2(1,1)).x,u.x),u.y);
  }
  // Nearest two pieces of metal, with an independent index for the
  // displaced facet. The gap between them forms the fracture network.
  vec2 pieces(vec2 p){
    vec2 cell=floor(p);
    vec2 f=fract(p);
    float d1=9.,d2=9.,serial=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 at=vec2(float(i),float(j));
      vec2 n=jumble(cell+at);
      vec2 d=at+.82*n+.09-f;
      float k=dot(d,d);
      if(k<d1){d2=d1;d1=k;serial=n.y;}else d2=min(k,d2);
    }
    return vec2(sqrt(d2)-sqrt(d1),serial);
  }
  mat2 spin(float angle){
    vec2 a=vec2(cos(angle),sin(angle));
    return mat2(a,vec2(-a.y,a.x));
  }
  void main(){
    vec3 normalUnit=normalize(facing);
    float pixel=length(fwidth(skin))*.52;
    float best=1.34;
    int slot=-1;
    vec3 local=vec3(0.);
    for(int i=0;i<${breaksPerHull};i++){
      if(i>=count)break;
      vec3 p=(skin-wounds[i].xyz)/max(.00001,wounds[i].w);
      float d=dot(p,p);
      if(d>=best)continue;
      vec3 n=outlets[i].xyz;
      float facingN=dot(normalUnit,n);
      float along=dot(p,n);
      d+=along*along*1.90+1.33*pow(max(.0,.34-facingN),2.);
      if(d<best){slot=i;best=d;local=p;}
    }
    if(slot<0)discard;
    vec4 outlet=outlets[slot];
    vec3 n=outlet.xyz;
    vec3 u=transverse(n);
    vec2 uv=vec2(dot(local,u),dot(local,cross(n,u)));
    float seed=.9413*float(slot+1);
    mat2 turn=spin(seed*9.73);
    vec2 q=turn*uv;
    float variety=hash(2.7+seed*5.748);
    float thin=hash(3.03+seed*11.2);
    vec3 eye=normalize(toEye);
    vec2 angles=turn*vec2(dot(eye,u),dot(eye,cross(n,u)));
    angles/=max(.43,abs(dot(eye,n)));
    vec2 grit=vec2(noise(q*4.9+seed),noise(q*5.3-seed));
    float tooth=sin(q.x*7.26+seed*47.);
    q.y+=.145*(grit.y-.48)+.086*tooth;
    vec2 axis=vec2(.58+.39*thin,1.22+1.42*variety);
    q*=axis;
    float px=clamp(pixel/max(wounds[slot].w,.00001),.002,.2);
    float lod=1.-smoothstep(.013,.09,px);
    vec2 phase=vec2(43.21,11.87)*seed;
    float chips=noise(q*5.3+phase)*.54+noise(q*12.+phase)*.3+.16*noise(q*32.);
    vec2 edge=pieces(q*vec2(9.1,5.7)+phase+vec2(1.16*chips,.73*chips));
    float warp=dot(local,n);
    float d=length(vec3(q,1.16*warp));
    float slivers=noise(q*vec2(6.2,31.8)+phase);
    float fractured=d+.41*(chips-.5)+.065*(slivers-.5)+.20*(edge.y-.5)*lod;
    float torn=length(uv*vec2(.88,1.08))+.52*(chips-.51)+warp*warp;
    float bristle=abs(sin(atan(q.y,q.x+.00001)*15.+chips*4.+seed*20.));
    float coat=clamp(fractured-.16*bristle*lod,.0,1.3);
    float soot=1.-smoothstep(.28,.962,torn-.09*bristle*lod);
    float outer=max(.83*soot,(1.-smoothstep(.37,1.12,coat)))*(1.-smoothstep(.67,1.22,best));
    if(outer<.006)discard;
    float gap=1.-smoothstep(.017,.035+px*2.6,edge.x);
    float seam=1.-smoothstep(.001,.019+px*.93,edge.x);
    float warmth=outlet.w;
    float ember=step(.01,warmth);
    float pit=mix(.167,.365+.076*thin,step(.01,warmth));
    float xx=abs(fractured-pit);
    float raw=1.-smoothstep(pit-.065,pit+.076+px,fractured);
    float sun=.16+.74*max(0.,dot(normalUnit,lit));
    float pitting=mix(.63,noise(q*67.+phase),lod);
    float strip=sin(q.x*174.+chips*.659);
    float polish=.036+.225*pitting+.19*pow(edge.y,2.);
    float flake=(1.-smoothstep(.02,.21,xx))*(.12+.88*chips);
    vec3 ash=mix(vec3(.008,.013,.018),vec3(.071,.041,.025),chips);
    vec3 shear=mix(vec3(.23,.288,.361),vec3(.53,.461,.39),edge.y);
    vec3 metal=ash*(.42+chips)+shear*polish*(.087+1.33*flake)*(1.+.51*strip*lod);
    metal*=.11+sun;
    metal+=vec3(.46,.49,.52)*step(.65,slivers)*flake*edge.y*(1.-warmth*.76)*lod;
    metal*=1.-.91*gap;
    // Exposed corrugated substrate beneath the twisted edge.
    vec2 lower=q-angles*axis*.064;
    vec2 serviceDeck=q-angles*axis*.138;
    float bars=abs(fract(lower.x*11.-lower.y*.72)-.5);
    float straps=abs(fract(lower.y*4.+lower.x*.4)-.5);
    float ribs=1.-smoothstep(.054,.114+px*1.18,min(bars,straps*1.31));
    float pipe=1.-smoothstep(.029,.079+px,abs(fract(serviceDeck.y*9.43)-.38));
    float rivet=step(.65,noise(serviceDeck*22.+phase));
    float bay=noise(serviceDeck*vec2(16.,6.)+phase*1.75);
    vec3 hollow=mix(vec3(.0015,.0014,.002),vec3(.19,.17,.14)*sun,
                   (ribs*.68+pipe*.24+rivet*.17)*lod);
    vec3 albedo=mix(metal,hollow,raw*.99);
    float line=1.-smoothstep(.005,.038+px*.24,xx);
    float radiant=exp(-xx*24.);
    float pulse=.86+.075*sin(clock*4.21+seed*23.)+.041*cos(clock*10.+q.y*6.);
    float flare=warmth*(.09+.91*chips)*pulse;
    float buried=(.24+1.28*bay+.33*pipe)*max(.0,bay-.22)*(1.0-ribs*.93*lod);
    float hot=flare*(raw*(buried*.87+2.9*seam*edge.y*lod)+line*2.94+.74*radiant);
    hot+=warmth*gap*pow(1.-min(1.,d),2.5)*.47*lod;
    hot+=warmth*rivet*raw*.36*(1.-ribs)*lod;
    vec3 fire=vec3(1.,.072,.004)*hot+vec3(.95,.42,.076)*smoothstep(.325,1.46,hot);
    fire+=vec3(1.,.165,.014)*warmth*exp(-d*5.16)*.124;
    // Cool the weld from the outer skin toward the fracture. Both the
    // sweep and the sparks stop when that layer has no outstanding work.
    float mending=mod(floor(service/(1.+ember)),2.);
    float arc=abs(coat-.87+.80*fract(clock*.94+seed*.34));
    float seal=mending*(exp(-38.*arc)+2.5*exp(-126.*arc));
    vec3 ion=vec3(.095,1.,.77)*seal*(.32+.68*chips);
    vec3 color=albedo+fire*(1.-.47*mending)+ion;
    float alpha=outer*(.92+.133*lod)+.21*raw;
    gl_FragColor=vec4(color,clamp(alpha,0.,1.));
    #include <colorspace_fragment>
  }
`
export function tornMetal(uniforms) {
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader: steel,
    fragmentShader: cracks,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -0.35,
    polygonOffsetUnits: -1,
  })
  mat.name = 'Revealed stringers'
  return mat
}

// Expanding jets and metallic flecks escape along the surveyed outer
// normal, even on belly hits. Seed and start time are constant per
// fragment. No fixed world up, camera shake or atmospheric gravity.
const pieces = 39
let plume
const plumeVertex = `
  ${stamp}
  attribute vec3 series;
  varying vec2 strip;
  varying vec4 heat;
  varying float strength, clearance;
  void main(){
    int idx=int(series.x);
    float type=series.y;
    float seed=series.z;
    vec4 f=outlets[idx], p=wounds[idx];
    float mend=mod(floor(service/(1.+step(.01,f.w))),2.);
    float thickness=length(modelViewMatrix[0].xyz)*p.w;
    strength=0.;
    clearance=0.;
    gl_Position=vec4(-3.,-3.,-3.,1.);
    strip=position.xy;
    heat=vec4(0.);
    if(idx>=count||f.w+mend<.01)return;
    vec3 u=transverse(f.xyz),v=cross(f.xyz,u);
    float h=hash(seed+7.01), k=hash(seed+2.31);
    float a=seed*4.38462;
    vec3 tangent=u*cos(a)+v*sin(a);
    float emission=.66+f.w*.58;
    float activity=.63+.37*sin(3.9*clock+13.*float(idx)+h*.7);
    float sweep=fract(clock*.94+.9413*float(idx+1)*.34);
    float fog=step(.5,type)*(1.-step(1.5,type));
    float tail=step(1.5,type);
    float glow=1.-tail-fog;
    float rate=mix(.59+h*.81,.69+h*1.32,tail);
    float age=fract(clock*rate+hash(seed*3.47));
    float amplitude=mix(.12+.25*h,.2+.9*h,tail);
    float tilt=1.-.62*mend;
    vec3 start=p.xyz+p.w*(f.xyz*.019+tangent*mix(.066+.082*h,.78-.7*sweep,mend));
    vec3 direction=f.xyz*(.64+.81*k)+tangent*amplitude;
    vec3 speed=direction*emission*mix(.84,1.57,tail)*tilt;
    vec3 head=start+speed*(age*p.w);
    if(glow>.5)head=p.xyz+.046*p.w*f.xyz;
    vec4 eye=modelViewMatrix*vec4(head,1.);
    bool perspective=projectionMatrix[2].w<0.;
    float width=mix(.096+.264*age,.015+.016*k,tail);
    if(glow>.5)width=.60+.21*h;
    float radius=width*tilt*thickness;
    if(tail>.5){
      // Trace a finite length back from the head in camera space.
      // Projecting the velocity at the head and extending in 2D
      // stretches off-axis sparks across the eye plane as z approaches 0.
      vec3 d=mat3(modelViewMatrix)*speed;
      d*=inversesqrt(max(dot(d,d),1.e-14));
      vec2 axis=perspective ? d.z*eye.xy-eye.z*d.xy : d.xy;
      vec2 side=vec2(-axis.y,axis.x)*inversesqrt(max(dot(axis,axis),1.e-14));
      float extent=min(.107,.025+h*.093)*min(1.,age*9.);
      eye.xyz+=d*((strip.x-1.)*extent*thickness);
      radius*=.47;
      float thin=.00054*(perspective ? max(0.,-eye.z) : abs(1./projectionMatrix[1].y));
      eye.xy+=side*strip.y*max(radius,thin);
    }else{
      eye.xy+=strip*radius;
    }
    // Keep the near end soft even if the two ends straddle the eye.
    // Use perspective-correct interpolation across the clipped segment.
    float aperture=radius*abs(projectionMatrix[1].y)*mix(1.,6.,tail);
    clearance=perspective ? -eye.z/max(.000001,aperture) : 8.;
    float opacity=(.79+.21*k)*mix(.28+.72*activity,1.,mend);
    strength=opacity*mix(f.w,1.,mend);
    if(tail>.5)strength*=smoothstep(.19,.68,h)*.88;
    if(glow>.5)strength*=.32;
    heat=vec4(age+glow*(.116-age),type,mend,seed);
    gl_Position=projectionMatrix*eye;
  }
`
const plumeFragment = `
  varying vec2 strip;
  varying vec4 heat;
  varying float strength, clearance;
  void main(){
    float t=heat.x;
    float glow=1.-step(.5,heat.y);
    float fleck=step(1.5,heat.y);
    float r=dot(strip,strip);
    float k=exp(-r*5.4)*(1.-smoothstep(.57,.99,r));
    float noise=sin(strip.x*4.85+heat.w+t*6.2)*sin(strip.y*7.74-t*3.51);
    k*=mix(.82+.18*noise,1.,glow);
    if(fleck>.5)k=pow(1.-min(abs(strip.y),1.),2.)*smoothstep(-1.,.75,strip.x);
    float level=k*(1.-smoothstep(.03,.97,t))*strength;
    level*=mix(mix(.17,.46,glow),1.63,fleck)*smoothstep(1.,4.,clearance);
    vec3 hot=mix(vec3(1.26,.05,.005),vec3(1.71,.52,.037),exp(-3.*t));
    vec3 cold=mix(vec3(.03,.68,1.),vec3(.29,1.46,1.03),.6);
    vec3 spark=mix(hot,cold,heat.z);
    spark+=vec3(1.2,1.,.87)*fleck*exp(-t*6.);
    gl_FragColor=vec4(spark,level);
  }
`
function fragments() {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const series = []
  for (let i = 0; i < breaksPerHull; i++)
    for (let j = 0; j < pieces; j++)
      series.push(i, j === 0 ? 0 : j < 15 ? 1 : 2, (i * pieces + j) * 1.18 + 0.7)
  g.setAttribute('series', new T.InstancedBufferAttribute(Float32Array.from(series), 3))
  g.instanceCount = breaksPerHull * pieces
  return g
}
export function cooling(uniforms) {
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: plumeVertex,
    fragmentShader: plumeFragment,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  plume ??= fragments()
  const mesh = new T.Mesh(plume, material)
  mesh.name = 'Escaping coolant'
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  mesh.matrixAutoUpdate = false
  return mesh
}
