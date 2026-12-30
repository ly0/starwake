// An optional post-process on the lit planetary image. Full-resolution
// depth comes from the same capture as the water, hull, terrain and
// plants. Preserve the sharp sample until the last compositing pass.
const setup = `
struct Glass{
  // Pixel dimensions, log range, vertical field-of-view tangent.
  view:vec4f,
  // State, time response, aperture number, maximum radius in pixels.
  iris:vec4f,
}
@group(0) @binding(0) var<uniform> g:Glass;
@group(0) @binding(1) var distances:texture_2d<f32>;
fn pixel(p:vec2i)->vec2i{return clamp(p,vec2i(0),vec2i(g.view.xy)-1);}
fn diopter(p:vec2i)->f32{
  let rgb=textureLoad(distances,pixel(p),0).rgb;
  let logZ=dot(rgb,vec3f(16711680.,65280.,255.)/16777215.);
  return 1./max(.56,exp2(g.view.z*logZ)-1.);
}
`

// Depth in inverse metres. Ignore one stray twig across the hairline
// without requiring a wide subject or snapping to the distant sky.
export const measure =
  setup +
  `
@group(0) @binding(2) var<storage,read_write> value:vec4f;
@compute @workgroup_size(1)
fn main() {
  // Tracked eyes and flowers have a known focus plane even if the centre
  // ray slips past the subject. Negative values encode dioptres.
  var targetD=-g.iris.x;
  if(g.iris.x>=0.) {
    let centre=vec2i(g.view.xy*.5);
    let step=max(1,i32(round(g.view.y*.0017)));
    var samples:array<f32,9>;
    for(var i=0;i<9;i++){
      let entry=diopter(centre+vec2i(i%3-1,i/3-1)*step);
      var j=i;
      while(j>0){
        if(samples[j-1]<=entry){break;}
        samples[j]=samples[j-1];
        j--;
      }
      samples[j]=entry;
    }
    // Two thirds of the samples may still be distant when aiming at
    // a slender reed. Hold this plane until continuous AF is selected.
    targetD=samples[6];
    if(g.iris.x>1.5&&value.z>.5){targetD=value.x;}
    if(value.z>.5){targetD=mix(value.x,targetD,g.iris.y);}
  }
  // A 24 mm high sensor, a thin lens at f/N. Equal viewing angles at
  // different resolutions give the same angular circle of confusion.
  let focal=.024/(2.*g.view.w);
  let factor=g.view.y*focal*focal/(.048*g.iris.z*max(.1,1.-focal*targetD));
  value=vec4f(targetD,factor,1.,focal);
}
`

const lens =
  setup +
  `
@group(0) @binding(2) var<storage,read> value:vec4f;
@group(0) @binding(3) var image:texture_2d<f32>;
fn confusion(p:vec2i)->f32{
  return clamp((value.x-diopter(p))*value.y,-g.iris.w,g.iris.w);
}
fn radiance(p:vec2i)->vec3f{
  return pow(textureLoad(image,pixel(p),0).rgb,vec3f(2.2));
}
`

// Preserve both sides of a silhouette at half resolution. The fourth
// lane is an exact integer in binary16 (up to 28 * 8 * 8 + 4), holding
// eighth-pixel radius and the number of contributing subpixels.
export const shrink =
  lens +
  `
@group(0) @binding(4) var front:texture_storage_2d<rgba16float,write>;
@group(0) @binding(5) var rear:texture_storage_2d<rgba16float,write>;
fn encode(c:vec4f,n:f32)->vec4f {
  let v=c/max(n,1.);
  return vec4f(v.rgb,round(v.w*8.)*8.+n);
}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) tid:vec3u){
  if(any(tid.xy>=textureDimensions(front))){return;}
  let p=vec2i(tid.xy);
  var fg=vec4f(0.);
  var bg=vec4f(0.);
  var n=0.;
  for(var j=0;j<4;j++){
    let q=2*p+vec2i(j%2,j/2);
    let r=confusion(q);
    let c=radiance(q);
    if(r< -1.){
      fg+=vec4f(c,-r);
      n+=1.;
    }else{
      bg+=vec4f(c,max(0.,r));
    }
  }
  textureStore(front,p,encode(fg,n));
  textureStore(rear,p,encode(bg,4.-n));
}
`

