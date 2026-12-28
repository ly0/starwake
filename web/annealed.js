// Work below a live heat exchanger. Keep every physical mark in the
// casting frame. Only lighting, haze and occlusion track the moving metal.
import * as T from 'three'
import { alloyStock, reliefPrint } from './surfacestock.js'
import { portHaze } from './foundrypaint.js'
import { shadePrint } from './yardshade.js'
import { yardLight } from './docklight.js'

const vary = `
  varying vec4 swSection;
  varying vec3 millPoint;
  varying vec3 swFacing;
  varying vec3 swCut;
  varying vec3 swMount;
`
const mapCasting = `
  mat4 seat=batchingMatrix;
  if(plate.x>=20.)seat=drivePose*seat;
  millPoint=(seat*vec4(position,1.)).xyz;
  swFacing=mat3(seat)*normal;
  swMount=position;
  // Clock each part from its fixed seat transform. Two neighbouring
  // hatches should not have identical pit marks or replacement plates.
  float seed=fract(dot(batchingMatrix[2].xz,vec2(18.107,31.041))+.365);
  swSection=vec4(mod(plate.x,10.),plate.y,seed,abs(normal.y));
  vec3 n=abs(normal);
  vec2 flatFace=(n.y>max(n.x,n.z))?position.xz:n.z>n.x?position.xy:position.zy;
  swCut=vec3(flatFace,0.);
  if(plate.y==2.&&mod(plate.x,10.)==1.){
    // The shell is jacked at stations on a 178 metre spar. Interpolate
    // chord fraction, not metres. It stays registered as the vane widens.
    vec2 blade=position.xz+vec2(0.,219.);
    float r=length(blade);
    float t=(r-124.)/178.;
    float centre=-.14+.26*t+.043*sin(t*3.14159265);
    float chord=(atan(blade.x,blade.y)-centre)/.054;
    swCut=vec3(chord*12.,r-124.,chord);
  }
`

const hardware = `
  uniform sampler2D swAlloy,swDie,swCover;
  uniform vec2 swScale;
  uniform mat3 localNormal;
  uniform vec3 swTemper,keyDir;
  uniform float millFire,millSun;
  const float fullTurn=6.283185307;
  float repair(vec2 patchId,float part){
    vec3 z=fract(vec3(patchId.xyx+part*16.7)*vec3(.1031,.1030,.0973));
    z+=dot(z,z.yzx+33.33);
    return fract((z.x+z.y)*z.z);
  }
  float swLine(float d,float halfSize,float px){
    return 1.-smoothstep(halfSize-px*.59,halfSize+px*.59,d);
  }
  // Actual pitch of a row of studs. Width is in metres. A tiny head
  // cannot remain a bright point once its neighbours share a pixel.
  float pitch(float x,float spacing){
    return abs(fract(x/spacing+.5)-.5)*spacing;
  }
  vec2 imprint(vec2 p,vec2 quadrant){
    // A clamped apron prevents the mip footprint from crossing a die.
    vec2 xy=.5*(clamp(p,.008,.992)+quadrant);
    return vec2(xy.x,1.-xy.y);
  }
  float hotLine(float r,float c,float span,float blur){
    float d=abs(r-c);
    return swLine(d,span,blur)/(1.+.227*blur/span);
  }
`

