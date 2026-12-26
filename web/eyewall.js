import { unitPoint } from './geodesy.js'

// Express the sea-level point under the camera relative to each eye in
// double precision. The GPU only has to add a short local ray, even when
// the absolute position is more than 90,000 km from the planet centre.
export function stormBase(chart, cores) {
  const frame = new Float32Array(12)
  const r = chart.radius * 0.001
  const anchors = Array.from({ length: 4 }, (_, i) => {
    const v = cores.slice(i * 4, i * 4 + 3)
    const length = Math.hypot(...v)
    return Array.from(v, (n) => n / length)
  })
  function update(at) {
    const here = unitPoint(at)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) frame[3 * i + j] = (here[j] - anchors[i][j]) * r
  }
  return { value: frame, update }
}

export const eyewall = `
#ifndef WEATHER_MAP
uniform vec3 jetStart[4];
#endif
// A moving coordinate system in each vortex, parallel to its deck. Keep
// the seed independent of the eye and of the viewport. Lengths are km.
struct Storm {
  vec3 east;
  vec3 north;
  vec2 at;
  float reach;
  float spin;
  float radius;
  float phase;
  float weight;
};
Storm nearestEye(vec3 g,vec3 local){
  Storm b=Storm(vec3(1.,0.,0.),vec3(0.,1.,0.),vec2(0.),1.,1.,99.,0.,0.);
  float second=99.;
  for(int i=0;i<4;i++){
    vec4 iris=jetCores[i];
    float size=abs(iris.w);
#ifdef WEATHER_MAP
    vec3 q=(g-normalize(iris.xyz))*(worldR*.001);
#else
    vec3 q=jetStart[i]+local;
#endif
    if(dot(q,q)>size*size*6.25)continue;
    vec3 east=vec3(iris.z,0.,-iris.x);
    east=dot(east,east)<.00000001?vec3(1.,0.,0.):normalize(east);
    vec3 north=cross(iris.xyz,east);
    vec2 xy=vec2(dot(q,east),dot(q,north));
    float r=length(xy*vec2(1.,1.49))/size;
    second=min(second,max(r,b.radius));
    if(r<b.radius) b=Storm(east,north,xy,size,sign(iris.w),r,float(i)*13.18+jetPhase,0.);
  }
  // Peripheral belts may overlap. Fade out of the local model into
  // the common jet field on both sides of a nearest-eye boundary.
  b.weight=(1.-smoothstep(1.96,2.24,b.radius))*smoothstep(.0,.238,second-b.radius);
  return b;
}
vec2 horizontal(Storm b,vec3 v){
   return vec2(dot(v,b.east),dot(v,b.north));
}
// Erode tall clouds in the downdraft. The surrounding sloped lobes
// form an intermittent eyewall. Define this field at the sample, so that
// the sun and camera both traverse the same matter.
#ifndef WEATHER_MAP
float wallProfile(Storm b, vec2 xy, float h) {
   if(b.radius>2.24)return 0.;
   vec2 v=xy*vec2(1.,1.49);
   float r=length(v)/b.reach;
   if(r>1.9)return 0.;
   vec2 n=v/max(.001,length(v));
   float a=.0022*starTime*b.spin+b.phase;
   vec2 m=sweepJet(a+.71*r*b.spin)*n;
   float ridge=m.y*(3.-4.*m.y*m.y);
   float front=.61+.124*ridge+.072*m.x-.06*h/56.;
   // Cap the central descent at a distance that still leaves an
   // appreciable opening in an oblique view through the lower deck.
   float eye=1.-smoothstep(.258,.527,r-.038*ridge);
   float rim=1.-smoothstep(.06,.245,abs(r-front));
   float tail=1.-smoothstep(.063,.22,abs(r-front-0.44-.19*m.x));
   float gap=1.-smoothstep(.9,1.8,r);
   float height=-.54*eye+rim*(.106+.028*ridge)+tail*.043-gap*.039;
   return height*b.weight;
}
#endif
// Use a twisted, scalloped front instead of stretching a texture along
// one very long spiral. Transport nested eddies, ridges and small plumes
// in different layers. Interpolate two scales of vertical roughness.
float whorl(vec2 xy,float k,float seed,float width){
  return drift(vec3(xy*k,seed),width*k);
}
vec2 curlPair(vec2 v,float k,float seed,float width){
  return vec2(whorl(v,k,seed,width),whorl(v.yx,k,seed+3.79,width))-.5;
}
// Compact roll-ups along two undulating fronts. Rotate a finite disc of
// the transported coordinates, with zero displacement and slope where
// the eddy rejoins the front.
vec2 rolls(vec2 u,float seed,float t){
  vec2 o=vec2(.469,0.);
  for(int j=0;j<7;j++){
     float w=sin(seed+float(j)*1.41);
     vec2 centre=o*(1.05+.172*float(j)+.147*w);
     vec2 d=u-centre;
     float radius=.174+.092*w;
     float r=dot(d,d)/(radius*radius);
     if(r<1.){
       float angle=sign(w)*(3.01+.84*sin(.72*t+seed+w))*(1.-r)*(1.-r);
       u=centre+sweepJet(angle)*d;
     }
     o=mat2(-.737368878,.675490294,-.675490294,-.737368878)*o;
  }
  return u;
}
vec3 windFront(Storm b,vec3 sun,vec3 base,float pixel){
   if(b.radius>2.1||pixel>14.)return base;
   float r=b.radius;
   float phase=b.phase;
   float spin=b.spin;
   float t=starTime*.0021;
   float scale=b.reach;
   vec2 v=b.at*vec2(1.,1.49);
   float angle=spin*(.19*t+(.41*sin(.92*t)+1.86)/(1.+.73*r*r));
   v=sweepJet(.71*phase+angle)*v;
   v=rolls(v/scale,phase,t)*scale;
   vec2 transport=curlPair(v,3.8/scale,phase,pixel);
   vec2 surge=curlPair(v+.173*scale*transport,8.1/scale,phase+15.21,pixel);
   vec2 bent=v+scale*(.127*transport+.061*surge);
   float x=length(bent)/scale;
   vec2 around=sweepJet(1.21*spin/(.42+x*x)+.31*sin(t+phase))*bent;
   vec2 trail=curlPair(around,16./scale,phase+24.,pixel);
   vec2 front=around+trail*scale*.023;
   // Deflect the fine filaments so that they wind around smaller cells.
   vec2 curl=curlPair(front,.147,phase+9.1,pixel*1.65);
   vec2 deck=front+3.95*curl;
   float width=pixel*(1.32+1.42*smoothstep(.12,.59,r));
   float q=whorl(front,.065,phase+9.26,pixel);
   float fuzz=whorl(deck,.261,phase+2.8,width);
   float foam=whorl(deck+1.82*curl,.623,phase+5.2,width);
   float lace=whorl(deck+.38*trail,1.83,phase,width);
   float cream=whorl(deck+.11*surge,4.68,phase+15.13,width);
   float dusty=whorl(deck,10.38,phase+5.26,width);
   float edge=x*scale+(trail.x*.014*scale+2.*curl.x);
   float stripes=sin(x*19.+surge.x*6.+trail.y*4.+phase+spin*t);
   float fold=sin(edge*(74./scale)+.61*stripes+q*2.);
   float billow=sin(.71*edge+q*2.45+4.*fuzz+.82*fold);
   billow*=1.-smoothstep(.38,2.4,pixel);
   float head=1.-smoothstep(.033,.295,x);
   float wall=1.-smoothstep(.053,.34,abs(x-.52-.14*transport.x));
   float broad=whorl(around,4.9/scale,phase+42.,width);
   float sails=.236*broad+.24*q+.271*fuzz+.126*foam+.074*lace+.035*cream+.018*dusty;
   float ledge=1.-smoothstep(.022,.096,abs(x-.327-.041*trail.x));
   float lift=(sails-.5)*.556+.036*stripes+.041*fold+.017*billow+.029*wall-.06*head+.038*ledge;
   float height=smoothstep(-.214,.238,lift);
   vec3 ash=kind==1.?vec3(.14,.168,.197):vec3(.053,.093,.168);
   vec3 pigment=kind==1.?vec3(.648,.425,.278):vec3(.238,.395,.607);
   vec3 silver=kind==1.?vec3(1.,.939,.783):vec3(.731,.951,1.);
   vec3 body=mix(ash,pigment,smoothstep(.05,.65,height));
   body=mix(body,silver,smoothstep(.45,.984,height));
   float weight=1.-smoothstep(.76,2.07,r);
   weight*=b.weight*(1.-smoothstep(3.35,13.4,pixel));
   vec2 light=horizontal(b,sun);
   float glint=(whorl(b.at,.35,phase+19.1,pixel)-whorl(b.at+light*1.64,.35,phase+19.1,pixel))*.34;
   glint+=(whorl(b.at,2.36,phase+5.97,pixel)-whorl(b.at+.22*light,2.36,phase+5.97,pixel))*.21;
   glint+=(whorl(b.at,6.54,phase+3.4,pixel)-.5)*.179;
   vec3 paint=mix(base,body,.767);
   return mix(base,paint*(1.+glint*.79),weight);
}

// Ten kilometres of lower convection. The shape is advected in a
// co-rotating frame. Elevated puffs are traversed in front of the deck
// and behind the taller, paler towers.
#ifndef WEATHER_MAP
float condensation(vec2 p, float h, Storm b, float lod) {
  vec2 u=p*vec2(1.,1.49);
  float r=length(u)/b.reach;
  float mid=1.-smoothstep(.029,.27,r);
  float time=starTime*.00053*b.spin;
  float twist=b.spin*(1.31/(.43+r*r)+.0073*h/(1.+.012*r*b.reach));
  vec2 w=sweepJet(time+twist)*u;
  vec3 v=vec3(w,h*1.83)+b.phase;
  vec2 base=textureLod(cloudBody,v*.00453,lod).rg;
  vec2 fed=textureLod(cloudBody,v.zxy*.0117+base.g*.048,lod+.18).rg;
  float braid=cell(v*.032+.95*base.g);
  float cap=.295*base.r+.151*base.g+.18*fed.r+.105*fed.g+.269*braid;
  float mass=cap-.103*mid-.137*sq(h*.1);
  if(mass<.37)return 0.;
  vec2 tuft=textureLod(cloudBody,v.yzx*.0295+fed.g*.027,lod+.38).rg;
  mass+=.117*(tuft.x-.47)+.071*(tuft.y-.47);
  return smoothstep(.482,.636,mass)*(1.-smoothstep(7.6,10.,h));
}
vec3 behindTower(Storm b,vec2 ray,vec2 light,vec3 deck,float facing,float key,float pixel){
  float amount=b.weight*(1.-smoothstep(1.36,2.07,b.radius))*(1.-smoothstep(1.7,6.,pixel))*smoothstep(.059,.187,facing);
  if(hasCells<.5||amount<=.0||key<-.154)return deck;
  float stepKm=10./(facing*17.);
  float lod=max(0.,log2(max(pixel,stepKm*.34)*.706));
  float offset=.5+.22*(cell(vec3(b.at*.382,b.phase))-.5);
  float clear=1.;
  vec3 lit=vec3(0.);
  vec3 dim=kind==1.?vec3(.203,.211,.239):vec3(.092,.149,.225);
  vec3 pale=kind==1.?vec3(.966,.911,.827):vec3(.792,.895,.983);
  for(int k=0;k<17;k++){
    float h=10.-(float(k)+offset)*(10./17.);
    vec2 p=b.at-ray*(h/facing);
    float rho=condensation(p,h,b,lod);
    if(rho>.001){
      float nearLight=condensation(p+light*1.4,h+1.4*key,b,lod);
      float farLight=condensation(p+light*4.6,h+4.6*key,b,lod);
      float transmission=exp(-1.8*nearLight-1.16*farLight);
      vec3 colour=mix(dim,pale,min(1.,.036*h+.81*transmission));
      float fill=1.-exp(-.307*stepKm*rho);
      lit+=clear*fill*colour;
      clear*=1.-fill;
      if(clear<.023)break;
    }
  }
  return mix(deck,lit+clear*deck,amount);
}
#endif
`
