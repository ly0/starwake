// A middle distance between the printed albedo and the kilometre-scale
// surface solver. All coordinates are relative to the centre of the body.
// No displacement of the navigational limb or the observer's reference.
export const orbitalStrata = `
// Project each impact onto the local tangent, rather than longitude /
// latitude. Reject centres near a cell's upper and lower faces. Even the
// apron of ejecta remains inside the cell before the next centre takes over.
vec3 impactBasin(vec3 p,vec3 n,vec3 sun,float width,inout float tone){
  vec3 v=fract(p)-.5;
  uvec3 id=uvec3(ivec3(floor(p)));
  uint seed=id.x*23191u+id.y*313373u+id.z*4378531u;
  vec4 stone=stoneHash(seed+uvec4(0u,1u,2u,3u));
  v-=stone.xyz*.069;
  float radius=.068+.164*pow(.5+.5*stone.w,2.1);
  float z=dot(v,n);
  float mask=(1.-smoothstep(.026,.19,abs(z)))*(1.-smoothstep(.16,.59,width/radius));
  if(mask<=.001)return vec3(0.);
  float blur=max(.062,width*.59/radius);
  vec3 off=v-n*z;
  float t=length(off)/radius;
  vec3 unit=off/max(.0001,length(off));
  float outer=1.-smoothstep(1.15,1.48,t);
  float rim=exp(-pow(abs(t-1.)/(.053+blur),2.));
  float roll=(smoothstep(.41,.91,t)-smoothstep(.94,1.07,t));
  float flank=smoothstep(.95,1.17,t)*(1.-smoothstep(1.13,1.45,t));
  float peak=(1.-smoothstep(.062,.32,t))*smoothstep(.135,.19,radius);
  // At low sun the far wall sees the primary before the crater floor.
  float d=dot(n,sun);
  float bearing=dot(unit,sun)/max(.001,sqrt(max(.0,1.-d*d)));
  float chord=sqrt(max(0.,1.-t*t*(1.-bearing*bearing)))-t*bearing;
  float floorLight=smoothstep(.115,.286,max(.0,d)*max(.0,chord));
  float shadow=.63*(1.-floorLight)*(1.-smoothstep(.73,1.,t))*smoothstep(-.13,.12,d);
  tone*=1.+mask*(.31*rim-.074*outer-shadow+.08*flank+.21*peak);
  return mask*(.61*roll-.35*flank-.41*peak)*unit;
}

vec3 provinces(vec3 base,vec3 n,vec3 sight,float km,float weight,out vec3 emission){
  emission=vec3(0.);
  vec3 centre=vec3(76.815,45.79,-128.19)*spin;
  vec3 x=n*rockRadius;
  mat3 axes=mat3(.36,-.8,.48,.8,0.,-.6,.48,.6,.64);
  vec3 p=x/154.+centre;
  vec4 a=stratum(p);
  vec4 b=stratum(axes*p*2.43+centre.yzx);
  vec4 c=stratum(p*5.97+centre.xzy);
  vec4 d=stratum(axes*p*14.3+centre.zyx);
  float f1=1.-smoothstep(11.,42.,km);
  float f2=1.-smoothstep(4.,19.,km);
  float f3=1.-smoothstep(1.4,6.,km);
  // Filter the slopes, never the location of a fracture. Fading individual
  // terms of its centre line would make a fissure crawl during zoom.
  float value=a.w+.434*b.w+.182*c.w+.074*d.w;
  vec3 grad=a.xyz+.73*(b.xyz*axes)*f1+.61*c.xyz*f2+.45*(d.xyz*axes)*f3;
  float ridge=abs(value);
  vec3 slope=grad*(-.149*value/max(ridge,.048+.005*km))*(1.-smoothstep(.23,.84,ridge));
  float tone=1.+.112*a.w+.103*f1*b.w+.079*f2*c.w+.073*f3*d.w;
  vec3 tint=base;
  if(kind==4.||kind==2.){
    // Secondary pits at three spacings. A slight broad-scale warp erodes
    // their rims. The finest field disappears before it can alias.
    vec3 sampleAt=x+vec3(a.w,b.w,c.w)*1.8;
    float pit=1.;
    vec3 bowl=impactBasin(sampleAt/288.+centre,n,toSun,km/288.,pit);
    if(km<14.)bowl+=impactBasin(sampleAt/107.+centre.zxy,n,toSun,km/107.,pit);
    if(km<5.)bowl+=impactBasin(sampleAt/36.+centre.yzx,n,toSun,km/36.,pit);
    float regolith=kind==4.?1.:.42;
    tone*=mix(1.,pit,regolith);
    slope+=regolith*bowl;
    if(kind==4.){
      vec3 iron=mix(vec3(.82,.89,1.),vec3(1.08,.99,.89),smoothstep(-.6,.6,a.w));
      tint=tint*iron+vec3(.026,.023,.021)*(1.-ridge);
    }
  }
  if(kind==2.||kind==3.){
    // Fracture the crust at the boundary of two plates. Use the projected
    // footprint to integrate a subpixel fissure, not a fixed screen line.
    float gap=abs(value-.14);
    float span=.016+.008*km*(.54+min(1.61,length(grad)));
    float seam=(1.-smoothstep(.0,span,gap))*.016/span;
    float lip=exp(-abs(gap-.047)*21.)*f1;
    float fresh=smoothstep(-.39,.52,b.w+.19*c.w+.28*value);
    if(kind==2.){
      float fissure=seam*(.13+fresh*2.95);
      float basalt=smoothstep(.023,.178,base.r-base.b);
      float heat=.017+.69*basalt+.47*smoothstep(-.12,.56,stratum(p*.206+centre.xzy).w);
      float glow=exp(-18.*gap)*(.17+fresh*.21);
      tint*=1.-lip*.26;
      emission=heat*(vec3(1.53,.25,.029)*glow+vec3(3.1,1.03,.094)*fissure+
        vec3(.67,.13,.015)*basalt*basalt*fresh);
    }else{
      float blue=clamp((.44*lip+1.73*seam)*(.36+fresh),.0,1.);
      tint=mix(tint,tint*vec3(.094,.43,.67)+vec3(.007,.048,.093),blue);
      slope+=grad*((value-.14)/max(gap,span))*.17*lip;
      tone+=.056*smoothstep(.03,.22,gap)-.06;
    }
  }
  if(kind==5.){
    vec3 axis=normalize(vec3(cos(7.*spin),.34,sin(7.*spin)));
    float layer=sin(12.1*value+1.8*b.w);
    float bluff=smoothstep(-.14,.38,a.w-c.w*.19);
    tone+=.053*layer*f2*bluff;
    slope+=bluff*f2*grad*.083*layer;
    // Long dunes in the lee of the escarpment.
    float ripples=sin(dot(x,axis)*.31+3.5*b.w+2.2*c.w);
    float sand=(1.-bluff)*f3;
    slope=mix(slope,axis*ripples*.254,sand);
    tone=mix(tone,1.+.055*b.w,sand);
    tint+=sand*vec3(.08,.036,.016);
  }
  vec3 face=normalize(n-(slope-n*dot(slope,n)));
  float cosine=dot(n,toSun), local=dot(face,toSun);
  float sunlit=smoothstep(-.19,.1,cosine);
  float diffuse=(.22+sqrt(max(0.,local)))/(.22+sqrt(max(0.,cosine)));
  float bounce=.91+.09*dot(n,face);
  float light=mix(bounce,clamp(diffuse,.39,1.68),sunlit);
  if(kind==3.){
    float gloss=pow(max(0.,dot(reflect(sight,face),toSun)),48.);
    tint+=vec3(.19,.24,.26)*gloss*sunlit;
  }
  vec3 rock=tint*tone*light;
  // Retain the broad valleys between the sharper, better-lit ridges.
  rock/=1.+.52*max(vec3(0.),rock-.66);
  return mix(base,max(vec3(.006),rock),weight);
}
`
