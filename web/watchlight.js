import * as T from 'three'
import { stampGLSL, workStamps } from './watchmarks.js'
import { poseGLSL, shadowGLSL } from './watchshadow.js'
import { casualtyGLSL } from './cabinheat.js'
import { finishGLSL } from './bridgefinish.js'

// The room is in ship space. Keep the light vectors in this frame as
// the pilot turns to examine a display or looks up from the watch floor.
const vertex = `
attribute vec2 plate;
#ifdef CASTING
  ${poseGLSL}
  varying vec4 station;
  varying vec3 emitter;
#endif
varying vec3 eyePos, nrm, tint, panel;
varying vec3 localPos,localNormal;
varying vec2 shape;
varying float variation;
uniform float time;
void main(){
  vec3 p=position;
  vec3 n=normal;
  variation=fract(float(gl_InstanceID)*.6548);
  shape=plate;
  #ifdef CASTING
    variation=duty.z;
    int bits=int(plate.y);
    int bone=bits&31;
    int finish=(bits>>5)&15;
    int row=int(duty.x)-1;
    vec4 source=vec4(0.,1.05,-.74,0.);
    if(row>=0){
      source=texelFetch(poses,ivec2(0,row),0);
      pose(bone,row,p,n);
    }
    station=vec4(duty.y,float(finish),source.w,p.y);
    emitter=(instanceMatrix*vec4(source.xyz,1.)).xyz;
    tint=color;
    if(row>=0 && plate.x<1.5){
      if(finish==1||finish==7){
        vec3 grade=mix(vec3(.72,.91,1.08),vec3(1.18,1.23,1.14),variation);
        if(duty.y>1.5)grade*=mix(vec3(.94,1.,1.),vec3(1.64,1.41,1.14),step(.47,variation));
        tint*=grade;
      }
      if(finish==9)tint*=mix(vec3(.48,.39,.32),vec3(1.22,1.38,1.54),variation);
      if(finish==10)tint*=mix(vec3(.39,.36,.32),vec3(2.31,2.67,3.14),variation*variation);
      if(finish==6 && duty.y<1.5 && variation>.57)tint=tint.bgr*vec3(.92,1.86,1.12);
    }
  #else
    tint=instanceColor;
  #endif
  mat3 basis=mat3(instanceMatrix);
  panel=vec3(length(basis[0]),length(basis[1]),length(basis[2]));
  eyePos=(instanceMatrix*vec4(p,1.)).xyz;
  localNormal=normal;
  localPos=position;
  nrm=normalize(basis*(n/panel));
  gl_Position=projectionMatrix*viewMatrix*vec4(eyePos,1.);
}`