// Concentric areas of the aperture are proportional to tap count.
// Keep the pattern in lens space so a static exposure has no grain
// from the sampling sequence.
function aperture(count) {
  const points = ['vec2f(0.)']
  for (let j = 1; j < count; j++) {
    const a = Math.PI * (3 - Math.sqrt(5)) * j
    const r = Math.sqrt((j + 0.04) / count)
    points.push(`vec2f(${(r * Math.cos(a)).toFixed(7)},${(r * Math.sin(a)).toFixed(7)})`)
  }
  return `array<vec2f,${count}>(${points.join(',')})`
}
export const scatter = `
struct Glass{view:vec4f,iris:vec4f}
@group(0) @binding(0) var<uniform> g:Glass;
@group(0) @binding(1) var front:texture_2d<f32>;
@group(0) @binding(2) var rear:texture_2d<f32>;
@group(0) @binding(3) var closeBokeh:texture_storage_2d<rgba16float,write>;
@group(0) @binding(4) var farBokeh:texture_storage_2d<rgba16float,write>;
fn radius(w:f32)->f32{return floor(w*.125)*.125;}
fn coverage(w:f32)->f32{return fract(w*.125)*2.;}
const points=${aperture(57)};
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) tid:vec3u){
  let size=textureDimensions(front);
  if(any(tid.xy>=size)){return;}
  let p=vec2i(tid.xy);
  let last=vec2i(size)-1;
  let a=textureLoad(front,p,0);
  let b=textureLoad(rear,p,0);
  // A foreground source reaches *out* over its surroundings. Integrate
  // fractional coverage and distribute its flux over its own disk.
  var fg=vec4f(0.);
  let area=g.iris.w*g.iris.w/57.;
  for(var j=0;j<57;j++){
    let offset=points[j]*g.iris.w;
    let q=p+vec2i(round(.5*offset));
    let tap=textureLoad(front,clamp(q,vec2i(0),last),0);
    if(tap.w==0.){continue;}
    let r=radius(tap.w);
    let weight=coverage(tap.w)*smoothstep(1.,2.78,r)*
      (1.-smoothstep(r-.92,r+.92,length(offset)))*
       min(1.,area/max(.01,r*r));
    fg+=vec4f(tap.rgb,1.)*weight;
  }
  let alpha=min(1.,fg.w);
  textureStore(closeBokeh,p,vec4f(fg.rgb/max(fg.w,1.),alpha));

  // Opposite side of the focus plane. Exclude sharper silhouettes
  // from more distant disks. Fill behind a foreground edge only from
  // visible background samples, never by stretching a near colour.
  var bg=vec4f(b.rgb,1.)*coverage(b.w);
  let under=coverage(a.w)>.01;
  let spread=select(radius(b.w),max(radius(b.w),radius(a.w)),under);
  if(spread>1.){
    for(var j=1;j<57;j++){
      let offset=points[j]*spread;
      let q=p+vec2i(round(.5*offset));
      let tap=textureLoad(rear,clamp(q,vec2i(0),last),0);
      if(tap.w==0.){continue;}
      let apertureR=radius(tap.w);
      let enters=1.-smoothstep(apertureR-.95,apertureR+1.14,length(offset));
      let weight=coverage(tap.w)*select(enters,max(0.21,enters),under);
      bg+=vec4f(tap.rgb,1.)*weight;
    }
  }
  textureStore(farBokeh,p,vec4f(bg.rgb/max(1.,bg.w),min(1.,bg.w)));
}
`

export const develop =
  lens +
  `
@group(0) @binding(4) var closeBokeh:texture_2d<f32>;
@group(0) @binding(5) var farBokeh:texture_2d<f32>;
@group(0) @binding(6) var soft:sampler;
@vertex fn vertex(@builtin(vertex_index) id:u32)->@builtin(position) vec4f{
  return vec4f(vec2f(f32((id<<1u)&2u),f32(id&2u))*2.-1.,0.,1.);
}
@fragment fn fragment(@builtin(position) at:vec4f)->@location(0) vec4f{
  let p=vec2i(at.xy);
  let uv=at.xy/(2.*vec2f(textureDimensions(closeBokeh)));
  let front=textureSampleLevel(closeBokeh,soft,uv,0.);
  let rear=textureSampleLevel(farBokeh,soft,uv,0.);
  let r=confusion(p);
  let c=textureLoad(image,p,0);
  if(abs(r)<=1.&&front.w<.00001){return c;}
  let sharp=pow(c.rgb,vec3f(2.2));
  let distant=rear.rgb/max(.0001,rear.w);
  var plate=mix(sharp,distant,smoothstep(1.,3.25,abs(r))*smoothstep(.01,.23,rear.w));
  // Fully occluded background contributes no unsupported colour.
  let near=front.rgb/max(.0001,front.w);
  let fill=select(front.w,max(front.w,1.-smoothstep(.01,.22,rear.w)),r< -2.8&&front.w>.01);
  let rgb=mix(plate,near,fill);
  return vec4f(pow(max(vec3f(0.),rgb),vec3f(1./2.2)),1.);
}
`
