// Use the orthographic sun camera that shaded the visible trees.
// Sample at native resolution around the eye. The packed rows enter WebGPU
// top first and the source shadow map uses a bottom-left origin.
import { smooth } from './geodesy.js'
export function groveTarget(device, w, h, wooded, high = true) {
  const extent = wooded ? (high ? 640 : 512) : 1
  return device.createTexture({
    label: 'Light through the forest',
    size: [Math.min(extent, w), Math.min(extent, h)],
    format: 'rgba8unorm',
    usage:
      GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  })
}

export function groveFrame(renderer, target, light, c, at, h, cam, frame, start) {
  frame[start + 12] = 0
  if (
    target.width < 128 ||
    target.height < 128 ||
    !renderer.shadowMap.enabled ||
    !light?.castShadow ||
    !light.visible ||
    !light.shadow.map?.depthTexture ||
    frame[21] <= 0.015 ||
    h > 3200
  )
    return
  const map = light.shadow.map
  const depth = map.depthTexture
  const { width: w, height: t } = target
  if (w + 34 > map.width || t + 34 > map.height || !renderer.properties.has(depth)) return
  const source = renderer.properties.get(depth).__webglTexture
  if (!source) return
  const level = h - c.level(at)
  const above = level + cam.position.y
  const strength =
    smooth((frame[21] - 0.015) / 0.143) * (1 - smooth((above - 28) / 51)) * (1 - smooth((h - 2350) / 820))
  if (strength <= 0) return
  // Centre a native-resolution window on the camera, snapped to whole
  // shadow texels. At high quality, 640 texels cover 109 m of a 350 m
  // map. Smaller windows feather the beam near the map boundary. Keep the 17-texel overhang taps
  // inside the source map when the camera pulls back past the trees.
  const m = light.shadow.matrix.elements
  const eye = cam.position
  function windowStart(i, size, span) {
    const centre = m[i] * eye.x + m[4 + i] * eye.y + m[8 + i] * eye.z + m[12 + i]
    return Math.max(17, Math.min(size - span - 17, Math.round(centre * size - span * 0.5)))
  }
  const x = windowStart(0, map.width, w),
    y = windowStart(1, map.height, t)
  for (let i = 0; i < 4; i++) {
    frame[start + i] = (m[i * 4] * map.width) / w
    frame[start + 4 + i] = (-m[i * 4 + 1] * map.height) / t
    frame[start + 8 + i] = m[i * 4 + 2]
  }
  frame[start + 3] -= x / w
  frame[start + 7] += 1 + y / t
  frame[start + 12] = strength
  frame[start + 13] = level
  frame[start + 14] = light.shadow.camera.far - light.shadow.camera.near
  frame[start + 15] = light.shadow.intensity
  return { source, target, x, y }
}

// The forest uses a 350 m shadow frustum. Compare neighbouring
// blockers about 1.9 m and 4.1 m away to favour gaps near a crown.
// Only this pass uses the third byte for cover. Screen and bed depths
// continue to cross the same bridge at 24 bits.
export const grovePacking = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D source;
uniform ivec2 offsetPixel;
out vec4 color;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy) + offsetPixel;
  float depth = texelFetch(source, p, 0).r;
  const ivec2 offset[8] = ivec2[8](
    ivec2(-11, 0), ivec2(11, 0), ivec2(0, -11), ivec2(0, 11),
    ivec2(-17,-17), ivec2(17,-17), ivec2(-17,17), ivec2(17,17)
  );
  float overhang = 0.;
  for (int j = 0; j < 8; j++) {
    float d = depth - texelFetch(source, p + offset[j], 0).r;
    overhang += smoothstep(.004, .013, d);
  }
  uint z = uint(round(depth * 65535.));
  color = vec4(vec2(uvec2(z >> 8u, z & 255u)) / 255., min(1., overhang * .205), 1.);
}`

export const groveFields = `
  groveX:vec4f, groveY:vec4f, groveZ:vec4f, grove:vec4f,
