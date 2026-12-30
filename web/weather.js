// Positions in this field are kilometres in the planet frame. The same
// 3-D field is sampled by the view ray and by sunlight hitting the ground.
// There is no accumulated screen offset to reset on a turn or at a pole.
import { frontTerms } from './rainfield.js'

export const limbGlow = `
vec3 lowSun(vec3 ray,float dip){
   float lift=smoothstep(-.146,.031,daylight.y+dip);
   float glare=.043/max(.028,length(ray-daylight)+.004);
   return vec3(1.,.748,.46)*glare*lift*(1.-storm.y*.97)*(.55+.45*smoothstep(-.21,.0,daylight.y));
}

vec3 afterglow(vec3 col,vec3 ray,float depth){
  // Sunlight still travels through a long column of air immediately
  // below the geometric limb. Keep the bloom across the tangent,
  // never the occulted stellar disc. Nearby peaks occlude both.
  if(hasCells>.5&&depth>14000.){
     float y=max(0.,heightEye);
     float dip=sqrt(y*(worldR*2.+y))/(worldR+y);
     float angle=max(0.,-ray.y-dip);
     float depthAir=smoothstep(14000.,46800.,depth)*(1.-smoothstep(8600.,27800.,y));
     float streak=exp(-angle*28.)*depthAir;
     col=mix(col,mist,streak)+lowSun(ray,dip)*streak;
  }
  return col;
}
`

export const weatherField = `
uniform highp sampler3D cloudBody;
uniform float hasCells;
uniform vec4 rainFront;
uniform vec4 storm;
uniform vec3 cloudTrack;
uniform vec2 rainBelt;

${limbGlow}

float humidity(vec3 delta){
  vec4 q = rainFront + vec4(
    dot(delta,vec3(${frontTerms[0]})),
    dot(delta,vec3(${frontTerms[1]})),
    dot(delta,vec3(${frontTerms[2]})),
    dot(delta,vec3(${frontTerms[3]})));
  return .474+.308*sin(q.x+.34*cos(q.y))+.179*cos(q.y-.31*sin(q.z))+.129*sin(q.z+.3*cos(q.w))+.049*cos(q.w);
}
float ceiling(vec3 local){
  if(rainBelt.y<.001)return rainBelt.x;
  // Project back to the surface in metres relative to the current fix.
  vec3 delta=globalFrame*vec3(local.x,0.,local.z);
  return mix(rainBelt.x,smoothstep(.358,.789,humidity(delta)),rainBelt.y);
}

float weatherNoise(vec3 p){
  vec3 i=mod(floor(p),256.),f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 uv=i.xz+i.y*vec2(37.,17.)+f.xz;
  vec2 pair=textureLod(grain,(uv+.5)/256.,0.).rg;
  return mix(pair.r,pair.g,f.y);
}
float abundance(){
  float amount=min(1.,groundAir*1.4+.115);
  if(kind==2.||kind==5.)amount*=.51;
  if(kind==3.)amount*=.41;
  return amount;
}
vec3 weatherPoint(vec3 local) {
  return globalFrame*local*.001 + cloudTrack;
}
float banks(vec3 q) {
  float front=weatherNoise(q*.028);
  float fold=weatherNoise(q*.089+front*1.21);
  float roll=weatherNoise(q*.239+fold*.87);
  float cell=weatherNoise(q*.51+roll*.87);
  return .265*front+.244*fold+.252*roll+.239*cell;
}
`
const billows = `
// A rising cell expands as it climbs. Moist air forms broad flat
// bottoms. Individual tops are lifted by larger lobes, then eroded at
// three successively smaller scales. All coordinates are planet fixed.
vec3 billow(vec3 q,float h,float rain,float lod){
  float bank=banks(q);
  float bend=weatherNoise(q*.217+2.414);
  vec3 p=q*.114+vec3(.061*bank,.127*bend,.076*bank);
  vec2 bud=textureLod(cloudBody,p,lod).rg;
  vec2 lump=textureLod(cloudBody,q.yzx*.311+bud.g*.042,lod+.13).rg;
  float root=.082+.023*(bend-.5)+.043*(bud.r-.48);
  float support=smoothstep(.28,.698,bank+.28*rain);
  float crown=.173+.511*support+.418*(bud.r-.459)+.078*lump.r;
  float height=clamp((h-root)/max(.12,crown-root),0.,1.);
  float foot=smoothstep(root-.037,root+.092,h);
  float head=1.-smoothstep(crown-.182,crown+.047,h);
  float edge=foot*head;
  float mass=.609*bank+.211*bud.r+.086*bud.g+.094*lump.r;
  float column=(mass+.179*rain-.116*height*height)-.273*(1.-edge);
  return vec3(column,edge,height);
}

float skyShade(vec3 q,float h,float rain,float mip){
  if(h<=.014||h>=.982)return 0.;
  vec3 b=billow(q,h,rain,mip);
  return b.y*smoothstep(.48,.589,b.x);
}
`
export const cloudDensity = weatherField + billows