const finish = `
  // Optical depth cover used by the rest of the yard.
  if(swScale.x>0.){
    float cover=texture2D(swCover,gl_FragCoord.xy*swScale).r;
    float nearest=gl_FragCoord.w+.68*fwidth(gl_FragCoord.w);
    if(cover>.01&&nearest<exp2((cover-1.)*16.))discard;
  }
  float mode=floor(swSection.x+.5);
  float family=floor(swSection.y+.5);
  float index=swSection.z;
  bool foil=family==2.&&mode==1.;
  bool heater=mode==4.;
  bool working=mode==2.;
  vec3 source=diffuseColor.rgb;
  float value=sheetLight(source);
  float bright=smoothstep(.072,.32,value);
  float hotMetal=smoothstep(.029,.234,source.r-source.b);

  vec2 uv=swCut.xy;
  vec3 arm=millPoint-vec3(0.,749.,-3260.);
  float r=length(arm.xz);
  vec2 radial=arm.xz/max(r,.01);
  vec2 hub=swMount.xz;
  float angle=atan(hub.x,abs(hub.x)+abs(hub.y)<.01?.01:hub.y);
  if(family==5.){
    // One wrap for each concentric course. Use a whole number of
    // sectors so the sleeve closes at the rear of the shaft.
    uv=vec2(angle*36./fullTurn*8.,r+arm.y*.63);
  }
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  float px=max(.012,max(length(dx),length(dy)));
  float fine=1.-smoothstep(.083,.56,px);
  float mid=1.-smoothstep(.48,2.32,px);
  float distanceFade=1.-smoothstep(1.8,6.,px);
  float border=abs(swCut.z);
  bool faced=mode==0.&&(family==4.||family==5.||family==8.||family==9.);
  float sheets=foil?1.:(faced?.66:.0);
  if(heater)sheets=.318;
  vec2 region=foil?vec2(6.,14.83333333):vec2(5.41,8.41);
  vec2 panelUV=uv/region;
  if(!foil)panelUV+=vec2(.5,.175);
  vec2 cell=floor(panelUV);
  float history=mix(index,repair(cell,index),sheets);
  vec2 gap=(.5-abs(fract(panelUV)-.5))*region;
  float join=min(gap.x,gap.y);
  float split=swLine(join,.068,max(.043,px))*mid*sheets;
  float lip=swLine(abs(join-.149),.056,max(.031,px))*mid*sheets;
  float seal=swLine(join,.269,.19+px)*distanceFade*sheets;
  float toPin=min(length(vec2(gap.x-.331,pitch(uv.y,1.4833))),length(vec2(pitch(uv.x,1.2),gap.y-.293)));
  float rivet=swLine(toPin,.088,px)*fine*sheets;
  float ringlet=swLine(abs(toPin-.131),.046,px)*fine*sheets;
  // Peripheral erosion and the overlap between adjacent courses shelter
  // a dark line of carbon. Keep the long centre free of small busywork.
  float edge=foil?smoothstep(.771,.967,border):0.;
  float strip=foil?swLine(abs(border-.804)*12.,.292,px)*mid:0.;
  float zone=foil?smoothstep(.54,.841,border):.21;
  float seam=foil?max(seal,strip):seal*.59;
  float ventRow=foil?swLine(abs(swCut.z+.678)*12.,.638,.14+px)*mid:0.;
  float vent=ventRow*swLine(pitch(uv.y+.36*uv.x,1.713),.218,px);
  float broad=foil?swLine(min(pitch(uv.y-14.833,59.333),pitch(uv.x,12.)),.32,px+.26):.0;
  // Two scales of heat tint. Derive the texture gradient before selecting
  // a tile. An oxide streak terminates at the joint without a blurry rim.
  vec2 shift=vec2(index*5.71,index*8.34);
  vec2 tile=uv*(foil?vec2(.077,.047):vec2(.117,.173))+shift;
  mat2 wipeScale=foil?mat2(.31,.012,-.013,.196):mat2(.07,-.286,.256,.07);
  vec2 wipe=wipeScale*uv+shift.yx+history*.286;
  vec3 baseOxide=vec3(.383,.366,.347);
  vec3 film=mix(baseOxide,texture2D(swAlloy,tile).rgb,swTemper.x);
  vec3 wipeMark=mix(baseOxide,textureGrad(swAlloy,wipe,wipeScale*dx,wipeScale*dy).rgb,swTemper.x);
  vec3 oxide=(film-baseOxide)*.614+(wipeMark-baseOxide)*.69;
  if(!foil)oxide*=.736;
  float grain=clamp(sheetLight(oxide)*3.78,-.52,.52);
  float cloud=clamp(.47+3.86*(sheetLight(film)-.361),.04,.96);
  float cobalt=clamp(5.79*(oxide.b-oxide.r),-.58,.71);
  float pit=smoothstep(.466,.915,.32-grain*1.17-cobalt*.16);
  float thinFilm=smoothstep(.35,.82,zone+.39*cloud+.15*grain);
  float burn=thinFilm*(1.-edge*.86);
  float spall=clamp(.24*grain+.62*lip+.311*edge+.19*cloud,0.,1.);
  float scale=clamp(.66*pit+.41*seam+.39*burn,.0,1.);
  float fresh=foil?smoothstep(.91,.98,history):0.;
  // A field of ceramic-faced tiles over dark nickel. The collars and
  // heat ducts retain their own metal colours and vertex cavity shading.
  vec3 face=mix(vec3(.064,.089,.123),vec3(.339,.38,.398),.289*cloud+.407*index+.241*bright);
  if(foil)face*=.63+.63*smoothstep(.02,.18,value);
  face=mix(face,vec3(.465,.451,.401),fresh*.81);
  face=mix(face,face*vec3(.52,.333,.236),burn*.83);
  face=mix(face,vec3(.065,.093,.134),smoothstep(.51,.98,zone)*(1.-edge));
  face=mix(face,vec3(.358,.408,.439),edge);
  vec3 finish=foil?face:source*vec3(.79,.859,.919);
  finish*=clamp(vec3(1.)+oxide*3.86+vec3(-.27,.049,.51)*cobalt,vec3(.25),vec3(2.08));
  finish*=1.-scale*.42;
  finish*=1.+(history-.49)*distanceFade*(foil?.423:.273);
  finish*=1.-.37*broad*mid;
  finish*=1.-.32*seam-.39*split;
  finish*=1.-.46*ringlet-.33*ventRow;
  finish+=vec3(.161,.174,.179)*lip*(.55+.45*cloud);
  finish=mix(finish,vec3(.393,.382,.316),rivet*.73);
  finish=mix(finish,vec3(.011,.013,.017),vent*.97);
  float occlusion=clamp(1.-.29*split-.42*vent-.23*seam-.31*ringlet,.13,1.);
  float rough=clamp(.357+.204*scale+.086*(1.-bright)-.125*grain-.19*spall-.117*fresh-.103*lip,.21,.823);
  float metal=clamp(.43+.197*bright+.181*spall+.136*hotMetal-.148*scale,.26,.857);
  if(foil){
    rough=clamp(.291+.184*scale+.128*burn+.09*grain-.10*spall-.061*edge,.18,.73);
    metal=clamp(.489+.34*edge+.17*fresh-.28*scale,.16,.87);
  }
  // Roll the dies in part coordinates. The bearing cover must follow
  // its eight fasteners. On the foil the pitch of each pass is two
  // courses, with a full course of uninterrupted metal in between.
  float axial=smoothstep(.34,.892,swSection.w);
  vec2 size=vec2(18.,36.);
  vec2 cellOrigin=vec2(0.);
  vec2 press=(swMount.xz+vec2(9.,14.))/size;
  float seated=family==3. ? axial:0.;
  if(foil){
    cellOrigin.x=1.;
    size=vec2(24.,178./6.);
    press=(swCut.xy+vec2(12.,0.))/size;
    seated=abs(floor(press.y)-2.)<1.1?.93:0.;
  }
  if(family==8.||family==9.||family==6.){
    cellOrigin.y=1.;
    size=family==6.?vec2(29.,38.):family==9.?vec2(59.,86.):vec2(48.,64.);
    press=(swMount.xz+vec2(family==9.?2.:0.,0.))/size+.5;
    seated=axial;
  }
  float sectorR=family==3.?126.:family==4.?229.:family==6.?82.:family==8.?325.:family==9.?414.:0.;
  vec2 sector=swMount.xz+vec2(0.,sectorR);
  float polar=atan(sector.x,abs(sector.x)+abs(sector.y)<.011?.011:sector.y)/fullTurn;
  if(heater){
    cellOrigin=vec2(1.);
    size=vec2(24.);
    press=vec2(polar*(family==5.?36.:family==4.?60.:40.),(r+arm.y*.77)/24.);
    seated=1.;
  }
  if(mode==1.&&!foil)seated=0.;
  if(!foil&&!heater){
    vec2 bound=min(press,1.-press);
    seated*=smoothstep(.012,.048,min(bound.x,bound.y));
  }
  vec2 d0=dFdx(press),d1=dFdy(press);
  float sense=sign(d0.x*d1.y-d0.y*d1.x);
  vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);
  vec3 xStep=(d1.y*dpx-d0.y*dpy)*sense;
  vec3 yStep=(d0.x*dpy-d1.x*dpx)*sense;
  vec3 tx=xStep*inversesqrt(max(1.e-17,dot(xStep,xStep)));
  vec3 ty=yStep*inversesqrt(max(1.e-17,dot(yStep,yStep)));
  vec3 towards=normalize(vViewPosition);
  float cosine=max(.337,dot(towards,normalize(vNormal)));
  float footprintDie=max(length(d0*size),length(d1*size));
  float drawDie=seated*swTemper.y*(1.-smoothstep(.531,2.1,footprintDie));
  vec4 cut=vec4(.5,.5,.55,.5);
  if(drawDie>.001){
    vec2 spot=fract(press);
    vec4 rear=textureGrad(swDie,imprint(spot,cellOrigin),d0*vec2(.5,-.5),d1*vec2(.5,-.5));
    if(footprintDie<.281){
      vec2 aim=vec2(dot(tx,towards),dot(ty,towards))/(size*cosine);
      vec2 reliefUV=spot+(rear.w-.5)*aim;
      vec4 inside=textureGrad(swDie,imprint(reliefUV,cellOrigin),d0*vec2(.5,-.5),d1*vec2(.5,-.5));
      rear=mix(rear,inside,.886*(1.-smoothstep(.09,.276,footprintDie)));
    }
    cut=mix(cut,rear,drawDie);
  }
  float cavityDie=smoothstep(.036,.55,cut.z);
  float shine=smoothstep(.58,.78,cut.z);
  float scar=clamp(abs(cut.w-.5)*6.,0.,1.);
  float bevel=clamp(length(cut.rg-.5)*2.13,0.,1.);
  finish*=clamp(.162+1.61*cut.z+.191*shine,.091,1.91);
  finish+=vec3(.055,.069,.083)*shine;
  occlusion*=.352+.648*cavityDie;
  metal=clamp(metal+.216*shine+.172*bevel-.279*(1.-cavityDie),.147,.893);
  rough=clamp(rough-.142*shine-.093*bevel+.193*(1.-cavityDie),.172,.89);
  // A tiny bevel over a fraction of a pixel is a wider specular lobe,
  // not a subpixel mirror. Filter before Three evaluates direct lights.
  rough=min(.92,rough+.114*bevel*smoothstep(.038,.238,footprintDie)+.074*(1.-mid));
  diffuseColor.rgb=max(vec3(.001),finish);
  float height=((.034*grain-.018*pit)*fine-.082*split-.046*seam+.052*lip+.051*rivet-.033*ringlet-.136*vent);
  height+=.037*(history-.5)*mid;
`

