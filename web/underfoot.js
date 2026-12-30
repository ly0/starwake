import { hasLanding } from './geodesy.js'
import { waterAnalyzer } from './polarizer.js'
import { apparentShelf } from './waterlens.js'
import { swimmers } from './swimwake.js'
import { powderField } from './snowpack.js'
import { apronOptics } from './rainmirror.js'
import { roadLines, waitFrames } from './yardroads.js'
// Large-scale glacial cuts, sediment layers and dark volcanic shelves
// share the collision lattice. Fine albedo and normal detail remains
// locked to the bedrock while the tangent origin moves with the camera.
import * as T from 'three'
import { flowTable, springFlow, flowFrame, riverSamples } from './river.js'
import { unitPoint } from './geodesy.js'
import { localPoint, contactLand, contactSize } from './terrainkit.js'
import { basis, rangeBearing, smooth } from './crust.js'
import { chartSpan, gridBasis, planePoint, morphLo, morphHi } from './heightfield.js'
import { skylineVertex, skylineFragment } from './monumentlight.js'
import { hillShade, hillVertex, hillFragment } from './hillshade.js'
import { rangeSheets } from './contours.js'
import { fadeSunShadow } from './shadowfade.js'
import { solarMask } from './skyprint.js'
import { weatherField } from './weather.js'
import { surfaceCover, surfaceReveal, reliefCeiling, slantPath, aerialRock } from './aircolumn.js'
import { localFrame } from './lowerair.js'
import { bankFilm } from './thinwater.js'
import { gravelSlopes } from './gravel.js'
import { capeMaps, cliffFaces } from './headland.js'
import { mountainMap, alpineDrainage } from './aretes.js'
import { alpineRock } from './bedrock.js'
import { sheeting } from './sheeting.js'
import { playa } from './playa.js'
import { brash, snowBed } from './brash.js'
import { littoral } from './littoral.js'
import { regolith } from './regolith.js'
import { scoria } from './scoria.js'

