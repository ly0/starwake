import * as T from 'three'
import { shatteredRelay, relayEnvelope } from './shatteredrelay.js'
import { partingHull, shedPlates } from './shear.js'
import { gasField } from './astralfog.js'
import { fragmentMotion, lossPosition, maxRuptures, stillBurning } from './rupture.js'

// Units in this pass are original ship lengths. All layers share a
// frame and a clock, independent of both the new capsule and the loot mesh.
const { clamp } = T.MathUtils
function instances(base, total) {
  const g = new T.InstancedBufferGeometry()
  g.setIndex(base.index)
  for (const [name, attr] of Object.entries(base.attributes)) g.setAttribute(name, attr)
  g.setAttribute(
    'serial',
    new T.InstancedBufferAttribute(
      Float32Array.from({ length: total }, (_, i) => i),
      1,
    ),
  )
  g.instanceCount = total
  return g
}
const gas = instances(new T.IcosahedronGeometry(1.026, 2), 33)
const streaks = instances(new T.PlaneGeometry(2, 2), 450)
const platePool = instances(new T.BoxGeometry(1, 1, 1), 48)
// The extended ranges reuse each existing layer. A distant loss submits
// neither the extra vertices nor a second draw call.
const spray = instances(new T.PlaneGeometry(2, 2), 450 + 36 * 32)
const spall = instances(new T.BoxGeometry(1, 1, 1), 48 + 30 * 12)
const fields = `
  attribute float serial;
  uniform vec3 breach, momentum, puncture;
  uniform float age, seed, radial, scrap, low, px, power, broken;
  const float turn=2.39996323;
  float hash(float v){
    v=fract((v+seed)*.1031);
    v*=v+33.33;
    return fract(v*(v+v));
  }
  vec3 spoke(float i){
    float a=i*turn+seed;
    float u=hash(i+2.)*2.-1.;
    return vec3(u,cos(a)*sqrt(1.-u*u),sin(a)*sqrt(1.-u*u));
  }
  vec3 seat(float i){
    float side=mix(.34,.17,radial);
    return vec3((hash(i+.3)*2.-1.)*side,0.,0.);
  }
  // The luminous fragment, its sputtering edge and its outgassing trail
  // are three passes over one trajectory in the original hull frame.
  float ejection(float k){
    return (age-.023-.22*hash(k+.17))/(.61+.32*hash(k+.54));
  }
  vec3 course(float k){return normalize(spoke(k)+.36*breach);}
  vec2 throwSize(float k,float t){
    float n=hash(k+.61);
    float rush=1.-exp(-7.*t);
    float w=(.019+.047*n)*(.163+.726*rush+.52*t);
    return vec2(w,1.26+rush*2.62+t*3.92);
  }
  float thrown(float k,float t){
    return (.51+.73*hash(k+.61))*1.124*t;
  }
  vec3 leading(float k,float t){
    return seat(k)+course(k)*(thrown(k,t)+.561*t)+momentum*age;
  }

`

