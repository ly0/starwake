// The marine contact fields end at float 236 in both light passes.
// Keep the sun projections in a common aligned tail of their uniforms.
export const beamStart = 160 + 4 + 18 * 4
export const beamFields = `
  beamX:vec4f,
  beamY:vec4f,
  beamPower:vec4f,
`

// RG on the left is the bottom and first cloud slab, RG on the right
// the two upper slabs. Both are in the same unrotated light frame.
export const sunColumn = (binding, sampler) => `
@group(0) @binding(${binding}) var sunFields:texture_2d<f32>;
fn cloudLight(pos:vec3f,level:f32)->f32{
  if(f.beamPower.x<=0.||level>=6950.){return 1.;}
  let point4=vec4f(pos,1.);
  let uv=vec2f(dot(f.beamX,point4),dot(f.beamY,point4));
  let edge=max(abs(uv.x-.5),abs(uv.y-.5));
  if(edge>=.495){return 1.;}
  let p=uv*vec2f(.5,1.);
  let low=textureSampleLevel(sunFields,${sampler},p,0.).rg;
  var loss=mix(low.r,low.g,clamp((level-3000.)/750.,0.,1.));
  if(level>3750.){
    let high=textureSampleLevel(sunFields,${sampler},p+vec2f(.5,0.),0.).rg;
    loss=mix(loss,high.r,clamp((level-3750.)/1000.,0.,1.));
    loss=mix(loss,high.g,clamp((level-4750.)/1000.,0.,1.));
    loss*=1.-smoothstep(5750.,6950.,level);
  }
  return 1.-loss*(1.-smoothstep(.39,.495,edge))*f.beamPower.x;
}
`
