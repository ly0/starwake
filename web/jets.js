// The optical surface of a giant is its reference cloud top. Flow is
// evaluated in the tilted body frame, in kilometres, at one catalogue
// epoch. No UV seam and no dependence on viewing time or the gate vector.
export const jetShader = `
vec3 eddy(vec3 x,vec3 axis){
  // A succession of smooth shears along the horizontal plane turns noise
  // into jets and old vortex sheets. No filtered positions feed a finer map.
  vec3 flow=cross(axis,sin(x)+.53*cos(x.yzx-x.zxy));
  return flow;
}
// Damped rotation about a local atmospheric column. Window each cell
// before its boundary, then stagger neighbouring pressure scales so that
// filaments can feed a second storm without a seam.
vec3 cyclone(vec3 p,vec3 axis,float cell,vec3 origin){
  vec3 uv=p/cell+origin;
  vec3 v=fract(uv)-.5;
  vec3 axisPart=axis*dot(v,axis);
  vec3 t=v-axisPart;
  float d=dot(t,t)+.57*dot(axisPart,axisPart);
  float weight=1.-smoothstep(.023,.246,dot(v,v));
  vec3 h=fract(floor(uv)*vec3(.1031,.11369,.13787));
  h+=dot(h,h.yzx+19.19);
  float code=fract((h.x+h.y)*h.z);
  float a=4.72*weight*exp(-13.6*d)*(.72+code*.37)*(code>.44?1.:-1.);
  return p+cell*(cross(axis,t)*sin(a)+t*(cos(a)-1.));
}
vec3 jets(vec3 m,vec3 albedo,float km,float evening){
  vec3 seed=vec3(36.71,24.19,61.83)*spin;
  float R=rockRadius;
  float east=m.y*1.26+.017*sin(43.*m.y+spin*16.);
  vec3 n=vec3(m.x*cos(east)+m.z*sin(east),m.y,m.z*cos(east)-m.x*sin(east));
  vec3 baseFlow=n*R;
  vec3 p=cyclone(baseFlow,n,R*.103,seed.xzy);
  vec4 pressure=vapour(n*26.+seed.zxy,km*64./R);
  float shear=R*.022;
  p+=eddy(p/shear+seed,n)*shear*.37;
  p+=eddy(p/shear*2.46+seed.zxy,n)*shear*.119;
  vec4 band=vapour(p*(65./R)+seed.yzx,km*132./R);
  float jet=sin(p.y*172./R+seed.y+band.w*2.4);
  float lane=sin(p.y*338./R+seed.z+band.y*2.3);
  float power=1.-smoothstep(.005,.023,aa);
  float lit=.23*jet+.11*lane+.47*pressure.z+.82*band.x;
  float strength=1.-smoothstep(.00067,.0103,aa);
  float towers=.0, sheet=0., cells=0., glow=0.;
  if(km<450.&&strength>0.){
    p=cyclone(p,n,1610.,seed.zxy);
    p+=eddy(p*.00293+seed.yzx,n)*137.;
    p+=eddy(p*.00676+seed.zxy,n)*46.;
    // Winding the streamlines can compress a noise cell by a factor of
    // tens. Filter in the advected coordinates at every scale.
    float width=max(km,max(length(dFdx(p)),length(dFdy(p))));
    vec4 plume=vapour(p*.00433+seed,width*.0054);
    vec4 rolls=vapour(p*.0097+seed.zxy,width*.0121);
    float storm=.54*band.z+.68*plume.w+.52*rolls.y;
    towers=smoothstep(.09,.49,storm);
    sheet=.64*plume.z+.45*rolls.x;
    if(km<63.&&cloudDeck.w>.5){
      vec3 cap=baseFlow+eddy(baseFlow*.011+seed,n)*70.;
      p=mix(p,cap,.56);
      p=cyclone(p,n,439.,seed.xyz);
      p+=eddy(p*.0227+seed.zxy,n)*14.;
      p+=eddy(p*.0578+seed.yzx,n)*6.;
      width=max(km,max(length(dFdx(p)),length(dFdy(p))));
      vec4 froth=vapour(p*.039+seed,width*.049);
      vec4 capIce=vapour(cap*.024+seed.zxy,km*.047);
      float wave=plume.x+.59*rolls.x+.28*froth.w+.21*band.y;
      float front=exp(-abs(wave+.064)*19.);
      cells=froth.z*.51+froth.y*.18+.32*front+.3*capIce.z;
      towers+=.34*smoothstep(.22,.42,storm+froth.y*.35);
      if(km<12.){
        p+=eddy(p*.174+seed,n)*2.13;
        vec4 anvil=vapour(p*.135+seed.yzx,width*.215);
        cells+=anvil.y*.27+.16*vapour(cap*.13+seed,km*.28).x;
        glow=smoothstep(.5,.68,storm+.62*anvil.w+.24*froth.x);
      }
    }
  }
  bool blue=kind>4.;
  vec3 ice=blue?vec3(.48,.74,.94):vec3(.96,.78,.6);
  vec3 upper=blue?vec3(.82,.974,1.):vec3(1.,.944,.87);
  float strata=clamp(.34+.56*lit+.91*sheet+.7*cells+.24*towers,0.,1.);
  vec3 weatherColour=albedo*(.61+.52*strata)+ice*(.17*strata+.132*towers);
  weatherColour+=upper*(.15*cells+.059*sheet+.05*lit)*strength;
  vec3 cloud=max(vec3(.015),mix(albedo,weatherColour,power));
  // Reconstruct slopes directly from the sheared cloud tops. Project
  // the sun into the same tilted frame. A second pattern fixed to the
  // camera would slide across a cyclone when the observer turns.
  if(cloudDeck.w>.5&&strength>0.){
    vec3 beam=vec3(toSun.x*cos(tilt)-toSun.y*sin(tilt),
                   toSun.x*sin(tilt)+toSun.y*cos(tilt),toSun.z);
    float top=lit*.39+sheet*.71+cells*.56+towers*.81;
    vec3 u=dFdx(m)*R,v=dFdy(m)*R;
    vec3 a=cross(v,m),b=cross(m,u);
    float det=dot(u,a);
    float height=mix(13.,91.,smoothstep(3.,150.,km));
    vec3 g=(dFdx(top)*a+dFdy(top)*b)*(height*det/max(.001,det*det));
    float delta=dot(normalize(m-g*.64),beam)-dot(m,beam);
    float edge=.15*clamp(top,-.74,1.)+.34*clamp(delta,-.57,.57);
    cloud*=1.+strength*evening*edge;
    cloud+=upper*strength*evening*.115*max(0.,edge+sheet*.56);
  }
  // Muted blue scattered light in the dark belts. Faint isolated anvils,
  // never a surface beacon or a second set of city lights.
  float twilight=1.-evening;
  cloud+=twilight*power*(.08+strength*.5)*(.08+strata*.38+towers*.63)*ice;
  cloud+=twilight*strength*(.23*towers+.89*glow+cells*.25)*upper;
  cloud=max(cloud,vec3(.025));
  return cloud;
}
`
