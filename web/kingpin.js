// Bearing steel, oil seals and split inspection covers. Keep the lathe
// marks in the engineering drawing's frame as each pin is scaled and
// turned onto a wall. The parent pier supplies haze, work light and shade.
import * as T from 'three'
import { fadeSunShadow } from './shadowfade.js'
import { gangwayFinish, servicePrint } from './gangway.js'
import { lightwell } from './lightwell.js'
import { alloyStock, reliefPrint } from './surfacestock.js'
import { portHaze } from './foundrypaint.js'
import { shadePrint } from './yardshade.js'
import { yardLight } from './docklight.js'

const vary = `
  varying vec4 spindle;
  varying vec4 lampCoord;
  varying vec3 lampEye;
  varying vec3 lampScale;
  varying vec3 millPoint;
  varying vec3 mountN;
  varying vec3 forgeN;
  varying float castingNo;
`
const fixture = `
  vec3 gauge=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  millPoint=(instanceMatrix*vec4(position,1.)).xyz;
  spindle=vec4(position,plate.x);
  lampCoord=lightUV;
  lampScale=gauge;
  vec3 observer=-(modelViewMatrix*vec4(millPoint,1.)).xyz;
  lampEye=(transpose(mat3(modelViewMatrix)*mat3(instanceMatrix))*observer)/gauge;
  mountN=mat3(instanceMatrix)*(normal/(gauge*gauge));
  forgeN=normal;
  castingNo=fract(dot(instanceMatrix[3].xyz,vec3(.04391,.01571,.02957)));
`

const machine = `
  uniform vec4 portRain;
  uniform sampler2D swPool;
  uniform float swLit;
  uniform sampler2D swAlloy,swCover,swRegister;
  uniform vec2 swScale;
  uniform mat3 localNormal;
  uniform vec3 swTemper,keyDir;
  uniform float millSun,millLoad;
  const float turn=6.283185307;
  // The hoods open towards the spindle. Measure the angular miss to
  // the nearest point of the rectangular strip, broadened by the oil or
  // brushed finish. A covered surface has no incident light to reflect.
  float stripGlint(vec3 p,vec3 ray,vec2 along,float range,float z,float width,float blur) {
    vec2 side=vec2(-along.y,along.x);
    float reach=range-dot(p.xy,along);
    float forward=dot(ray.xy,along);
    float t=reach/max(.092,forward);
    vec3 landing=p+ray*t;
    vec2 d=abs(vec2(dot(landing.xy,side),landing.z-z));
    vec2 extent=vec2(width,.69);
    float footprint=.089+max(.02,t)*blur;
    vec2 delta=max(d-extent,0.)/footprint;
    float area=min(1.,extent.x/footprint)*min(1.,extent.y/footprint);
    return smoothstep(.012,.66,reach)*smoothstep(.04,.37,forward)*area/pow(1.+dot(delta,delta),2.);
  }
  vec2 axis(float a,float n,float phase){
    float sector=(floor(a*n-phase+.5)+phase)/n*turn;
    return vec2(cos(sector),sin(sector));
  }
  // Distance to the nearest discrete lamp on a partial race.
  float arcDistance(float a,float clock,float count,float r){
    return abs(fract((a-clock)*count+.5)-.5)*(turn*r/count);
  }
  float reflectedSource(vec2 d,float reach){
    return reach/(reach+dot(d,d));
  }
  float engraved(float d,float halfWidth,float blur){
    return (1.-smoothstep(max(0.,halfWidth-blur),halfWidth+blur,d))*min(1.,halfWidth/blur);
  }
`