// Local coordinates are hull lengths. The keel, magazines and drive
// vent independently. The last group follows the larger steel fragments.
// All roots and directions come from the destruction receipt, even if the
// camera cuts away and returns after a gap.
const ejectaVertex =
  fields +
  `
  varying vec3 eye, shell, grain, jet;
  varying vec4 charge;
  void main(){
    float i=serial;
    bool centre=i<.5;
    bool magazine=i>.5 && i<2.5;
    bool dust=i>10.5&&i<18.5;
    bool track=i>18.5;
    if((px<28. && i>4.5)||(px<77. && i>9.5)||(px<125. && track)||
      (px>1440. && i>9.5)||(radial>.5 && i>9.5)){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float u=hash(i+.97);
    float side=i<1.5?1.:-1.;
    float end=hash(i+.938)*2.-1.;
    float lag=.029+abs(end)*.183+u*.14;
    float duration=.43+.39*hash(i+1.93);
    float stretch=1.;
    float fuel=.885+.36*u;
    float drift=.37;
    vec3 root=vec3(end*.379,.031*end,0.);
    vec3 dir=normalize(spoke(i)+.18*breach);
    float width=.184+.179*u;
    if(centre){
      // A confined first flash. The hull should still read through it.
      root=mix(puncture,.081*breach,smoothstep(.0,.116,age));
      lag=0.;
      duration=.45;
      width=.334;
      fuel=1.27;
      drift=.05;
    }else if(magazine){
      lag=side>0.?.16:.31;
      dir=normalize(vec3(side,.081*sin(seed),.17*cos(seed)));
      root=dir*.334;
      duration=.55;
      drift=.479;
      width=side>0.?.32:.387;
      fuel=1.36;
    }else if(dust){
      width=.181+.156*hash(i-3.);
      drift=.245+.29*u;
      duration=1.07-lag;
      fuel=.387+.477*u;
      lag*=.67;
    }else if(track){
      float k=i-19.;
      root=seat(k);
      dir=course(k);
      float n=hash(k+.61);
      fuel=.431+.52*n;
    }
    if(radial>.5){
      lag=centre?0.:hash(i)*.167;
      duration=.61;
      root*=.32;
      width*=1.14;
    }
    float a=track?ejection(i-19.):(age-lag)/duration;
    if(a<=0.||a>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    float curve=1.-exp(-7.*a);
    float gain=power*smoothstep(.0,.055,a)*(1.-smoothstep(.53,1.,a))*(1.-smoothstep(.75,.95,age));
    float forward=drift*(a*.69+curve*.31);
    width*=.163+.726*curve+.52*a;
    if(dust)stretch=1.32;
    else if(track){
      vec2 span=throwSize(i-19.,a);
      width=span.x;
      stretch=span.y;
      forward=thrown(i-19.,a);
      gain*=.85;
    }else if(!centre)stretch=1.+(magazine?.37:1.07)*curve;
    vec3 launch=root+dir*forward+momentum*age;
    jet=dir;
    vec3 axis=modelViewMatrix[0].xyz;
    vec3 origin=-(modelViewMatrix[3].xyz*mat3(modelViewMatrix))/dot(axis,axis);
    vec3 local=(origin-launch)/width;
    eye=local+dir*(dot(local,dir)*(1./stretch-1.));
    shell=position;
    grain=vec3(hash(i+1.2),hash(i+.5),hash(i-3.4));
    charge=vec4(a,gain,fuel,track?1.:0.);
    vec3 outer=position+dir*(dot(position,dir)*(stretch-1.));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(launch+outer*width,1.);
  }
`
const ejectaPixel = `
  uniform highp sampler3D grains;
  uniform float radial,px;
  uniform vec3 insolation;
  varying vec3 eye,shell,grain,jet;
  varying vec4 charge;

  float cell(vec3 p){return texture(grains,p).r-.5;}
  float billow(vec3 p,vec3 motion){
    float a=cell(p+motion);
    float b=cell(p*2.25+a*.032-motion*.52);
    float c=cell(p*5.78+b*.019+motion*.38);
    float d=cell(p*15.41+c*.022+grain.yzx);
    return a*.59+b*.44+c*.285+d*.164;
  }
  void main(){
    vec3 ray=normalize(shell-eye);
    vec3 mid=eye-ray*dot(ray,eye);
    float chord=1.-dot(mid,mid);
    if(chord<=0.||charge.y<.003) discard;
    float halfPath=sqrt(chord);
    float steps=px<84.||px>1060.?7.:(px<193.?10.:14.);
    float ds=2.*halfPath/steps;
    float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 p=mid+ray*(ds*(.18+.64*offset)-halfPath);
    vec4 plume=vec4(0.);
    float life=charge.x;
    float age=1.-exp(-life*3.7);
    float track=charge.w;
    vec3 flow=-jet*(life*.074+.026*age);
    vec3 sun=insolation;
    float freq=.061+.047*age+.032*life;
    vec3 travel=cross(jet,vec3(.18,-.79,.29))*life*.057;
    for(int i=0;i<14;i++){
      if(float(i)>=steps||plume.a>.973)break;
      float z=dot(p,jet);
      vec3 r=p+track*cross(jet,vec3(.31,-.35,.27))*(z*z-.27);
      vec3 loc=r*freq+grain+travel*dot(r,r)+track*(jet*.218*z);
      // A thick lobe hides its source. The thinner curl behind its
      // leading edge transmits the white centre through incandescent gas.
      float f=billow(loc,flow);
      float r2=dot(r,r);
      float inner=cell(loc*.63-flow*.48);
      float fold=inner*.34+f;
      float density=.599+1.24*fold-sqrt(r2)+track*(.069-.097*z);
      density*=1.-smoothstep(.76,1.,r2);
      float alpha=(1.-exp2(-max(0.,density)*ds*16.2))*(1.-plume.a);
      if(alpha>.0006){
        float exposed=cell(loc+flow+sun*.027);
        float sunward=smoothstep(-.51,.45,dot(p,sun)+fold-exposed*.86);
        float charred=smoothstep(.033,.32,density);
        float veil=cell(loc*2.25+f*.031+flow*.36);
        float fissure=cell(loc*9.12+flow+veil*.045);
        float heat=charge.z*(.866+.49*f)-life*.964-.50*r2+.59*track*z;
        float billows=(.32*inner-.57*veil+.203*fissure)*(.69+.83*charred);
        float cooled=smoothstep(.015,.21,life)*(1.-.57*track);
        heat+=billows-max(0.,-z)*.14-cooled*charred*(.245+.26*veil);
        float h=clamp(heat*.942+.035,0.,1.);
        float hot=h*h;
        vec3 ash=mix(vec3(.0021,.0037,.0068),vec3(.031,.036,.047),sunward)*(.71+.53*f);
        ash+=vec3(.087,.112,.155)*sunward*sunward*(1.-charred);
        vec3 wall=vec3(1.16,.067,.002)*hot+vec3(2.06,.53,.034)*hot*hot;
        vec3 core=vec3(3.2,2.01,1.16)*pow(h,12.);
        float cooling=exp2(-life*5.4)*charge.z;
        vec3 fire=wall+core+vec3(.177,.021,.002)*cooling*(1.-.44*charred);
        vec3 ice=vec3(.013,.18,.49)*h+vec3(.26,1.28,1.92)*hot;
        plume+=vec4(ash+mix(fire,ice,radial),1.)*alpha;
      }
      p+=ray*ds;
    }
    gl_FragColor=plume*charge.y;
  }
`

