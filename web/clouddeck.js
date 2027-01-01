// Cloud altitudes are in kilometres above the catalogue reference sphere.
// The weather is a static field on the same epoch as the orbital survey.
// RGB supplies small-scale scattering. Alpha carries density.
import * as T from 'three'
let volume
function weather() {
  if (volume) return volume
  const side = 64
  const bank = new Uint8Array(4 * side ** 3)
  let rng = 0x52005aa7
  for (let i = 0; i < bank.length; i++) {
    rng ^= rng << 13
    rng ^= rng >>> 17
    rng ^= rng << 5
    bank[i] = rng >>> 24
  }
  volume = new T.Data3DTexture(bank, side, side, side)
  volume.magFilter = T.LinearFilter
  volume.minFilter = T.LinearMipmapLinearFilter
  volume.wrapS = volume.wrapT = volume.wrapR = T.RepeatWrapping
  volume.generateMipmaps = true
  volume.needsUpdate = true
  return volume
}

export function setClouds(u, q, pixels, detail = 1) {
  const ocean = q.terrain === 0
  const moist = ocean || q.terrain === 7
  const giant = q.terrain === 1 || q.terrain === 6
  // Placeholder charts and unresolved dots do not require the volume.
  const valid =
    (moist || giant) &&
    q.radius > 0 &&
    q.type !== 'star' &&
    q.type !== 'stellar' &&
    pixels > 20 &&
    detail > 0
  u.weather.value = valid ? weather() : null
  if (!valid) return u.cloudDeck.value.set(0, 0, 0, 0)
  // Negative coverage selects the giant's reference cloud surface.
  if (giant) return u.cloudDeck.value.set(0, 0, -1, detail)
  u.cloudDeck.value.set(ocean ? 2.2 : 1.6, ocean ? 12 : 10.8, ocean ? 1 : 0.79, detail)
}