const finish = `
  if(swScale.x>0.){
    float cover=texture2D(swCover,gl_FragCoord.xy*swScale).r;
    float nearest=gl_FragCoord.w+.68*fwidth(gl_FragCoord.w);
    if(cover>.01&&nearest<exp2((cover-1.)*16.))discard;
  }
  vec3 p=spindle.xyz;
  vec3 n=abs(forgeN);
  vec3 source=diffuseColor.rgb;
  bool hardware=spindle.w>7.5;
  float channel=floor(spindle.w+.5)-(hardware?8.:0.);
  float r=length(p.xy);
  vec2 radial=p.xy/max(.001,r);
  float a=atan(p.y,r<.001?.001:p.x)/turn;
  float value=sheetLight(source);
  float bare=smoothstep(.065,.33,value);
  float brass=smoothstep(.023,.144,source.r-source.b);
  float up=smoothstep(.36,.95,n.z);
  // Spun and segmented plates share a tangent. A narrow exposed stretch of
  // each hydraulic ram is honed along its stroke, at right angles to them.
  float tie=step(23.,r)*step(r,38.)*step(16.6,p.z);
  float shaft=tie*step(25.61,r)*step(r,30.47)*bare;
  float crown=step(39.,r)*step(r,65.)*step(15.9,p.z);
  float spun=max(float(channel==1.),crown*step(p.z,20.68));
  float polished=clamp(shaft+.84*bare*step(20.69,p.z)+.41*spun,0.,1.);
  vec2 plane=n.z>max(n.x,n.y)?p.xy:n.x>n.y?p.zy:p.xz;
  vec2 machined=plane+vec2(.193,-.291)*p.z;
  vec3 dpdx=dFdx(p),dpdy=dFdy(p);
  float px=max(.009,max(length(dpdx),length(dpdy)));
  float closeUp=1.-smoothstep(.082,.47,px);
  float smoothCut=1.-smoothstep(.328,1.75,px);
  // Use analytic gradients across the atan seam. Four repeats make a
  // whole turn and MirroredRepeatWrapping keeps the last texel continuous.
  vec2 offset=vec2(castingNo*7.1,castingNo*13.37);
  vec2 cut=vec2(4.*a,r*.269+p.z*.198)+offset;
  vec2 ux=vec2(dot(dpdx.xy,vec2(-radial.y,radial.x))*.63662/max(1.,r),dot(radial,dpdx.xy)*.269+dpdx.z*.198);
  vec2 uy=vec2(dot(dpdy.xy,vec2(-radial.y,radial.x))*.63662/max(1.,r),dot(radial,dpdy.xy)*.269+dpdy.z*.198);
  vec3 grey=vec3(.383,.366,.347);
  vec3 skim=textureGrad(swAlloy,cut,ux,uy).rgb;
  vec3 sandCast=texture2D(swAlloy,machined*.181+offset.yx).rgb;
  vec3 wet=texture2D(swAlloy,p.xy*vec2(.079,.021)+offset).rgb;
  vec3 dust=(mix(sandCast,skim,spun*.921)-grey)*swTemper.x;
  // Break up long sand-mould striations on the flat cheeks. Keep
  // the oxidised wash vertical under the work lights. The exposed
  // stubs and the gland packing stay clean where they are wiped.
  vec3 scour=texture2D(swAlloy,mat2(.176,.139,-.139,.176)*plane-offset).rgb;
  dust=mix(dust,(scour-grey)*swTemper.x,.433*(1.-spun));
  float history=clamp((sheetLight(wet)-.367)*swTemper.x*6.4,-.79,.73);
  dust*=(.913-.571*polished)*(1.-.62*shaft);
  float grain=clamp(sheetLight(dust)*4.86,-.72,.68);
  float chip=smoothstep(.17,.62,-grain-.23*history);
  // Machine grooves occur only at the shoulders and on the flat races.
  // Let the milling swirls widen into a highlight before the Nyquist limit.
  float contact=step(13.79,p.z)*up;
  float groove=min(abs(r-12.63),min(abs(r-11.16),min(abs(r-38.72),abs(r-59.02))));
  float gap=engraved(groove,.074,px)*contact*smoothCut;
  float lip=engraved(abs(groove-.152),.041,px)*contact*closeUp;
  float splay=arcDistance(a,0.,144.,57.);
  float ticks=engraved(splay,.064,px)*engraved(abs(r-55.61),.414,px)*contact*step(20.2,p.z);
  float cutStep=spun*up*closeUp*(1.-smoothstep(.025,.105,px));
  float swirl=(.41*sin(102.93*r)+.25*cos(57.28*r+grain)+.34*sin(26.41*r))*cutStep;
  float trough=min(abs(r-40.59),min(abs(r-45.47),min(abs(r-17.51),abs(r-9.42))));
  float oil=contact*exp2(-1.64*trough)*clamp(.77-.48*history-.31*grain,.19,1.);
  float collar=spun*bare*mix(.42,1.,up);
  float stem=clamp(shaft+.22*tie+.281*spun+bare*.49,.0,1.);
  float patina=clamp(.5+.17*history+.4*grain-.36*chip,.02,.96);
  float wetness=clamp(max(portRain.x,portRain.z),0.,1.)*(.31+.57*max(0.,normalize(mountN).y));
  float film=clamp(.87*oil+wetness,.0,1.);
  float rough=clamp(.678-.367*stem-.132*polished-.073*collar-.083*swirl-.14*film+.213*chip-.099*grain,.174,.86);
  float metal=clamp(.272+.38*stem+.219*brass+.187*collar-.266*chip+.142*lip,.149,.927);
  rough=mix(rough,max(.451,rough),1.-smoothCut);
  vec3 finish=source*vec3(.914,.949,.974);
  finish*=clamp(1.+dust*4.87+(.22*history+.04*swirl+.32*lip-.66*chip),vec3(.218),vec3(1.93));
  finish=mix(finish,vec3(.131,.041,.017),.59*chip*patina*(1.-shaft));
  // Replacement leaves vary with installation, preserving the
  // albedo of the dark washers and the faces cut on the lathe.
  float paint=step(48.,r)*step(r,57.64)*step(abs(p.z-20.58),.037)*up;
  float leaf=mod(floor(a*24.),24.);
  float renewal=fract(sin((leaf+floor(castingNo*25.))*.331)*41.3);
  finish=mix(finish,sheetLight(finish)*vec3(.692,.941,1.216),paint*smoothstep(.673,.948,renewal));
  finish*=1.+paint*(renewal-.5)*.46;
  finish*=1.-.51*film;
  // Print on the narrow strip between the nuts. The mask never
  // crosses the raised rims. Keep the old roughness of the scraped paint.
  float joint=fract(a*24.);
  float part=mod(5.-floor(24.*a),24.);
  vec2 cell=vec2(mod(part,8.),floor(part*.125));
  vec2 mark=vec2((.5-joint)*6.59+.5,(r-52.91)*.402+.5);
  float spray=step(abs(p.z-20.58),.038)*smoothstep(.95,.99,n.z);
  vec2 label=vec2((p.x-sign(p.x)*62.)/7.93+.5,(p.y-61.)/2.76+.5);
  bool tag=hardware && abs(p.z-23.5795)<.004 && forgeN.z>.997
           && abs(abs(p.x)-29.487)<.698 && abs(abs(p.y+60.066)-4.5)<.237;
  bool ear=tag || (abs(p.z-17.5)<.033 && n.z>.97);
  if(tag)label=vec2((p.x-sign(p.x)*29.487)/1.251+.5,(p.y+(p.y< -60.?64.566:55.566))/.387+.5);
  vec2 local=ear?label:mark;
  vec2 span=vec2(ear?.5:.125,.25);
  vec2 origin=ear?vec2(step(.0,p.x)*.5,0.):vec2(.125*cell.x,.75-.25*cell.y);
  // The reel faces along the deck, the intercom faces outboard.
  // Keep the painted numbers off the switch, the nozzle and the bolts.
  float capX=abs(p.x);
  vec2 reel=vec2(-sign(p.x)*(p.z-20.733),p.y+64.888);
  bool hose=hardware && n.x>.998 && abs(capX-31.959)<.004 && length(reel)>.355 && length(reel)<.465;
  vec2 box=vec2(capX-25.642,abs(p.y+60.174)-4.5);
  bool intercom=hardware && forgeN.z>.998 && abs(p.z-23.6975)<.003 && abs(box.x)<.218 && abs(box.y)<.414;
  bool gate=forgeN.y>.998 && abs(abs(p.y+61.09)-4.5)<.006 && abs(capX-27.23)<.621 && abs(p.z-20.025)<.418;
  bool signBoard=hose||intercom||gate;
  span.y/=1.5;
  origin.y=(1.+2.*origin.y)/3.;
  if(signBoard){
    if(hose)local=reel+.5;
    if(intercom)local=vec2((p.x-sign(p.x)*25.642)/.479,(p.y+(p.y< -60.?64.674:55.674))/.87)+.5;
    if(gate)local=vec2((p.x-sign(p.x)*27.23)/1.238,(20.025-p.z)/.836)+.5;
    span=vec2(gate?.5:.25,1./3.);
    origin=vec2(hose?0.:gate?.5:.25,0.);
  }
  float stencil=textureGrad(swRegister,origin+clamp(local,.01,.99)*span,dFdx(local)*span,dFdy(local)*span).a;
  float ink=stencil*((ear||hose)?1.:spray)*((tag||hose)?1.-smoothstep(.017,.066,px):smoothCut)*(1.-smoothstep(.45,.5,max(abs(local.x-.5),abs(local.y-.5))));
  ink*=tag?clamp(.947+.114*grain,.711,1.):clamp(.66+.59*grain+.21*history,.163,.886);
  if(intercom||gate)ink=stencil*clamp(.854+.27*grain-.069*history,.37,1.)*(1.-smoothstep(.013,.031,px));
  finish=mix(finish,vec3(.714,.671,.542),ink);
  metal*=1.-.71*ink;
  rough=mix(rough,.59,ink);
  ${gangwayFinish}
  float shelter=mix(.58,1.,smoothstep(12.,20.,p.z));
  float bite=clamp(.89*gap+.71*ticks+.167*oil,.0,.92);
  diffuseColor.rgb=max(vec3(.001),finish);
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  float relief=(.021*grain-.015*chip+.0026*swirl)*closeUp+.038*history*smoothCut;
  relief+=.042*lip-.079*gap-.093*ticks-.028*oil+stepRelief;
`

