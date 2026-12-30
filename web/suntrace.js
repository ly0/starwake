// Top-left screen coordinates, metres relative to the eye. The source
// depth is logarithmic, including the aircraft, canopy and distant hills.
import { groveFields, groveLight } from './grovelight.js'
import { beamFields, beamStart, sunColumn } from './beamcode.js'
import { frontTerms } from './rainfield.js'
import { eddies, currents } from './shimmer.js'
import { waterOptics } from './wateroptics.js'
import { aerialPerspective } from './valleyair.js'
const frame = (extra = '') => `
struct Frame {
  extent:vec4f,
  eye:vec4f,
  right:vec4f,
  up:vec4f,
  forward:vec4f,
  sun:vec4f,
  haze:vec4f,
  sky:vec4f,
  planet:vec4f,
  site:vec4f,
  basis:vec4f,
  origin:vec4f,
  east:vec4f,
  south:vec4f,
  pole:vec4f,
  axis:vec4f,
  crossAxis:vec4f,
  channel:vec4f,
  storm:vec4f,
  front:vec4f,
  impact:vec4f,
  ${extra}
}
@group(0) @binding(0) var<uniform> f:Frame;
@group(0) @binding(1) var rangeMap:texture_2d<f32>;
fn nearPixel(p:vec2i)->vec2i{
  return clamp(p,vec2i(0),vec2i(f.extent.xy)-1);
}
fn depthAt(p:vec2i)->f32{
  let bytes=textureLoad(rangeMap,nearPixel(p),0).rgb;
  let d=dot(bytes,vec3f(16711680.,65280.,255.)/16777215.);
  return exp2(f.eye.w*d)-1.;
}
fn sight(pt:vec2f)->vec3f{
  let uv=(pt/f.extent.xy*2.-1.)*f.extent.zw;
  return f.forward.xyz+f.right.xyz*uv.x-f.up.xyz*uv.y;
}
fn point(p:vec2i)->vec3f{
  let q=nearPixel(p);
  return sight(vec2f(q)+.5)*depthAt(q);
}
fn project(v:vec3f)->vec3f{
  let z=dot(v,f.forward.xyz);
  let uv=vec2f(dot(v,f.right.xyz),-dot(v,f.up.xyz))/(max(.0001,z)*f.extent.zw);
  return vec3f((.5+.5*uv)*f.extent.xy,z);
}
fn outside(p:vec3f)->bool{
  return any(p.xy<vec2f(0.))||any(p.xy>=f.extent.xy)||p.z<.33;
}
fn shorter(a:vec3f,b:vec3f)->vec3f{
  return select(a,b,dot(a,a)>dot(b,b));
}
fn slope(p:vec2i,at:vec3f)->vec3f{
  let dx=shorter(point(p+vec2i(1,0))-at,at-point(p-vec2i(1,0)));
  let dy=shorter(point(p+vec2i(0,1))-at,at-point(p-vec2i(0,1)));
  let n=cross(dy,dx);
  if(dot(n,n)<1e-14){
    // On a petal a valid pixel can cover less than a tenth of a square
    // millimetre. Test the angle of its tangents instead of their area.
    let edge=any(p==vec2i(0))||any(p+1>=vec2i(f.extent.xy));
    if(f.east.w<.5||edge||dot(n,n)<=1e-6*dot(dx,dx)*dot(dy,dy)){return -normalize(at);}
  }
  return normalize(n)*select(1.,-1.,dot(n,at)>0.);
}
fn clearEdge(uv:vec2f)->f32{
  let edge=min(uv,1.-uv);
  return smoothstep(0.,.042,min(edge.x,edge.y));
}
`