export const cloudShader = `
uniform highp sampler3D weather;
uniform vec4 cloudDeck;
uniform float primaryGain;

vec4 vapour(vec3 p,float pixel){
  return textureLod(weather,p/64.,max(0.,log2(max(1.,pixel))))-.5;
}
// Divergence-free rolls. Do not feed the filters' quantised interpolation
// weights back into the position of the next, much finer layer.
vec3 wind(vec3 p){
  return sin(p.yzx+.75*cos(p.zxy))-.51*cos(p.zxy+.53*sin(p.yzx));
}
// Bowed cloud bands follow the tilted equator. Use 3D noise throughout,
// including at both poles. p, seed and the weather never depend on the eye.
vec2 vapourMap(vec3 p,float km,bool ice) {
  float c=cos(tilt),s=sin(tilt);
  vec3 n=vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z);
  float t=n.y*(1.4-.56*n.y*n.y)+spin*6.2831853;
  vec3 gust=vec3(n.x*cos(t)+n.z*sin(t),n.y,n.z*cos(t)-n.x*sin(t));
  vec3 seed=vec3(31.9,53.71,45.3)*spin;
  vec3 q=gust*rockRadius;
  q.y*=ice?3.92:1.63;
  q+=ice?vec3(2440.,-831.,276.):vec3(0.);
  vec4 belt=vapour(q*.00145+seed,km*.0021);
  q+=wind(q*.00319+seed.zxy)*104.;
  vec4 front=vapour(q*.0048+seed.yxz,km*.009);
  q+=wind(q*.0138+seed.xyz)*20.;
  vec4 rolls=vapour(q*.0178+seed.zxy,km*.042);
  q+=wind(q*.066+seed.yxz)*3.6;
  vec4 cells=vapour(q*.0698+seed.xzy,km*.22);
  vec4 towers=vapour(q*.221+seed,km*.73);
  float w=.62*belt.w+.45*front.w+.36*rolls.w+.245*cells.w+.16*towers.w;
  // Continental fronts gather into anvil tops with open clearings.
  float threshold=ice?.118:(.038+(1.-cloudDeck.z)*.32);
  float cover=smoothstep(threshold-.078,threshold+.29,w);
  return vec2(cover*cloudDeck.z,.68+.31*rolls.x+.26*cells.z+.22*towers.y+.57*cover);
}


// Transport mountain slopes and a wind-driven capillary pattern in body
// coordinates. The largest features are ~46 km across. Only integrate
// octaves resolved by this pixel. xy joins never enter this calculation.
vec3 shore(vec3 base,vec3 n,vec3 sight,float footprint,inout float glint) {
  if(cloudDeck.w<.5 || footprint>=13.)return base;
  float coverage=1.-smoothstep(2.,13.,footprint);
  float lake=smoothstep(.055,.218,base.b-base.r);
  float field=smoothstep(.013,.148,base.g-base.r);
  float white=smoothstep(.29,.84,min(base.b,min(base.r,base.g)));
  float land=(1.-lake)*(1.-white);
  vec3 p=n*rockRadius*.0217+vec3(43.37,27.83,13.94)*spin;
  const mat3 rotate=mat3(.8,0.,-.6,.36,.8,.48,.48,-.6,.64);
  mat3 axes=mat3(1.);
  vec3 swell=vec3(0.);
  float grain=0.,ridge=0.,weight=1.,band=footprint*.0217;
  for(int i=0;i<7;i++){
    float k=1.-smoothstep(.094,.55,band);
    if(k<.002)break;
    vec4 cell=stratum(p);
    float edge=1.-abs(cell.w);
    ridge+=k*weight*(edge*edge-.4);
    grain+=k*weight*cell.w;
    swell+=k*sqrt(weight)*(cell.xyz*axes)*mix(.74,-sign(cell.w)*edge,.71*land);
    p=rotate*p*2.47+vec3(-15.71,45.28,23.1);
    axes=rotate*axes;
    band*=2.47;
    weight*=.676;
  }
  swell-=dot(n,swell)*n;
  // Narrower, wind-streaked highlights on liquid and diffuse light on land.
  vec3 wave=normalize(n-.051*swell);
  float streak=pow(max(0.,dot(reflect(sight,wave),toSun)),148.);
  glint=mix(glint,.62*glint+.52*streak,coverage*lake);
  vec3 hill=normalize(n-.49*swell);
  float slope=max(0.,dot(hill,toSun))-max(0.,dot(n,toSun));
  float light=.52*slope+.36*ridge+.11*grain;
  float coast=lake*(1.-lake)*4.;
  float delta=white*(.21*grain+.13*slope)+land*light;
  delta+=lake*(.087*grain+.035*ridge)+coast*.136*ridge;
  vec3 soil=vec3(.053,.031,.014)*land*field*max(0.,ridge-grain);
  vec3 shallows=vec3(.014,.103,.105)*coast*smoothstep(.18,.94,grain);
  return max(vec3(.001),base+coverage*(soil+shallows+base*clamp(delta,-.51,.64)));
}

// Ray starts on the unit reference sphere. Rationalising the positive
// root gives stable small heights even when looking straight up.
vec3 deckHit(vec3 n,vec3 dir,float h){
  float v=dot(n,dir),a=h/rockRadius,b=a*(2.+a);
  float l=sqrt(v*v+b);
  float t=v>=0.?b/(l+v):l-v;
  return n+t*dir;
}


vec3 scatterDeck(vec3 source,vec3 n,vec3 sight,float km,float h,bool ice,float weight){
  vec3 top=deckHit(n,-sight,h);
  vec3 normal=normalize(top);
  float sun=dot(normal,toSun);
  float elevation=max(.14,-dot(sight,normal));
  float limb=sqrt(2.*h/rockRadius);
  float day=smoothstep(-limb,-.12*limb,sun);
  vec2 water=vapourMap(normal,km,ice);
  float clear=shadowLight(top)*day;
  float tau=water.x*(ice?.43:1.28);
  float veil=weight*(1.-exp(-tau/elevation));
  // For large discs trace backwards from the ground along the primary
  // light direction. The projected pattern is fixed as the observer moves.
  float beam=max(0.,dot(n,toSun));
  if(cloudDeck.w>.5 && aa<.008 && beam>0.){
    vec3 shadowTop=deckHit(n,toSun,h);
    float depth=vapourMap(normalize(shadowTop),km,ice).x;
    float joint=clear*weight*(1.-smoothstep(.0012,.008,aa))*smoothstep(0.,.095,beam);
    source*=1.-joint*(ice?.17:.39)*(1.-exp(-depth*1.48/max(.24,beam)));
  }
  float forward=pow(max(0.,dot(sight,toSun)),12.);
  vec3 hue=mix(vec3(1.,.468,.218),vec3(.873,.941,1.),smoothstep(-limb,.18,sun));
  vec3 radiance=vec3(.028,.055,.102)*(.7+water.y*.4);
  radiance+=hue*(.166+.87*sqrt(max(0.,sun))+.19*forward)*water.y*clear*primaryGain;
  return mix(source,radiance,veil);
}

vec3 cloudLight(vec3 source,vec3 n,vec3 sight,float km,float below){
  float strength=(1.-smoothstep(.012,.039,aa))*smoothstep(0.,aa*1.22,below);
  // The coloured air has its own outer taper. Keep the solid limb tied to
  // the reference radius even when the sky is magnified by the instrument.
  source=scatterDeck(source,n,sight,km,cloudDeck.x,false,strength);
  if(cloudDeck.w<.5)return source;
  return scatterDeck(source,n,sight,km,cloudDeck.y,true,strength);
}

// Sunward slopes and shadowed shelves on the upper cloud deck. Positions
// in the wind field are read at two columns along a tangent. An observer
// at the edge of the disc sees the elevated column against a lower one.
float convectiveTop(vec3 p,float px){
  vec4 a=vapour(p*.0031,px*.004);
  vec4 b=vapour(p*.0098+a.wxy*.79,px*.017);
  vec4 c=vapour(p*.034+b.ywx*.43,px*.063);
  vec4 d=vapour(p*.108+c.zxy*.54,px*.17);
  return a.w*.73+b.z*.56+c.x*.36+d.y*.2;
}

vec3 cloudRelief(vec3 rgb,vec3 n,vec3 ray,float km,vec3 pigment,float clear){
  if(cloudDeck.w<.5)return rgb;
  float pixel=km;
  float mask=(1.-smoothstep(14.,93.,pixel))*(1.-smoothstep(.003,.012,aa));
  if(mask<=.001)return rgb;
  vec3 p=normalize(deckHit(n,-ray,8.2))*rockRadius;
  vec3 seed=spin*vec3(42.37,-65.73,16.9);
  vec3 sun=toSun-dot(n,toSun)*n;
  p+=wind(p*.00465+seed.xyz)*63.+wind(p*.0193+seed.xzy)*8.;
  p+=seed*127.;
  float head=convectiveTop(p,pixel);
  float barrier=convectiveTop(p+sun*54.,pixel);
  float edge=smoothstep(-.47,.34,head);
  float cloud=smoothstep(.24,.68,min(pigment.r,min(pigment.g,pigment.b))+.16*edge);
  float top=clamp((head-barrier)*1.73,-1.,1.);
  float sunward=smoothstep(-.064,.21,dot(n,toSun));
  float lighting=mask*sunward*clear;
  float slope=clamp(.46*top+.33*head-.055,-.44,.32);
  vec3 result=rgb*(1.+cloud*slope);
  vec3 blue=vec3(.025,.046,.076);
  result+=cloud*blue*max(0.,-top);
  // The same sun directions light shoals, cloud banks and open water.
  float water=smoothstep(.066,.21,pigment.b-pigment.r)*(1.-cloud);
  result*=1.-water*vec3(.23,.177,.13)*smoothstep(.16,.48,barrier);
  vec3 shallow=vec3(.014,.103,.078)*smoothstep(.07,.29,pigment.g);
  result+=water*shallow*smoothstep(.16,.56,head);
  float land=(1.-water)*(1.-cloud);
  if(land>.005){
    vec3 q=n*rockRadius/121.+seed;
    vec4 broad=stratum(q);
    vec4 folds=stratum(q*3.17+seed.zxy);
    float range=1.-smoothstep(4.,26.,pixel);
    float ridge=.48*broad.w+.21*folds.w;
    vec3 slope=broad.xyz+folds.xyz*.77*range;
    vec3 rock=normalize(n+slope*clamp(3.2*ridge,-.27,.27));
    float incidence=max(.0,dot(rock,toSun))-max(.0,dot(n,toSun));
    float cover=smoothstep(.11,.51,pigment.g);
    result*=1.+land*(.76*incidence+.17*ridge-.08*cover);
    result+=land*cover*vec3(.095,.12,.14)*(1.-smoothstep(.0,.06,abs(ridge)));
  }
  return mix(rgb,result,lighting);
}
`