const light = `
  vec3 worldN=inverseTransformDirection(normal,viewMatrix);
  vec3 N=localNormal*worldN;
  vec3 eye=normalize(vViewPosition);
  vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
  vec3 yardRay=localNormal*ray;
  float edge=pow(1.-clamp(dot(normal,eye),0.,1.),4.);
  float open=portVisibility(millPoint,normalize(mountN));
  float sun=.081+.919*millSun;
  float soft=rough*rough;
  float halfSky=smoothstep(-.16-soft,.12+soft,yardRay.y);
  float water=exp2(-abs(yardRay.y+.083)*13.);
  float horizon=exp2(-abs(yardRay.y-.082)/(soft+.068));
  float warm=pow(max(0.,dot(ray,keyDir)),4.);
  float white=pow(max(0.,dot(ray,keyDir)),31.);
  vec3 sky=mix(vec3(.044,.096,.155),vec3(.327,.51,.763),halfSky);
  sky+=vec3(.34,.53,.691)*water*.371;
  sky+=vec3(1.,.636,.338)*horizon*(.267+1.37*warm)+.981*white;
  vec3 I=yardIrradiance(millPoint+25.*N);
  float reflected=(.019+.21*metal+.23*edge+.086*film)*(1.-soft)*(.61+.58*patina);
  float brushed=clamp(.37+.87*bare+.21*swirl+.47*shaft,.12,1.6);
  vec3 skyCoat=sky*(.185+.815*open)*sun*reflected*brushed;
  // The broad reflected sky collapses to a narrow streak along the
  // polished piston. The round sleeve catches it only as the eye turns.
  float line=exp2(-22.*abs(yardRay.y-.181));
  skyCoat+=vec3(.37,.631,.914)*line*sun*(.168+.536*shaft)*polished;
  vec3 chromeHue=mix(vec3(.862,.934,1.),vec3(1.,.648,.327),brass);
  outgoingLight*=mix(vec3(.391,.531,.654),vec3(1.),open);
  outgoingLight+=skyCoat*chromeHue+I*(.054+finish*1.3);
  outgoingLight+=vec3(.061,.093,.148)*(.08+.92*open)*sun*finish;
  // Six pairs of cold work lights, the two hoods over the pin and
  // eight amber sight glasses sit at the three depths on the casting.
  float aisle=arcDistance(a,1.5/24.,6.,62.34);
  vec2 beacon=vec2(max(0.,abs(aisle-3.91)-1.89),r-62.32);
  float spill=reflectedSource(beacon,4.21)*smoothstep(16.,21.,p.z);
  vec2 task=vec2(max(0.,abs(abs(p.x)-44.)-2.68),p.y-60.28);
  float service=reflectedSource(task,8.69)*smoothstep(12.,18.,p.z);
  float group=arcDistance(a,2./24.+.102/turn,8.,44.61);
  vec2 gauge=vec2(max(0.,group-2.04),max(0.,abs(r-44.61)-1.81));
  float indicator=reflectedSource(gauge,4.37)*smoothstep(14.,20.,p.z);
  float load=.18+.82*millLoad;
  vec3 instruments=vec3(.187,.512,.851)*spill+vec3(1.,.65,.285)*service;
  vec2 hatch=vec2(max(0.,abs(abs(p.x)-54.64)-.69),p.y+53.78);
  float dome=reflectedSource(hatch,1.89)*smoothstep(13.,15.,p.z);
  float sill=reflectedSource(vec2(hatch.x,p.y+56.59),3.48)*smoothstep(15.,17.,p.z);
  instruments+=vec3(1.,.596,.276)*(.89*dome+1.43*sill);
  instruments+=vec3(.931,.238,.036)*indicator*load;
  // SWLW stores sky visibility, then the incident flux from the
  // white, tungsten and load-dependent circuits. Resolve narrow contact
  // shadows on the receiver, even when the task lamp is out of frame.
  vec2 footprint=max(abs(dFdx(lampCoord.xy)),abs(dFdy(lampCoord.xy)))*2048.;
  float samples=max(footprint.x,footprint.y);
  float close=hardware?1.:swLit*(1.-smoothstep(1.64,4.75,samples));
  vec4 plateLight=hardware?lampCoord:textureLod(swPool,lampCoord.xy,clamp(log2(max(1.,samples)),0.,1.));
  vec3 radiant=max(vec3(0.),(plateLight.gba*255.-1.)/254.);
  radiant*=radiant;
  vec3 localLamp=vec3(.274,.686,1.)*radiant.x*1.81
               +vec3(1.,.62,.234)*radiant.y*1.56
               +vec3(1.,.276,.044)*radiant.z*1.87*load;
  float skyAccess=clamp(plateLight.r,0.,1.);
  float diffuseSky=.237+.96*smoothstep(.11,.94,skyAccess);
  float exposed=mix(1.,diffuseSky,close);
  vec3 oxideFilm=mix(vec3(.808,.716,.646),vec3(1.),smoothstep(.05,.39,skyAccess));
  outgoingLight*=mix(vec3(1.),oxideFilm,close)*exposed;
  outgoingLight+=instruments*(.017+.51*finish)*(.91+.63*(1.-sun))*(1.-close*.68);
  // Keep the dark washers dark, but let the turned metal catch the
  // partly screened strip under the rim. Area samples cannot emit
  // through the retaining bolts, even when the pilot is behind the lip.
  vec3 substrate=vec3(.119)+sqrt(finish)*.93;
  vec3 beam=(localLamp*substrate)*(18.61+7.13*(1.-sun));
  // The deck has less retroreflection than the machined piston.
  // Preserve low-angle sky reflection where foot traffic has burnished it.
  outgoingLight*=mix(.19,1.,deckLight);
  outgoingLight+=beam/(1.+beam*1.14)*close*deckLight;
  outgoingLight+=deckReflect*sky*vec3(.16,.231,.307)*(.153+.847*sun)*(.41+edge+bare);
  if(close>0.&&channel<1.5){
    vec3 rayLocal=reflect(-normalize(lampEye),normalize(forgeN/lampScale))/lampScale;
    float blur=.029+.824*soft;
    float cold=stripGlint(p,rayLocal,axis(a,6.,.375),60.905,24.1,4.47,blur);
    float hot=stripGlint(p,rayLocal,axis(a,8.,.75),38.645,24.1,2.18,blur);
    vec3 mirror=vec3(.367,.726,1.)*cold*smoothstep(.000031,.013,radiant.x)
              +vec3(1.,.288,.078)*hot*smoothstep(.000031,.008,radiant.z)*load;
    float glaze=(.186+.817*metal+.34*edge)*(1.-rough);
    outgoingLight+=mirror*close*glaze*(.483+.89*bare+.65*shaft)*1.41;
  }
  outgoingLight*=shelter*(1.-bite);
  if(channel>1.5){
    float backing=channel>2.5?load:1.;
    float lens=.72+.16*grain+.08*history;
    outgoingLight=source*lens*backing*(.174+1.42*up)+skyCoat;
  }
`