`
export const groveProbe = `
@group(0) @binding(11) var groveDepth:texture_2d<f32>;
// Compare each depth before filtering. Interpolated depth would bridge
// over a gap between two branches. Two bytes resolve about 12 mm.
fn lightPoint(q:vec4f)->vec3f{
  return vec3f(dot(q,f.groveX),dot(q,f.groveY),dot(q,f.groveZ));
}
fn groveEnergy(uv:vec2f,z:f32)->f32{
  // Center a gather on the four requested texels. At a texel center,
  // the texture unit can round across a boundary while fract rounds
  // the other way. One wrong corner would expose the next branch.
  let size=vec2f(textureDimensions(groveDepth));
  let pixel=uv*size-.5;
  let cell=(floor(pixel)+1.)/size;
  let gaps=textureGather(2,groveDepth,linearRepeat,cell);
  let r=textureGather(0,groveDepth,linearRepeat,cell);
  let g=textureGather(1,groveDepth,linearRepeat,cell);
  let d=(z-(r*256.+g)/257.)*f.grove.z;
  let shade=smoothstep(vec4f(.045),vec4f(.27),d);
  let st=fract(pixel);
  let energy=(1.-shade)*(.054+2.84*gaps*gaps);
  return mix(mix(energy.w,energy.z,st.x),mix(energy.x,energy.y,st.x),st.y);
}
fn aperture(shadow:vec3f)->vec2f{
  let edge=max(abs(shadow.x-.5),abs(shadow.y-.5));
  if(edge>=.493 || shadow.z<=0. || shadow.z>=1.){return vec2f(1.,0.);}
  return vec2f(groveEnergy(shadow.xy,shadow.z),1.-smoothstep(.42,.485,edge));
}
`
export const groveLight =
  groveProbe +
  `