// Reconstruct the local surface from the shorter differences, so a
// foreground branch cannot supply the slope of the hillside behind it.
// The contact trace follows the planet's actual light vector.
export const contact =
  frame() +
  `
@group(0) @binding(2) var occlusion:texture_storage_2d<rgba16float,write>;
fn blocked(o:vec3f,z:f32,n:vec3f)->f32{
  if (f.sun.y<0. || z>1750.) {return 0.;}
  let spacing=max(.032,z*2.*f.extent.w/f.extent.y);
  var shade=0.;
  for(var i=1;i<=10;i++){
    let a=f32(i);
    let step=spacing*(.8+a*.68+a*a*.37);
    let v=project(o+n*spacing*.8+f.sun.xyz*step);
    if(outside(v)){break;}
    let gap=v.z-depthAt(vec2i(v.xy));
    let test=smoothstep(spacing*.42,spacing*1.48,gap)*
             (1.-smoothstep(spacing*2.+step*.31,spacing*4.+step*.9,gap));
    shade=max(shade,test*(1.-a*.054)*clearEdge(v.xy/f.extent.xy));
  }
  return shade*smoothstep(.015,.32,f.sun.y)*(1.-smoothstep(680.,1750.,z));
}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) gid:vec3u){
  let out=vec2i(gid.xy);
  if(any(out>=vec2i(textureDimensions(occlusion)))){return;}
  let stride=i32(f.right.w);
  let p=nearPixel(stride*out+vec2i(stride/2));
  let z=depthAt(p);
  if(z>1750.||z<.3){
    textureStore(occlusion,out,vec4f(0.,0.,0.,min(z,60000.)));
    return;
  }
  let o=sight(vec2f(p)+.5)*z;
  let n=slope(p,o);
  let radius=clamp(.92+.024*z,1.18,13.);
  let px=clamp(.5*f.extent.y/f.extent.w*radius/z,3.,58.);
  let fade=1.-smoothstep(310.,1700.,z);
  let eps=z*f.extent.w/f.extent.y;
  var total=0.;
  var dir=vec2f(.961286,.27555);
  for(var i=0;i<16;i++){
    let fraction=(f32(i)+.5)/16.;
    let off=round(dir*(1.5+fraction*fraction*px));
    let delta=point(p+vec2i(off))-o;
    let r2=max(.000001,dot(delta,delta));
    let angle=saturate((dot(delta,n)-eps*.29)*inverseSqrt(r2)-.066);
    let w=saturate(1.-r2/(radius*radius));
    total+=angle*w*w;
    dir=vec2f(-.737369*dir.x-.67549*dir.y,.67549*dir.x-.737369*dir.y);
  }
  textureStore(occlusion,out,vec4f(min(.68,total*.175)*fade,blocked(o,z,n),abs(n.y)*fade,z));
}
`