const fragment = `
varying vec3 eyePos, nrm, tint, panel;
varying vec3 localPos,localNormal;
varying vec2 shape;
varying float variation;
uniform float time;
uniform vec3 solar, irradiance;
uniform float span,action;
${casualtyGLSL}
uniform int wellCount;
uniform vec4 well[3];
uniform vec3 lumen[3];
#ifdef CASTING
  varying vec4 station;
  varying vec3 emitter;
#endif
uniform int portCount;
uniform vec3 portAxis[3],portPower[3];
uniform vec3 table;
uniform highp sampler3D rough;
uniform sampler2D diffuseSky;
uniform bool lit;
${finishGLSL}
${shadowGLSL}
#ifdef CASTING
  ${stampGLSL}
#endif
float noiseAt(vec3 p){return texture(rough,p).r;}
float sq(float v){return v*v;}
float hash(vec2 p) {
  return fract(52.982*fract(dot(p,vec2(.06711,.005837))));
}
// Use the bind-pose axes of the actual glass. A slate has a different
// tilt from a console. Its image must travel with the hinge and wrist.
vec3 status(vec3 pt){
  vec2 uv=pt.xy+vec2(.14,.6)*pt.z;
  float id=variation;
  #ifdef CASTING
    if(station.x<2.5){
      if(station.x>1.5 && abs(pt.x)<.199){
        uv=vec2(pt.x/.38,dot(pt.yz-vec2(1.36,-.52),vec2(.62161,-.78333))/.217)+.5;
      }else{
        uv=pt.xz*vec2(21.,23.);
      }
    }else if(station.x<4.5){
      if(pt.y<.876){
        uv=vec2((pt.x-.012)/.392,dot(pt.yz-vec2(.827,-.622),vec2(.23654,-.97159))/.215)+.5;
        id+=.369;
      }else if(abs(pt.x)<.304){
        uv=(pt.xy-vec2(0.,1.074))/vec2(.593,.351)+.5;
      }else{
        float s=sign(pt.x);
        uv=vec2(dot(pt.xz-vec2(s*.515,-.769),vec2(.933,s*.361))/.339,(pt.y-1.051)/.31)+.5;
        id+=s*.413;
      }
    }else{
      if(pt.y>2.2)uv=(pt.xy-vec2(.313,2.561))/vec2(.221,.141)+.5;
      else uv=vec2((pt.x+.281)/.161+.5,fract((pt.y-.218)/.236+.5));
      id+=floor(pt.y*3.752)*.22;
    }
  #endif
  vec2 p=fract(uv);
  vec2 delta=fwidth(uv);
  float alias=smoothstep(.034,.14,length(delta));
  vec3 blue=vec3(.073,.552,.923), white=vec3(.726,.889,.985), amber=vec3(1.,.442,.083);
  float t=fract(id+time*.126);
  float row=floor(p.y*19.);
  float r=hash(vec2(row,id));
  float threshold=.347+.533*hash(vec2(id,row+floor(time*.42+r)));
  float bar=step(.384,p.x)*step(p.x,threshold)*step(.31,fract(p.x*42.));
  float lines=step(.563,fract(p.y*19.));
  float label=step(.068,p.x)*step(p.x,.134+.147*r)*step(.18,fract(p.x*77.));
  vec3 chart=mix(blue,white,step(.63,r))*label*.81*lines;
  float type=fract(id*2.791);
  if(type<.36){
    chart+=lines*bar*mix(blue,amber,step(.851,r))*.877;
    chart+=white*step(.902,p.x)*step(p.x,.951)*step(.914,r)*lines;
  }else if(type<.72){
    vec2 q=p-vec2(.605,.492);
    q.x*=1.372;
    float rad=length(q);
    float circle=step(rad,.414)*smoothstep(.957,1.,cos(rad*61.));
    float crosshair=max(0.,1.-78.*min(abs(q.x),abs(q.y)));
    float beam=pow(max(0.,dot(q/max(rad,.001),vec2(sin(t*6.283),cos(t*6.283)))),16.);
    chart+=blue*(circle*.62+crosshair*.54+beam*.237)*step(.299,p.x);
    chart+=amber*(1.-smoothstep(.011,.021,length(q-vec2(.173,.077))));
  }else{
    float trace=abs(p.y-.572-.131*sin(10.*p.x+id*7.+t)-.054*cos(32.*p.x+3.1*id));
    float trace2=abs(p.y-.38-.061*cos(31.*p.x+.5)-.117*sin(8.*p.x+id*4.));
    chart*=.58;
    chart+=(amber*(1.-smoothstep(.008,.019,trace))+
      blue*(1.-smoothstep(.006,.017,trace2)))*step(.237,p.x);
    chart+=white*.33*step(.371,p.x)*step(.419,fract(p.x*66.))*step(p.y,.146);
  }
  float edge=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
  float mask=smoothstep(.016,.036,edge);
  float grid=step(.975,max(cos(p.x*94.25),cos(p.y*62.83)));
  chart+=blue*(grid*.115+.126+exp2(-61.*abs(p.y-t))*.152);
  chart+=mix(blue,amber,step(.86,p.x))*step(.918,p.y)*.871;
  chart+=white*step(.078,p.x)*step(p.x,.26)*step(.937,p.y)*.61;
  vec3 c=mix(chart*mask,blue*.243+white*.021,alias);
  return c*mix(.674,1.12,variation)+vec3(.003,.011,.019);
}
// A bevel width in metres, independent of the length of each girder.
vec3 surface(vec3 n,vec3 v){
  #ifndef CASTING
    if(shape.y>0.)return n;
    float b=min(.023,.156*min(panel.x,min(panel.y,panel.z)));
    vec3 trim=(.5-abs(localPos))*panel;
    vec3 corner=sign(localPos)*max(vec3(0.),vec3(b)-trim);
    mat3 frame=mat3(dFdx(eyePos),dFdy(eyePos),n);
    vec3 sx=dFdx(localPos)*panel;
    vec3 sy=dFdy(localPos)*panel;
    vec2 g=vec2(dot(sx,corner),dot(sy,corner));
    vec3 along=cross(frame[1],n), across=cross(n,frame[0]);
    vec3 bevel=(along*g.x+across*g.y)/max(.0000001,abs(dot(frame[0],along)));
    n=normalize(n+bevel/max(.001,b));
  #endif
  return n;
}
#ifndef CASTING
// Machine the broad faces in their own metre scale. Narrow handrails
// and the sides of steps keep an uninterrupted section.
vec3 panelCoat(vec3 albedo, inout float polish) {
  vec3 normal=abs(localNormal);
  vec2 meter, size;
  if(normal.x>.8){meter=localPos.zy;size=panel.zy;}
  else if(normal.y>.8){meter=localPos.xz;size=panel.xz;}
  else {meter=localPos.xy;size=panel.xy;}
  vec2 cell=max(vec2(1.),floor(size/vec2(1.27,.86)+.5));
  vec2 extent=size/cell;
  vec2 q=(meter+.5)*cell;
  vec2 slot=fract(q);
  vec2 uv=(slot-.5)*extent;
  float px=max(.0003,length(fwidth(meter)*size)*.51);
  float wide=smoothstep(.108,.35,min(size.x,size.y));
  float vis=wide*(1.-smoothstep(.014,.06,px));
  if(vis<=0.)return albedo;
  float bay=hash(floor(q)+vec2(.7,variation));
  vec2 edge=(.5-abs(slot))*extent;
  float bevel=min(min(edge.x,edge.y),.7071*(edge.x+edge.y-.027));
  vec2 pad=edge-vec2(.044,.037);
  float bolt=length(pad);
  float joint=1.-smoothstep(.006-px,.006+px,bevel);
  float gasket=1.-smoothstep(.0025-px,.0025+px,abs(bevel-.022));
  float flange=1.-smoothstep(.004-px,.004+px,abs(bevel-.012));
  float rivet=(1.-smoothstep(.011-px,.011+px,bolt));
  float reflectance=(.91+.156*bay)*(1.-.84*joint-.49*gasket-.824*rivet);
  float head=(1.-smoothstep(.006-px,.006+px,bolt));
  float scuff=noiseAt(eyePos*34.);
  vec3 metal=albedo*reflectance+vec3(.072,.082,.096)*(flange*.58+head)*(.29+scuff);
  polish+=vis*(head*.21+flange*.1);
  if(extent.x>.49 && extent.y>.19 && bay>.475){
    // Countersunk cooling louvres and a brass maintenance mark.
    vec2 d=uv-vec2(-.23*extent.x,.014);
    float grate=max(abs(d.x)-.082,abs(d.y)-min(.063,extent.y*.22));
    float block=1.-smoothstep(-px,px,grate);
    float fin=mix(.39,.12+.63*smoothstep(.1,.8,fract(d.x*68.)),1.-smoothstep(.003,.007,px));
    metal*=mix(1.,fin,block);
    float tag=max(abs(uv.x-.319*extent.x)-.048,abs(uv.y+.016)-.016);
    float ink=1.-smoothstep(-px,px,tag);
    vec3 enamel=mix(vec3(.417,.193,.058),vec3(.39,.416,.44),step(.7,bay));
    metal=mix(metal,enamel,ink*(.39+scuff*.41));
  }
  return mix(albedo,metal,vis);
}
#endif
float opening(vec3 p,vec3 l){
  if(l.z>-.02)return 0.;
  vec3 hit=p-l*((span+p.z)/l.z);
  float edge=.66*span-abs(hit.x);
  float above=(span>40.?.542:.408)*span-hit.y;
  float below=hit.y+span*.136+1.2;
  float seal=min(min(above,below),min(edge,above+edge-.19*span));
  return smoothstep(-.4,.5,seal);
}
vec2 bulbUV(vec3 d){
  return vec2(atan(d.x,-d.z)/6.2831853,asin(clamp(d.y,-1.,1.))/3.14159265)+.5;
}

// GGX with a finite source angle. Broaden the lobe to the dimensions
// of the actual strip instead of leaving a one-pixel point highlight.
vec3 respond(vec3 n, vec3 v, vec3 l, vec3 base, vec3 f0, float width, float angle){
  float nl=max(dot(n,l),0.);
  float nv=max(dot(n,v),.024);
  vec3 h=normalize(l+v);
  float nh=clamp(dot(n,h),0.,1.);
  float vh=clamp(dot(v,h),0.,1.);
  float a=min(1.,width*width+angle);
  float a2=a*a;
  float dist=a2/max(.00001,sq(nh*nh*(a2-1.)+1.));
  float k=.125*sq(1.+width);
  float vis=.25/(mix(nl,1.,k)*mix(nv,1.,k));
  vec3 fr=f0+(1.-f0)*pow(1.-vh,5.);
  return nl*(base*(1.-fr)+fr*min(10.,dist*vis));
}
vec3 fixture(vec3 delta,vec3 n,vec3 v,vec3 base,vec3 f0,float width,float radius){
  float d2=dot(delta,delta)+.0002;
  vec3 l=delta*inversesqrt(d2);
  return respond(n,v,l,base,f0,width,min(.6,radius*inversesqrt(d2)))/(d2+radius*radius);
}
vec3 stripLight(vec3 u,vec3 n,vec3 v,vec3 base,vec3 f0,float width,vec2 size){
  u.x-=clamp(u.x,-size.x,size.x);
  return fixture(u,n,v,base,f0,width,size.y);
}
void main(){
  vec3 p=eyePos;
  vec3 v=normalize(-p);
  vec3 n=surface(normalize(nrm),v);
  float d=length(p);
  float tag=shape.x;
  vec3 paint=tint;
  vec3 outLight;
  float role=0.,coat=shape.y;
  bool moving=false;
  #ifdef CASTING
    role=floor(station.x+.5);
    coat=floor(station.y+.5);
    moving=role<2.5;
  #endif
  if(tag>3.5){
    outLight=status(localPos);
    vec3 tintScreen=mix(vec3(.96,1.,1.),vec3(1.08,.96,.82),step(.551,variation));
    outLight*=tintScreen;
    #ifdef CASTING
      if(variation>.783 && role!=1.)outLight=mix(outLight,outLight.bgr*vec3(1.12,.724,.28),.66);
      outLight+=vec3(.38,.088,.012)*action*step(.614,variation);
    #endif
    if(casualty.x>.001){
      // Stable faults per workstation. A surviving panel has a hot
      // alarm strip. A failed one can only hold a decaying scan line.
      float circuit=fract(variation*17.38+floor(role)*.173);
      float band=step(.88,fract(localPos.y*4.3+.21));
      outLight+=vec3(.76,.042,.003)*casualty.z*band;
      float failure=smoothstep(.0,.34,casualty.y-.76*circuit);
      if(circuit>.75)failure=0.;
      float line=fract(localPos.y*1.8+incidentClock*.62+variation);
      float arc=exp2(-644.*abs(line-.4))*step(.47,circuit);
      vec3 glow=vec3(.007,.011,.015)+vec3(.12,.044,.014)*arc;
      outLight=mix(outLight,glow,failure);
    }
  }else if(tag>1.5){
    float pulse=tag<2.5?1.:.35+.65*smoothstep(.16,.25,fract(variation*17.+time*.42));
    outLight=paint*1.33*pulse;
    if(paint.r>paint.b && tag>2.5)outLight+=action*vec3(.64,.072,.007);
    if(casualty.x>.001){
      vec3 signal=vec3(1.36,.046,.004)*(.19+casualty.z);
      #ifdef CASTING
        outLight*=1.-.978*casualty.y*step(.28,variation);
        outLight=mix(outLight,signal,casualty.x*step(.75,variation));
      #else
        outLight=mix(outLight,signal,casualty.x);
      #endif
    }
  }else{
    float grain=noiseAt(.19*p);
    float wear=noiseAt(p*vec3(.408,2.26,.472));
    float bright=clamp(dot(paint,vec3(.77,1.2,.85)),0.,1.);
    bool deck=tag>.5 && n.y>.82;
    bool textile=coat==1.||coat==7.;
    bool visor=coat==4.;
    bool flesh=coat==9.;
    bool braid=coat==10.;
    bool rubber=coat==2.||coat==5.;
    bool silver=coat==3.||coat==6.;
    float layer=deck?2.:textile?0.:rubber?4.:silver||bright>.62?1.:3.;
    float repeatRate=deck?.94:textile?8.3:rubber?4.7:layer==1.?1.841:1.06;
    vec3 raw=localPos;
    #ifndef CASTING
      raw*=panel;
      if(min(panel.x,min(panel.y,panel.z))<.071 && layer==1.)repeatRate=4.87;
    #else
      if(role>2.5 && coat==3. && localPos.y>.823 && localPos.y<.866 && abs(localPos.x)>.39){
        layer=5.;
        repeatRate=11.;
      }
    #endif
    vec2 uv=millUV(raw,localNormal)*repeatRate+variation;
    vec4 sampleCoat=tooling(uv,layer);
    float grainWeight=visor?.051:flesh?.19:braid?.32:deck?.75:textile?.74:.69;
    n=relief(n,p,uv,sampleCoat.rg,grainWeight);
    float grazing=pow(clamp(1.-dot(n,v),0.,1.),3.);
    float metal=visor?.14:flesh||braid||rubber||textile?.018:silver?.81:deck?.52:.19+.47*bright;
    float gloss=.092+.47*bright+.41*grazing;
    float roughness=visor?.141:flesh?.54:braid?.62:clamp(sampleCoat.b+.038-.096*bright,.228,.88);
    vec3 patina=paint*(.775+.231*grain+.101*wear)*mix(1.,sampleCoat.a,grainWeight);
    #ifndef CASTING
      if(shape.y<.5)patina=panelCoat(patina,gloss);
    #endif
    #ifdef CASTING
      if(d<15.)patina=enamel(patina,localPos,role,grain);
    #endif
    vec3 reflectance=mix(vec3(.034),patina,metal);
    vec3 base=patina*(1.-.63*metal);
    vec3 reflection=reflect(-v,n);
    float side=p.x>0.?1.:-1.;
    float section=floor((-p.z+.38)/3.4)*3.4;
    vec3 soffit=vec3(side*(1.83+section*.23),2.43+section*.353,-section-1.32);
    vec3 rail=vec3(side*(1.38+section*.59),1.29+section*.057,-section-1.56);
    vec3 sky=vec3(.174,.31,.47)*smoothstep(-.55,.99,-n.z+.051);
    vec3 sun=irradiance*opening(p,solar)*.77;
    vec3 ambient=mix(vec3(.066,.067,.078),vec3(.148,.217,.311),n.y*.44+.48);
    vec3 light=base*(ambient+sky);
    light+=respond(n,v,solar,base,reflectance,roughness,.058)*sun;
    vec3 pool=stripLight(soffit-p,n,v,base,reflectance,roughness,vec2(.61,.45))*vec3(3.1,5.1,8.);
    pool+=stripLight(rail-p,n,v,base,reflectance,roughness,vec2(.49,.5))*vec3(2.54,1.13,.46);
    pool+=fixture(table-p,n,v,base,reflectance,roughness,1.82)*vec3(1.2,8.9,13.2);
    // The camera is fixed to the pilot seat. Static structure can sample
    // the baked irradiance ray. Moving parts use a directional fill,
    // never the projection of the equipment behind them.
    if(lit && !moving){
      vec2 angle=bulbUV(-v);
      vec3 bounce=texture(diffuseSky,angle).rgb;
      vec3 soft=texture(diffuseSky,angle,2.4).rgb;
      vec3 wash=pow(bounce,vec3(1.21));
      vec3 indirect=wash*(.029+patina*3.42)+soft*soft*(.01+.078*gloss);
      light=indirect*.802+light*.42;
      pool*=.56;
    }
    light+=pool;
    if(d<22.){
      vec3 stationPoint=vec3(abs(p.x),p.yz);
      for(int j=0;j<3;j++){
        if(j>=wellCount)break;
        vec3 delta=well[j].xyz-stationPoint;
        delta.x*=side;
        float range=length(delta.xz);
        float beam=1.-smoothstep(.03,.23+well[j].w*max(0.,delta.y),range);
        float fly=1.-smoothstep(16.,22.,d);
        float edge=step(0.,delta.y)*(.092+.91*beam);
        light+=lumen[j]*(edge*fly)*stripLight(delta,n,v,base,reflectance,roughness,vec2(.367,.41));
      }
    }
    float a=reflection.x,b=reflection.y,c=-reflection.z;
    float strip=exp2(-72.*abs(b-.45*c))*smoothstep(.06,.75,c);
    float rim=exp2(-35.*abs(abs(a)-.7*c))*smoothstep(.05,.85,c);
    float amber=exp2(-44.*abs(b+.18*c))*smoothstep(.02,.56,c);
    vec3 highlights=vec3(.48,.74,1.)*(strip*.35+rim*.6)+vec3(1.,.477,.17)*amber*.743;
    highlights+=vec3(.19,.38,.66)*smoothstep(.55,.81,c)*(.18+.21*sky);
    if(lit && d<16. && !textile){
      vec3 room=textureLod(diffuseSky,bulbUV(reflection),2.1+roughness*4.1).rgb;
      highlights+=room*(.27+.43*metal+.232*grazing);
    }
    light+=highlights*(reflectance+.038*grazing)*(.34+.52*wear)*(1.28-roughness);
    #ifdef CASTING
      if(moving){
        vec3 diff=emitter-p;
        // Screens are area lights moving with the work surface. The
        // communication officer's slate stays with the left hand.
        vec3 glow=role>1.5?vec3(.067,.396,.603):vec3(.083,.362,.581);
        glow=mix(glow,vec3(.665,.267,.063),step(.783,variation)*.61);
        glow+=station.z*vec3(.21,.032,.009);
        float radius=role>1.5?.275:.448;
        light+=glow*fixture(diff,n,v,base,reflectance,roughness,radius);
        float up=clamp(station.w*1.27,0.,1.);
        vec3 high=normalize(vec3(-side*.54,.84,.27));
        vec3 crossLight=normalize(vec3(side*.79,.44,-.61));
        light+=respond(n,v,high,base,reflectance,roughness,.184)*vec3(.66,.87,1.07)*up;
        light+=respond(n,v,crossLight,base,reflectance,roughness,.127)*vec3(1.25,.64,.227)*up;
        float edge=pow(1.-clamp(abs(dot(n,v)),0.,1.),4.);
        light+=up*edge*(.12+.18*max(0.,dot(n,high)))*vec3(.322,.472,.694);
        light*=.51+.49*up;
        if(visor){
          float slit=exp2(-29.*abs(reflection.y+.27))*smoothstep(.09,.78,c);
          float ceiling=exp2(-62.*abs(reflection.y-.43));
          light+=vec3(.42,.79,1.)*(slit*.67+ceiling*.53)+highlights*.417;
        }else if(flesh){
          float wrap=clamp((dot(n,normalize(diff))+.39)/1.39,0.,1.);
          light+=patina*(vec3(.24,.19,.164)+wrap*vec3(.072,.205,.25));
        }else if(textile||braid){
          float lint=pow(1.-clamp(dot(n,v),0.,1.),2.);
          light+=lint*patina*vec3(.21,.37,.5);
        }
      }else{
        float below=smoothstep(.11,.61,station.w);
        light*=.482+.518*below;
        if(role==4.){
          float top=smoothstep(.72,.827,station.w);
          float lip=exp2(-27.*abs(localPos.z+.433))*exp2(-28.*abs(station.w-.709));
          light+=vec3(.022,.125,.224)*top*exp2(-5.7*length(emitter-p));
          light+=vec3(.592,.224,.029)*lip*(.017+patina);
        }
        if(role==5.){
          float glow=exp2(-5.4*abs(station.w-2.074));
          light+=vec3(.52,.763,1.)*(patina+.032)*glow;
        }
      }
    #endif
    float occlusion=cover(p,n);
    float seatPool=1.-smoothstep(6.4,9.5,length(p.xz-vec2(0.,-7.18)));
    if(p.y<2.4&&seatPool>.0){
      float top=smoothstep(-3.7,-1.72,p.y);
      vec3 key=respond(n,v,workKey,base,reflectance,roughness,.151);
      vec3 lightBox=key*vec3(.53,.756,1.)*top;
      light=mix(light*.87+lightBox,light*.465,occlusion*seatPool);
    }
    // Shared local warning and battle reflections. An exterior flash
    // reaches the deck only through the window, after the diffuse pass.
    vec3 transient=vec3(0.);
    for(int i=0;i<3;i++){
      if(i>=portCount)break;
      vec3 l=portAxis[i];
      float gated=.15+.73*opening(p,l);
      transient+=portPower[i]*(respond(n,v,l,base,reflectance,roughness,.18)*gated*.65+
        .016*gloss+.018*patina);
    }
    light+=transient*.81;
    light+=action*vec3(.59,.119,.015)*(.043+patina)*smoothstep(-.74,1.,n.y)
      *exp2(-.28*abs(abs(p.x)-3.49));
    if(deck){
      vec2 tile=p.xz/vec2(1.5,1.7);
      vec2 split=abs(fract(tile)-.5);
      float seam=smoothstep(.482,.496,max(split.x,split.y));
      light*=.69*(1.-.64*seam);
      float streak=exp(-abs(abs(p.x)-(.064*d+1.2))*1.138)*(.62+.41*grain);
      float shine=exp2(-3.8*abs(abs(p.x)-3.17))*(.72+.51*wear);
      light+=vec3(.013,.084,.143)*streak+vec3(.092,.044,.015)*shine;
    }
    light*=mix(1.,.699,smoothstep(2.6,9.2,abs(p.x)));
    light*=mix(.673,1.,smoothstep(-.813,.17,n.y));
    if(casualty.x+casualty.w>.0001){
      light*=1.-.29*casualty.x-.422*casualty.y;
      vec3 spill=distressLight(p,n,v,.34+gloss);
      light+=spill*(base*1.12+.056+reflectance*.41+.042*casualty.y);
      light+=casualty.w*mix(vec3(.005,.026,.054),vec3(.16,.062,.021),casualty.x)*(1.-.74*casualty.y);
    }
    outLight=light/(1.+light*.684);
  }
  float haze=smoothstep(3.1,39.,d);
  outLight=mix(outLight,vec3(.054,.116,.208),.126*haze);
  gl_FragColor=vec4(outLight,1.);
  #include <colorspace_fragment>
}`