const reliefVertex = `
attribute vec3 parentPosition;
attribute vec4 parentBed;
attribute vec4 parentVector;
uniform vec2 clipCenter;
uniform mat3 formerAxes;
uniform vec3 formerOffset;
uniform float formerWeight;
varying vec3 formerPlace;
uniform float worldR;
float parentWeight(vec3 p){
   vec2 xy=abs(p.xz*(worldR/(worldR+p.y))-clipCenter);
   return smoothstep(${morphLo}.0,${morphHi}.0,max(xy.x,xy.y)*parentVector.w);
}
`
const stoneVertex =
  reliefVertex +
  `
uniform vec2 contactOrigin;
uniform bool projectedContact;
attribute vec4 ground;
varying vec4 bed;
varying vec3 place;
varying vec3 trueNormal;
uniform vec3 bedOffset;
uniform mat3 stoneAxes;
varying vec2 patchUv;
uniform vec3 stationCenter;
uniform mat3 stationAxes;
varying vec2 pathXZ;
`
const common = `
uniform float staffedApron;
uniform float worksApron;
uniform float formerWeight;
varying vec3 formerPlace;
varying vec4 bed;
varying vec3 place;
uniform sampler2D rockMap,planetPaint,grain,canopy;
#ifdef AURORAL_ICE
uniform sampler2D icePole;
uniform float icePoleStrength;
#endif
uniform vec3 mist,upper,daylight;
uniform vec4 crew[2];
vec2 carSpace(vec2 p, vec4 vehicle){
   vec2 q=p-vehicle.xy;
   return vec2(dot(q,vec2(vehicle.w,-vehicle.z)),-dot(q,vehicle.zw));
}
float underside(vec2 p,float lengthM){
   vec2 box=max(abs(p)-vec2(.756,lengthM),0.);
   return exp2(-dot(box,box)*2.53);
}
vec3 headlamps(vec2 p,float lengthM){
   float t=p.y-lengthM;
   float eye=abs(p.x)-.672;
   float d=eye/(.612+.173*max(0.,t));
   float cone=exp2(-1.02*d*d-.029*t*t)*smoothstep(-.17,.45,t);
   float rear=p.y+lengthM;
   float tail=exp2(-2.2*eye*eye-.431*rear*rear)*(1.-smoothstep(-.33,.44,rear));
   return vec3(.849,.927,1.)*cone*1.91+vec3(.544,.084,.031)*tail;
}
uniform float shadeStrength;
uniform mat3 globalFrame;
uniform float worldR;
uniform float kind,starTime,heightEye,dust,groundAir,baseLight;
float ramp(float v){return clamp(v,0.,1.);}
float ridge(vec2 p){return texture2D(grain,p/256.).r;}
float soil(vec2 p){return texture2D(rockMap,p).r;}
const mat2 stoneTurn=mat2(.8,.6,-.6,.8);
const vec3 scales=vec3(.00243,.02071,.13351);
const vec3 blendRock=vec3(.51,.31,.18);
const vec2 driftUV=vec2(.217,.13);
const float rockBias=1.32;
vec3 layers(vec2 p){
 vec3 x=texture2D(rockMap,p*scales.x,rockBias).rgb;
 vec3 y=texture2D(rockMap,stoneTurn*p*scales.y+driftUV,rockBias).rgb;
 vec3 m=texture2D(rockMap,p*scales.z,rockBias).rgb;
 return x*blendRock.x+y*blendRock.y+m*blendRock.z;
}
// Suppress beds too narrow to be sampled at the current angle. In a
// fast pass, unfiltered thin layers shimmer even on a fixed mesh.
float reliefWave(float a){
 return sin(a)*(1.-smoothstep(.58,2.8,fwidth(a)));
}
float serviceRoad(vec2 p, vec2 a, vec2 b){
  vec2 step=b-a;
  return length(p-a-step*clamp(dot(p-a,step)/dot(step,step),0.,1.));
}
float pavedRoads(vec2 p, float radius){
  float service=abs(radius-46.);
  ${roadLines}
  if(worksApron>.5)service=min(service,serviceRoad(p,vec2(-22.,-40.),vec2(-42.5,-77.)));
  return service;
}
vec2 bayFront(vec2 p){
  vec2 direction=normalize(vec2(44.,-10.));
  vec2 q=p-vec2(74.,-42.);
  return vec2(-dot(q,direction),dot(q,vec2(-direction.y,direction.x)));
}
float paintedStrip(float delta,float strip,float aa){
  return 1.-smoothstep(max(.0,strip-aa),strip+aa,abs(delta));
}
  // Recessed lamps on the shoulder, floodlights at the hangar doors,
  // the mast and service access. Use the station axes on
  // the receiving surface so the pools stay put during a rebase.
  float footprint2(vec2 p){return dot(p,p);}
  vec3 nightApron(vec2 p){
    float radius=length(p);
    vec2 v=p/max(.01,radius);
    float c=v.x*(4.*v.x*v.x-3.);
    c=2.*c*c-1.;
    float sectors=.61+.39*(2.*c*c-1.);
    float ledge=abs(radius-36.5);
    float spill=exp2(-.018*ledge*ledge)*smoothstep(35.,37.,radius);
    vec3 ramp=mix(vec3(.36,.81,1.),vec3(1.,.62,.27),sectors);
    vec3 wash=ramp*(.40+.34*sectors)*spill;
    wash+=vec3(.36,.74,.91)*.74*exp2(-.030*footprint2(p-vec2(25.12,63.6)));
    wash+=vec3(.18,.34,.61)*exp2(-.0028*footprint2(p-vec2(-76.,-38.)));
    if(radius>43. && radius<59.){
       vec2 waitAt=vec2(90.),lane,vec;
       ${waitFrames.replaceAll('pathXZ', 'p')}
       vec2 lit=vec2(waitAt.x-2.746,max(.0,abs(waitAt.y+3.78)-1.883));
       float edge=exp2(-.233*dot(lit,lit));
       vec2 shift=waitAt-vec2(4.7,-1.);
       wash+=vec3(.851,.523,.297)*edge;
       wash+=vec3(.13,.493,.53)*exp2(-.683*dot(shift,shift));
    }
    float lane=pavedRoads(p,radius);
    float bead=abs(lane-3.11);
    float way=radius<50.?max(abs(v.x),abs(v.y))*4.:radius*.123;
    float spot=abs(fract(way)-.5);
    float light=exp2(-.34*bead*bead-19.*spot*spot);
    wash+=vec3(.51,.76,1.)*light*(1.-smoothstep(64.,78.,radius));
    wash+=vec3(.4,.75,.88)*exp2(-.008*footprint2(p-vec2(-54.,40.)));
    wash+=vec3(.34,.58,.93)*exp2(-.009*footprint2(p-vec2(0.,-77.)));
    wash+=vec3(.74,.33,.095)*exp2(-.007*footprint2(p-vec2(67.,29.)));
    wash+=vec3(.91,.59,.22)*exp2(-.005*footprint2((p-vec2(59.,-38.))*vec2(1.,1.7)));
    float aa=clamp(.55*length(fwidth(p)),.018,.31);
    if(abs(radius-46.)<16.){
       wash+=headlamps(carSpace(p,crew[0]),3.55)+headlamps(carSpace(p,crew[1]),2.91);
    }
    float stud=paintedStrip(bead,.119,aa)*paintedStrip(spot,.068,.13*aa);
    return wash*(1.-smoothstep(95.,120.,radius))+vec3(4.,6.4,8.9)*stud*(1.-smoothstep(67.,73.,radius))
      *smoothstep(27.,31.,length(p-vec2(74.,-42.)));
  }
${slantPath}
${weatherField}

// A light film accumulates on level shoulders and drains from steep
// slopes. Sample in the same metre grid on both sides of a recenter.
uniform vec3 rippleAt;
${powderField}
vec3 weatherGrain(vec3 local){
  vec3 q=rippleAt+globalFrame*local;
  vec3 wt=abs(globalFrame[1]);
  if(wt.x>wt.y && wt.x>wt.z)return q.yzx;
  return wt.y>=wt.z?q.xzy:q;
}
vec3 rainSalt(vec3 p){
  vec3 q=fract(p*vec3(.1031,.0919,.1113));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xxy+q.yzz)*q.zyx);
}
float rainWaves(vec2 local,float seconds,float strength,float footprint){
  float light=0.;
  vec2 st=mod(local*2.,256.);
  vec2 start=floor(st-.5);
  for(int i=0;i<4;i++){
    vec2 box=start+vec2(i&1,i>>1);
    vec2 key=mod(box,256.);
    vec3 interval=rainSalt(vec3(key,177.31));
    float tick=seconds*1.19+interval.x;
    float pulse=fract(tick)*(1.04+interval.z*.71);
    vec3 noise=rainSalt(vec3(key,mod(floor(tick),137.)));
    float amp=smoothstep(.0,.058,pulse)*(1.-smoothstep(.31,.89,pulse))*smoothstep(noise.z*1.26,noise.z*1.26+.09,strength);
    vec2 offset=st-box-noise.xy;
    float d=length(offset);
    if(amp<=.003 || d>.492)continue;
    float radius=.026+pulse*(.306+.132*interval.y);
    float scale=.013+.021*pulse+footprint*1.67;
    float q=(d-radius)/scale;
    float u=(d-radius+.069)/scale;
    float fade=amp*(1.-smoothstep(.401,.49,d))*(.032/scale)*(.45+interval.y);
    float grad=(q*exp2(-q*q*1.2)+.48*u*exp2(-u*u*1.74))*fade;
    float rim=grad*dot(offset,vec2(.82,.57))/max(.001,d);
    light+=.51*rim+.29*abs(rim)+.18*abs(grad)+.41*fade*exp2(-d*d*71.)*(1.-smoothstep(.01,.21,pulse));
  }
  return light*(1.-smoothstep(.012,.086,footprint));
}
`
const strata = `
#ifdef BANKS
uniform highp sampler2DArray siltColor,siltSlope;
#ifdef LITTORAL
uniform vec3 bedCentre;
#endif
#endif
${aerialRock}
${alpineDrainage}
// Match the three projections and rotation in layers(). Taking derivatives
// of a shaded colour in screen-space instead makes the light change when
// a ridge crosses the hardware's two-pixel fragment groups.
uniform sampler2D slopeMap;
uniform mat3 normalMatrix,stoneAxes,formerAxes;
vec2 slopeAt(vec2 uv,vec2 x,vec2 y,float scale,float chalk){
   vec4 s=textureGrad(slopeMap,uv,x*scale,y*scale)-128./255.;
   return (s.xy*(.8208*mix(.192,.76,chalk))+s.zw*(.25*chalk))*scale;
}
vec2 planeSlope(vec2 p,vec2 x,vec2 y,float weight,float chalk){
   if(weight<.001)return vec2(0.);
   vec2 a=slopeAt(p*scales.x,x,y,scales.x,chalk);
   vec2 b=slopeAt(stoneTurn*p*scales.y+driftUV,stoneTurn*x,stoneTurn*y,scales.y,chalk);
   vec2 c=slopeAt(p*scales.z,x,y,scales.z,chalk);
   return (blendRock.x*a+blendRock.y*transpose(stoneTurn)*b+blendRock.z*c)*(float(textureSize(slopeMap,0).x)*weight*smoothstep(.001,.011,weight));
}
vec3 rockSlope(vec3 p,vec3 cliff,float chalk){
  // Keep derivatives outside all divergent branches. The footprint bias
  // is identical to the one applied to the matching albedo texture.
  vec3 x=dFdx(p)*exp2(rockBias),y=dFdy(p)*exp2(rockBias);
  float strength=1.-smoothstep(910.,2010.,length(vViewPosition));
  if(strength==0.)return vec3(0.);
  vec2 top=planeSlope(p.xz,x.xz,y.xz,cliff.y,chalk);
  vec2 ledge=planeSlope(p.xy,x.xy,y.xy,cliff.z,chalk);
  vec2 cut=planeSlope(p.zy,x.zy,y.zy,cliff.x,chalk);
  return strength*vec3(top.x+ledge.x,ledge.y+cut.y,top.y+cut.x);
}
${alpineRock}
${cliffFaces}
${sheeting}
${playa}
${brash}
${snowBed}
${scoria}
${regolith}
${littoral}
${apronOptics}
struct Surface {
  vec3 albedo;
  vec3 relief;
  float glow;
  float rough;
  float paving;
};
Surface readGround(vec3 spot, float depositWeight,mat3 groundAxes) {
  vec3 n=normalize(trueNormal);
  vec3 side=abs(n);
  vec3 cliff=pow(max(side,vec3(.001)),vec3(5.));
  cliff/=dot(cliff,vec3(1.));
  vec2 st=spot.xz;
  float longWave=ridge(st*.0195);
  // Opposing cliff normals can cancel across a narrow crest. Normalize
  // the direction for triplanar texturing, but interpolate the actual
  // up-facing fraction for snow and other slope-dependent deposits.
  float slope=1.-ramp(min(n.y,trueNormal.y));
  vec3 deposit=layers(st)*cliff.y+layers(spot.xy)*cliff.z+layers(spot.zy)*cliff.x;
  float w=deposit.r;
  // A tilted bed is cut at two different angles by erosion. Domain
  // distortion is in metres, locked to the ground even in a bank.
  float strata=spot.y+dot(st,vec2(.127,-.112))+bed.y*25.+bed.z*8.+bed.w*15.;
  vec2 face=vec2(dot(st,vec2(.652,.813)),strata);
  vec2 run=vec2(dot(st,vec2(-.84,.617)),spot.y);
  vec3 slips=texture2D(rockMap,(face+vec2(18.*bed.w,7.*longWave))*vec2(.00074,.0019),1.32).rgb;
  vec3 cuts=texture2D(rockMap,(run+vec2(57.*slips.b,19.*bed.z))*vec2(.00158,.00065),1.32).rgb;
  float vein=reliefWave(strata*.77+7.*longWave+3.4*deposit.b);
  float rift=smoothstep(.25,.7,slips.r-.14*slips.g);
  float line=(slips.r-.5)*.84+(cuts.b-.5)*.64+vein*.098;
  float joint=deposit.g*.74+cuts.g*.18+slips.g*.13;
  float talus=smoothstep(.18,.83,deposit.b*.26+slips.b*.4+cuts.r*.34-.28*joint+.087*line);
  float stones=mix(longWave,ridge(st*.34),.36)*.38+w*.97;
  float grit=ridge(st*47.);
  float veins=ridge(spot.zx*.081)*.37+ridge(st*.375)*.27+w*.36;
  float h=bed.x;
  vec3 pigment=vec3(.38,.349,.286);
  vec3 crag=mix(vec3(.247,.278,.292),vec3(.508,.448,.367),talus);
  crag*=.67+.48*w+.18*line-.24*joint+.102*rift;
  float chalk=smoothstep(.086,.535,slope+bed.w*.079+w*.111+.17*(deposit.b-.5));
  float rough=.91;
  float melt=0.;
  vec3 scanned=vec3(0.);
  if(kind==7.||kind==0.){
     vec3 turf=mix(vec3(.165,.277,.206),vec3(.47,.532,.267),smoothstep(-.19,.98,bed.y*.56+longWave*.72+bed.w*.48));
     float edge=smoothstep(-.6,.58,bed.y+bed.w*.19);
     turf=mix(vec3(.521,.448,.294),turf,.51+edge*.49);
     if(kind==0.){
        float grove=smoothstep(-.148,.766,bed.y*.83+.53*longWave+.31*bed.w);
        turf=mix(vec3(.078,.197,.13),vec3(.447,.56,.214),grove);
        turf*=.76+.37*veins+.19*bed.z;
     }
     turf=mix(turf,vec3(.375,.317,.218),smoothstep(.554,.76,veins)*.78);
     vec3 strand=mix(vec3(.55,.453,.315),vec3(.836,.759,.579),ramp(h*.21+w*.33));
     float grown=smoothstep(4.,14.,h+bed.z*11.+(longWave-.5)*5.);
     pigment=mix(strand,turf,grown);
     float moss=smoothstep(.52,.82,veins*.74+deposit.b*.26+.11*bed.y)*(1.-smoothstep(.44,.81,slope));
     crag=mix(crag,vec3(.212,.291,.169),.61*moss);
     crag=mix(crag,vec3(.206,.239,.215),.17*edge);
     pigment=mix(pigment,crag,chalk);

     pigment*=.79+.34*veins;
  }else if(kind==3.){
     Glacier rind=flowIce(spot,n,cliff,h,slope,line,grit,joint,talus,w,length(vViewPosition));
     pigment=rind.color;
     scanned=rind.tilt;
     rough=rind.rough;
  }else if(kind==4.){
     // A recent excavation exposes cool, high-reflectance material.
     // Older deposits on the floor and at the foot of the cliffs are
     // darker. The mask comes from the same impact that cut the mesh.
     float brim=smoothstep(.018,.908,bed.y+.141*(veins-.44)+.071*bed.w);
     float glass=smoothstep(.043,.574,-bed.y-.082*(w-.47));
     float shelf=smoothstep(276.,1046.,h+bed.z*208.-111.*bed.w);
     float faceWeight=smoothstep(.034,.298,slope+.029*bed.w+.013*(w-.5));
     float gritBand=.54*bed.z+.67*bed.w+.34*line+.12*(longWave-.5);
     // Breccia runs diagonally through the escarpment in broad, broken
     // ledges. Sample both sides on a cliff; a single top projection
     // stretches badly where the inner crater wall becomes vertical.
     vec3 pt=(spot+vec3(17.*bed.w,11.*bed.z,14.*bed.y))*.00189;
     pt.xz=stoneTurn*pt.xz;
     vec3 scar1=texture2D(rockMap,pt.zy,1.18).rgb;
     vec3 scar2=texture2D(rockMap,pt.xy,1.18).rgb;
     vec3 plates=scar1*cliff.x+scar2*cliff.z+deposit*cliff.y;
     float fall=.39*cuts.b+.46*plates.b+.15*veins;
     float seam=smoothstep(.079,.316,plates.g*.74+joint*.32+.035*bed.w);
     float face=.29*line+.36*(veins-.52)+.34*bed.w+.89*(plates.r-.5);
     float scar=smoothstep(.016,.887,.61+.38*gritBand+.68*face-.43*seam);
     vec3 mare=mix(vec3(.207,.22,.256),vec3(.397,.404,.435),smoothstep(-.95,.98,gritBand+.06*longWave));
     vec3 ledge=mix(vec3(.174,.188,.213),vec3(.483,.509,.546),scar);
     ledge*=1.08+.35*(plates.r-.5)+.143*line+.158*(veins-.49)-.21*seam;
     vec3 ash=mix(mare,mare*1.23,shelf);
     ash*=.974+.238*(stones-.57)+.132*line-.169*joint-.082*glass;
     ash=mix(ash,ledge,.843*faceWeight);
     ash=mix(ash,vec3(.542,.558,.586)*(.91+.228*(fall-.25)+.157*line-.137*joint),brim*.82);
     pigment=ash;
     #ifdef BEDROCK
       vec3 eye=groundAxes*normalize((vec4(vViewPosition,0.)*viewMatrix).xyz);
       Mineral dust=lunarSoil(spot,n,cliff,eye,.51*talus+.37*veins+.21*brim,.41*w+.22*longWave+.34*fall,grit,length(vViewPosition));
       pigment*=dust.color;
       scanned=dust.tilt;
       rough=dust.rough;
     #endif
  }else if(kind==2.){
     float windward=clamp(.38+.39*slips.g+.27*bed.w+.4*bed.z,.04,1.);
     float gravel=smoothstep(.265,.645,.48*talus+.55*veins+.262*bed.y+.138*bed.w)*(1.-.71*chalk);
     float faces=smoothstep(.0,.709,.71*stones+.173*talus+.21*windward-.214*joint);
     float tapes=smoothstep(.09,.81,.56*faces+.314*line+.24*slips.g+.34*bed.w);
     // Cracks follow the flanks of meandering pressure ridges. Glass
     // cools around the pad and on the sheer faces above the flow field.
     vec2 field=vec2(ridge(st*.0061),ridge(st.yx*.00816+47.));
     vec2 wav=vec2(ridge(st*.0181+14.7),ridge(st.yx*.0231+6.27));
     vec2 flow=st+(field-.5)*93.+(wav-.5)*13.+3.74*vec2(longWave,w-.5);
     float channel=abs(.716*ridge(flow*vec2(.0067,.0051)+37.6)
        +.23*ridge(flow.yx*.0151)+.054*veins-.517);
     float seam=1.-smoothstep(.008,.082,channel+.057*(w-.45));
     float heat=clamp(.135+.12*bed.y-.034*joint+.731*seam+.211*(wav.r-.5)
        +.192*(field.x-.5)+.088*veins-.64*chalk,0.,1.);
     heat=max(heat,1.-smoothstep(1.,12.,h))*smoothstep(83.,147.,length(pathXZ));
     pigment=mix(vec3(.147,.145,.165),vec3(.453,.299,.18),windward*gravel);
     pigment=mix(pigment,crag*.633,.78*chalk)*(.593+.671*tapes);
     melt=(1.-smoothstep(.0,.019,abs(w-.42)))*smoothstep(.38,.94,heat);
     #ifdef BEDROCK
       vec2 scar=vec2(ridge(face*.0067+47.),ridge(run*.0089-13.2));
       vec3 arch=vec3(.263*spot.y+36.*(scar.r-.5),48.*(scar.r-scar.g),.378*spot.y+32.6*(scar.g-.5));
       vec3 surface=spot+vec3(flow.x-st.x,24.*(field.x-field.y)+5.*(wav.x-.5)+2.33*(w-.5),flow.y-st.y)*.538+arch*.821;
       surface.y+=.169*st.x-.21*st.y+.183*spot.y;
       float plate=smoothstep(.273,.652,.314*tapes+.285*faces+.24*field.g+.117*wav.r+.126*slips.g);
       Mineral clinker=lavaFloor(surface,cliff,smoothstep(.063,.29,slope),gravel,plate,heat,
           mix(talus,w,.41),length(vViewPosition),melt);
       pigment=clinker.color*(.73+.5*faces+.23*line-.153*joint+.19*windward);
       float offshoot=clamp(.413*windward+.348*scar.x+.243*joint+.23*bed.z,0.,1.);
       vec3 dike=mix(vec3(.306,.279,.285),vec3(.837,.726,.664),offshoot);
       vec2 steps=vec2(dot(st,vec2(-.015,.008)),.0264*strata+1.6*(scar.x-.5)+.236*longWave);
       float ribbons=smoothstep(.273,.75,ridge(steps)*.732+.263*ridge(steps.yx*2.814)+.18*(gravel-.5));
       float fold=.812+.25*ribbons+.277*line-.39*joint;
       pigment=mix(pigment,pigment.bgr*dike*fold,.784*chalk);
       scanned=clinker.tilt;
       rough=clinker.rough;
     #endif
  }else{
     SaltFlat pan=panSurface(spot,n,slope,h,joint,talus,deposit,w,longWave,veins,stones,line);
     pigment=pan.tint;
     scanned=pan.tilt;
     rough=pan.rough;
     #ifdef BEDROCK
       Mineral sand=saltBed(spot,cliff,pan,length(vViewPosition));
       float cover=smoothstep(38.,54.,length(pathXZ))*(1.-smoothstep(3360.,7230.,length(vViewPosition)));
       pigment*=mix(vec3(1.),sand.color,cover);
       scanned+=sand.tilt*cover;
       rough=mix(rough,sand.rough,cover);
     #endif
  }
  #ifdef BEDROCK
    float observer=length(vViewPosition);
    if(kind==7.||kind==0.){
    float wall=smoothstep(.042,.33,slope+bed.w*.066+.17*(deposit.b-.45));
    float exposed=clamp(max(wall,.42*chalk),0.,1.);
    float lichens=ramp(.37+bed.y*.39+bed.w*.56+deposit.b*.44);
    Mineral veinsOfRock=stoneFaces(spot,cliff,n,exposed,lichens,observer);
    #ifdef SHEETING
      readSheets(veinsOfRock,spot,n,cliff,groundAxes,observer);
    #endif
    float path=smoothstep(38.,54.,length(pathXZ));
    float detail=path*(1.-smoothstep(3660.,7520.,observer));
    #ifdef ARETES
      detail=max(detail,smoothstep(358.,675.,h)*(1.-smoothstep(7200.,16750.,observer)));
    #endif
    vec3 mantle=mix(vec3(.23,.278,.166),vec3(.454,.427,.319),ramp(veins*.64+.024+.17*bed.w));
    vec3 scree=mix(vec3(.357,.39,.418),vec3(.497,.431,.357),ramp(.34+.57*talus+bed.w*.48));
    if(kind==0.){
       float tuff=smoothstep(.28,.72,veins*.63+.31*joint+.38*bed.w+.11*talus);
       vec3 basalt=mix(vec3(.217,.177,.157),vec3(.474,.35,.25),tuff);
       float ridges=clamp(.22*bed.y+.27*bed.z+.38*veins+.24*joint+.25*longWave,0.,1.);
       vec3 forest=mix(vec3(.084,.196,.127),vec3(.346,.461,.193),ridges);
       float fall=smoothstep(.24,.52,slope+bed.w*.17-.24*(veins-.41)+.13*(joint-.51));
       scree=mix(forest,basalt,fall);
       mantle=mix(forest,vec3(.59,.426,.256),.21*talus*(1.-ridges));
    }
    vec3 stone=mix(mantle,scree,exposed);
    float cover=detail*smoothstep(3.,12.,h);
    pigment=mix(pigment,stone,cover*(kind==0.?mix(.47,.935,exposed):mix(.22,.62,exposed)));
    pigment*=mix(vec3(1.),veinsOfRock.color,detail);
    rough=mix(rough,veinsOfRock.rough,detail);
    scanned=veinsOfRock.tilt*detail;
    }
  #endif
  #ifdef LITTORAL
    // Local depth includes upland streams. Restrict the marine layer to
    // sea level so a mountain spring never grows a reef.
    vec2 tideDX=dFdx(st)*mix(1.34,1.,alpineFine);
    vec2 tideDY=dFdy(st)*mix(1.34,1.,alpineFine);
    float terrace=h+bed.w*2.3+1.8*(w-.51)+3.7*(longWave-.5);
    float dryLimit=max(0.,terrace)+smoothstep(.11,.37,slope)*6.;
    float beachZone=(1.-smoothstep(4.1,13.1,dryLimit))*smoothstep(-25.,-14.,h)*(1.-smoothstep(.37,.71,slope));
    float delta=1.-smoothstep(.18,4.,h-bed.x);
    float underwater=(1.-smoothstep(-5.,.16,terrace))*delta;
    float bank=(1.-smoothstep(2.,6.7,bed.x))*smoothstep(-10.,-3.,bed.x);
    float shoreWeight=max(beachZone,bank*(1.-delta)*(1.-smoothstep(.24,.55,slope)));
    if(shoreWeight>.001){
       float splay=smoothstep(.21,.75,.45*veins+.27*longWave+.38*bed.w+.21*bed.z+.22*line);
       float shoal=smoothstep(.304,.735,.27*veins+.33*grit+.21*longWave+.174*bed.z+.26*bed.w+.26*talus);
       vec3 sandColor=mix(vec3(.704,.621,.465),vec3(.886,.827,.679),splay);
       vec3 reefColor=mix(vec3(.163,.293,.198),vec3(.556,.447,.293),shoal);
       vec3 bar=mix(sandColor,reefColor,underwater*(.31+.59*shoal));
       float view=1.-smoothstep(132.,494.,observer);
       vec2 relief=vec2(0.);
       float gritRough=.841;
       if(view>0.){
          vec3 toEye=groundAxes*normalize((vec4(vViewPosition,0.)*viewMatrix).xyz);
          vec2 parallax=toEye.xz/max(.269,toEye.y);
          float close=(1.-smoothstep(4.,14.,observer))*alpineFine;
          vec2 drift=vec2(bed.w,bed.z)*.29+vec2(.189,.311)*longWave;
          // Small folds of sand run across wide sweeps of the tide.
          // Split and turn them with the same ground-fixed drift as the
          // grain, then retire the narrowest ripples before they alias.
          vec2 bend=vec2(ridge(st*.044+drift),ridge(st.yx*.101+drift.yx))-.5;
          drift+=bend*.92;
          vec2 point=st+drift;
          Grain fan=beachSample(0.,point,tideDX,tideDY,mat2(.961,.277,-.277,.961),3.,parallax,.024*close);
          Grain bits=beachSample(1.,point-drift*1.6,tideDX,tideDY,mat2(.523,-.852,.852,.523),3.94,parallax,.041*close);
          float debris=clamp(.338+.59*shoal+.24*bed.w+.19*(w-.5)-.16*splay,.0,1.);
          Grain cover=bankBlend(fan,bits,debris);
          vec3 grainColor=cover.rgb*vec3(1.91,1.891,1.842);
          float rubble=(1.-smoothstep(-.87,2.25,bed.x+1.7*(w-.5)))*(.38+.62*shoal)*delta;
          if(rubble>.001){
             Grain gravel=beachSample(2.,point,tideDX,tideDY,mat2(.695,.719,-.719,.695),2.,parallax,.077*close);
             Grain pools=beachSample(3.,point+drift,tideDX,tideDY,mat2(-.222,-.975,.975,-.222),2.,parallax,.063*close);
             Grain heads=bankBlend(gravel,pools,splay);
             rubble=smoothstep(.085,.88,rubble+.573*(heads.height-cover.height));
             vec3 reef=vec3(1.06,1.21,1.24)*heads.rgb*mix(vec3(.677,.921,.68),vec3(1.034,.954,.953),shoal);
             grainColor=mix(grainColor,reef,rubble);
             cover=bankBlend(cover,heads,rubble);
          }
          float cavity=mix(.72,1.065,smoothstep(.055,.56,cover.height));
          bar=mix(bar,clamp(grainColor*cavity,.025,1.02),.89*view);
          relief=cover.tilt*mix(1.34,.565,smoothstep(15.,137.,observer));
          float spread=max(length(tideDX),length(tideDY));
          float dune=(1.-smoothstep(.024,.158,spread))*(1.-smoothstep(.16,.42,slope))*
              smoothstep(-3.,-.24,bed.x)*(1.-smoothstep(3.3,11.6,bed.x));
          float trail=smoothstep(.218,.746,splay*.67+.4*veins-.258*shoal+1.102*bend.x);
          vec2 across=vec2(.793,.609);
          float rib=dot(st,across)*15.71+21.*bend.x+7.*bend.y+bed.x*1.23+sin(point.y*1.96+drift.x*2.34)*1.44;
          float ripple=sin(rib)+.19*sin(rib*1.999+.773);
          float curl=(cos(rib)+.381*cos(rib*1.999+.773))*dune*trail;
          relief+=.031*curl*across;
          bar*=1.+.048*ripple*dune*trail+.236*bend.y+.102*bend.x;
          gritRough=cover.rough;
       }
       if(bedCentre.z>0. && h<0.){
          vec2 bedUV=(pathXZ-bedCentre.xy)*bedCentre.z+.5;
          float edge=max(abs(bedUV.x-.5),abs(bedUV.y-.5));
          if(edge<.5){
             bedUV.x=(1.+2.*bedUV.x)/3.;
             float shelter=textureLod(canopy,bedUV,0.).r;
             float contact=smoothstep(.08,.82,-h)*shelter*(1.-smoothstep(.45,.5,edge));
             bar*=1.-vec3(.874,.81,.758)*contact;
          }
       }
       float mineral=smoothstep(-11.,4.,h);
       pigment=mix(pigment,bar*(.849+.283*longWave+.128*(mineral-.58)),shoreWeight);
       rough=mix(rough,mix(.56,.982,gritRough),shoreWeight);
       scanned=mix(scanned,vec3(relief.x,0.,relief.y),shoreWeight*view);
    }
  #elif defined(BANKS)
    // Both scans cover 2.2 m. Pebble size changes across the sand
    // bar, and the wet sediment follows the actual local waterline.
    // Use the unswizzled gradients even across diverging shore pixels.
    vec2 q=st*.45455;
    vec2 qx=dFdx(q)*mix(1.35,1.,alpineFine);
    vec2 qy=dFdy(q)*mix(1.35,1.,alpineFine);
    float lip=bed.x+bed.w*1.6+1.57*(w-.5)+2.8*(longWave-.5);
    float margin=(1.-smoothstep(3.1,10.4,lip))*smoothstep(-17.,-9.,bed.x)*
       (1.-smoothstep(.31,.67,slope))*(1.-smoothstep(71.,273.,observer));
    if(margin>.001){
       mat2 turn=mat2(.814,.581,-.581,.814);
       vec2 bar=(turn*q)*.818+vec2(.063*bed.y,.091*bed.w);
       vec2 fine=q+.11*vec2(bed.w,bed.z);
       float pebbles=clamp(.59-lip*.138+.87*(veins-.5)+.39*bed.z+.37*bed.w,.13,.93);
       vec4 coarse=textureGrad(siltColor,vec3(bar,0.),turn*qx*.818,turn*qy*.818);
       vec4 mud=textureGrad(siltColor,vec3(fine,1.),qx,qy);
       vec4 tones=mix(mud,coarse,pebbles);
       vec2 shelf=textureGrad(siltSlope,vec3(bar,0.),turn*qx*.818,turn*qy*.818).rg-.50196;
       vec2 gritSlope=textureGrad(siltSlope,vec3(fine,1.),qx,qy).rg-.50196;
       vec2 relief=mix(vec2(-1.,1.)*gritSlope,(vec2(-1.,1.)*shelf)*turn,pebbles);
       vec3 scannedColor=tones.rgb*vec3(1.41,1.354,1.26)*(.82+.47*longWave);
       pigment=mix(pigment,mix(scannedColor,pigment,.211),margin);
       rough=mix(rough,.24+.64*tones.a,margin);
       scanned=mix(scanned,vec3(relief.x,0.,relief.y)*(.93-.38*smoothstep(12.,71.,observer)),margin);
    }
  #endif
  float minerals=.72+stones*.38+.21*(grit-.5);
  float occlude=1.-.12*smoothstep(.59,.8,veins);
  pigment*=minerals*occlude;
  if(kind==7.||kind==0.)pigment*=mix(1.,.69,smoothstep(-.39,-.15,bed.y)*smoothstep(180.,1060.,length(vViewPosition))*(1.-chalk));
  if(kind==7.){
    // Wind strips the sharp ribs. Discontinuous patches of old blue
    // ice border the windward rock, with finer fans of fresh snow in
    // the shelter of the crest. All break-up is in terrain metres.
    float lee=dot(n.xz,vec2(.57,-.82));
    float high=smoothstep(351.,759.,h);
    float scarp=clamp(slope+.12*scanned.y+.09*(w-.5)+.092*bed.w,0.,1.);
    float cold=(.52+.48*smoothstep(.045,.23,scarp))*high;
    vec3 dryStone=mix(vec3(.327,.369,.414),vec3(.516,.474,.442),smoothstep(.22,.63,veins-.23*joint+.109*bed.y));
    float ochre=smoothstep(.34,.68,talus+.29*line-.141*slips.g+.16*grit);
    float ao=clamp(1.106-.452*joint+.23*(w-.5)+line*.186,.42,1.17);
    vec3 oxide=dryStone*vec3(.955+.056*ochre,.996,1.041-.035*ochre);
    float value=dot(pigment,vec3(.27,.63,.1));
    vec3 mineral=mix(vec3(value),pigment,.158);
    vec3 granitic=oxide*ao*mix(.941,1.09,veins)*clamp(mineral*2.28,vec3(.42),vec3(1.39));
    pigment=mix(pigment,granitic,cold*.833);
    pigment=mix(pigment,mix(vec3(dot(pigment,vec3(.27,.63,.1)))*vec3(.897,.93,1.),pigment,.27),high*.531);
    pigment*=1.-.17*high*smoothstep(.268,.51,joint-w*.14);
    float shelter=.28*slips.g+.29*cuts.g+.18*(slips.b-.5)+.12*(veins-.5)+.064*line;
    float drift=131.*bed.z+94.*bed.y+34.*lee+84.*(slips.b-.5)+55.*(veins-.5);
    float jag=scarp+.057*lee-.162*shelter+.027*line+.064*(grit-.5);
    float hold=1.-smoothstep(.168,.328,jag+.021*line);
    float dust=1.-smoothstep(.272,.476,jag);
    float coldAir=smoothstep(601.,788.,h+drift+hold*118.);
    float edgeDust=dust*smoothstep(.73,.93,veins+shelter)*coldAir;
    float coverIce=clamp(coldAir*hold+edgeDust*.58,0.,1.);
    float rime=clamp(.57+shelter-.39*joint-.114*line+.62*(w-.5),.04,.99);
    vec3 oldIce=mix(vec3(.288,.416,.503),vec3(.538,.649,.726),rime);
    vec3 snow=mix(oldIce,vec3(.67,.753,.828),smoothstep(.12,.84,rime*.74+hold*.33+.21*longWave-.23*lee));
    float seam=smoothstep(.11,.34,joint-.126*rift+.114*line);
    snow*=.882+.139*rime+.071*(grit-.5)-.147*seam;
    pigment=mix(pigment,snow,coverIce);
    rough=mix(rough,.641+.195*rime,coverIce);
    scanned*=1.-.73*coverIce;
    #ifdef ARETES
      snowChutes(pigment,scanned,rough,n,groundAxes,h,length(vViewPosition),line,veins,joint,lee,talus,hold,rime);
    #endif
  }
  float pavement=0.;
  if(staffedApron>.5 && dot(pathXZ,pathXZ)<14920.){
     // The ground crews can walk from the elevator to the dock, lab,
     // relay and tank farm. All service paint lies flat on the usable
     // level apron, so it never creates an unmodelled obstruction.
     float radius=length(pathXZ);
     float service=pavedRoads(pathXZ,radius);
     float aa=clamp(.55*length(fwidth(pathXZ)),.019,.34);
     float ribbon=service+.06*(grit-.5);
     float tracks=paintedStrip(ribbon-1.58,.194,aa+.08);
     float worn=1.-smoothstep(3.7,6.8,service+veins*2.7-1.);
     float yard=1.-smoothstep(37.,43.,radius);
     vec2 bay=bayFront(pathXZ);
     float edge=abs(bay.y)-clamp(11.3-(bay.x-13.)*.58,3.51,10.46);
     float apron=(1.-smoothstep(.0,.26,edge))*smoothstep(10.,12.,bay.x)*(1.-smoothstep(26.3,26.8,bay.x));
     pigment=mix(pigment,vec3(.32,.316,.285)*(.63+.49*stones),max(yard,worn)*.89);
     vec3 tarmac=mix(vec3(.19,.216,.232),vec3(.348,.357,.357),w);
     tarmac+=.027*tracks+.054*grit;
     vec2 slab=vec2(bay.x-13.61,bay.y)*vec2(1.,.94);
     vec2 grid=abs(fract(mix(pathXZ,slab,apron)*.3125+.5)-.5)*3.2;
     float seam=paintedStrip(min(grid.x,grid.y),.034,.029+aa)*(1.-smoothstep(.12,.34,aa));
     vec3 concrete=vec3(.432,.431,.41)*(.78+grit*.18+.23*w);
     tarmac=mix(tarmac,concrete,apron);
     tarmac*=1.-.31*seam;
     float finish=smoothstep(.17,.38,veins)*(.72+.28*grit);
     float border=paintedStrip(ribbon-2.91,.111,aa)*(1.-apron);
     float broken=paintedStrip(ribbon,.086,aa)*smoothstep(49.,52.,radius);
     broken*=smoothstep(.56,.62,fract(radius*.227))*(1.-apron);
     float access=apron*paintedStrip(edge+.43,.134,aa);
     float stripe=paintedStrip(bay.x-16.4,.842,aa)*smoothstep(1.9,2.2,abs(bay.y))*apron;
     float slash=fract((bay.y+bay.x)*.663);
     float yellow=1.-smoothstep(.211,.29+aa*.6,abs(slash-.5));
     tarmac=mix(tarmac,mix(vec3(.126,.145,.166),vec3(.982,.609,.15),yellow),stripe*finish);
     float rail=apron*paintedStrip(abs(bay.y)-5.4,.101,aa)*(1.-smoothstep(17.,21.,bay.x));
     tarmac=mix(tarmac,vec3(.987,.701,.162),max(max(access,border),rail)*finish);
     // Broken centreline around the apron. Matching first and last dashes
     // eliminates the seam at the direction wrap.
     if(abs(radius-46.)<6.){
        float mark=fract(atan(pathXZ.y,pathXZ.x)*(46./6.28318530718));
        float lane=paintedStrip(radius-46.,.067,aa)*paintedStrip((mark-.5)*6.28,1.443,aa);
        broken=max(broken,lane);
     }
     tarmac=mix(tarmac,vec3(.883,.883,.841),broken*finish);
     if(abs(radius-46.)<5.){
        float shade=underside(carSpace(pathXZ,crew[0]),2.881)+underside(carSpace(pathXZ,crew[1]),2.42);
        tarmac*=1.-min(.73,shade*.689);
     }
     pavement=max(apron,1.-smoothstep(3.34,3.65,service));
     // The passenger ramp widens into a paved court. Mark a pedestrian
     // crossing on the approach side, clear of the ends of the stairs.
     vec2 gate=pathXZ-vec2(30.,76.);
     if(dot(gate,gate)<572.) {
       vec2 across=vec2(dot(gate,normalize(vec2(76.,-30.))),dot(gate,normalize(vec2(30.,76.))));
       vec2 av=abs(across);
       float apronEdge=max(max(av.x-18.25,av.y-13.16),.707107*(av.x+av.y-26.31));
       float walkEdge=max(max(av.x-9.4,across.y+9.6),max(-across.y-18.1,.707107*(av.x-across.y-23.694)));
       float limit=min(apronEdge,walkEdge);
       float court=1.-smoothstep(-.16,.14,limit);
       float band=1.-smoothstep(.92,1.+aa,abs(across.y+20.31));
       float bars=paintedStrip(fract(across.x*1.5)-.5,.219,.071+aa)*(1.-smoothstep(2.3,2.72,abs(across.x)));
       float trim=paintedStrip(limit+.434,.093,aa)*smoothstep(3.62,3.84,av.x);
       vec2 gridLine=abs(fract(across*vec2(.345,.425)+.5)-.5)*vec2(2.9,2.35);
       float joints=1.-smoothstep(.018,.049+aa*.47,min(gridLine.x,gridLine.y));
       float drain=paintedStrip(av.y-12.06,.16,aa)*smoothstep(6.3,10.31,av.x);
       float hazard=paintedStrip(limit+1.119,.557,aa)*smoothstep(12.1,14.033,av.x);
       float chalkStripe=1.-smoothstep(.22,.3+aa*.42,abs(fract((av.x+av.y)*.785)-.5));
       float lane=paintedStrip(av.x-4.428,.127,aa)*smoothstep(12.83,13.64,-across.y);
       vec3 stoneSlab=concrete*(1.-.44*drain-.266*joints)*(.718+.245*grit+.14*line);
       stoneSlab=mix(stoneSlab,mix(vec3(.135,.155,.177),vec3(.957,.59,.126),chalkStripe),hazard*finish);
       float frostBox=max(abs(av.x-11.836)-2.13,abs(av.y-7.255)-1.735);
       float side=max(av.x-14.409,av.y-8.66);
       float base=kind==3.?min(frostBox,max(av.x-4.,abs(across.y+3.5)-3.65)):side;
       base=min(base,max(av.x-4.44,abs(across.y+10.419)-1.893));
       stoneSlab*=.548+.452*smoothstep(-.66,1.43,base);
       tarmac=mix(tarmac,stoneSlab,court);
       tarmac=mix(tarmac,vec3(.93,.879,.738),finish*max(trim,max(lane*court,band*bars)));
       pavement=max(pavement,court);
     }
     if(radius>48.4 && radius<59.){
        vec2 waitAt=vec2(90.),lane,vec;
        ${waitFrames}
        vec2 central=abs(waitAt-vec2(4.31,-3.74));
        float approach=max(abs(waitAt.x-3.765)-1.392,abs(waitAt.y+9.08)-2.49);
        float exitPath=max(abs(waitAt.x-3.07)-1.361,abs(waitAt.y-4.98)-1.48);
        float branch=1.-smoothstep(-aa,.07+aa,min(exitPath,approach));
        branch*=smoothstep(2.89-aa,3.29+aa,service);
        float tile=paintedStrip(abs(fract(waitAt.y*.694+.5)-.5),.019,aa*.84);
        vec3 slab=vec3(.438,.427,.399)*(.774+stones*.18+w*.162-.22*tile);
        tarmac=mix(tarmac,slab,branch);
        pavement=max(pavement,branch);
        float ambient=length(max(central-vec2(2.18,2.57),vec2(0.)));
        float shadow=1.-smoothstep(.03,1.13,ambient);
        tarmac*=1.-shadow*.351;
        pigment*=1.-shadow*.351;
     }
     pigment=mix(pigment,tarmac,pavement);
     rough=mix(rough,.73+.13*w,pavement);
     pigment*=.63+.37*smoothstep(35.,40.,radius);
  }
  // The last few minutes of precipitation collect first in the lees.
  // Clear the centre of the operating pad and thin out on sheer faces,
  // open water and the heated approach lines.
  if(depositWeight>.001 && h>flurry.x-131.){
     float loose=depositWeight*smoothstep(flurry.x-131.,flurry.x+103.,h);
     float ridges=ridge(st*vec2(.082,.206)+slips.g*.73);
     float powder=.19*longWave+.36*ridges+.26*grit+.19*deposit.g;
     float rest=smoothstep(.14,.83,loose+.82*(powder-.5));
     float angle=1.-smoothstep(.164,.342,slope+.1*(w-.46));
     float pack=smoothstep(.001,.31,loose)*rest*angle*smoothstep(-.04,.84,bed.x)*(1.-.97*pavement);
     vec3 crystals=vec3(.785,.843,.893)*(.862+.204*powder+.077*line-.047*joint);
     pigment=mix(pigment,crystals,pack*.893);
     rough=mix(rough,.828,pack);
     scanned*=1.-pack*.69;
  }
  #ifdef CAPES
    islandFaces(pigment,scanned,rough,n,groundAxes,h,length(vViewPosition),line,joint,veins,w,longWave);
  #endif
  vec2 treeUV=patchUv;
  #ifdef LITTORAL
    if(bedCentre.z>0.){
      // Exact texel centres in the unscaled 1024-square contact tile.
      treeUV=clamp(treeUV,.5/1024.,1.-.5/1024.)*vec2(1./3.,.5);
    }
  #endif
  float floorDirt=texture2D(canopy,treeUV).r*shadeStrength;
  float diffuseSky=depositWeight*smoothstep(flurry.x-131.,flurry.x+103.,h);
  float contact=1.-floorDirt*(1.08-.52*diffuseSky)*(.89+.31*longWave)*(1.-smoothstep(1910.,3470.,length(vViewPosition)));
  pigment*=max(.33,contact);
  vec3 relief=rockSlope(spot,cliff,chalk)+scanned*.86;
  if(kind==4.)relief=mix(scanned*.78,relief,.339+.285*chalk);
  if(kind==3.)relief=mix(scanned*.94,relief,.26+.48*chalk);
  // Fragmented rock and the clasts in the face share the same slopes.
  // Keep the smoother ice, ash, landing aprons and lava crust intact.
  float rockFace=float(kind==7.||kind==0.||kind==1.||kind==6.)*
                 chalk*(1.-pavement)*(1.-diffuseSky);
  float granular=clamp(length(relief)*2.6+.45*joint+.26*talus,0.,1.);
  float cavity=rockFace*granular;
  pigment*=1.-cavity*vec3(.077,.067,.051);
  rough=mix(rough,clamp(.646+.26*granular+.13*(w-.42),.5,.97),rockFace*.74);
  relief*=1.+.32*cavity;
  relief*=1.-.906*pavement;
  return Surface(pigment*pigment,relief,melt*(1.-pavement),rough,pavement);
}
`
const sampleSurface = `
   vec3 localHit=(vec4(-vViewPosition,0.)*viewMatrix).xyz;
   vec3 groundHit=localHit+cameraPosition;
   float depositWeight=kind==0.||kind==7.?accretion(groundHit.xz):0.;
   Surface soilColor=readGround(place,depositWeight,stoneAxes);
   soilColor.relief=transpose(stoneAxes)*soilColor.relief;
   if(formerWeight>0.){
      Surface former=readGround(formerPlace,depositWeight,formerAxes);
      soilColor.albedo=mix(soilColor.albedo,former.albedo,formerWeight);
      soilColor.relief=mix(soilColor.relief,transpose(formerAxes)*former.relief,formerWeight);
      soilColor.glow=mix(soilColor.glow,former.glow,formerWeight);
      soilColor.rough=mix(soilColor.rough,former.rough,formerWeight);
   }
   float width=max(length(dFdx(localHit)),length(dFdy(localHit)));
   float survey=smoothstep(1260.,4930.,length(vViewPosition));
   #ifdef BEDROCK
     survey=mix(survey,smoothstep(2450.,7040.,length(vViewPosition)),mix(.57,1.,alpineFine));
   #endif
   #ifdef ARETES
     survey*=1.-smoothstep(165.,525.,bed.x)*(1.-smoothstep(8410.,19100.,length(vViewPosition)))*(1.-smoothstep(10110.,11434.,length(pathXZ)));
   #endif
   #ifdef CAPES
     survey*=1.-capeStrength*smoothstep(12.,94.,bed.x)*(1.-smoothstep(7180.,17600.,length(vViewPosition)))*(1.-smoothstep(8450.,10400.,length(pathXZ)));
   #endif
   if(survey>0.)soilColor.albedo=mix(soilColor.albedo,airSurvey(localHit,width),survey);
   diffuseColor.rgb*=soilColor.albedo;
   float shoreline=0.;
   float film=0.,puddle=0.;
   if(kind==0.||kind==7.){
      // Dark waterlogged sediment follows the same irregular beach in
      // both renderers. The wet strip is narrower on steep shores.
      float salt=ridge(place.xz*.87)+.43*ridge(place.xz*3.67);
      if(formerWeight>0.)salt=mix(salt,ridge(formerPlace.xz*.87)+.43*ridge(formerPlace.xz*3.67),formerWeight);
      shoreline=(1.-smoothstep(.31,3.91,bed.x+salt*2.-1.4))*smoothstep(-9.,-1.3,bed.x);
      diffuseColor.rgb*=1.-vec3(.43,.34,.25)*shoreline;
      if(depositWeight>.001){
        float altitude=heightEye+localHit.y+dot(groundHit.xz,groundHit.xz)/(2.*worldR);
        vec2 q=weatherGrain(groundHit).xy;
        float pocket=.57*ridge(q*.5)+.28*ridge(q*2.)+.15*ridge(q*8.);
        float upward=clamp(trueNormal.y,0.,1.);
        float runOff=mix(.27,1.,smoothstep(.63,.985,upward));
        float damp=depositWeight*adhesion.y*(1.-smoothstep(flurry.x-136.,flurry.x+136.,altitude))*(1.-smoothstep(422.,930.,altitude))*smoothstep(-.19,.18,bed.x);
        film=damp*runOff*(.59+.41*smoothstep(.12,.63,pocket));
        puddle=film*smoothstep(.92,.999,upward)*(1.-smoothstep(.28,.55,pocket+.38*(1.-film)));
        diffuseColor.rgb*=1.-vec3(.4,.355,.286)*film;
      }
   }
`
const perturb = `
  vec3 slope=normalMatrix*soilColor.relief;
  vec3 bump=slope-normal*dot(normal,slope);
  normal=normalize(normal-1.81*bump*(1.-puddle*.84)*(1.-.67*smoothstep(110.,840.,length(vViewPosition))));
`

