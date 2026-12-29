// Flight view of the sunlit arc above a rocky world. Distances here are
// in planet radii. The radio and survey instruments still draw their own
// calibrated discs with the same tangent radius.
export const upperAir = `
uniform float stellarAngle;
uniform vec3 stellarHue;
uniform highp sampler3D airNoise;
float densityAt(vec3 p) { return texture(airNoise,p).r-.5; }
float bank(vec3 n) {
  vec3 q=n*vec3(.93,1.36,1.1);
  float low=densityAt(q*.195);
  q.y+=low*.078;
  float a=densityAt(q*.51);
  q.x+=a*.04;
  float b=densityAt(q*1.34);
  float c=densityAt(q*4.1);
  return smoothstep(-.09,.36,low*.41+a*.52+b*.33+c*.19);
}
vec4 skyward(vec4 ground, float r, vec3 n, vec3 d){
  float sunward=dot(n,toSun);
  float mu=clamp(dot(d,toSun),-1.,1.);
  float tangent=sqrt(max(0.,1.-r*r));
  float rock=1.-smoothstep(1.-aa,1.+aa,r);
  // On the far side of an eclipse, the ground receives only the
  // reflected component. Keep molten channels and shore lights.
  float dark=1.-smoothstep(-.18,.2,sunward);
  float sea=(kind==0.||kind==7.)?1.:0.;
  float desert=kind==5.?1.:0.;
  float fire=kind==2.?1.:0.;
  float glow=fire*clamp((ground.r-ground.b)*5.,0.,1.);
  vec3 lit=ground.rgb;
  vec3 shade=(vec3(.006,.017,.036)+lit*vec3(.34,.451,.59))*(.8+.2*tangent);
  float glint=smoothstep(.19,.58,max(lit.r,lit.g))*sea;
  lit=mix(lit,shade,dark*(1.-max(glow,glint)));
  // View and light columns are different. A grazing ray can see
  // illuminated dust high above a surface that is already in shadow.
  vec3 source=pow(max(lit,0.),vec3(2.2));
  float height=clamp(10.4/max(rockRadius,1.),.00058,.00245);
  height*=1.+.38*desert+.18*sea;
  float top=1.+height*13.;
  if(r>top+height*19.)return vec4(0.);
  vec3 impact=r<1.?n+d*tangent:n*r;
  vec3 high=impact-d*sqrt(max(0.,1.+height*4.-r*r));
  float cloud=bank(high);
  float edge=sqrt(max(0.,top*top-r*r));
  float nearT=-min(edge,sqrt(max(0.,1./(radius*radius)-r*r)));
  float farT=r<1.?-tangent:edge;
  float dt=max(0.,farT-nearT)*.125;
  vec3 path=vec3(1.);
  vec3 light=vec3(0.);
  vec3 scatter=mix(vec3(.038,.113,.27),vec3(.076,.123,.198),desert);
  vec3 dust=mix(vec3(.025,.025,.023),vec3(.122,.089,.06),desert);
  scatter*=air;
  dust*=air;
  float forward=1./max(.022,1.-.984*mu);
  float rayPhase=.54*(1.+mu*mu);
  float dustPhase=min(13.,.075*forward*sqrt(forward));
  float sunSize=max(.0015,stellarAngle);
  vec3 warm=mix(vec3(1.),stellarHue,.41);
  float sunVisible=shadowLight(n);
  for(int i=0;i<8;i++){
    vec3 x=impact+d*(nearT+(float(i)+.5)*dt);
    float rr=dot(x,x);
    float h=max(0.,(rr-1.)*.5);
    float z=dot(x,toSun)*inversesqrt(rr);
    float dip=sqrt(2.*h);
    float exposed=smoothstep(-sunSize,sunSize,z+dip);
    float a=exp(-h/height);
    float b=a*a;
    vec3 ext=scatter*a+dust*b;
    vec3 transmit=exp(-ext*(dt/height));
    float zenith=max(0.,z);
    float airMass=1.7/(zenith+sqrt(zenith*zenith+1.78*height));
    // Across the tangent the column first descends into denser air.
    float low=min(0.,z);
    airMass*=exp(min(5.,.46*low*low/height));
    vec3 beam=exp(-airMass*ext)*(exposed*sunVisible)*warm;
    vec3 albedo=(scatter*(a*rayPhase)+dust*(b*dustPhase))/max(ext,vec3(.0000001));
    vec3 sky=beam*albedo*.62+vec3(.005,.018,.052)*smoothstep(-.22,.14,z);
    light+=path*sky*(1.-transmit);
    path*=transmit;
  }
  float opacity=1.-dot(path,vec3(.25,.6,.15))*(1.-rock);
  float glowRay=exp(-abs(r-1.)/(height*8.8))*(1.-smoothstep(top,top+height*18.,r));
  float inner=smoothstep(.24,1.,r);
  float dusk=smoothstep(-.44,.09,sunward);
  vec3 twilight=vec3(.025,.078,.174)*pow(inner,4.)*mix(.05,1.,dusk)*rock;
  float highLight=smoothstep(-.21,.0,dot(high,toSun));
  vec3 penumbra=(vec3(.009,.031,.079)+vec3(.081,.096,.144)*highLight)*mix(.27,1.,dusk);
  float front=1.-smoothstep(1.,1.+height*3.,r);
  penumbra*=cloud*front*air*smoothstep(.69,1.,r);
  light+=penumbra;
  light*=mix(1.,.78+cloud*.4,smoothstep(.9,1.,r));
  vec3 halo=vec3(.036,.126,.213)*glowRay*mix(.042,1.,dusk*dusk);
  vec3 outLight=source*path*rock+light*primaryGain+(twilight+halo)*air;
  opacity=max(opacity,glowRay*.32);
  // Preserve hue and cloud relief over the subsolar ocean. Blend
  // transmittance in linear light before compressing the highlights.
  vec3 hdr=max(outLight/max(.0001,opacity),0.);
  float peak=max(hdr.r,max(hdr.g,hdr.b));
  if(peak>.68)hdr*=(.68+.25*(1.-exp(-4.*(peak-.68))))/peak;
  return vec4(pow(hdr,vec3(1./2.2)),opacity);
}
`