// Hot trails are ribbons between two points of the same ballistic path.
// Measure the width in view space, leaving depth writes to the solid ships.
const streamVertex =
  fields +
  `
  varying vec2 st;
  varying vec3 layer;
  uniform float lengthKM, pixelKM;
  void main(){
    st=position.xy;
    float i=serial;
    float n=hash(i+.1);
    float p=clamp(age,0.,1.);
    if(i<.5) {
      float flare=.61*exp(-p*23.)+.12*exp(-abs(p-.18)*28.);
      float fade=mix(flare,.18*(1.-smoothstep(.0,.48,p)),low);
      float growth=mix(.61+1.37*p,.34,low);
      // The diffraction halo can span several pixels even when the
      // physical field fits in one pixel. Do not inflate the hull or cloud.
      float tiny=(1.-smoothstep(7.,40.,px))*(1.-low)*(1.-scrap);
      float width=clamp(lengthKM*growth,pixelKM*(17.+tiny*19.),pixelKM*610.);
      fade*=1.+1.15*tiny;
      vec4 q=modelViewMatrix*vec4(mix(puncture,breach*.091,smoothstep(.0,.076,p))+momentum*age,1.);
      q.xy+=st*width*vec2(1.62,.93);
      q.z+=min(lengthKM*.24,-q.z*.25);
      layer=vec3(0.,power*fade,radial);
      gl_Position=projectionMatrix*q;
      return;
    }
    if(i>=450.){
      // Coherent fans peel off each magazine in turn. A few fragments
      // vent a long trail. The cooler flecks use only shutter travel.
      float j=i-450., sector=floor(j/32.);
      float index=mod(j,32.);
      float slot=mod(sector,3.);
      float side=slot<.5?0.:(slot<1.5?1.:-1.);
      float lag=slot<.5?.0:(side>0.?.16:.31);
      float birth=lag+.123*hash(sector+71.93)+.027*hash(j+.23);
      float t=(age-birth)*(.92+.85*hash(sector+28.));
      if(t<0.||t>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 root=vec3(.338*side,.0,.0)+.053*spoke(sector+8.93)+age*momentum;
      vec3 axis=normalize(spoke(sector+26.)+.36*breach+vec3(side*.48,0.,0.));
      float scatter=.021+.193*hash(sector+86.)*hash(j+29.4);
      vec3 dir=normalize(axis+spoke(j+17.33)*scatter);
      float v=(.66+1.23*hash(sector+.64))*(.32+.73*n);
      float lengthNow=v*t*1.397;
      float trail=mix(.004,.028,hash(j+21.4));
      if(index<.5)trail=.19;
      float end=lengthNow-min(lengthNow,trail*v*(1.37-t))*(.5-.5*st.x);
      vec4 q=modelViewMatrix*vec4(root+dir*end,1.);
      vec3 slope=mat3(modelViewMatrix)*dir;
      vec2 across=vec2(-slope.y,slope.x)/max(.000001,length(slope.xy));
      float hot=hash(j+63.98);
      float w=max(.87*pixelKM,lengthKM*(.0006+.0011*hot*hot));
      q.xy+=st.y*w*across;
      float glow=power*(.24+3.58*hot*hot)*smoothstep(.0,.024,t)*pow(1.-t,2.);
      glow*=smoothstep(110.,310.,px)*(1.-smoothstep(1040.,1536.,px));
      layer=vec3(3.,glow*(index<.5?.34:1.),hot);
      gl_Position=projectionMatrix*q;
      return;
    }
    if(i>=296.){
      if(low>.5||radial>.5||px<125.||px>1440.||scrap>.5){
        gl_Position=vec4(2.,2.,2.,1.);
        return;
      }
      float k=floor((i-296.)/11.);
      float n=hash(i+.086);
      float a=ejection(k);
      if(a<=.0||a>.96){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 path=course(k);
      bool head=mod(i-296.,11.)<.5;
      vec3 crest=leading(k,a);
      float energy=smoothstep(.0,.061,a)*(1.-smoothstep(.31,.89,a));
      if(head){
        vec4 here=modelViewMatrix*vec4(crest,1.);
        float width=clamp(lengthKM*(.012+.094*n),pixelKM*1.6,pixelKM*73.);
        here.xy+=st*width*vec2(1.46,.94);
        layer=vec3(0.,power*energy*(.04+.57*n)*(.72+.28*sin(53.*age+i)),0.);
        gl_Position=projectionMatrix*here;
        return;
      }
      float d=(.026+.198*n)*a;
      vec3 drift=spoke(i+.12)*d;
      float travel=hash(i+3.71);
      vec3 pt=crest+drift-path*d*(travel+(.5-.5*st.x)*.31);
      vec3 face=mat3(modelViewMatrix)*path;
      vec2 across=vec2(-face.y,face.x)/max(.00001,length(face.xy));
      vec4 here=modelViewMatrix*vec4(pt,1.);
      here.xy+=st.y*across*max(.89*pixelKM,.0013*lengthKM);
      layer=vec3(2.,power*energy*(.43+n*3.6),0.);
      gl_Position=projectionMatrix*here;
      return;
    }

    bool vent=i>=176.;
    if(low>.5||(!vent && i>mix(26.,176.,smoothstep(5.,52.,px)))||
       (vent && (broken<.5 || px<35.))){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    if(i<1.5){
      // The planar corona belongs to the relay array, not a ship.
      if(radial<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
      float pulse=clamp((age-.016)*2.4,0.,1.);
      float width=.16+1.56*(1.-pow(1.-pulse,1.43));
      float a=seed*.94;
      vec3 up=vec3(0.,cos(a),sin(a));
      vec3 right=vec3(1.,.0,.0);
      if(radial>.5)up=vec3(0.,0.,1.);
      vec3 arc=(right*st.x+up*st.y)*width;
      layer=vec3(1.,power*smoothstep(.0,.095,pulse)*(1.-pulse)*(1.-scrap),radial);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(arc,1.);
      return;
    }
    float a=(p-.18*pow(hash(i+5.3),2.))*(1.02+hash(i+22.)*1.42);
    float end=i<236.?1.:-1.;
    if(vent)a=(p-(end>0.?.16:.31)-.083*hash(i+2.3))*(1.68+n*1.9);
    if(a<=0. || a>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    float group=floor(i*.11);
    vec3 dir=normalize(mix(spoke(i),spoke(group),.69+.26*n) + breach*.18);
    vec3 root=mix(puncture,seat(group),step(.369,n))+dir*.034+momentum*age;
    if(vent){
      root=vec3(.35*end,.017*sin(seed),.065*cos(seed))+momentum*p;
      dir=normalize(dir*(.14+.39*n)+vec3(end,.13*sin(seed),.24*cos(seed)));
    }
    float speed=.3+hash(i+9.)*1.32;
    float front=a*(speed+.62);
    float tail=max(0.,front-(.008+.052*n)*speed*(1.-a));
    vec4 v=modelViewMatrix*vec4(root+dir*mix(tail,front,.5+.5*st.x),1.);
    vec3 slope=mat3(modelViewMatrix)*dir;
    vec2 normal=vec2(-slope.y,slope.x)/max(.000001,length(slope.xy));
    float thickness=max(pixelKM*.78,min(pixelKM*4.,lengthKM*(.001+.0033*n*n)));
    v.xy+=normal*st.y*thickness;
    float intensity=power*(1.-a)*(.44+1.83*n)*(1.+.24*min(1.,broken));
    layer=vec3(2.,intensity,radial*step(.22,n));
    gl_Position=projectionMatrix*v;
  }`