function bedMaterial(shared) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.91, metalness: 0, fog: false })
  if (shared.puddleMatrix) m.defines.APRON_REFLECTIONS = 1
  if (shared.icePole) m.defines.AURORAL_ICE = 1
  if (shared.alpineTiles) m.defines.BEDROCK = 1
  if (shared.alpineTiles?.value.image.depth === 5) m.defines.SHEETING = 1
  if (shared.scarpMap) m.defines.ARETES = 1
  if (shared.capeMap) m.defines.CAPES = 1
  if (shared.siltColor) {
    m.defines.BANKS = 1
    if (shared.siltColor.value.image.depth === 4) m.defines.LITTORAL = 1
  }
  m.onBeforeCompile = (s) => {
    fadeSunShadow(s)
    Object.assign(s.uniforms, shared)
    if (shared.bedInk && m.defines.LITTORAL) s.uniforms.canopy = shared.bedInk
    s.vertexShader =
      stoneVertex +
      s.vertexShader
        // At a fully collapsed midpoint the coarse triangle interpolates
        // the two endpoint normals. Preserve their *length* too, otherwise
        // an early normalization changes the highlight when a strip arrives.
        // The standard fragment shader normalizes after interpolation.
        .replace('#include <normal_vertex>', 'vNormal = transformedNormal;')
        .replace(
          '#include <beginnormal_vertex>',
          `
       #include <beginnormal_vertex>
       float collapse=parentWeight(position);
       objectNormal=mix(normal,parentVector.xyz,collapse);`,
        )
        .replace(
          '#include <begin_vertex>',
          `
       #include <begin_vertex>
       transformed=mix(position,parentPosition,collapse);
       place=stoneAxes*transformed+bedOffset;
       // A paired worker may predate the projected contact texture.
       float contactScale=projectedContact ? worldR/(worldR+transformed.y) : 1.;
       patchUv=(transformed.xz*contactScale-contactOrigin)/${contactLand.toFixed(1)}+.5;
       pathXZ=(stationAxes*(transformed-stationCenter)).xz;
       formerPlace=formerAxes*transformed+formerOffset;
       trueNormal=mix(stoneAxes*objectNormal,formerAxes*objectNormal,formerWeight);
       bed=mix(ground,parentBed,collapse);
    `,
        )
    apparentShelf(s,shared)
    s.fragmentShader = common + 'varying vec2 patchUv,pathXZ;varying vec3 trueNormal;\n' + s.fragmentShader
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', strata + '\nvoid main() {')
      .replace('#include <map_fragment>', sampleSurface)
      .replace('#include <normal_fragment_maps>', perturb)
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
         #ifdef ARETES
           // The white ice keeps the colour of the sky in cast shadows.
           // Measure the actual direct diffuse term after both shadow maps.
           vec3 valueWeights=vec3(.26,.616,.124);
           float directIrradiance=dot(reflectedLight.directDiffuse,valueWeights);
           float ambientIrradiance=dot(reflectedLight.indirectDiffuse,valueWeights);
           float shadowTint=1.-smoothstep(.0,1.96,directIrradiance/max(.003,ambientIrradiance));
           float highSlope=smoothstep(272.,644.,bed.x)*smoothstep(-.045,.31,daylight.y);
           float snowBrightness=smoothstep(.097,.353,dot(soilColor.albedo,valueWeights));
           float cavity=(.67+.33*shadowTint)*(.61+.39*snowBrightness);
           reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.394,.559,.842),highSlope*cavity);
         #endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor=mix(soilColor.rough,.423+.17*smoothstep(16.,98.,length(vViewPosition)),shoreline);
        roughnessFactor=mix(roughnessFactor,.263-.144*puddle,film);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
          if(staffedApron>.5 && dot(pathXZ,pathXZ)<14400. && daylight.y<.372){
             float night=1.-smoothstep(-.238,.372,daylight.y);
             totalEmissiveRadiance+=nightApron(pathXZ)*soilColor.albedo*night*(1.-survey);
          }
          if(kind==2.){
             vec3 incandescence=mix(vec3(1.,.046,.006),vec3(1.,.403,.039),smoothstep(.16,3.1,soilColor.glow));
             totalEmissiveRadiance+=incandescence*soilColor.glow*(1.-smoothstep(312.,3200.,length(vViewPosition)));
          }
       `,
      )
      .replace(
        '#include <fog_fragment>',
        `
          float distanceToEye=length(vViewPosition);
          if(kind==3.){
             // Grazing reflections and transmitted light leave the deep
             // blue matrix visible through a crust of rime.
             vec3 upIce=normalize((vec4(normal,0.)*viewMatrix).xyz);
             vec3 dir=normalize(localHit);
             vec3 ray=reflect(dir,upIce);
             float clearIce=(1.-smoothstep(.32,.665,soilColor.rough))*(1.-survey);
             float glare=pow(1.-ramp(-dot(upIce,dir)),4.);
             vec3 sky=mix(mist,upper,ramp(ray.y));
             float soft=smoothstep(-.22,.11,daylight.y);
             float glimmer=pow(ramp(dot(ray,daylight)),43.)*throughCloud();
             vec3 depth=vec3(.018,.196,.282)*glimmer*soft;
             float fresnel=(.028+.61*glare)*smoothstep(-.16,.421,ray.y);
             gl_FragColor.rgb=mix(gl_FragColor.rgb,sky,fresnel*clearIce)+depth*clearIce;
             #ifdef AURORAL_ICE
             if(icePoleStrength>0.){
               // Reflections must persist when the light source leaves
               // the screen. Snow takes a broader lobe than exposed ice.
               vec2 r=.5+.485*ray.xz/max(.6,1.+ray.y);
               vec3 band=textureLod(icePole,r,mix(4.9,1.4,clearIce)).rgb;
               vec2 hemi=.5+.22*upIce.xz;
               vec3 flux=textureLod(icePole,hemi,5.9).rgb;
               float open=smoothstep(-.012,.14,ray.y);
               float gloss=(fresnel+.058)*(.22+.78*clearIce);
               vec3 diffuse=flux*(.42+.36*upIce.y)*soilColor.albedo;
               gl_FragColor.rgb+=icePoleStrength*(1.-survey)*(diffuse+open*band*gloss);
             }
             #endif
          }
          if(film>.01){
             vec3 axis=normalize((vec4(normal,0.)*viewMatrix).xyz);
             vec3 ray=normalize(localHit);
             vec3 mirror=reflect(ray,axis);
             float sheen=.062+.87*pow(1.-ramp(-dot(axis,ray)),4.);
             vec3 sky=mix(mist,upper,ramp(mirror.y));
             float band=.35+.65*smoothstep(.0,.34,mirror.y);
             gl_FragColor.rgb=mix(gl_FragColor.rgb,sky,band*film*(.064+.241*puddle+.53*sheen));
             float ring=0.;
             if(storm.x>.01 && (puddle>.01||soilColor.paving>.02) && width<.086){
               ring=rainWaves(weatherGrain(groundHit).xy,starTime,storm.x,width);
               if(puddle>.01)gl_FragColor.rgb+=sky*puddle*ring*.51;
             }
             #ifdef APRON_REFLECTIONS
              gl_FragColor.rgb=wetReflection(gl_FragColor.rgb,groundHit,soilColor.paving,film,puddle,sheen,width,ring);
             #endif
          }
          gl_FragColor.rgb=afterglow(overland(gl_FragColor.rgb,distanceToEye),normalize(localHit),distanceToEye);
          gl_FragColor.a*=footprint(distanceToEye);
          // The liquid sheet covers its bed. Drawing both with the same
          // partial alpha produces a second, dark outline of every coast.
          if(kind==0.||kind==2.||kind==7.){
            float deep=1.-smoothstep(-6.,.0,bed.x);
            gl_FragColor.a*=1.-deep*smoothstep(4600.,13600.,heightEye);
          }
       `,
      )
  }
  return m
}

// Reduce the complete phase before crossing the Float32 boundary.
// Wave travel stays anchored to the material chart on a long flight.
export function waveOrigin(dest, home, at, radius, time) {
  const [x, , z] = localPoint(basis(home), radius, at)
  return dest.set((0.081 * x + 1.43 * time) % (2 * Math.PI), (0.161 * z - 0.08 * x + time) % (2 * Math.PI))
}

export const swellVertex = `
// Both waves retain their full height for about three wavelengths.
// Fade them over physical distance from the hull. A late strip can move
// the terrain's detail centre without changing any shared wave sample.
vec2 swellAmplitude(vec2 local){
  return vec2(.18,.24)*(1.-smoothstep(vec2(235.,106.),vec2(695.,541.),vec2(length(local))));
}
vec2 swellPhase(vec2 at){
  return vec2(at.x*.081,at.y*.161-at.x*.08);
}
// Project the short offset from the hull instead of subtracting two
// planet-sized coordinates. Rationalising (sqrt(1+x)-1) preserves the
// height of an edge crossing even close to the centre of the chart.
vec3 waveOffset(vec2 v,vec2 center){
  float span=worldR*worldR+dot(center,center);
  float x=dot(2.*center+v,v)/span;
  float ratio=sqrt(1.+x);
  vec3 normal=vec3(center.x,worldR,center.y);
  return (vec3(v.x,0.,v.y)-normal*(x/(1.+ratio)))*(worldR*inversesqrt(span)/ratio);
}
float wavePost(vec2 phase,mat3 axes,vec2 local,vec2 center){
  vec2 delta=swellPhase((axes*waveOffset(local,center)).xz);
  return dot(swellAmplitude(local),sin(phase+delta));
}
float waveChord(vec2 phase,mat3 axes,vec2 local,vec2 center,vec2 halfEdge){
  float a=wavePost(phase,axes,local-halfEdge,center);
  float b=wavePost(phase,axes,local+halfEdge,center);
  return .5*(a+b);
}
float joinedPost(vec2 phase,mat3 axes,vec2 local,vec2 center,vec2 grid,float spacing,bool retained){
  if(retained)return wavePost(phase,axes,local,center);
  return waveChord(phase,axes,local,center,mod(grid,2.)*spacing);
}
float surfaceSwell(vec2 phase,mat3 axes,vec2 center,vec2 local,vec2 grid,float spacing,float collapse,float edge){
  // A synthetic centre switches from one diagonal to the other.
  bool flip=edge==2.;
  float wave=flip ? waveChord(phase,axes,local,center,vec2(.5*spacing))
                  : wavePost(phase,axes,local,center);
  if(collapse<=0.)return wave;
  if(spacing>=8.)return wave*(1.-collapse);
  // A measured half-step on the 4 m mesh starts on the wave and
  // folds onto the line between its two 8 m projections. A fan can
  // reverse the diagonal, with both endpoints retained (code 7).
  if(edge>2.5){
    if(edge>6.5)return mix(wave,waveChord(phase,axes,local,center,vec2(.5,-.5)*spacing),collapse);
    vec2 delta=fract(grid);
    float a=joinedPost(phase,axes,local-delta*spacing,center,grid-delta,spacing,mod(edge-3.,2.)>.5);
    float b=joinedPost(phase,axes,local+delta*spacing,center,grid+delta,spacing,edge>4.5);
    return mix(wave,.5*(a+b),collapse);
  }
  // Retained samples are identical on both sheets. Other posts line
  // up with the two endpoints drawn by their parent.
  if(!flip && edge>.5)return wave;
  vec2 halfEdge=flip ? vec2(.5,-.5)*spacing : mod(grid,2.)*spacing;
  return mix(wave,waveChord(phase,axes,local,center,halfEdge),collapse);
}
float gridSwell(vec3 post,float invStep,float collapse,vec2 here,vec2 previous,vec2 center,float edge){
  if(invStep<=1./16.)return 0.;
  float spacing=1./invStep;
  // Include the half-step positions of extra shore and diagonal posts.
  vec2 grid=.5*floor(post.xz*(worldR/(worldR+post.y))*(2.*invStep)+.5);
  vec2 local=grid*spacing-center;
  float crest=surfaceSwell(here,stoneAxes,center,local,grid,spacing,collapse,edge);
  if(formerWeight>0.){
    float old=surfaceSwell(previous,formerAxes,center,local,grid,spacing,collapse,edge);
    crest=mix(crest,old,formerWeight);
  }
  return crest;
}
`
const waterVertex =
  reliefVertex +
  hillVertex +
  skylineVertex +
  `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 ground;