struct GrovePath {
  origin:vec3f,
  rayDelta:vec3f,
  start:f32,
  upper:f32,
  count:i32,
  stride:f32,
  height:f32,
  up:f32,
  base:vec2f,
  mistStep:vec2f,
  drift:vec2f,
}
fn fullGrove(g:GrovePath)->bool{
  // The light projection is affine. If both endpoints lie inside
  // the full-strength region, every sample has unit edge weight.
  // Leave a margin for rounding at both the border and depth planes.
  let tip=g.origin+g.upper*g.rayDelta;
  let reach=max(abs(g.origin-.5),abs(tip-.5));
  return all(reach<vec3f(.419,.419,.499));
}
fn firstGroveSample(g:GrovePath)->i32{
  // Zero weight up to 85 cm. Leave a centimetre of rounding margin
  // and keep the sampling grid fixed when the first segment changes.
  return max(0,i32(ceil((.84-g.start)/g.stride)));
}
fn lastGroveSample(g:GrovePath)->i32{
  // Once a ray passes the far edge of the feathered window its
  // contribution stays zero. Preserve the original step and last
  // segment length. Ignore nearly parallel planes.
  let span=vec3f(.486,.486,.501)-sign(g.rayDelta)*(g.origin-.5);
  let rate=abs(g.rayDelta);
  let stop=select(vec3f(g.upper),span/max(rate,vec3f(.000001)),rate>vec3f(.000001));
  let end=clamp(min(min(stop.x,stop.y),stop.z),g.start,g.upper);
  return min(g.count,i32(ceil((end-g.start)/g.stride)));
}
fn integrateGrove(g:GrovePath, inside:bool)->vec2f{
  var mass=0.;
  var lit=0.;
  var through=1.;
  // Optical depth of the moist air above the scattering point.
  // At low sun angles more light is lost before it reaches the gaps.
  let slant=.016/max(.22,f.sun.y);
  let first=firstGroveSample(g);
  var last=g.count;
  if(!inside){last=lastGroveSample(g);}
  for(var j=first;j<last;j++){
    // Keep the sample locations fixed when an animal crosses a ray.
    // Only the length of the last segment changes with the surface.
    let t=g.start+f32(j)*g.stride;
    let size=max(0.,min(g.stride,g.upper-t));
    let q=g.origin+t*g.rayDelta;
    var sun:vec2f;
    if(inside){
      sun=vec2f(groveEnergy(q.xy,q.z),1.);
    }else{
      sun=aperture(q);
    }
    let h=g.height+g.up*t;
    let mist=textureSampleLevel(weather,linearRepeat,(g.base+t*g.mistStep+g.drift)/64.,0.).rg;
    let plume=.32+1.27*smoothstep(.17,.86,mist.x*.75+mist.y*.48);
    let ground=(1.-smoothstep(6.,28.,h))*(.56+.44*smoothstep(.5,4.,h));
    let w=size*.0058*smoothstep(.85,13.8,t)*ground*sun.y*plume*(1.-smoothstep(21.,45.,t));
    // Front to back, in metres. Each segment receives only light that
    // survived the sun path and the shorter path back to the eye.
    // For small optical depths tau/(1+tau/2) matches 1-exp(-tau)
    // to second order and stays bounded for the largest march step.
    let tau=w*2.85;
    let intercepted=through*tau/(1.+.5*tau);
    through-=intercepted;
    let gap=max(0.,sun.x-1.16);
    let beam=gap*gap+.041*sun.x;
    let canopy=1./(1.+slant*max(0.,19.-h));
    mass+=w;
    lit+=intercepted*beam*canopy*.582;
  }
  return vec2f(mass,lit);
}
fn canopyAir(dir:vec3f, distance:f32)->vec2f{
  if(f.grove.x<=0.){return vec2f(0.);}
  // Stay inside the layer and stop at the first opaque surface.
  let height=f.grove.y+f.eye.y;
  var start=0.;
  var upper=min(45.,distance);
  if(height>28.){
    if(dir.y>=0.){return vec2f(0.);}
    start=(28.-height)/dir.y;
  }else if(dir.y>0.){
    upper=min(upper,(28.-height)/dir.y);
  }
  if(upper<=max(start,.85)){return vec2f(0.);}
  let origin=lightPoint(vec4f(f.eye.xyz,1.));
  let rayDelta=lightPoint(vec4f(dir,0.));
  let scale=vec2f(textureDimensions(groveDepth));
  // Sample at sub-texel intervals in the bright forward lobe.
  // Use longer steps to the sides where scattering is weak.
  let facing=max(0.,dot(dir,f.sun.xyz));
  // Bound the work at grazing angles without changing the sample
  // positions when the silhouette moves in and out of the column.
  let high=f.up.w<3.;
  let across=mix(.69,1.66,smoothstep(.12,.7,facing));
  let rate=min(select(3.2,6.4,high),max(select(1.5,2.65,high),across*length(rayDelta.xy*scale)));
  let stride=1./rate;
  let count=i32(ceil((upper-start)*rate));
  let drift=f.haze.w*vec2f(.51,-.14);
  let base=f.site.xy+f.eye.x*f.site.zw+f.eye.z*f.basis.xy+(f.eye.y+f.sky.w)*f.basis.zw;
  let mistStep=dir.x*f.site.zw+dir.z*f.basis.xy+dir.y*f.basis.zw;
  let path=GrovePath(origin,rayDelta,start,upper,count,stride,height,dir.y,base,mistStep,drift);
  var column:vec2f;
  // Use constant arguments so the inner loop can omit the edge tests.
  // On small shadow windows neighbouring rays often straddle
  // the border. Keep them in the same loop instead of running both.
  // The cutoff only selects a loop. Both integrate the same samples.
  if(all(scale>=vec2f(576.,448.)) && fullGrove(path)){
    column=integrateGrove(path,true);
  }else{
    column=integrateGrove(path,false);
  }
  let mass=column.x;
  let lit=column.y;
  let opacity=(1.-exp(-mass*f.grove.x))*smoothstep(2.,5.,distance);
  let sky=cloudLight(f.eye.xyz, max(0.,f.sky.w+f.eye.y));
  // Forward scattering brightens the gaps facing the daylight.
  // Limit the response when a long, unobstructed shaft fills the view.
  let phase=.24+.54*pow(1.-.87*facing,-1.5)+24.*pow(facing,4.6);
  let ray=phase*sky*f.grove.w*lit*f.grove.x;
  let response=1.-exp(-ray*(.41+1.03*smoothstep(.009,.054,lit)));
  return vec2f(opacity*.231,response*1.62);
}
`
