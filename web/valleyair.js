// The short march resolves local weather and occlusion. Integrate the
// remaining molecular and aerosol path in linear light at surface depth.
// The camera and the end of the ray share the same local tangent frame.
export const aerialPerspective = `
fn valleyAir(delta:vec3f, facing:f32)->vec4f{
  let d=length(delta);
  if(d<=45. || d>=24600. || f.planet.y<=.001 || f.sky.w+f.eye.y>=12500.){return vec4f(0.);}
  let radius=max(1.,f.planet.x);
  let origin=f.eye.xyz;
  let mid=origin+.5*delta;
  let end=origin+delta;
  let radial=vec3f(dot(origin.xz,origin.xz),dot(mid.xz,mid.xz),dot(end.xz,end.xz))*(.5/radius);
  let height=max(vec3f(0.),vec3f(origin.y,mid.y,end.y)+f.sky.w+radial);
  // Simpson weights for the density at each end and at mid-path.
  let damp=vec3f(1.,4.,1.)/6.;
  let dust=dot(exp(-height/870.),damp);
  let gas=dot(exp(-height/6100.),damp);
  let lower=1.-smoothstep(3100.,12500.,height.x);
  let front=smoothstep(45.,455.,d)*lower*f.planet.y;
  let fog=(.000095*dust+.000029*gas)*front;
  // Hand off to overland() on the long path to the limb, where
  // terrain has already converged on the colour of the sky.
  let alpha=(1.-exp(-min(d,10700.)*fog))*(1.-smoothstep(7900.,24600.,d));
  // Use the actual horizon and zenith colours. Retain warm sulphur,
  // incandescent ash and sunset tones instead of a fixed blue overlay.
  let sea=f.planet.z==7. || f.planet.z==0. || f.planet.z==3.;
  let noon=smoothstep(.0,.52,f.sun.y);
  let hue=mix(f.haze.rgb,f.sky.rgb,.17+.28*(1.-noon));
  let cool=mix(hue,hue*vec3f(.936,.982,1.054),select(.0,noon,sea));
  let halo=pow(clamp(facing,0.,1.),5.5);
  let aureole=mix(vec3f(1.,.60,.34),vec3f(1.,.96,.87),noon)*f.sun.w;
  let light=mix(cool,aureole,halo*.52*(1.-f.storm.y));
  let fill=mix(.32,.88,smoothstep(160.,3400.,d))*(.52+.48*noon+.28*halo);
  return vec4f(pow(max(light,vec3f(0.)),vec3f(2.2))*fill,alpha);
}
`