varying vec4 bed;
varying vec3 place,eyeDiff;
uniform float starTime,kind;
uniform vec3 bedOffset;
uniform mat3 stoneAxes;
uniform vec2 seaCenter,seaPhase,priorSeaPhase;
attribute float waveEdge;
${swellVertex}
void main(){
   float collapse=parentWeight(position);
   bed=mix(ground,parentBed,collapse);
   vec3 p=mix(position,parentPosition,collapse);
   p-=normalize(p+vec3(0.,worldR,0.))*bed.x;
   place=stoneAxes*p+bedOffset;
   formerPlace=formerAxes*p+formerOffset;
   float lift=gridSwell(position,parentVector.w,collapse,seaPhase,priorSeaPhase,seaCenter,waveEdge);
   p.y+=lift;
   // Track the actual displaced depth at the three vertices of the
   // wet triangle. A fully opaque film shows through a shallow margin.
   if(kind==0.)bed.x-=lift;
   vec4 world=modelMatrix*vec4(p,1.);
   eyeDiff=world.xyz-cameraPosition;
   vec4 eye=viewMatrix*world;
   hillUV=(hillView*eye).xyz;
   worksUV=(worksView*eye).xyz;
   gl_Position=projectionMatrix*eye;
   #include <logdepthbuf_vertex>
}
`
const waterFragment =
  common +
  hillFragment +
  skylineFragment +
  solarMask +
  `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 eyeDiff;