const lighting = `
  vec3 N=inverseTransformDirection(normal,viewMatrix);
  vec3 localN=localNormal*N;
  vec3 V=normalize(vViewPosition);
  vec3 ref=localNormal*inverseTransformDirection(reflect(-V,normal),viewMatrix);
  float horizon=pow(1.-clamp(dot(V,normal),0.,1.),4.);
  float visible=portVisibility(millPoint,normalize(swFacing));
  float sunlight=.111+.889*millSun;
  float coverage=.19+.81*visible;
  float interior=1.-smoothstep(330.,409.,r);
  float downward=1.-smoothstep(-.75,.06,localN.y);
  float coast=1.-smoothstep(-.72,.0,ref.y);
  float glance=exp2(-13.*abs(ref.y+.117));
  float grazing=smoothstep(.04,.25,value);
  vec3 ambient=vec3(.301,.497,.751)*sunlight;
  vec3 sea=ambient*(.16+.36*coast+.43*glance);
  vec3 reflection=sea*(.018+.125*metal+.283*horizon)*(.38+.52*downward);
  vec3 exposure=mix(vec3(.372,.524,.663),vec3(1.),coverage)*mix(.91,.531,interior);
  outgoingLight*=exposure;
  outgoingLight+=finish*ambient*(.126+.34*downward)*(.421+.47*coverage);
  outgoingLight+=reflection*(.31+.97*grazing)*(.94-.32*scale);
  outgoingLight+=yardIrradiance(millPoint)*(finish+.07)*.73;
  // Cool, evenly spaced pools under the fixed gallery. The bearing
  // sweeps through their beams but carries neither the light nor its shadow.
  float clocking=atan(arm.x,abs(arm.x)+abs(arm.z)<.01?.01:arm.z)/fullTurn;
  float lampArc=pitch(clocking*48.-.06667,1.)*60.74;
  vec3 toLamp=vec3(r-450.,lampArc,arm.y+36.);
  float gantry=4.9/(1.+.068*dot(toLamp,toLamp));
  outgoingLight+=vec3(.348,.704,1.)*gantry*(finish+.124);
  // Specular image of the six real coils. Trace the reflected ray to
  // their plane. The footprint widens with distance and roughness.
  float forward=smoothstep(.03,.47,ref.y);
  float up=max(.0,37.9-arm.y);
  float travel=up/max(.11,ref.y);
  float impact=length(arm.xz+ref.xz*travel);
  float blur=max(1.47,travel*rough*rough*.99);
  float band=hotLine(impact,137.5,8.5,blur)+hotLine(impact,164.,6.,blur)
            +hotLine(impact,203.5,3.5,blur)+hotLine(impact,241.,5.,blur)
            +.72*hotLine(impact,272.5,5.5,blur)+.67*hotLine(impact,316.,12.,blur);
  // The channel at the root is below the sleeve. Its light can reach
  // the stud heads even if the upper coil is occluded. Rim spill lights
  // the coolant lines on the opposite wall.
  float rootWall=1./(1.+.018*(r-115.)*(r-115.)+.021*(arm.y+19.3)*(arm.y+19.3));
  float rimWall=1./(1.+.0048*(r-373.)*(r-373.)+.0015*(arm.y+4.)*(arm.y+4.));
  float exposed=interior*smoothstep(-.49,.89,localN.y);
  float inward=dot(localN.xz,radial);
  float throat=max(.0,-inward)/(1.+.0023*(r-61.)*(r-61.));
  float wall=max(.0,inward)/(1.+.0025*(r-353.)*(r-353.));
  float sweepLight=forward*(.029+.474*band)*(.196+.391*metal+.781*horizon);
  float bounce=exposed*.94+.39*throat+.55*wall+.036*interior;
  vec3 hearth=vec3(1.,.258,.079)*millFire;
  float returnGlow=rootWall*(.15+.85*max(.0,sign(115.-r)*inward))
                  +rimWall*(.08+.51*max(.0,sign(373.-r)*inward));
  outgoingLight+=vec3(1.,.324,.092)*millFire*returnGlow*(.102+2.56*finish)*(1.-.31*scale);
  outgoingLight+=hearth*(sweepLight*(.231+1.26*finish)+bounce*(.016+1.56*finish));
  outgoingLight+=vec3(.41,.58,.792)*(.052*shine+.061*bevel)*(.31+.69*sunlight)*(.57+.56*scar);
  outgoingLight*=occlusion;
  // The heater ceramics divide at mechanical joints. Interrupt the
  // hottest band at each spacer. A cooled element is a charred tile.
  float seamPitch=family==5.?144.:family==4.?240.:160.;
  float run=polar*seamPitch;
  float footprint=fwidth(run);
  if(heater){
    float joint=swLine(pitch(run,1.),.047,max(.01,footprint))*(1.-smoothstep(.18,.78,footprint));
    float brightSide=.56+.531*abs(localN.y);
    float hot=smoothstep(.039,.76,source.r);
    float mood=clamp(.621+.173*index+.192*repair(vec2(floor(run),floor(r*.2)),.42)*(.94-.78*smoothstep(.18,.65,footprint))+.346*grain,.236,1.11);
    float cavity=clamp(.71+.41*cloud-.358*scale-.26*seal,.236,1.26);
    float power=hot*mood*cavity*millFire*(.49+.78*cut.z+.21*shine);
    vec3 ceramic=vec3(2.78,.129+source.g*1.53,.021+.38*source.g)*power*power;
    vec3 ember=vec3(.541,.072,.012)*power;
    outgoingLight=vec3(.008,.009,.011)*(.5+cloud)+brightSide*(ceramic+ember)*(1.-.869*joint);
  }
  if(working)outgoingLight=source*vec3(1.367,1.681,2.14)*(.66+.56*cloud)+reflection;
`

export function recoveryCoat(shared) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true })
  mat.name = 'A-01 / heat recovery'
  const stock = alloyStock(mat)
  mat.customProgramCacheKey = () => 'annealed-wheel-v1'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, stock)
    s.vertexShader =
      `attribute vec2 plate;
      uniform mat4 drivePose;
      ${vary}
    ` + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + mapCasting)
    s.fragmentShader =
      vary +
      reliefPrint +
      shadePrint +
      yardLight +
      hardware +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + finish)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
        .replace(
          '#include <normal_fragment_maps>',
          `normal=sheetGradient(normal,dpx,dpy,height);
           vec2 slopeDie=clamp(cut.rg*2.-1.,-.92,.92);
           normal=normalize(normal*sqrt(max(.26,1.-dot(slopeDie,slopeDie)))+.861*(slopeDie.x*tx+slopeDie.y*ty));`,
        )
        .replace('#include <opaque_fragment>', lighting + '\n#include <opaque_fragment>')
        .replace('#include <fog_fragment>', portHaze)
  }
  return mat
}
