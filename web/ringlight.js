// Dust scatters and attenuates starlight. Only the solid sphere
// determines the geometric horizon. Work in planet radii after
// subtracting the orbital centre in double precision.
export function dustBands(q, enabled) {
  if (!enabled || q.type !== 'planet') return 0
  if (q.terrain === 1) return 0.925
  if (q.terrain === 6) return 0.78
  return 0
}
export function reach(q, dust) {
  if (!dust) return q.half * (q.type === 'star' ? 6.3 : 1.41)
  const outer = Math.sin(q.half) * 2.22
  return outer >= 1 ? Math.PI : Math.asin(outer)
}
export const ringLight = `
uniform float dust,sourceRadius;
uniform sampler2D strata;

// A radial pixel footprint may straddle hundreds of narrow ringlets.
// Use area-averaged transmission for distant features, true optical depth
// for the near edge. Mapping the tangent plane works from either side.
vec4 columnAt(float r,float footprint) {
  float u=(r-1.23)/.98;
  float lod=clamp(log2(max(1.,footprint*(4096./.98))),0.,10.);
  vec4 c=textureLod(strata,vec2(u,.5),lod);
  float tau=mix(c.r*3.,-log(max(.01,1.-c.a)),smoothstep(.0003,.02,footprint));
  return vec4(tau*dust,c.gba);
}
float shadeFromRings(vec3 n,vec3 pole){
  float d=dot(toSun,pole);
  if(dust<=0.||abs(d)<.0001)return 1.;
  float t=-dot(n,pole)/d;
  if(t<=0.)return 1.;
  vec3 p=n+t*toSun;
  float r=length(p);
  if(r<=1.23||r>=2.21)return 1.;
  // Integrate the shadow over the projected solar aperture. A finite
  // primary softens the narrowest lanes on the planet below.
  float spread=2.*sourceRadius*t/max(abs(d),.015);
  float width=max(aa/max(.22,abs(d)),spread);
  float tau=columnAt(r,width).r;
  float through=exp(-tau/max(.012,abs(d)));
  return mix(.28,1.,through);
}

// Plane-parallel single scattering. mu is the outgoing direction
// cosine, sun the incident one. The equal-cosine transmission limit is
// continuous and avoids cancellation near opposition.
float radiance(float tau,float mu,float sun,float eta,float transmission){
  float source=exp(-tau/sun);
  if(eta>=0.)return sun*(1.-source*transmission)/(sun+mu);
  if(abs(sun-mu)<.003*max(sun,mu)){
    float d=2.*tau/(sun+mu);
    return d*exp(-d);
  }
  return sun*(source-transmission)/(sun-mu);
}
vec4 overRings(vec4 disk,vec3 dir,vec3 contact,vec3 pole,float cosine,float depth) {
  float nd=dot(pole,dir);
  if(dust<=0.||abs(nd)<1.e-6)return disk;
  float t=-dot(contact,pole)/nd;
  #ifdef STARWAKE_ORTHOGRAPHIC
  // Parallel rays come from infinity. There is no near clip at the
  // observer and no distance scaling of the sensor pixel footprint.
  float scale=1.;
  #else
  if(t*radius+cosine<=0.)return disk;
  float scale=max(.001,t*radius+cosine);
  #endif
  if(cosine>0.&&depth>=0.&&t>=-sqrt(depth))return disk;
  vec3 radial=contact+dir*t;
  float ratio=length(radial);
  if(ratio<=1.23||ratio>=2.21)return disk;
  float nl=dot(pole,toSun);
  float mu=max(.009,abs(nd)),sun=max(.006,abs(nl));
  // Foreshortening only broadens the radial footprint along the
  // compressed axis of the ellipse.
  float foreshorten=dot(dir,radial)/(mu*ratio);
  float width=aa*scale*sqrt(1.+foreshorten*foreshorten);
  vec4 column=columnAt(ratio,width);
  float tau=column.r;
  if(tau<=.0001)return disk;
  float transmission=exp(-tau/mu);
  float alpha=1.-transmission;
  float gap=length(cross(radial,toSun));
  float axis=dot(radial,toSun);
  float blur=max(.0003,min(.25,abs(axis)*sourceRadius+aa*.82));
  float shade=axis<0.?smoothstep(1.-blur,1.+blur,gap):1.;
  shade*=shadowLight(radial);

  float alignment=clamp(dot(dir,toSun),-1.,1.);
  float back=pow(max(.0,-alignment),10.);
  float forward=pow(max(.0,alignment),23.);
  float single=max(0.,radiance(tau,mu,sun,-nl*nd,transmission))/max(.0001,alpha);
  float multiples=.082*sun*(1.-exp(-tau*1.4));
  float energy=(single*(.99+.14*back+.73*forward)+multiples)*shade;
  // Warm silicates in the faint inner veil and a colder ice-rich outer
  // ring. Diffuse light reflected by the globe keeps its shadow legible.
  vec3 ice=mix(vec3(.99,.747,.535),vec3(.86,.953,1.),column.g);
  vec3 albedo=ice*(.54+.73*column.b);
  float bounce=max(.0,.55+.45*axis/ratio)/(ratio*ratio);
  vec3 glow=(.043+.058*shade)*ice+(.053+.145*bounce)*ink;
  vec3 tint=glow+albedo*sqrt(max(0.,energy))*.973;
  float opacity=disk.a*transmission+alpha;
  return vec4((tint*alpha+disk.rgb*disk.a*transmission)/max(.0001,opacity),opacity);
}
`
