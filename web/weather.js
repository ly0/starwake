// Positions in this field are kilometres in the planet frame. The same
// 3-D field is sampled by the view ray and by sunlight hitting the ground.
// There is no accumulated screen offset to reset on a turn or at a pole.
import { frontTerms } from './rainfield.js'

export const weatherField = `
uniform vec4 rainFront;
uniform vec4 storm;
uniform vec3 cloudTrack;
uniform vec2 rainBelt;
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
export const cloudShadow =
  weatherField +
  `
float sunCover(vec3 offset){
  if(groundAir<.03||daylight.y<=.03)return 0.;
  vec3 hit=offset+vec3(cameraPosition.x,heightEye+worldR,cameraPosition.z);
  float r=length(hit);
  float b=dot(daylight,hit);
  float span=max(0.,(worldR+4870.-r)*(worldR+4870.+r));
  float lengthToCloud=span/max(1.,sqrt(b*b+span)+b);
  vec3 path=daylight*lengthToCloud;
  float over=banks(weatherPoint(hit+path));
  float rain=ceiling(hit+path);
  over=mix(over,max(.66,over+.22),rain*.9);
  return smoothstep(.47,.68,over)*smoothstep(.03,.22,daylight.y)*abundance();
}
`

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
  `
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
  if(begin>=end)return;
  // A grazing ray crosses many more cloud cells than a vertical one.
  // Keep the spacing continuous and integrate the fractional last cell.
  // This avoids both rings from integer step changes and screen-space
  // grain crawling across the cloud when the camera turns.
  float extent=end-begin;
  float steps=mix(24.,52.,smoothstep(5200.,27000.,extent));
  float slice=extent/steps;
  vec3 detail=1.-smoothstep(vec3(.275,.13,.041),vec3(1.08,.61,.244),vec3(slice*.00045));
  float forward=-(viewMatrix*vec4(ray,0.)).z;
  gl_FragDepth=log2(1.+max(180.,begin+.33*slice)*max(.2,forward))/log2(460001.);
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
  for(int i=0;i<52;i++){
    if(float(i)>=steps)break;
    float span=slice*min(1.,steps-float(i));
    float l=begin+float(i)*slice+.5*span;
    vec3 p=eye+ray*l;
    float height=(length(p)-worldR-base)/(top-base);
    vec3 q=weatherPoint(p);
    float rain=ceiling(p);
    float rho=vapour(q,height,detail,rain);
    if(rho>.002){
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
  wash=mix(wash,mix(mist,upper,.101*stretch),fog);
  // Near the horizon, light scattered by the precipitation between
  // the eye and the cloud base also covers the furthest visible ridges.
  float curtain=1.-exp(-storm.y*max(0.,begin-1500.)*.000134);
  wash=mix(wash,mist,curtain*.947);
  float cutoff=(1.-smoothstep(82000.,153000.,heightEye))*(1.-smoothstep(limit*.56,limit,begin));
  gl_FragColor=vec4(wash,alpha*abundance()*cutoff);
}
`