export function bridgeLighting(fire, plan, rough, poses) {
  const lamps = plan.wells.filter((p) => p.x > 0)
  const well = Array.from({ length: 3 }, () => new T.Vector4())
  const lumen = Array.from({ length: 3 }, () => new T.Color())
  lamps.forEach(({ x, y, z, reach, radius, tint }, i) => {
    well[i].set(x, y, z, radius / reach)
    lumen[i].setHex(tint).multiplyScalar(12.8)
  })
  const markings = workStamps()
  const uniforms = {
    ...fire,
    markings: { value: markings },
    wellCount: { value: lamps.length },
    well: { value: well },
    lumen: { value: lumen },
    solar: { value: new T.Vector3(0, 1, 0) },
    irradiance: { value: new T.Color(0, 0, 0) },
    span: { value: plan.depth },
    table: { value: new T.Vector3(0, plan.floor + 0.85, -plan.table) },
    rough: { value: rough },
    poses: { value: poses },
    action: { value: 0 },
    lit: { value: false },
    diffuseSky: { value: null },
    time: { value: 0 },
  }
  const rotation = new T.Quaternion()
  function update(cam, seat, t, sun, alert) {
    uniforms.action.value = alert
    uniforms.time.value = t
    if (!sun) return
    rotation.copy(cam.quaternion).invert().premultiply(seat.head)
    uniforms.solar.value.copy(sun.position).normalize().applyQuaternion(rotation)
    uniforms.irradiance.value.copy(sun.color).multiplyScalar(sun.intensity)
  }
  function material(casting) {
    return new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      defines: casting ? { CASTING: 1 } : {},
      vertexColors: casting,
      toneMapped: false,
    })
  }
  function bake(map) {
    map.wrapS = T.RepeatWrapping
    map.colorSpace = T.SRGBColorSpace
    uniforms.diffuseSky.value = map
    uniforms.lit.value = true
  }
  return { update, material, bake, dispose: () => markings.dispose() }
}