const streamPixel = `
  varying vec2 st;
  varying vec3 layer;
  uniform float age,low,seed;
  void main(){
    vec3 tint=mix(vec3(1.,.405,.095),vec3(.15,.72,1.),layer.z);
    float r=length(st);
    vec3 e;
    if(layer.x<.5){
      vec2 q=st*vec2(1.72,1.);
      float d=length(q);
      float heat=exp(-d*3.3)+exp(-d*14.)*1.8;
      float fringe=(1.-smoothstep(.1,.94,r))*exp(-abs(st.y)*110.)*(1.-low);
      e=tint*(heat+fringe*.75)+vec3(exp(-d*23.)*1.74);
      e*=1.-smoothstep(.68,1.,r);
    }else if(layer.x<1.5){
      float a=atan(st.y,st.x);
      float detail=.008*sin(13.*a+seed)+.003*sin(69.*a-.84)+.013*sin(6.*a+age*4.);
      float d=abs(r-.90+detail);
      float rim=.38*exp(-d*146.)+.24*exp(-d*21.);
      float shine=.26+pow(.5+.5*sin(3.*a+seed),2.);
      e=tint*rim*shine;
    }else{
      // A subpixel ribbon can cover a multisample without covering the
      // pixel centre. Bound extrapolation before the HDR resolve.
      float y=max(0.,1.-abs(st.y));
      float tail=clamp(.5+.5*st.x,0.,1.);
      if(layer.x>2.5)tint=mix(vec3(.88,.083,.007),vec3(1.48,.69,.205),layer.z);
      e=(tint+vec3(.65,.52,.43)*(tail*tail*tail))*(y*y*tail);
    }
    gl_FragColor=vec4(e,layer.y);
  }`