// Trace the light through the reconstructed depth rather than blurring
// a bright spot into the clouds. Each ray stops at its first visible
// surface. All taps in a column share the same, world-anchored air.
export const shafts =
  frame(`
  ground:mat4x4f,
  wash:vec4f,
  drift:vec4f,
  windE:vec4f,
  windN:vec4f,
  windU:vec4f,
  rotor:vec4f,
  rotorBed:vec4f,
  valves:array<vec4f,8>,
  shoal:vec4f,swimmers:array<vec4f,18>,${beamFields}
  riverFields:array<vec4f,4>,${groveFields}`) +
  `
@group(0) @binding(2) var fog:texture_storage_2d<rgba16float,write>;
@group(0) @binding(3) var weather:texture_2d<f32>;
@group(0) @binding(4) var linearRepeat:sampler;
@group(0) @binding(5) var desert:texture_2d<f32>;
@group(0) @binding(6) var fineHeight:texture_2d<f32>;
@group(0) @binding(7) var suspension:texture_3d<f32>;
${sunColumn(10, 'linearRepeat')}
${groveLight}
${eddies}
${currents}
// Trace the cloud in its own coordinate system. The interval is
// bounded by the first opaque fragment, including other vehicles.
fn washLight(dir:vec3f,stop:f32)->vec3f{
   if(f.rotorBed.z<.0001||stop<.44){return vec3f(1.,0.,0.);}
   let width=vec3f(textureDimensions(suspension));
   let cell=vec3f(1.,1.,f.rotorBed.w);
   let e=f.rotor.zw;
   let s=vec2f(-e.y,e.x);
   let eye=f.rotor.xy+e*f.eye.x+s*f.eye.z;
   let ray=e*dir.x+s*dir.z;
   let mid=width.xy*.5;
   let edge=mid-1.;
   let inv=sign(ray)/max(abs(ray),vec2f(1e-6));
   let a=(-edge-eye)*inv;
   let b=(edge-eye)*inv;
   let entryRange=select(min(a,b),vec2f(-1e6),abs(ray)<vec2f(1e-6));
   let exitRange=select(max(a,b),vec2f(1e6),abs(ray)<vec2f(1e-6));
   let lo=max(.21,max(entryRange.x,entryRange.y));
   let hi=min(min(122.,stop),min(exitRange.x,exitRange.y));
   if(hi<=lo){return vec3f(1.,0.,0.);}
   let start=(f.ground*vec4f(f.eye.xyz,1.)).xyz;
   let deltaPos=(f.ground*vec4f(dir,0.)).xyz;
   let count=i32(clamp(ceil((hi-lo)/1.47),7.,30.));
   let stride=(hi-lo)/f32(count);
   let light=vec3f(e*f.sun.x+s*f.sun.z,f.sun.y)/cell;
   var trans=1.;
   var dust=0.;
   for(var i=0;i<count;i++){
     let offset=lo+(f32(i)+.5)*stride;
     let surface=start+deltaPos*offset;
     let post=(surface.xz*(f.planet.x/(f.planet.x+surface.y))-f.rotorBed.xy)*.5;
     if(any(abs(post)>vec2f(95.))){continue;}
     let ground=textureSampleLevel(fineHeight,linearRepeat,(post+96.5)/193.,0.).xy;
     let y=surface.y+4096.-dot(ground,vec2f(8160.,31.875));
     if(y< -.31||y>=width.z*cell.z){continue;}
     let uv=vec3f(mid+eye+ray*offset,max(.5,y/cell.z))/width;
     let cloud=textureSampleLevel(suspension,linearRepeat,uv,0.);
     let layer=cloud.w;
     if(layer<.001){continue;}
     let q=clamp(uv+light*(2.8/width),vec3f(.004,.004,.017),vec3f(.996,.996,.983));
     let shade=textureSampleLevel(suspension,linearRepeat,q,0.).w;
     // Two scales of eddies break the smooth volume into billows.
     // Use world coordinates so that a sideways slew never drags them.
     let hit=f.eye.xyz+dir*offset;
     let plane=f.site.xy+hit.x*f.site.zw+hit.z*f.basis.xy+(hit.y+f.sky.w)*f.basis.zw;
     let scroll=vec2f(f.haze.w*.63+.116*cloud.z,-f.haze.w*.87+.226*cloud.x);
     let bend=textureSampleLevel(weather,linearRepeat,(plane+scroll)*(39./2048.),0.).rg;
     let torn=textureSampleLevel(weather,linearRepeat,(plane-scroll)*(109./2048.)+bend*.165,0.).rg;
     let split=dot(bend,vec2f(.31,.33))+.36*torn.y;
     let mass=layer*smoothstep(-.31,.23,y)*(.083+1.73*smoothstep(.365,.742,split));
     let near=mix(.38,1.,smoothstep(2.,17.,offset));
     let loss=trans*(1.-exp(-stride*.317*f.rotorBed.z*near*mass));
     dust+=loss*(.344+.82*exp(-1.97*shade-.65*mass));
     trans-=loss;
     if(trans<.062){break;}
   }
   // Preserve some contrast for the ground camera during a brownout.
   // The shoulder is monotone across the entire opacity interval.
   let veil=1.-trans;
   let contrast=1./(1.+.35*veil*veil);
   return vec3f(1.-veil*contrast,dust*1.68*contrast,dust*.983*contrast);
}
// Reproject a point on the sightline into the terrain's tangent
// plane. The wind sampler repeats, so leave a two-cell guard where
// the distant haze takes over. Steep rock faces shed the dust.
fn airborne(pos:vec3f,dist:f32,segment:f32)->f32{
  if(f.wash.z<.002 || dist>=538.){return 0.;}
  let surface=(f.ground*vec4f(pos,1.)).xyz;
  let post=(surface.xz*(f.planet.x/(f.planet.x+surface.y))-f.wash.xy)*.125;
  let border=max(abs(post.x),abs(post.y));
  if(border>=94.){return 0.;}
  let ground=textureSampleLevel(desert,linearRepeat,(post+96.5)/193.,0.);
  let y=surface.y+4096.-dot(ground.xy,vec2f(8160.,31.875));
  if(y< -3. || y>121.){return 0.;}
  let steep=smoothstep(.478,.88,ground.z);
  let fringe=(1.-smoothstep(83.,94.,border))*(1.-smoothstep(364.,538.,dist));
  let gust=f.wash.z;
  // A large advected eddy shears into layers near the ground.
  // Only integral periods are used across the globe-coordinate wrap.
  let height=max(0.,y);
  // The first coordinate follows longitude around the spin axis. The
  // second is almost stationary in the wind: this pulls individual
  // ridges out into long ribbons over each local salt flat.
  let floor=f.drift.xyz+pos.x*f.windE.xyz-pos.z*f.windN.xyz;
  let q=vec2f(floor.x-floor.z,floor.z+floor.y)/2048.;
  let phase=6.2831853*f.wash.w/32.;
  let lift=.031*sin(phase+6.2831853*(5.*q.x+7.*q.y))+.022*cos(phase*2.);
  let crest=textureSampleLevel(weather,linearRepeat,q*5.,0.).rg;
  let run=vec2f(q.x*14.,q.y*27.)+vec2f(height*.0017,lift+height*.003);
  let fold=textureSampleLevel(weather,linearRepeat,run+crest*.167,0.).rg;
  let wall=crest.x*.47+fold.y*.33+fold.x*.2;
  let supply=smoothstep(.486,.779,wall+.074*gust+.093*(ground.w-.5));
  let crestHeight=4.+gust*(5.+44.*supply);
  let plume=.0089*supply*exp(-height/crestHeight);

  // A thin, turbulent, ground-hugging layer travels below the front.
  // Keep the tiny ripples out of the gaps between distant ray taps.
  let sharpness=1.-smoothstep(2.8,18.,segment);
  let lateral=1.-smoothstep(.85,.994,abs(f.windU.y));
  let side=floor.y/2048.;
  let shear=.027*sin(2.*phase+6.2831853*(9.*q.x+3.*q.y));
  let twist=(fold.x-.5)*.139+.047*(crest.y-.5);
  let stream=vec2f(17.*q.x+11.*q.y+height*.016,108.*side+height*.032+shear+twist);
  let plait=textureSampleLevel(weather,linearRepeat,stream,0.).rg;
  let close=vec2f(q.x*53.+plait.x*.123,side*251.+plait.y*.127+height*.101+twist*2.);
  let chips=textureSampleLevel(weather,linearRepeat,close,0.).g;
  let broken=lateral*sharpness*(.24*(plait.y-.5)+.28*(chips-.5));
  let wisps=smoothstep(.451,.77,mix(fold.y,plait.x,.73*lateral)+broken);
  let raceHeight=.64+2.93*wisps*gust+2.4*fold.y;
  let sheets=(.013+.064*sharpness)*wisps*(.51+.88*supply)*exp(-height/raceHeight);
  let scud=.12*lateral*sharpness*sharpness*smoothstep(.46,.88,plait.y+.45*(chips-.5))*exp(-height*.882);
  return (sheets+plume+scud)*steep*fringe*gust*smoothstep(-3.,.22,y);
}
// Offset in planet metres from the sub-aircraft point. Keep the time
// and the large constant part of the phase on the CPU.
fn localPrecipitation(at:vec3f)->f32{
  let h=at.y+f.sky.w;
  if(h>=3910. || (f.storm.x<.001 && f.storm.w<.001)){return 0.;}
  let delta=at.x*f.east.xyz+at.z*f.south.xyz;
  let q=f.front+vec4f(dot(delta,vec3f(${frontTerms[0]})),dot(delta,vec3f(${frontTerms[1]})),
                        dot(delta,vec3f(${frontTerms[2]})),dot(delta,vec3f(${frontTerms[3]})));
  let p=.474+.308*sin(q.x+.34*cos(q.y))+.179*cos(q.y-.31*sin(q.z))+.129*sin(q.z+.3*cos(q.w))+.049*cos(q.w);
  return mix(f.storm.x,smoothstep(.59,.90,p),f.storm.w)*(1.-smoothstep(2370.,3910.,h));
}
fn visibility(samplePoint:vec3f,reach:f32)->f32{
  var shadow=0.;
  for(var j=0;j<6;j++){
    let k=f32(j+1);
    let d=3.+reach*k*k*.0277;
    let v=project(samplePoint+f.sun.xyz*d);
    if(outside(v)){break;}
    let diff=v.z-depthAt(vec2i(v.xy));
    let w=smoothstep(.45,1.95,diff)*(1.-smoothstep(d*.32+2.,d*.95+5.,diff));
    shadow=max(shadow,w*clearEdge(v.xy/f.extent.xy));
  }
  return 1.-shadow;
}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) gid:vec3u){
  let out=vec2i(gid.xy);
  if(any(out>=vec2i(textureDimensions(fog)))){return;}
  let scale=i32(f.up.w);
  let pt=nearPixel(out*scale+vec2i(scale/2));
  let z=depthAt(pt);
  let air=f.planet.y*(1.-smoothstep(2100.,8600.,f.sky.w));
  if(f.planet.z==2.){
    var gas=vec3f(0.);
    if(air>.001 && z>=2. && f.forward.w>.001 && f.channel.w>.001){
       let view=sight(vec2f(pt)+.5);
       gas=convection(normalize(view),min(1250.,z*length(view)))*f.forward.w*f.channel.w;
    }
    textureStore(updraft,out,vec4f(gas,min(z,60000.)));
  }
  if(air<.001||z<2.) {
    textureStore(fog,out,vec4f(0.,0.,0.,min(z,60000.)));
    return;
  }
  let line=sight(vec2f(pt)+.5);
  let dir=normalize(line);
  let limit=min(length(line)*z,1900.);
  let stride=limit/18.;
  let wind=f.haze.w*vec2f(1.7,-.71);
  let daylight=smoothstep(-.04,.26,f.sun.y);
  let local=washLight(dir,limit);
  let forest=canopyAir(dir,limit);
  var transmission=local.x*(1.-forest.x);
  var direct=local.y;
  var shafts=local.z+forest.y;
  // Concentrate samples near the eye without varying them between frames.
  for(var i=0;i<18;i++){
    let u=(f32(i)+.5)/18.;
    let dist=limit*u*(.25+.75*u);
    let v=dir*dist;
    let pos=f.eye.xyz+v;
    let height=max(0.,pos.y+f.sky.w);
    let uv=(f.site.xy+pos.x*f.site.zw+pos.z*f.basis.xy+height*f.basis.zw+wind)/2048.;
    let plume=textureSampleLevel(weather,linearRepeat,uv,0.).rg;
    let detail=textureSampleLevel(weather,linearRepeat,uv*4.+wind*.0005,0.).r;
    var density=(.000042+.00056*exp(-height*.0048)*smoothstep(.23,.75,plume.r*.69+detail*.31))
                 *exp(-height*.00056)*air;
    let wet=localPrecipitation(pos);
    if(wet>.004){
      // Precipitation hangs in columns. Sample several vertical
      // kilometres more slowly than one horizontal kilometre.
      let down=(f.site.xy+pos.x*f.site.zw+pos.z*f.basis.xy+height*.043*f.basis.zw+wind)/2048.;
      let curtain=textureSampleLevel(weather,linearRepeat,down*2.06,0.).rg;
      let breakup=smoothstep(.217,.75,curtain.x*.66+curtain.y*.26+detail*.25);
      density+=wet*(.000128+.000747*breakup)*air;
    }
    let segment=stride*(.25+1.5*u);
    let airborneDust=airborne(pos,dist,segment)*air;
    let intercepted=transmission*(1.-exp(-(density+airborneDust)*segment));
    var sun=1.;
    if(daylight>0. && i<16){
      sun=visibility(v,clamp(dist*.71,74.,550.));
    }
    sun*=cloudLight(pos,height+dot(pos.xz,pos.xz)/max(1.,2.*f.planet.x))*(1.-.73*wet);
    let sand=airborneDust/max(.000001,density+airborneDust);
    direct+=sun*intercepted*(1.+sand*.94);
    shafts+=intercepted*sand*(.68+.62*sun);
    shafts+=(sun-.7)*intercepted*(1.-smoothstep(600.,1700.,dist));
    transmission-=intercepted;
  }
  textureStore(fog,out,vec4f(1.-transmission,daylight*direct,daylight*shafts,min(z,60000.)));
}
`