// Clock the numbers from twelve, clockwise, so a crew member can
// name a cover from either side of the bridge. One mask per port.
function register() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 768
  const pen = c.getContext('2d')
  pen.textAlign = 'center'
  pen.fillStyle = '#fff'
  pen.font = '900 80px sans-serif'
  for (let j = 0; j < 24; j++) {
    const x = 128 * (j % 8),
      y = 128 * Math.floor(j / 8)
    pen.fillText(String(j + 1).padStart(2, '0'), x + 64, y + 95, 95)
    pen.clearRect(x + 9, y + 61, 109, 5)
    pen.fillRect(x + 24, y + 108, 80, 4)
  }
  for (let i = 0; i < 2; i++) {
    const x = 512 * i
    pen.font = '900 86px sans-serif'
    pen.fillText(i ? 'P16 R' : 'P16 L', x + 143, 478, 233)
    pen.clearRect(x + 31, 443, 217, 5)
    pen.fillRect(x + 277, 409, 6, 81)
    pen.font = 'bold 26px sans-serif'
    pen.fillText('THRUST  /  16', x + 386, 437, 174)
    pen.font = 'bold 21px sans-serif'
    pen.fillText('LOCK   01 — 24', x + 386, 474, 169)
  }
  servicePrint(pen)
  const map = new T.CanvasTexture(c)
  map.anisotropy = 4
  return map
}

export function kingpinCoat(shared) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true })
  const stock = alloyStock(mat)
  const lamps = lightwell(mat)
  const swRegister = { value: register() }
  mat.addEventListener('dispose', () => swRegister.value.dispose())
  mat.name = 'A-01 / split bearing'
  mat.customProgramCacheKey = () => 'kingpin-steel-v3'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, stock, lamps.uniforms, { swRegister })
    s.vertexShader =
      'attribute vec4 lightUV;\nattribute vec2 plate;\n' +
      vary +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + fixture)
    s.fragmentShader =
      vary +
      reliefPrint +
      shadePrint +
      yardLight +
      machine +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + finish)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
        .replace('#include <normal_fragment_maps>', 'normal=sheetGradient(normal,dx,dy,relief);')
        .replace('#include <opaque_fragment>', light + '\n#include <opaque_fragment>')
        .replace('#include <fog_fragment>', portHaze)
    fadeSunShadow(s)
  }
  return { mat, attach: lamps.attach }
}