// Tapered metal plates tumble independently around their own centre of
// mass. One sheared edge remains hot longer than the two broad faces.
const plateVertex =
  fields +
  `
  varying vec3 shade;
  varying float fade;
  uniform vec3 insolation;
  vec3 rotatePiece(vec3 p,vec3 axis,float a){
    float c=cos(a),s=sin(a);
    return p*c+cross(axis,p)*s+axis*dot(axis,p)*(1.-c);
  }
  void main(){
    float i=serial;
    float n=hash(i+13.7);
    if(i>=48.){
      // Splinters remain opaque against the fire. Their tips and freshly
      // sheared faces catch it even after their own incandescence decays.
      float group=floor((i-48.)/12.);
      float slot=mod(group,3.);
      float side=slot<.5?0.:(slot<1.5?1.:-1.);
      float lag=slot<.5?.0:(side>0.?.16:.31);
      float born=lag+.115*hash(group+.79)+.05*hash(i+.17);
      float t=(age-born)*(.97+.648*hash(i+.74));
      if(t<0.||t>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 thrust=normalize(spoke(group+43.)+.21*breach+vec3(.61*side,0.,0.));
      vec3 heading=normalize(thrust+spoke(i+8.3)*.385);
      float reach=(.51+.66*hash(group+.34))*(.4+.87*n);
      vec3 pack=vec3(.338*side,.0,.0)+.064*spoke(group+.93)+age*momentum;
      vec3 part=pack+heading*reach*(1.34*t);
      vec3 axis=spoke(i+1.82);
      float spin=seed+i+t*(8.+n*23.);
      vec3 plate=position*vec3(.019,.002,.008);
      plate.x+=.83*plate.z;
      plate.z*=1.-1.4*position.x;
      plate*=.22+1.05*pow(hash(i+3.52),3.);
      vec3 face=rotatePiece(normal,axis,spin);
      vec3 pt=part+rotatePiece(plate,axis,spin);
      float blaze=(.28+.72*pow(hash(i+7.1),4.))*exp(-5.1*t);
      float light=max(0.,-dot(heading,face));
      shade=vec3(.006,.009,.016)+vec3(.083,.094,.15)*max(0.,dot(face,insolation));
      shade+=vec3(1.85,.391,.044)*blaze*(light+.67*step(.35,position.x));
      fade=power*smoothstep(.0,.035,t)*(1.-smoothstep(.56,1.,t));
      fade*=smoothstep(110.,269.,px)*(1.-smoothstep(1100.,1536.,px));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
      return;
    }
    bool leadingPiece=i<14. && radial<.5 && scrap<.5 && px>=125. && px<=1440.;
    float a=leadingPiece ? ejection(i) : (age-hash(i+1.07)*.13)*(1.+.48*n);
    if(a<0.||a>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec3 dir=spoke(i+2.4);
    vec3 axis=spoke(i+1.67);
    float spin=seed+i+a*(4.+n*10.);
    vec3 centre=seat(i)+dir*(.09+a*(.43+hash(i+5.21)))+momentum*age;
    vec3 v=position*vec3(.008+.042*pow(n,3.),.002+.005*n,.006+.009*n);
    if(leadingPiece){
      dir=course(i);
      centre=leading(i,a);
      v*=.72+hash(i+.61)*.48;
    }else if(broken>.5){
      // Keep the fallback boxes out of the intact keel and its plates.
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }

    v.x+=.29*v.z;
    v.z*=1.+.62*position.x;
    vec3 pt=centre+rotatePiece(v,axis,spin);
    vec3 face=normalize(normalMatrix*rotatePiece(normal,axis,spin));
    float light=max(0.,dot(face,vec3(.42,.68,.59)));
    shade=vec3(.018,.023,.031)+vec3(.071,.084,.13)*light;
    float edge=step(.4,position.x)+max(0.,-dot(rotatePiece(normal,axis,spin),dir))*.5;
    shade+=mix(vec3(1.4,.42,.05),vec3(.06,.87,1.25),step(.5,radial))*edge*exp(-a*5.);
    fade=power*(1.-smoothstep(.59,1.,a));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
  }`