// The presentation pass also carries nine pairs of surface tracks.
export const springStart = beamStart + 12
export const groveStart = springStart + 16
export const waterStart = groveStart + 16
export const lightFrameFloats = waterStart + 4
export const print =
  frame(
    `airFields:array<vec4f,11>,valves:array<vec4f,8>,shoal:vec4f,swimmers:array<vec4f,18>,${beamFields}
    tributary:vec4f,bankSide:vec4f,branch:vec4f,plumeBounds:vec4f,
    canopyData:array<vec4f,4>,waterPlane:vec4f,`,
  ) +
  `
@group(0) @binding(2) var colorMap:texture_2d<f32>;
@group(0) @binding(3) var shadeMap:texture_2d<f32>;
@group(0) @binding(4) var hazeMap:texture_2d<f32>;
${waterOptics}
${aerialPerspective}
${sunColumn(16, 'wrap')}
@group(0) @binding(14) var hotAir:texture_2d<f32>;
@vertex fn vertex(@builtin(vertex_index) k:u32)->@builtin(position) vec4f{
  return vec4f(vec2f(f32((k<<1u)&2u),f32(k&2u))*2.-1.,0.,1.);
}
fn resolve(t:texture_2d<f32>,p:vec2f,z:f32,floorBias:f32)->vec3f{
  // Bilateral reconstruction protects a thin wing in front of the mist.
  let sz=vec2i(textureDimensions(t));
  let start=vec2i(floor(p));
  let a=fract(p);
  let sigma=.001+max(.56,z*.065);
  var sum=vec4f(0.);
  for(var i=0;i<4;i++){
    let delta=vec2i(i&1,i>>1);
    let tap=textureLoad(t,clamp(start+delta,vec2i(0),sz-1),0);
    let w=select(1.-a,a,delta==vec2i(1));
    let q=abs(tap.w-min(z,60000.))/sigma;
    sum+=vec4f(tap.xyz,1.)*(w.x*w.y/(1.+q*q));
  }
  return sum.xyz/(sum.w+floorBias);
}
@fragment fn fragment(@builtin(position) at:vec4f)->@location(0) vec4f{
  var p=vec2i(at.xy);
  var depth=depthAt(p);
  var gas=vec3f(0.);
  if(f.planet.z==2. && f.forward.w>.001 && f.channel.w>.001){
    gas=resolve(hotAir,(at.xy-.5*f.up.w-.5)/f.up.w,depth,.019);
    let d=vec2f(gas.x*.69,gas.x)*min(1.34,f.extent.y/978.)*smoothstep(18.,57.,depth);
    let q=nearPixel(vec2i(at.xy+d));
    let test=depthAt(q);
    if(abs(test-depth)<min(2.65,.017*depth)){
       p=q;
       depth=test;
    }
  }
  let samplePoint=vec2f(p)+.5;
  var source=textureLoad(colorMap,p,0).rgb;
  let v=normalize(sight(samplePoint));
  var occ=vec3f(0.);
  if(f.right.w==1.){
    occ=textureLoad(shadeMap,p,0).xyz;
  }else{
    occ=resolve(shadeMap,(at.xy-1.5)*.5,depth,.043);
  }
  var film=0.;
  if(f.forward.w>.001 && depth<10240.){
    let before=textureLoad(surfaceMap,p,0).rgb;
    let sea=water(samplePoint,depth,before);
    // A foreground layer can obscure most of a lake pixel. The optical
    // correction belongs behind it. Limit it around the falls when the
    // post-water pass has deposited spray or opaque aerated water.
    var weight=sea.w;
    if(f.plumeBounds.w>0. && f.branch.x>0.){
      let ray=sight(samplePoint);
      let center=f.plumeBounds.xyz;
      let near=clamp(dot(center,ray)/dot(ray,ray),0.,depth);
      let d=length(center-near*ray)/f.plumeBounds.w;
      if(d<1.){
        // At the brink a few wet triangles plunge into the rock behind
        // the falling sheet. Their depth discontinuities do not cast
        // contact shadows on water that has already left the riverbed.
        let hit=ray*depth+f.eye.xyz;
        let h=hit.y+f.sky.w+dot(hit.xz,hit.xz)/max(1.,2.*f.planet.x);
        let scale=f.planet.x/(f.planet.x+h);
        let s=(dot(f.tributary.xyz,hit)+f.tributary.w+f.branch.w)*scale-f.branch.w;
        let tip=rivers[i32(f.branch.y)+255];
        let x=(dot(f.bankSide.xyz,hit)+f.bankSide.w)*scale-tip.x;
        let y=h-tip.y;
        let along=s-255.*f.branch.x;
        let strip=(1.-smoothstep(tip.z-.8,tip.z+2.,abs(x)))*
          (1.-smoothstep(1.5,6.3,abs(along)))*
          (1.-smoothstep(2.,6.,max(y,-y*.28)));
        let delta=abs(source-before);
        let cover=smoothstep(.012,.242,max(delta.x,max(delta.y,delta.z)));
        let shield=cover*(1.-smoothstep(.8,1.,d));
        weight*=1.-shield;
        occ*=1.-max(strip,shield);
      }
    }
    source=saturate(source+(sea.rgb-before)*weight);
    occ*=1.-.91*sea.w;
    film=sea.w;
  }
  let fog=resolve(hazeMap,(at.xy-.5*f.up.w-.5)/f.up.w,depth,.013);
  let cone=clamp(dot(f.sun.xyz,v),-1.,1.);
  let phase=(1.-.46*.46)*pow(1.+.46*.46-.92*cone,-1.5);
  let luma=dot(source,vec3f(.213,.715,.072));
  let sunColor=mix(vec3f(1.,.49,.25),vec3f(1.,.89,.69),smoothstep(.04,.77,f.sun.y));
  let influence=smoothstep(25.,140.,depth);
  // The shared colour target includes unshadowed additive light,
  // e.g. the engine core. Keep it when shading its recessed housing.
  let light=smoothstep(.65,.974,max(source.r,max(source.g,source.b)));
  let shadow=(occ.x*.94+occ.y*.63)*(1.-light);
  var rgb=pow(source,vec3f(2.2));
  rgb*=exp(-vec3f(1.34,1.11,.95)*shadow);
  // Restore contrast in the middle distance before adding local air.
  let span=f.sun.w*influence*(1.-mix(smoothstep(1500.,7000.,depth),smoothstep(300.,2700.,depth),f.planet.y));
  let lit=smoothstep(.08,.61,luma);
  rgb*=mix(vec3f(.65,.77,.91),vec3f(1.33,1.15,.91),lit)*span+1.-span;
  if(f.planet.z==2. && f.forward.w>.001 && f.channel.w>.001 && film<.99 && depth<950.){
    rgb+=bankHeat(p,sight(samplePoint),depth,source)*f.forward.w*f.channel.w*(1.-film);
  }
  let bounce=pow(f.haze.xyz,vec3f(2.2));
  let fill=mix(vec3f(.105,.158,.192),vec3f(.867,.872,.841),f.storm.y);
  rgb=rgb*(1.-fog.x)+fog.x*bounce*fill;
  let glint=select(sunColor,sunColor*vec3f(1.53,.924,.469),f.planet.z==5.);
  rgb+=(sunColor*fog.y*(.026+.051*phase)+glint*fog.z*.19)*f.sun.w*(1.-.68*f.storm.y);
  if(f.planet.z==2.){
     let smoke=mix(vec3f(.042,.032,.042),vec3f(.354,.311,.304),f.sun.w);
     rgb=mix(rgb,smoke,.731*gas.z);
     rgb=rgb*(1.-.152*gas.y)+vec3f(.364,.047,.008)*gas.y;
  }
  let column=valleyAir(sight(samplePoint)*depth,cone);
  let grey=dot(rgb,vec3f(.213,.715,.072));
  rgb=mix(rgb,vec3f(grey),.41*column.w);
  rgb=mix(rgb,column.rgb,column.w);
  let middle=pow(max(rgb,vec3f(0.)),vec3f(1./2.2));
  let bright=dot(middle,vec3f(.213,.715,.072));
  let airDensity=influence*f.planet.y*(1.-smoothstep(4100.,11000.,f.sky.w));
  let contrast=middle+(middle-.39)*middle*(1.-middle)*(.72-.085*airDensity-.31*column.w);
  let result=mix(vec3f(bright),contrast,1.071-.041*airDensity-.13*column.w);
  return vec4f(mix(source,saturate(result),f.planet.w),1.);
}
`
