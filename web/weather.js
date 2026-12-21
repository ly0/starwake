// Positions in this field are kilometres in the planet frame. The same
// 3-D field is sampled by the view ray and by sunlight hitting the ground.
// There is no accumulated screen offset to reset on a turn or at a pole.
export const weatherField = `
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
  return globalFrame*local*.001 + starTime*vec3(.015,.003,-.008);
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
float vapour(vec3 q,float h){
  float coarse=banks(q);
  float rim=weatherNoise(q*1.41+.006*starTime);
  float grains=weatherNoise(q*3.24+rim*1.52);
  float hooks=weatherNoise(q*8.21+grains+rim);
  float base=smoothstep(.046,.239,h);
  float top=1.-smoothstep(.367,.921,h);
  float cut=.249*(1.-base*top);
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
  float slice=(end-begin)/15.;
  gl_FragDepth=log2(1.+max(180.,begin+.33*slice)*max(.2,dot(-lookRay[2],ray)))/log2(460001.);
  float sun=keep(dot(daylight,ray));
  float glow=pow(sun,8.);
  float day=smoothstep(-.174,.394,daylight.y);
  float dusk=1.-smoothstep(.013,.38,abs(daylight.y-.047));
  vec3 beam=mix(vec3(.344,.245,.358),vec3(.995,.982,.959),day)+vec3(.46,.284,.136)*glow;
  beam=mix(beam,vec3(1.,.57,.312)*(.76+.67*glow),dusk*.82);
  vec3 dim=mist*vec3(.397,.533,.709);
  float jitter=fract(52.982*(fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))));
  vec3 result=vec3(0.);
  float alpha=0.;
  vec3 dir=globalFrame*daylight;
  vec3 light=daylight*590.;
  for(int i=0;i<15;i++){
    float l=begin+(float(i)+.13+jitter*.74)*slice;
    vec3 p=eye+ray*l;
    float height=(length(p)-worldR-base)/(top-base);
    vec3 q=weatherPoint(p);
    float rho=vapour(q,height);
    if(rho>.002){
      float h=(length(p+light)-worldR-base)/(top-base);
      float shadow=vapour(q+dir*.59,h);
      float edge=keep(.698+(.39*rho-shadow)*.856);
      float silver=(1.-rho)*glow*.18;
      float blend=keep(.166+edge*.592+height*.396+silver);
      vec3 shade=mix(dim,beam,blend);
      float coverage=(1.-exp(-rho*slice*.00116))*(1.-alpha);
      result+=coverage*shade;
      alpha+=coverage;
      if(alpha>.973)break;
    }
  }
  vec3 wash=result/max(.0001,alpha);
  float slant=begin/max(4200.,heightEye-3500.);
  float fog=1.-exp(-mix(begin*.000025,.134*slant,smoothstep(3600.,19000.,heightEye)));
  wash=mix(wash,mix(mist,upper,.101*stretch),fog);
  float cutoff=(1.-smoothstep(82000.,153000.,heightEye))*(1.-smoothstep(limit*.56,limit,begin));
  gl_FragColor=vec4(wash,alpha*abundance()*cutoff);
}
`