const platePixel = `
  varying vec3 shade;
  varying float fade;
  void main(){
    gl_FragColor=vec4(shade,fade);
  }`

function poolItem(scene) {
  const root = new T.Group()
  root.name = 'Hull rupture'
  const uniforms = {
    grains: { value: gasField() },
    breach: { value: new T.Vector3() },
    puncture: { value: new T.Vector3() },
    insolation: { value: new T.Vector3() },
    momentum: { value: new T.Vector3() },
    age: { value: 0 },
    spindle: { value: 0 },
    seed: { value: 0 },
    radial: { value: 0 },
    broken: { value: 0 },
    scrap: { value: 0 },
    low: { value: 0 },
    px: { value: 0 },
    power: { value: 1 },
    lengthKM: { value: 1 },
    pixelKM: { value: 0.001 },
  }
  const add = (name, geometry, vertexShader, fragmentShader, order, opts) => {
    const material = new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      forceSinglePass: true,
      toneMapped: false,
      ...opts,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.renderOrder = order
    root.add(mesh)
    return mesh
  }
  const clouds = add('Ejecta', gas, ejectaVertex, ejectaPixel, 6, { premultipliedAlpha: true })
  const metal = add('Hull plates', platePool, plateVertex, platePixel, 7)
  const flash = add('Radial discharge', streaks, streamVertex, streamPixel, 8, {
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  })
  root.visible = false
  scene.add(root)
  let housing
  return {
    root,
    clouds,
    metal,
    flash,
    u: uniforms,
    shell: shedPlates(root, uniforms),
    relay(visible) {
      if (visible && !housing) {
        housing = shatteredRelay(uniforms)
        root.add(housing)
      }
      if (housing) housing.visible = visible
    },
  }
}
export function breakLight(scene, canvas, prepare, collapse) {
  const pool = []
  const at = new T.Vector3(),
    ndc = new T.Vector3(),
    inverse = new T.Quaternion()
  const get = (i) => (pool[i] ??= poolItem(scene))
  const debris = new Map()
  // Cooling fragments are decoration around a real, named salvage
  // contact. They cannot outlive it or displace a fresh explosion.
  const cooled = []
  // The server can retire a ship while its last incoming round is
  // still in flight. Keep just the rendered hull until contact. Targeting
  // and selection release the actor immediately, even if its id is reused.
  function coast(actor, t, release) {
    for (const [b, part] of debris) {
      if (part.actor !== actor || (!b.fall && t >= b.ignite) || part.release) continue
      lossPosition(actor.obj.position, b)
      part.release = release
      return true
    }
    return false
  }
  function finish(part) {
    if (part.release) part.release(part.actor.obj)
    part.actor = part.release = null
  }
  function drop(b) {
    const part = debris.get(b)
    finish(part)
    part.geometry?.dispose()
    part.detail?.release()
    if (b.fall) {
      b.fall.dispose()
      b.fall = null
      // A reduced-motion toggle can happen midway through a breakup.
      // Only the ordinary short flash is eligible after releasing the mesh.
      b.duration = 1.34
    }
    debris.delete(b)
  }
  function trim(s, t, quiet) {
    cooled.length = 0
    for (const [b, part] of debris) {
      const active = s?.ruptures?.includes(b)
      if (part.actor && (!active || quiet || (!b.fall && t >= b.ignite))) finish(part)
      if (quiet && b.fall) { drop(b); continue }
      if (active) continue
      if (
        s &&
        part.linger &&
        part.geometry &&
        t < b.ignite + b.duration * 4.2 &&
        s.scene?.sector?.id === part.zone &&
        s.scene?.sector?.orbit === part.orbit &&
        s.entities?.some((e) => e.id === b.wreck && e.kind === 'wreck')
      ) {
        cooled.push(b)
      } else drop(b)
    }
  }
  function hide(i) {
    for (; i < pool.length; i++) {
      pool[i].root.visible = false
      pool[i].shell()
    }
  }
  let lastCut
  const clear = () => {
    lastCut = undefined
    hide(0)
    trim()
    if (canvas?.dataset.rupture) delete canvas.dataset.rupture
  }
  // Capture attitude before the old actor is recycled. Pilots already
  // leave a persistent, open wreck with its own physical break planes.
  function snapshot(s, actors, ship, model, quiet, plateLimit = 6) {
    if (debris.size) trim(s, performance.now() / 1000)
    for (const b of s.ruptures || []) {
      if (b.rotation) continue
      const actor = actors.get(b.victim)
      const source = b.victim === s.id ? model === b.model && ship : actor?.model === b.model && actor.obj
      // Detached metal stays in the scene, outside the actor map. The
      // target, its pick surface, lock channels and controls retire now.
      if (!quiet && collapse && b.type === 'structure' && actor && debris.size < plateLimit) {
        b.fall = collapse(scene, b, actor, s)
        if (b.fall) debris.set(b, { actor })
      }
      if (!quiet && b.type === 'ship' && source && actor && actor.prior?.kind !== 'player') {
        const mesh = source.userData.solid?.userData.outerPlate?.()
        if (mesh) {
          if (debris.size >= plateLimit && cooled.length) drop(cooled.shift())
          if (debris.size < plateLimit)
            debris.set(b, {
              detail: source.userData.solid.userData.borrowOuter?.(),
              mesh,
              linger: !!b.wreck && b.size >= 1.2,
              actor: b.ignite > b.start && !actor.fixed && source.visible ? actor : null,
              zone: s.scene?.sector?.id,
              orbit: s.scene?.sector?.orbit,
            })
        }
      }
      if (b.type === 'node') b.spindle = source?.userData?.solid?.children?.[1]?.rotation?.z ?? 0
      const face = b.face
      b.rotation = source
        ? source.quaternion.clone()
        : new T.Quaternion().setFromEuler(
            new T.Euler(0, face ? Math.PI / 2 - face.bearing : 0.65, face?.pitch || 0, 'YZX'),
          )
    }
  }
  function split(b, part, t) {
    part.geometry = partingHull(part.mesh, b.seq)
    part.mesh = null
    lastCut = t
  }
  // Exhibition cameras can reveal a group of already burning ships in a
  // single cut. Use spare frames to split one hidden hull at a time, after
  // its actual loss. The normal draw pass always takes precedence on seek.
  function prepareNext(t) {
    if (lastCut === t) return
    for (const [b, part] of debris) {
      if (part.mesh && t >= b.ignite && t < b.ignite + 0.98 * b.duration) {
        split(b, part, t)
        break
      }
    }
  }
  function draw(s, cam, t, h, quiet, sunlight, volumeLimit = 6) {
    if (!pool.length && prepare && (s.scene?.rift?.objective || s.self?.fire || s.impacts?.length)) {
      const first = get(0)
      if (!quiet && s.scene?.rift?.objective?.marks?.some((m) => m.role === 'node')) first.relay(true)
      prepare(first.root)?.catch?.(() => {})
    }
    if (debris.size) trim(s, t, quiet)
    if (!s.ruptures?.length && !cooled.length) {
      if (debris.size || pool[0]?.root.visible) clear()
      return
    }
    const pixel = 2 / (h * cam.projectionMatrix.elements[5])
    let used = 0,
      signal,
      best = 0,
      mark = ''
    let surfaces = 0,
      detailed = 0
    const active = s.ruptures || []
    const losses = cooled.length ? active.concat(cooled) : active
    for (const b of losses) {
      if (used >= maxRuptures) break
      const since = t - b.ignite,
        age = since / b.duration
      const pending = since < 0
      const cold = !stillBurning(b, t)
      if (
        !b.rotation ||
        t < b.start ||
        (pending && ((b.type !== 'node' && !debris.has(b)) || quiet)) ||
        (cold && !debris.get(b)?.linger) ||
        (quiet && age > 0.48)
      )
        continue
      lossPosition(at, b)
      ndc.copy(at).applyMatrix4(cam.matrixWorldInverse)
      const depth = -ndc.z
      if (depth <= cam.near || depth > cam.far) continue
      const d = at.distanceTo(cam.position)
      const small = b.type === 'light',
        scrap = b.type === 'scrap',
        node = b.type === 'node'
      const length = b.size * (node ? relayEnvelope : scrap ? 0.73 : small ? 1.44 : 1)
      const px = length / (depth * pixel)
      ndc.applyMatrix4(cam.projectionMatrix)
      const margin = Math.max(0.044, (px / h) * 3.4)
      if (Math.abs(ndc.x) > 1 + margin || Math.abs(ndc.y) > 1 + margin || (px < 0.56 && b.focus <= 1))
        continue
      // Never put an opaque flash over the cockpit, even under a titan.
      const near = clamp((d / length - 0.34) * 2.4, 0, 1)
      if (near < 0.02) continue
      const score = b.focus * Math.min(1, px / 28)
      if (!pending && !cold && !b.heard) {
        b.heard = true
        if (since < 0.24 && score > best && !document.hidden) {
          best = score
          signal = {
            pan: clamp(ndc.x, -0.8, 0.8),
            level: clamp(score * 0.5, 0.15, 1) * Math.min(1, 0.58 + 0.46 * Math.sqrt(b.size) + px * 0.001),
            size: b.size,
            type: b.type,
            vents: debris.has(b) ? b.duration : 0,
          }
        }
      }
      if (b.fall) {
        if (!pending) mark = 'citadel'
        continue
      }
      const { root, clouds, metal, flash, relay, shell, u } = get(used++)
      let plates
      if (!quiet && px > 24 && (age < 0.98 || debris.get(b)?.linger)) {
        const part = debris.get(b)
        if (part?.mesh) split(b, part, t)
        plates = part?.geometry
      }
      // Prepare the cut in advance, but never light the seams or
      // replace the intact surface until the shot reaches the hull.
      if (pending && !node) {
        const part = debris.get(b)
        if (part?.release) part.actor.obj.userData.solid.userData.coast?.(t)
      }
      const outside = plates && !pending && px >= 184 && detailed < 2 ? debris.get(b).detail : null
      if (outside) detailed++
      shell(pending ? null : plates, outside, age)
      u.broken.value = plates ? (debris.get(b).linger ? 2 : 1) : 0
      if (!pending && !cold && (!mark || b.focus >= 3)) mark = b.type
      relay(node && !quiet && age < 0.6 && px > 4 && used <= 6)
      u.spindle.value = b.spindle || 0
      flash.visible = !pending && !cold
      root.position.copy(at)
      root.quaternion.copy(b.rotation)
      root.scale.setScalar(length)
      root.visible = true
      u.breach.value.set(0.14, 0.22, 0.88)
      inverse.copy(b.rotation).invert()
      if (b.from) u.breach.value.fromArray(b.from).applyQuaternion(inverse)
      fragmentMotion(u.momentum.value, b, length).applyQuaternion(inverse)
      u.breach.value.normalize()
      if (b.puncture)
        u.puncture.value.fromArray(b.puncture).sub(at).applyQuaternion(inverse).divideScalar(length)
      else u.puncture.value.copy(u.breach.value).multiplyScalar(0.091)
      if (sunlight) u.insolation.value.copy(sunlight).applyQuaternion(inverse).normalize()
      else u.insolation.value.set(-0.73, 0.53, 0.44)
      u.age.value = age
      u.seed.value = (b.seq * 1.32187) % 71
      u.radial.value = node ? 1 : 0
      u.scrap.value = scrap ? 1 : 0
      u.px.value = px
      u.lengthKM.value = length
      u.pixelKM.value = depth * pixel
      u.low.value = quiet ? 1 : 0
      u.power.value =
        near * (scrap ? 0.45 : small ? 0.7 : 1) * Math.min(1, (b.focus >= 2 ? 0.76 : 0.38) + px * 0.04)
      clouds.visible =
        !pending && !quiet && !scrap && px >= 8 && age < 0.95 && surfaces < h * h * 0.6 && used <= volumeLimit
      if (clouds.visible) surfaces += px * px
      const close = clouds.visible && !node && !small && px > 110 && px < 1536
      flash.geometry = close ? spray : streaks
      metal.geometry = close ? spall : platePool
      metal.visible = (!plates || (px >= 125 && px <= 1440)) && !pending && !cold && !quiet && px > 27
    }
    hide(used)
    if (signal) s.breakSound?.(signal)
    if (canvas) {
      if (!mark) {
        if (canvas.dataset.rupture) delete canvas.dataset.rupture
      } else if (canvas.dataset.rupture !== mark) canvas.dataset.rupture = mark
    }
  }
  return { snapshot, coast, draw, clear, prepareNext }
}