// Sampling the profile at the visible surface keeps current speed
// independent of the diagonal or LOD of the triangle below the water.
uniform highp sampler2D streamMap,streamPrint;
uniform vec4 streamF,streamS,channel,tributary,bankSide,branch;
vec4 river(vec3 w,out vec4 obstruction){
   obstruction=vec4(0.);
   float height=heightEye+eyeDiff.y+dot(w.xz,w.xz)/(2.*worldR);
   float shrink=worldR/(worldR+height);
   vec4 profile=channel;
   vec4 flowAxis=streamF;
   vec4 normalAxis=streamS;
   if(branch.x>0.){
     float along=(dot(tributary.xyz,w)+tributary.w+branch.w)*shrink-branch.w;
     float across=(dot(bankSide.xyz,w)+bankSide.w)*shrink;
     float mid=texelFetch(streamMap,ivec2(255,3),0).x;
     if(along>=0.&&along<=255.*branch.x&&abs(across-mid)<39.){
       profile=branch;flowAxis=tributary;normalAxis=bankSide;
     }
   }
   if(profile.x<=0.)return vec4(0.);
   float s=(dot(flowAxis.xyz,w)+flowAxis.w+profile.w)*shrink-profile.w;
   float len=profile.x*255.;
   if(s< -115.||s>len+115.)return vec4(0.);
   float u=clamp(s/profile.x,0.,255.);
   int i=min(int(u),254);
   int row=int(profile.y)/256;
   vec4 a=texelFetch(streamMap,ivec2(i,row),0);
   vec4 b=texelFetch(streamMap,ivec2(i+1,row),0);
   vec4 knot=mix(a,b,u-float(i));
   float side=(dot(normalAxis.xyz,w)+normalAxis.w)*shrink-knot.x;
   if(abs(side)>2.1*knot.z+11.)return vec4(0.);
   vec2 lo=texelFetch(streamMap,ivec2(max(i-1,0),row),0).xy;
   vec2 hi=texelFetch(streamMap,ivec2(min(i+2,255),row),0).xy;
   vec2 tangent=mix((b.xy-lo)/(i==0?1.:2.),(hi-a.xy)/(i==254?1.:2.),u-float(i));
   float range=row==3?30.:max(51.,2.2*knot.z+12.);
   float layers=float(textureSize(streamPrint,0).y)/256.;
   float cross=.5+.5*side/range;
   if(float(row)<layers && layers>=1. && s>1. && s<len-1. && cross>.005 && cross<.995) {
     obstruction=textureLod(streamPrint,vec2(s/len,(float(row)+cross)/layers),0.);
     obstruction.g=(obstruction.g*255.-128.)/26.;
   }
   float width=length(vec2(profile.x,tangent.x));
   side*=profile.x/width;
   float span=1.-smoothstep(0.,9.,abs(side)-knot.z);
   float tail=mix(1.,smoothstep(.02,4.7,knot.y),profile.z);
   float fade=smoothstep(.01,37.,s)*(1.-smoothstep(len-39.,len+6.,s));
   float rapid=smoothstep(.026,.15,-tangent.y/width)*fade;
   return vec4(knot.w,side,rapid,tail*span);
}
${bankFilm}
${waterAnalyzer(false)}
uniform float filmOpacity,observingDepth,coastGlass,polarizer;
uniform mat4 waterScreen;
uniform sampler2D waterImage;
uniform vec4 waterPlane;
${swimmers}
uniform vec4 jets[12],jetWater[3];
uniform int jetCount;
float wave(vec2 uv,float t){
  mat2 g=mat2(1.53,1.37,-1.37,1.53);
  float a=.49*ridge(uv+vec2(.32,.47)*t);uv=g*uv;
  a+=.255*ridge(uv+vec2(.09,-.34)*t);uv=g*uv;
  a+=.15*ridge(uv+vec2(-.33,.65)*t);uv=g*uv;
  return a+.105*ridge(uv+.37*t);
}
// The ordinary WebGL path can use the hot folds already uploaded for
// the shoreline. Keep both projections alive while the terrain rebases.
#ifdef CINDER_MOUTHS
uniform vec4 fissures[8];
#endif
#ifdef CINDER_SKIN
uniform highp sampler2DArray alpineTiles;
#endif
vec3 cooledPlates(vec2 coord,float t,vec3 breakup,float depth){
   vec2 flow=coord-vec2(.78,.303)*t;
   float m=soil(flow*.00296+breakup.xy*.009);
   float w=ridge(flow*.109);
   float r=ridge(flow*.527+w*1.77);
   vec2 knots=flow+vec2(m,w)*8.1+vec2(r,breakup.y);
   float intensity=smoothstep(.23,.88,.64*breakup.x+.61*breakup.y-.173);
   float clast=m*.36+r*.64;
   #ifdef CINDER_SKIN
      vec4 islands=texture(alpineTiles,vec3(knots*vec2(.0351,.0664),2.));
      vec4 stress=texture(alpineTiles,vec3(stoneTurn*(knots+breakup.xy*.31)*.145,3.));
      clast=mix(islands.r,stress.r,.49);
      intensity=smoothstep(.11,.72,islands.a*.903+islands.g*.21+stress.a*.337+.22*(breakup.y-.5));
   #endif
   float heat=smoothstep(.386,.783,.57*m+.42*w+.387*(r-.5)+.219*(breakup.x-.5));
   float opening=smoothstep(.23,.727,heat*.816+intensity*.328);
   float bank=1.-smoothstep(.0,3.8,depth);
   float hot=ramp(.79*intensity+opening*(.28+.351*heat)+.124*bank);
   vec3 coal=mix(vec3(.059,.052,.072),vec3(.367,.343,.371),clast)*(.47+.53*baseLight);
   float red=smoothstep(.019,.332,hot);
   vec3 glow=vec3(red,.061*red+.791*smoothstep(.288,.968,hot),.418*smoothstep(.757,1.,hot));
   return mix(coal,glow,smoothstep(.034,.216,hot));
}
vec3 waterDetail(vec2 st,float time){
   vec2 q=st*vec2(.074,.136);
   float a=kind==2.?soil(st*.003253+vec2(time*.00089,0.)):0.;
   return vec3(wave(q,time),wave(q*1.931+.071,time*.71),a);
}
void main(){
   #include <logdepthbuf_fragment>
   float dist=length(eyeDiff);
   vec3 ray=eyeDiff/dist;
   vec2 st=place.xz;
   float h=-bed.x;
   float thin=1.;
   float time=starTime;
   vec3 sea=waterDetail(st,time);
   if(formerWeight>0.)sea=mix(sea,waterDetail(formerPlace.xz,time),formerWeight);
   float v=sea.x,v2=sea.y;
   vec3 color;
   if(kind==2.){
      color=cooledPlates(st,time,sea,h);
      if(formerWeight>0.)color=mix(color,cooledPlates(formerPlace.xz,time,sea,h),formerWeight);
      #ifdef CINDER_MOUTHS
      for(int i=0;i<8;i++){
         vec4 point=fissures[i];
         if(point.w<.025)continue;
         float radius=length(eyeDiff.xz+cameraPosition.xz-point.xz+1.236*(sea.xy-.5));
         float heat=1.-smoothstep(1.75*point.w,14.6*point.w,radius);
         color=mix(color,vec3(1.,.274+.263*sea.x,.079),.836*heat);
      }
      #endif
   }else{
      vec3 n=normalize(vec3((v-.5)*.41,1.,(v2-.5)*.53));
      float f=pow(1.-ramp(dot(n,-ray)),4.);
      float spec=pow(ramp(dot(daylight,reflect(ray,n))),92.);
      if(polarizer!=0.){
         vec3 axis=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
         f=ramp(f*polarized(-ray,n,axis,polarizer));
         spec*=polarized(-ray,normalize(daylight-ray),axis,polarizer);
      }
      float crest=smoothstep(.643,.80,v2+.052*v);
      vec3 depth=vec3(.015,.165,.228)*(.92+.29*bed.z);
      vec3 lagoon=mix(vec3(.044,.45,.537),vec3(.225,.739,.68),.27+.56*bed.y+v*.31);
      float inner=exp(-max(.0,h)*.034);
      color=mix(depth,lagoon,inner);
      color=mix(color,vec3(.39,.8,.76),.71*exp(-max(.0,h)*.126));
      float aerial=smoothstep(2100.,13400.,dist);
      color=mix(color,mix(vec3(.012,.103,.181),vec3(.112,.399,.43),
               exp(-max(.0,h)*.071))*(.793+.39*bed.z+.197*bed.y),aerial);
      float run=h+v*1.19+v2*.86;
      float surf=smoothstep(.36,.63,.42*v+.71*v2+.16*sin(run*1.65-time*1.65));
      float bank=1.-smoothstep(.5,11.7,h);
      float foam=bank*(.44+.56*surf)*(.31+.69*crest)+.17*crest+(1.-smoothstep(.4,2.1,run-.64));
      if(kind==0.){
         float crestFace=.52+.37*sin(.83*time+3.1*v2+1.4*v);
         float ridgelet=1.-smoothstep(.02,.67,abs(h-crestFace-.412*(v-.53)));
         float lace=smoothstep(.42,.735,.73*v+.36*v2+.18*surf);
         foam=foam*.16+ridgelet*lace*.81+crest*.18;
      }
      color=mix(color,mix(upper,mist,.74),f*.91);
      color+=.092*(v-.44)+.061*(v2-.42);
      // Fine capillary ripples and a trailing displacement wave above a
      // tracked swimmer. Actual sea level is the chart's zero.
      float nearWater=1.-smoothstep(64.,240.,dist);
      if(nearWater>.01){
          float ripple=wave(st*vec2(2.1,3.61),time*2.23);
          if(formerWeight>0.)ripple=mix(ripple,wave(formerPlace.xz*vec2(2.1,3.61),time*2.23),formerWeight);
          color+=vec3(.125,.154,.175)*(ripple-.4)*nearWater;
          color+=vec3(.55,.53,.46)*pow(max(0.,2.3*(ripple-.47)),6.)*nearWater;
          if(schoolCount>0)foam+=surfaceTrail((eyeDiff+cameraPosition).xz,ripple,v2);
      }
      vec4 obstruction;
      vec4 flow=river(eyeDiff+cameraPosition,obstruction);
      if(flow.w>.001){
        vec2 down=flow.xy-vec2(time,obstruction.g);
        float shelter=obstruction.b;
        float spill=obstruction.r;
        float shoulder=obstruction.a;
        float curve=ridge(st*.93);
        float chop=wave(vec2(down.x*6.4,down.y*2.3)+curve*1.6,time*.13);
        float eddy=ridge(down*vec2(1.88,1.2)+vec2(v,curve)*.9);
        float shoal=smoothstep(.26,.81,curve*.87+eddy*.34);
        float rough=smoothstep(.395,.77,chop+.06*eddy);
        float glass=mix(.37,.08,f);
        vec3 stream=mix(vec3(.079,.26,.271),vec3(.258,.509,.436),exp(-max(.0,h)*.22));
        stream=mix(stream,mix(mist,upper,.44),.48*f);
        float quiet=wave(vec2(flow.x*.3125+time*.09375,flow.y*.142)+curve*.161,time*.067);
        stream+=vec3(.24,.27,.31)*((v-.46)*glass+chop-.5)*(1.+.34*shoulder-.793*shelter);
        stream+=vec3(.06,.094,.112)*((quiet-.63)*shelter+.207*shoulder);
        color=mix(color,stream,flow.w);
        float rim=1.-smoothstep(.08,1.51,h);
        float broken=spill*(.097+.39*eddy+.97*rough)+shoulder*rough*.155;
        foam=mix(foam,(rim*rough+.89*flow.z*rough*shoal)*(1.-.74*shelter)+broken,flow.w);
      }
      if(jetCount>0 && nearWater>0.){
         vec2 nearPoint=(eyeDiff+cameraPosition).xz;
         float rip=0.;
         for(int j=0;j<jetCount;j++){
            vec4 cone=jets[j];
            float area=cone.w*jetWater[j/4][j%4];
            if(area<.001)continue;
            vec2 r=nearPoint-cone.xy+1.71*(vec2(v,v2)-.5);
            float d=length(r)/cone.z;
            if(d>4.)continue;
            float spray=exp2(-3.86*(d-1.)*(d-1.));
            float wave=sin(13.*d-10.*time+v*1.67);
            float froth=smoothstep(.32,.76,v*.49+v2*.34+.18*wave+.24*ridge(st*1.13));
            foam+=area*spray*(.047+.96*froth);
            rip+=wave*area*exp2(-.46*d*d)*.062;
         }
         color=max(vec3(0.),color+vec3(.82,.98,1.)*rip);
      }
      if(kind==7. && h<1.82 && dist<780.){
        float pocket=smoothstep(.28,.75,.37*v+.42*v2+.21*crest);
        float face=flow.w*smoothstep(.025,.63,obstruction.r+.28*obstruction.a);
        vec4 skin=bankSkin(h,dist,time,flow.x,flow.y,v2,v,mix(v,v2,.366),pocket,face);
        thin=skin.x;
        foam=foam*skin.y+skin.z*skin.w*.26;
      }
      color=mix(color,vec3(.907,.956,.94),ramp(foam)*(1.-.92*aerial));
      float lightPass=sunOnSlope(daylight.y)*throughCloud()*districtSun();
      color*=mix(.36,1.,baseLight)*mix(vec3(.54,.65,.78),vec3(1.),lightPass);
      if(waterPlane.z>.001 && dist<5800.){
         // During a quality switch only the visible WebGL portion needs
         // this sample. WebGPU has its own higher frequency wave normal.
         vec3 p=eyeDiff+cameraPosition;
         vec4 q=waterScreen*vec4(p,1.);
         vec2 bend=n.xz*vec2(.058,.115);
         vec2 uv=.5+.5*q.xy/max(.04,q.w)+bend;
         vec2 edge=min(uv,1.-uv);
         float border=smoothstep(.0,.038,min(edge.x,edge.y));
         float error=abs(p.y+waterPlane.w-waterPlane.x+dot(p.xz,p.xz)*(.5/worldR));
         float wet=1.-smoothstep(1.25,2.51,error);
         float share=waterPlane.z*border*wet*(1.-smoothstep(2930.,5750.,dist));
         float cover=.023+.89*f;
         color=mix(color,sqrt(max(vec3(0.),texture2D(waterImage,uv).rgb)),share*cover*(1.-ramp(foam)));
      }
      color+=vec3(1.,.893,.728)*spec*(.23+1.78*crest)*lightPass;
      if(coastGlass>.001 && dist<590. && h<19.){
         // Approximate single transmission using the depth of the wet
         // triangle and the refracted path length. Leave the crest, sun
         // disk and grazing reflection in the foreground.
         float down=ramp(dot(-ray,n));
         float path=max(0.,h)*inversesqrt(.4375+.5625*down*down);
         float pass=exp(-.094*path)*(1.-smoothstep(10.,19.,path));
         pass*=(1.-smoothstep(315.,590.,dist))*smoothstep(.025,.24,-ray.y);
         float film=ramp(.96*foam+lightPass*spec+.89*f);
         thin*=1.-.916*coastGlass*pass*(1.-film)*(1.-flow.w);
      }
   }
   float meter=sqrt(length(dFdx(eyeDiff))*length(dFdy(eyeDiff)));
   if(storm.x>.001){
      color=mix(color,mix(upper,mist,.54),.22*storm.x);
      if(meter<.086)color+=.5*baseLight*rainWaves(weatherGrain(eyeDiff+cameraPosition).xy,starTime,storm.x,meter);
   }
   color=afterglow(overland(color,dist),normalize(eyeDiff),dist);
   float rimFade=kind==0.?mix(smoothstep(.005,.205,h),1.,smoothstep(266.,612.,dist)):1.;
   gl_FragColor=vec4(color,thin*rimFade*filmOpacity*footprint(dist)*(1.-observingDepth*(1.-smoothstep(12.,76.,dist))));
}
`

// Transform a patch from its original, high-precision tangent into the
// current tangent. World coordinates never accumulate from frame deltas.
export function chartMatrix(matrix, c, root, origin, altitude) {
  const point = localPoint(basis(root), c.R, origin)
  matrix.setFromMatrix3(
    localFrame(root)
      .transpose()
      .multiply(localFrame(origin, gridBasis(origin))),
  )
  matrix.setPosition(point[0], point[1] - altitude, point[2])
  return matrix
}
export function terrainRing(c, light, props, grass, stone, turf, mountain, currentMap, assemble) {
  const root = new T.Group()
  root.matrixAutoUpdate = false
  const texture = new T.DataTexture(
    new Uint8Array(contactSize * contactSize),
    contactSize,
    contactSize,
    T.RedFormat,
  )
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  const profiles = c.liquid
    ? new T.DataTexture(
        flowTable(c.chart),
        riverSamples,
        c.chart.sites.length + (c.spring ? 1 : 0),
        T.RGBAFormat,
        T.FloatType,
      )
    : null
  if (profiles) profiles.needsUpdate = true
  const deflection = currentMap
    ? new T.DataTexture(currentMap.pixels, currentMap.width, currentMap.height)
    : null
  if (deflection) {
    deflection.minFilter = deflection.magFilter = T.LinearFilter
    deflection.needsUpdate = true
  }
  const stream = new Float32Array(24)
  const apron = [new T.Vector4(1e4, 1e4, 0, 1), new T.Vector4(1e4, 1e4, 0, 1)]
  const alpine = mountain ? mountainMap(mountain) : null
  const coast = c.solid && c.terrain === 0 ? capeMaps(c) : null
  const shared = {
    ...coast?.uniforms,
    ...(coast && { shelfView:{value:new T.Vector3()}, bedCentre: { value: new T.Vector3() }, bedInk: { value: texture } }),
    ...(alpine && { scarpMap: { value: alpine }, ridgeOffset: { value: new T.Vector2() } }),
    crew: { value: apron },
    streamMap: { value: profiles },
    streamPrint: { value: deflection },
    channel: { value: new T.Vector4(0, 0, 0, 0) },
    streamF: { value: new T.Vector4() },
    streamS: { value: new T.Vector4() },
    branch: { value: new T.Vector4() },
    tributary: { value: new T.Vector4() },
    bankSide: { value: new T.Vector4() },
    ...light.uniforms,
    ...stone?.uniforms,
    slopeMap: { value: gravelSlopes() },
    canopy: { value: texture },
    clipCenter: { value: new T.Vector2() },
    seaCenter: { value: new T.Vector2() },
    seaPhase: { value: new T.Vector2() },
    priorSeaPhase: { value: new T.Vector2() },
    contactOrigin: { value: new T.Vector2() },
    projectedContact: { value: false },
    shadeStrength: { value: 0 },
    stationCenter: { value: new T.Vector3() },
    staffedApron: { value: 0 },
    worksApron: { value: 0 },
    stationAxes: { value: new T.Matrix3() },
    stoneAxes: { value: new T.Matrix3() },
    formerAxes: { value: new T.Matrix3() },
    formerOffset: { value: new T.Vector3() },
    formerWeight: { value: 0 },
    bedOffset: { value: new T.Vector3() },
    filmOpacity: { value: 1 },
    waterScreen: { value: new T.Matrix4() },
    waterImage: { value: null },
    waterPlane: { value: new T.Vector4() },
    coastGlass: { value: 0 },
    polarizer: { value: 0 },
    outerRange: { value: 1 },
    observingDepth: { value: 0 },
  }
  if (turf) {
    const { canopy, contactOrigin, projectedContact, shadeStrength } = shared
    Object.assign(turf, { canopy, contactOrigin, projectedContact, shadeStrength })
  }
  const film =
    c.solid && (c.terrain === 0 || c.terrain === 7)
      ? {
          puddleScreen: { value: null },
          puddleMatrix: { value: new T.Matrix4() },
          puddleScale: { value: new T.Vector3() },
          trackSpan: { value: [new T.Vector4(), new T.Vector4()] },
        }
      : null
  if (film) Object.assign(shared, film)
  const reveal = surfaceReveal()
  const material = bedMaterial(shared)
  material.transparent = true
  material.depthWrite = true
  const water = c.liquid
    ? new T.ShaderMaterial({
        uniforms: shared,
        defines:
          c.terrain === 2
            ? { ...(shared.fissures && { CINDER_MOUTHS: 1 }), ...(shared.alpineTiles && { CINDER_SKIN: 1 }) }
            : {},
        vertexShader: waterVertex,
        fragmentShader: waterFragment,
        transparent: true,
        depthWrite: false,
      })
    : null
  if (water) water.defaultAttributeValues.waveEdge = [0]
  // Keep both material projections registered to the moving ground until
  // the fine sediment, wet edges, waves and normal detail have all faded.
  let textureHome, priorHome, seen, age, priorOrigin
  let remaining = 0,
    lastTime
  let seaFrame
  const stationReach = Math.min(92000, c.R * 0.43)
  const siteAt = (at) => c.chart.sites.findIndex((q) => rangeBearing(q.at, at, c.R).range < stationReach)
  const sheets = rangeSheets(c, root, material, water, shared, {
    grass,
    assemble,
    terrain(at) {
      const continuous = priorOrigin && rangeBearing(priorOrigin, at, c.R).range < chartSpan(c.R) * 1.9
      const reach = Math.min(134000, c.R * 0.12)
      if (!continuous) remaining = 0
      if (!textureHome || rangeBearing(textureHome, at, c.R).range > reach) {
        const port = c.chart.sites.find((q) => rangeBearing(q.at, at, c.R).range < reach * 0.45)
        priorHome = textureHome
        textureHome = port?.at || at.slice(0, 2)
        remaining = continuous && priorHome ? 1 : 0
        lastTime = undefined
      }
      priorOrigin = at
      const frame = gridBasis(at)
      seaFrame = frame
      const axes = localFrame(at, frame)
      shared.stoneAxes.value.copy(localFrame(textureHome).transpose().multiply(axes))
      shared.bedOffset.value.fromArray(localPoint(basis(textureHome), c.R, at))
      if (remaining > 0) {
        shared.formerAxes.value.copy(localFrame(priorHome).transpose().multiply(axes))
        shared.formerOffset.value.fromArray(localPoint(basis(priorHome), c.R, at))
      }
      const site = siteAt(at)
      const port = c.chart.sites[site]
      // The cliffs still use the same local survey frame when there is no road.
      shared.staffedApron.value = hasLanding(c.chart, site) ? 1 : 0
      shared.worksApron.value = c.chart.ports?.mills?.[site] ? 1 : 0
      coast?.select(site)
      if (port) {
        if (alpine) {
          shared.ridgeOffset.value.set((c.seed & 8191) + site * 4870, site * 3193 - ((c.seed >>> 13) & 8191))
        }
        shared.stationCenter.value.fromArray(localPoint(frame, c.R, port.at, port.h))
        shared.stationAxes.value.copy(localFrame(port.at).transpose().multiply(axes))
      } else {
        shared.stationCenter.value.set(1e6, 0, 1e6)
        shared.stationAxes.value.identity()
      }
    },
    plants(at, payload) {
      texture.image.data = payload.shade
      texture.needsUpdate = true
      shared.contactOrigin.value.set(payload.x, payload.z)
      shared.projectedContact.value = !!payload.projected
      props(
        at,
        payload.display || payload.instances,
        shared.clipCenter.value,
        payload.x,
        payload.z,
        payload.buffer,
      )
      seen = at
    },
  })
  const shade = c.solid ? hillShade(c, root, material, shared, reliefVertex, sheets.drawSun) : null
  if (water && shade) Object.assign(water.uniforms, shade.uniforms)
  function update(at, h, force = false, follow = null, track, t) {
    root.visible = false
    const origin = sheets.update(at, h, force, track)
    // On a low rejoin the first ground sheet can outlast shader warmup.
    // Start the survey in parallel. The sheet's actual origin above
    // confirms or replaces this choice before its uniforms are drawn.
    if (coast && !origin && !priorOrigin && h < 6700) coast.select(siteAt(at))
    const visibility = reveal(h, !!origin, t, force)
    if (!origin || h > reliefCeiling) return
    coast?.update(t)
    root.visible = true
    if (remaining > 0) {
      if (lastTime != null)
        remaining = Math.max(0, remaining - Math.max(0, Math.min(0.05, t - lastTime)) / 2.6)
      lastTime = t
    }
    shared.formerWeight.value = smooth(remaining)
    chartMatrix(root.matrix, c, at, origin, h)
    root.matrixWorldNeedsUpdate = true
    if (seen && age == null) age = force ? t - 1 : t
    shared.shadeStrength.value = seen === origin ? smooth((t - age) * 2.8) : 0
    const wet = follow && (follow.kind === 1 || follow.kind === 2)
    shared.observingDepth.value = wet ? 0.388 : 0

    shared.outerRange.value = sheets.extent(at)
    material.opacity = visibility * surfaceCover(h, rangeBearing(origin, at, c.R).range, chartSpan(c.R))
    if (water) {
      if (c.channels) {
        flowFrame(stream, 0, c, basis(at), unitPoint(at, c.R), h)
        shared.streamF.value.fromArray(stream, 0)
        shared.streamS.value.fromArray(stream, 4)
        shared.channel.value.fromArray(stream, 8)
        if (c.spring) {
          springFlow(stream, 12, c, basis(at), unitPoint(at, c.R), h)
          shared.tributary.value.fromArray(stream, 12)
          shared.bankSide.value.fromArray(stream, 16)
          shared.branch.value.fromArray(stream, 20)
        }
      }
      shared.seaCenter.value.fromArray(planePoint(seaFrame, c.R, at))
      waveOrigin(shared.seaPhase.value, textureHome, at, c.R, t)
      if (remaining > 0) waveOrigin(shared.priorSeaPhase.value, priorHome, at, c.R, t)
      shared.filmOpacity.value = material.opacity
    }
  }
  return {
    root,
    update,
    shade,
    headland: coast?.prepared,
    apron,
    surface: water
      ? { material: water, currentMap, last: sheets.lastSheet, bed: sheets.volcanic, matrix: root.matrix }
      : null,
    draw: sheets.draw,
    shoreline: sheets.shoreline,
    film,
    ridge: sheets.ridge,
    prime: sheets.prime,
    prefetch: sheets.prefetch,
    ready: sheets.ready,
    survey: sheets.survey,
    sand: sheets.sand,
    status: () => ({ ...sheets.state(), formerWeight: shared.formerWeight.value }),
    dispose() {
      shade?.dispose()
      sheets.dispose()
      texture.dispose()
      material.dispose()
      deflection?.dispose()
      profiles?.dispose()
      alpine?.dispose()
      coast?.dispose()
      water?.dispose()
    },
  }
}