export const shellRay = `
// Intersect a concentric sphere with the camera ray. The nearest hit is
// evaluated without subtracting two planet-sized values just above cloud.
vec2 band(vec3 eye,vec3 ray,float h){
  float f=dot(eye,ray);
  float span=(heightEye-h)*(2.*worldR+heightEye+h)+dot(eye.xz,eye.xz);
  float d=f*f-span;
  if(d<0.)return vec2(1.e10,-1.);
  float root=sqrt(d);
  if(f<0.)return vec2(span/max(.01,root-f),root-f);
  return vec2(-f-root,-span/max(.01,root+f));
}
`
export const cumulus =
  weatherField +
  shellRay +
  billows +
  `
#if defined(RIDGE_LINE)
uniform highp sampler2D contourLine;
uniform mat3 toGround;
uniform float margin;
bool behindHill(vec3 dir){
  // The footprint includes the rotated bilinear taps in the full-
  // resolution composite. Test all bearings and the steepest elevation
  // of the resulting ray cone. Never extrapolate across a cube corner.
  if(margin<=0.||abs(dir.y)+margin>=.6)return false;
  bool across=abs(dir.x)>abs(dir.z);
  float forward=across?dir.x:dir.z;
  float side=across?dir.z:dir.x;
  float depth=abs(forward);
  float nearD=depth-margin;
  if(abs(side)+margin>=nearD)return false;
  float m=.5*float(RIDGE_LINE);
  int which=across?(forward>0.?2:3):(forward>0.?0:1);
  float reach=margin*2.*m/nearD+.0001;
  if(reach>2.)return false;
  float j=(1.+side/depth)*m;
  int a=int(floor(j-reach));
  int b=int(floor(j+reach));
  if(a<0||b>=RIDGE_LINE)return false;
  float high=dir.y+margin;
  float slope=high/(high>0.?nearD:depth+margin)+.00024;
  for(int k=0;k<5;k++){
      if(k+a>b)break;
      if(texelFetch(contourLine,ivec2(a+k,which),0).r<=slope)return false;
  }
  return true;
}
#endif
float fluffy(vec3 q,float h,float rain,float mip){
  if(h<=.014||h>=.982)return 0.;
  vec3 stormCell=billow(q,h,rain,mip);
  if(stormCell.x<.368)return 0.;
  vec2 small=textureLod(cloudBody,q.zxy*.817+stormCell.z*.023,mip+.07).rg;
  float hooks=textureLod(cloudBody,q*2.404+small.g*.054,mip+.72).r;
  float curl=.068*(small.r-.49)+.033*(small.g-.49)+.027*(hooks-.49);
  float detail=stormCell.x+curl;
  return stormCell.y*smoothstep(.486,.584,detail);
}
float vapour(vec3 q,float h,vec3 detail,float rain){
  if(h<=.046||h>=.921)return 0.;
  float base=smoothstep(.046,.239,h);
  float top=1.-smoothstep(.367,.921,h);
  float cut=.249*(1.-base*top);
  float coarse=banks(q)+.317*rain;
  if(coarse*.777+.223-cut<=.466)return 0.;
  float rim=mix(.5,weatherNoise(q*1.41+.006*starTime),detail.x);
  float grains=mix(.5,weatherNoise(q*3.24+rim*1.52),detail.y);
  float hooks=mix(.5,weatherNoise(q*8.21+grains+rim),detail.z);
  return base*top*smoothstep(.466,.653,coarse*.777+.126*rim+.066*grains+.031*hooks-cut);
}
#ifdef HARBOUR_DEPTH
uniform highp sampler2D harbourDepth;
uniform bool clipHarbour;
#endif
void main(){
  gl_FragColor=vec4(0.);
  gl_FragDepth=1.;
  vec3 ray=normalize(lookRay*vec3(windowXY,-1.));
  vec3 eye=vec3(cameraPosition.x,worldR+heightEye,cameraPosition.z);
  float base=2770.,top=7460.;
  vec2 bottom=band(eye,ray,base),cap=band(eye,ray,top);
  if(cap.y<0.)return;
  float begin=max(0.,cap.x);
  float end=cap.y;
  if(heightEye<base){
    if(dot(eye,ray)<0.&&dot(eye,ray)*dot(eye,ray)>heightEye*(worldR*2.+heightEye))return;
    begin=max(0.,bottom.y);
  }else if(bottom.x>=0.&&bottom.x<end)end=bottom.x;
  float stretch=smoothstep(4500.,73000.,heightEye);
  float limit=mix(67000.,246000.,stretch);
  end=min(end,limit);
  #ifdef HARBOUR_DEPTH
    // A pier can pass through the centre of the cloud deck. Stop at
    // the metal along this ray. Using the depth of the cloud base for
    // the whole column would paint the far side across the near cables.
    if(clipHarbour){
      float z=texture2D(harbourDepth,windowXY*.5+.5).r;
      float stop=exp2(z*log2(460001.))-1.;
      end=min(end,stop/max(.001,-(viewMatrix*vec4(ray,0.)).z));
    }
  #endif
  if(begin>=end)return;
  #ifdef RIDGE_LINE
    if(!reflectedSky && behindHill(toGround*ray))return;
  #endif
  // A grazing ray crosses many more cloud cells than a vertical one.
  // Keep the spacing continuous and integrate the fractional last cell.
  // This avoids both rings from integer step changes and screen-space
  // grain crawling across the cloud when the camera turns.
  float extent=end-begin;
  float steps=mix(24.,52.,smoothstep(5200.,27000.,extent));
  if(hasCells>.5)steps=mix(33.,63.,smoothstep(5300.,28000.,extent));
  if(reflectedSky)steps*=.68;
  float slice=extent/steps;
  vec3 detail=1.-smoothstep(vec3(.275,.13,.041),vec3(1.08,.61,.244),vec3(slice*.00045));
  float forward=-(viewMatrix*vec4(ray,0.)).z;
  // The bottom of the shell is often clear. Assigning it the depth
  // of a whole cloud used to cut a moving horizontal seam through high
  // decks on a distant ridge. Keep the first scattering sample instead.
  float onset=end;
  float sun=keep(dot(daylight,ray));
  float glow=pow(sun,8.);
  float day=smoothstep(-.174,.394,daylight.y);
  float dusk=1.-smoothstep(.013,.38,abs(daylight.y-.047));
  vec3 beam=mix(vec3(.344,.245,.358),vec3(.995,.982,.959),day)+vec3(.46,.284,.136)*glow;
  beam=mix(beam,vec3(1.,.57,.312)*(.76+.67*glow),dusk*.82);
  vec3 dim=mist*vec3(.397,.533,.709);
  vec3 result=vec3(0.);
  float alpha=0.;
  vec3 dir=globalFrame*daylight;
  vec3 light=daylight*590.;
  float grainShift=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  for(int i=0;i<63;i++){
    if(float(i)>=steps)break;
    float span=slice*min(1.,steps-float(i));
    float l=begin+float(i)*slice+.5*span;
    if(hasCells>.5){
       float u=(float(i)+.5*min(1.,steps-float(i)))/steps;
       float k=mix(.21,.78,smoothstep(6500.,46000.,extent));
       span*=1.+k*(2.*u-1.);
       l=begin+extent*mix(u,u*u,k)+span*grainShift*.83;
    }
    vec3 p=eye+ray*l;
    float height=(length(p)-worldR-base)/(top-base);
    vec3 q=weatherPoint(p);
    float rain=ceiling(p);
    float mip=clamp(log2(max(.12,span*.00157)),0.,3.);
    float rho=hasCells>.5?fluffy(q,height,rain,mip):vapour(q,height,detail,rain);
    if(rho>.002){
      onset=min(onset,l);
      if(hasCells>.5){
        float dz=daylight.y/4.69;
        float near=skyShade(q+dir*.245,height+.245*dz,rain,mip+.25);
        float mid=skyShade(q+dir*.766,height+.766*dz,rain,mip+.88);
        float far=skyShade(q+dir*1.982,height+1.982*dz,rain,mip+1.42);
        float optical=.49*rho+1.55*near+2.22*mid+3.21*far;
        float clear=exp(-optical*.883);
        float penumbra=exp(-optical*.26);
        float flux=.42*penumbra+.58*clear;
        float powder=1.-exp(-5.3*rho);
        float lift=smoothstep(.04,.61,height);
        float lightness=clamp(.092+.34*lift+.64*flux+.148*powder+.132*(rho-near),0.,1.);
        vec3 ambient=mix(mist*vec3(.421,.496,.603),mix(mist,upper,.2),.13+.52*lift);
        vec3 scatter=beam*(.961+.12*lift);
        vec3 shade=mix(ambient,scatter,lightness);
        float sunward=keep(dot(daylight,ray));
        float glare=.17*pow(sunward,17.)+.53*pow(sunward,117.);
        shade+=beam*(glare+.166*glow)*penumbra*(1.-.81*rho);
        shade=mix(shade,vec3(.78,.87,1.)*dot(shade,vec3(.28,.61,.11))*(.84+.194*lift),rain*.7);
        // A soft shoulder keeps the illuminated tops separated in SDR.
        vec3 shoulder=max(shade-.847,vec3(0.));
        shade-=shoulder-.153*(1.-exp(-shoulder*6.536));
        float coverage=(1.-exp(-rho*span*.00176))*(1.-alpha);
        result+=coverage*shade;
        alpha+=coverage;
        if(alpha>.991)break;
        continue;
      }
      float h=(length(p+light)-worldR-base)/(top-base);
      float shadow=vapour(q+dir*.59,h,detail,rain);
      float edge=keep(.698+(.39*rho-shadow)*.856);
      float silver=(1.-rho)*glow*.18;
      float blend=keep(.166+edge*.592+height*.396+silver);
      vec3 shade=mix(dim,beam,blend);
      // The base is in shadow while the sun can still light the top.
      float grey=dot(shade,vec3(.28,.61,.11));
      vec3 damp=mix(shade,vec3(.78,.87,1.)*grey,.63);
      float underside=(.78+.51*(banks(q*1.43)-.45)+.224*(rho-shadow));
      shade=mix(shade,damp*mix(underside,1.08,smoothstep(.2,.74,height)),rain);
      float coverage=(1.-exp(-rho*span*.00116))*(1.-alpha);
      result+=coverage*shade;
      alpha+=coverage;
      if(alpha>.973)break;
    }
  }
  vec3 wash=result/max(.0001,alpha);
  float slant=begin/max(4200.,heightEye-3500.);
  float fog=1.-exp(-mix(begin*.000025,.134*slant,smoothstep(3600.,19000.,heightEye)));
  if(hasCells>.5)fog=max(fog,(1.-exp(-begin*.000018))*smoothstep(5000.,16500.,begin));
  wash=mix(wash,mix(mist,upper,.101*stretch),fog);
  // Near the horizon, light scattered by the precipitation between
  // the eye and the cloud base also covers the furthest visible ridges.
  float curtain=1.-exp(-storm.y*max(0.,begin-1500.)*.000134);
  wash=mix(wash,mist,curtain*.947);
  float cutoff=(1.-smoothstep(82000.,153000.,heightEye))*(1.-smoothstep(limit*.56,limit,begin));
  gl_FragDepth=log2(1.+max(180.,onset)*max(.2,forward))/log2(460001.);
  gl_FragColor=vec4(reflectedSky?wash*wash:wash,alpha*abundance()*cutoff);
  if(hasCells>.5)gl_FragColor.rgb*=gl_FragColor.a;
}
`
