// Rooms stay in the local frame of the glazing. Sunlight and the
// passage of a coach under the platform lamps stay in the yard frame.
import * as T from 'three'
import { patinaPrint, portHaze } from './foundrypaint.js'
import { glassPrint, shadePrint } from './yardshade.js'
import { yardLight } from './docklight.js'
import { shiftRooms } from './shiftroom.js'
import { alloyStock, reliefPrint } from './surfacestock.js'
import { lightwell } from './lightwell.js'
import { fadeSunShadow } from './shadowfade.js'

const vary = `
  varying vec3 hallN,localEye,millPoint;
  varying vec4 bench;
  varying vec2 lightAt;
  varying vec3 address;
`

const mount = `
  millPoint=(batchingMatrix*vec4(position,1.)).xyz;
  hallN=normal;
  bench=vec4(position,plate.x);
  vec3 eye=-(modelViewMatrix*vec4(millPoint,1.)).xyz;
  localEye=transpose(mat3(modelViewMatrix)*mat3(batchingMatrix))*eye;
  vec3 center=batchingMatrix[3].xyz;
  float sector=mod(floor(atan(center.x,center.z+3260.)*3.81971863+.5)+24.,24.);
  float floorId=floor((center.y-1557.906)/129.396+.51);
  address=vec3(sector,floorId,float(getIndirectIndex(gl_DrawID)));
  lightAt=lightUV;
`

const stock = `
  uniform sampler2D swPool,swAlloy,swCover,swSigns;
  uniform float swLit,millSun,millLoad;
  uniform vec2 swScale,swLead;
  uniform vec3 swFinish;
  uniform sampler2D swPlate;
  uniform vec3 swTemper,keyDir;
  uniform mat3 localNormal;
`

const skin = `
  if(swScale.x>0.){
    float mask=texture2D(swCover,gl_FragCoord.xy*swScale).r;
    if(mask>.01&&gl_FragCoord.w+.68*fwidth(gl_FragCoord.w)<exp2((mask-1.)*16.))discard;
  }
  vec3 p=bench.xyz;
  float tag=floor(bench.w+.5);
  float shape=mod(tag,24.);
  bool support=tag>=64.;
  bool car=!support&&(shape>=16.||tag>=48.);
  bool door=!support&&shape>=8.&&!car;
  float kind=mod(shape,8.);
  bool windscreen=car&&abs(hallN.x)>.91;
  bool saloon=tag==17.||tag==57.;
  bool glass=kind==1.&&!saloon&&(hallN.z>.91||windscreen), bulb=kind==2.||kind==3.;
  vec3 coord=floor(address+.5);
  vec2 key=vec2(car?coord.z:coord.x,coord.y);
  vec2 seed=vec2(roomSeed(key),roomSeed(key+17.));
  float width=max(length(dFdx(p)),length(dFdy(p)));
  float fine=1.-smoothstep(.068,.46,width);
  vec3 an=abs(hallN);
  vec2 uv=an.z>max(an.x,an.y)?p.xy:an.y>an.x?p.xz:p.zy;
  vec3 wash=texture2D(swAlloy,seed+uv*vec2(.042,.088)).rgb;
  vec3 speck=texture2D(swAlloy,seed.yx+uv*vec2(.17,.39)).rgb;
  float mottling=clamp((sheetLight(wash)-.36)*5.1*swTemper.x,-.69,.79);
  float grain=clamp((sheetLight(speck)-.36)*5.67*swTemper.x,-.46,.68);
  // Each piece of cladding has a different mounting plane. Offset the
  // seams by plane depth, so a joint in the wall stops at a buttress.
  float sampleScale=car?.138:support?.0437:.076;
  float slab=smoothstep(.953,.998,max(an.z,max(an.x,an.y)));
  vec2 bias=vec2(.127,.173)*dot(hallN,p);
  vec2 cladding=uv*sampleScale+seed*.44+bias;
  float pigment=sheetLight(texture2D(swPlate,cladding,.75).rgb)-.568;
  pigment*=swFinish.x*slab*(car?.491:.829);
  float seam=smoothstep(.067,.158,-pigment);
  float lip=smoothstep(.054,.172,pigment);
  vec3 patina=portPatina(uv*(support?1.9:3.43)+seed*163.);
  float rust=patina.z*smoothstep(.32,.861,patina.x+.394*patina.y);
  float stain=mottling*.312+grain*.16-.29*(patina.x-.44)-.39*(patina.y-.38);
  vec3 source=diffuseColor.rgb;
  vec3 base=source*clamp(.969+stain+1.379*pigment,.287,1.541);
  base=mix(base,base*vec3(1.229,.673,.417),.684*rust);
  float exposed=clamp(lip+.46*smoothstep(.32,.58,stain),0.,1.)*smoothstep(.042,.159,sheetLight(source));
  base=mix(base,vec3(.304,.302,.278),exposed*.648);
  float metal=clamp(.348+.336*smoothstep(.014,.39,source.g)+.206*exposed-rust*.317,.116,.837);
  float rough=clamp(.734-.511*metal+.081*mottling+.076*grain+.13*rust-.122*exposed,.215,.871);
  float relief=(grain*.00053+mottling*.00185+pigment*.0091)*fine;
  relief+=(.0041*lip-.0082*seam)*(1.-smoothstep(.14,.79,width));
  float decals=0.;
  vec2 number=vec2(p.x-sign(p.x)*29.97,p.y-10.89);
  vec2 cell=number/vec2(3.74,5.09)+.5;
  vec2 stencil=(vec2(mod(coord.x,8.),11.-floor(coord.x/8.)-3.*coord.y)+cell)/vec2(8.,12.);
  stencil.y=(stencil.y*15.+1.)/16.;
  float ink=texture2D(swSigns,stencil).r;
  if(!car&&!door&&!support){
    float face=step(.998,hallN.z)*step(12.51,p.z)*step(p.z,12.54);
    decals=face*ink*step(max(abs(cell.x-.5),abs(cell.y-.5)),.481);
    decals*=clamp(.939+.316*grain+.24*mottling,.219,1.);
    base=mix(base,vec3(.83,.769,.594),decals);
    metal*=1.-.89*decals;
    if(source.r>source.g*1.46){
      vec3 paint=mix(vec3(.8,.72,.69),vec3(.246,.591,.77),step(.43,seed.x));
      base*=mix(vec3(1.),paint,.621);
    }
  }
  if(car){
    // The paint follows the line, including on the distant shell.
    float blue=step(1.5,key.y);
    if(source.r>1.28*source.g)base=mix(base,vec3(.021,.098,.124)*(.98+stain),blue);
    float belt=step(2.012,p.z)*step(abs(p.y+6.97),.059);
    base=mix(base,vec3(.419,.263,.072),belt);
    float lower=smoothstep(5.73,7.63,-p.y);
    base*=clamp(.871+grain*.138-.38*lower,.22,1.03);
    metal=metal*.83+lower*.092;
  }
  if(support){
    // Bare metal on piping, joint plates over the web. Level offsets
    // break up the repeat but the runoff still follows gravity.
    float pipe=step(.06,abs(hallN.x))*step(.06,abs(hallN.z));
    float plating=1.-pipe;
    float panel=stripCover(p.y+bias.y-.731,.03,4.177,width);
    float weld=panel*plating*step(.53,hallN.z)*step(10.83,p.z)*step(p.z,12.29);
    base*=mix(vec3(.684,.814,.899),vec3(1.082,.892,.741),seed.y)*(.99-.63*weld);
    relief-=.011*weld*fine;
    rough=clamp(rough+.044-.072*pipe,.248,.911);
    // The back wall catches almost no daylight beneath the louvers.
    float under=step(p.z,.05)*step(.934,hallN.z)*step(abs(p.x),21.);
    base*=1.-.32*under;
  }
  if(glass){base=vec3(.019,.029,.035);metal=.413;rough=.139+.054*mottling;relief*=.06;}
  diffuseColor.rgb=base;
  vec3 dpX=dFdx(-vViewPosition),dpY=dFdy(-vViewPosition);
`

const lighting = `
  vec3 eye=normalize(vViewPosition);
  vec3 worldN=inverseTransformDirection(normal,viewMatrix);
  vec3 facing=localNormal*worldN;
  vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
  float open=portVisibility(millPoint,facing);
  float horizon=exp2(-6.28*abs((localNormal*ray).y-.013));
  float fresnel=pow(1.-clamp(dot(eye,normal),0.,1.),4.);
  float sunlight=pow(max(0.,dot(keyDir,ray)),19.);
  float activeLoad=.29+.71*millLoad;
  vec3 blue=vec3(.511,.766,1.);
  vec3 gold=vec3(1.,.51,.151);
  vec3 glow=mix(blue,vec3(1.,.81,.491),smoothstep(.35,.57,seed.x));
  vec3 sky=mix(vec3(.071,.128,.21),vec3(.704,.355,.128),sunlight);
  sky*=.39+horizon*1.87+sunlight*.34;
  sky*=.139+.861*millSun;
  vec3 ambient=yardIrradiance(millPoint+facing*15.);
  vec2 size=max(abs(dFdx(lightAt)),abs(dFdy(lightAt)))*2048.;
  float px=max(size.x,size.y);
  float baked=swLit*(1.-smoothstep(1.68,4.13,px))*step(tag,7.);
  vec4 pool=textureLod(swPool,lightAt,clamp(log2(max(1.,px)),0.,1.));
  vec3 flux=max(vec3(0.),(pool.gba*255.-1.)/254.);
  flux*=flux;
  float ao=mix(.779,pool.r,baked);
  float span=1./(1.+.061*pow(abs(p.y+4.51),2.));
  float platform=span*(1.-smoothstep(10.5,14.245,p.z));
  vec3 power=blue*flux.x*5.76+vec3(1.,.563,.216)*flux.y*4.37+gold*flux.z*4.17;
  vec3 local=power*baked+blue*.383*platform;
  local+=vec3(.116,.211,.309)*exp2(-.277*abs(p.y-10.7));
  local+=gold*.46/(1.+.274*pow(abs(p.y+14.1),2.));
  local+=gold*.91/(1.+.33*dot(number,number));
  if(support){
    // Light from the two real ledges falls off along the support.
    // The upper and lower lamps use opposite safety colours.
    bool duct=tag==64.||tag==80.;
    vec2 tip=duct?vec2(9.11,25.55):vec2(21.061,24.049);
    vec2 foot=duct?vec2(13.489,-34.368):vec2(6.438,-32.121);
    vec2 plane=vec2(abs(p.x),p.y);
    float across=abs(plane.x-mix(foot.x,tip.x,clamp((p.y-foot.y)/(tip.y-foot.y),0.,1.)));
    float upper=exp2(-.107*abs(tip.y-p.y)-.147*across);
    float lower=exp2(-.124*abs(foot.y-p.y)-.139*across);
    vec3 amber=vec3(1.,.474,.137);
    vec3 topTint=duct?blue:amber;
    vec3 tint=duct?amber:blue;
    local=topTint*upper*(.682+.418*hallN.y);
    local+=tint*lower*(.752-.39*hallN.y);
    local+=blue*.106*exp2(-.071*abs(p.y+4.));
    local*=.481+.519*smoothstep(-3.,10.,p.z);
    if(duct){
      float stack=exp2(-.452*abs(plane.x-24.295));
      float lampPlane=abs(mod(p.y+28.23+8.556,17.112)-8.556);
      local+=amber*.583*stack*exp2(-.495*lampPlane);
    }
    local*=.71+.36*seed.x;
    float end=1.-smoothstep(24.,34.,abs(p.y+1.1));
    ao*=.79+.19*end;
  }
  // The track and its lamps share one angular coordinate. The light
  // cast onto a column comes from the passing cab, including at the
  // seam between the first and last sectors.
  float azimuth=atan(millPoint.x,millPoint.z+3260.);
  float direction=coord.y<1.5?1.:-1.;
  float leader=coord.y<1.5?swLead.x:swLead.y;
  float ahead=258.*(mod((azimuth-leader)*direction+1.04719755,2.09439510)-1.04719755);
  float behind=-ahead-50.14;
  if(!car&&!support&&!door&&abs(coord.y-1.5)<.6&&p.y<1.){
    float radial=abs(length(vec2(millPoint.x,millPoint.z+3260.))-258.);
    float shelf=clamp(1.-.064*abs(p.y+5.52),0.,1.);
    float beam=smoothstep(-1.46,3.18,ahead)*exp2(-.102*abs(ahead));
    float halo=exp2(-.438*abs(ahead)-.377*radial);
    float tail=smoothstep(-2.24,.2,behind)*exp2(-.27*abs(behind));
    vec3 cone=vec3(.672,.851,1.)*(.36*beam+1.83*halo);
    cone+=vec3(.631,.041,.009)*.57*tail;
    local+=cone*shelf*shelf*activeLoad;
    float shade=1.-smoothstep(15.,27.,abs(ahead+25.07));
    ao*=1.-.37*shade*smoothstep(8.,8.639,-p.y)*(1.-smoothstep(3.,5.56,radial));
  }
  if(car){
    // When a car moves under each lamp, its roof catches the strip.
    float arc=azimuth*3.81971863;
    float pass=cos(arc*43.982297);
    local=blue*(.18+.14*pass)*(.74+.53*facing.y);
    local+=glow*.107;
    local+=gold*(.161+.136*cos(arc*31.41593))*exp2(-.651*abs(p.y+5.));
    ao*=.95-.51*smoothstep(6.61,8.,-p.y);
  }
  outgoingLight*=mix(vec3(.228,.271,.332),vec3(.94),open)*(.13+.87*ao);
  outgoingLight+=(ambient+.31*sky)*(.037+1.84*base)*(.268+.732*ao);
  outgoingLight+=local*(.042+base*2.24)*(.17+.83*ao)*activeLoad;
  outgoingLight+=sky*(.64*metal+.72*fresnel)*(1.-rough)*ao;
  outgoingLight+=decals*vec3(.539,.373,.194)*activeLoad;
  if(glass){
    bool upper=p.y>0.;
    vec2 face=windscreen?p.zy:p.xy;
    vec2 pitch=windscreen?vec2(1.71,1.89):car?vec2(1.903,1.86):
      upper?vec2(9.16,5.82):vec2(8.91,4.);
    vec2 org=car?vec2(.5*pitch.x,windscreen?-4.907:-5.104):
      upper?vec2(4.58,6.62):vec2(0.,-5.26);
    vec2 pane=floor((face-org)/pitch+.5);
    vec2 point=face-org-pane*pitch;
    vec2 radius=car?.51*pitch:upper?vec2(4.36,2.14):vec2(4.18,2.047);
    vec2 salt=key*vec2(11.,3.)+pane+31.;
    vec3 variant=vec3(roomSeed(salt),roomSeed(salt.yx+20.),roomSeed(salt+80.));
    vec3 tone=mix(vec3(1.,.631,.356),blue,smoothstep(.36,.51,variant.z));
    float working=car?.78:upper?.148+.832*smoothstep(.17,.352,variant.y):.396;
    vec2 slope=windscreen?-localEye.zy/max(1.,abs(localEye.x)):-localEye.xy/max(1.,localEye.z);
    vec3 interior=bayInterior(point,slope,radius,variant,clamp(log2(max(.1,width*41.)),0.,3.));
    vec3 back=mix(vec3(.103),interior,swCrew.x);
    float empty=1.-smoothstep(.14,.36,variant.x);
    vec3 mirror=portMirror(millPoint,facing,localNormal*ray,sky);
    vec3 reflection=mirror*(.759+fresnel*1.91)+ambient*.21;
    outgoingLight=reflection*(.43+.46*open)+back*tone*(car?2.73:1.96)*working*activeLoad*(1.-.89*fresnel);
    outgoingLight+=tone*working*(.012+.037*empty)*activeLoad;
  }
  if(saloon){
    // The opening is shared across the full car, so grab handles
    // cross the mullions without being clipped to individual panes.
    vec3 sight=normalize(localEye);
    vec2 reach=vec2(8.02-sign(sight.x)*p.x,2.079-p.z)/max(vec2(abs(sight.x),sight.z),vec2(.0001));
    bool end=reach.x<reach.y;
    vec3 windowP=p+sight*min(reach.x,reach.y);
    float incidence=clamp(end?abs(sight.x):sight.z,0.,1.);
    float glaze=pow(1.-incidence,3.);
    vec3 radial=normalize(vec3(millPoint.x,0.,millPoint.z+3260.));
    vec3 mirrorN=end?vec3(radial.z,0.,-radial.x):radial;
    vec3 reflectDir=reflect(-localNormal*inverseTransformDirection(eye,viewMatrix),mirrorN);
    float line=atan(millPoint.x,millPoint.z+3260.)*3.81971863;
    float post=sin(line*31.41593+reflectDir.x*3.32);
    float sill=clamp(1.-.84*abs(windowP.y+5.),.08,1.);
    vec3 veil=vec3(.119,.211,.313)*(.18+.678*millSun);
    veil*=.648+.349*smoothstep(-.78,-.58,post);
    veil+=gold*.363*exp2(-3.1*abs(reflectDir.y+.16))*smoothstep(.63,.96,post)*millSun;
    float bounce=clamp(.752+.244*hallN.z+.387*hallN.y,.29,1.);
    float falloff=exp2(-.336*abs(p.y+4.124));
    vec3 skylight=mix(vec3(.837,.914,1.),vec3(1.,.724,.513),step(1.5,key.y));
    float reachLight=.49+.75*exp2(-.89*abs(p.y+4.24));
    float tungsten=.83+.17*cos(p.x*4.23+.25);
    vec3 seats=skylight*source*(.087+1.46*bounce*falloff)*reachLight*tungsten;
    seats+=source*source*.192;
    seats*=clamp(1.021+.046*mottling+.077*grain,.71,1.19);
    if(tag==57.)seats*=.654+.281*max(0.,hallN.y);
    seats+=blue*.072*smoothstep(.84,.953,sheetLight(source));
    outgoingLight=seats*(.615+.385*sill)*(.23+.77*activeLoad)*(1.-.951*glaze);
    outgoingLight+=veil*(.219+1.59*glaze)*(.941+.059*grain);
  }
  if(bulb){
    bool warning=kind==3.;
    vec3 tint=warning?vec3(1.,.328,.042):source.b>source.r?blue:vec3(1.,.638,.287);
    float light=.542+.29*seed.x;
    if(p.y< -12.)light*=.52;
    if(warning&&!door&&!car&&!support){
      float wick=.58+1.85*pow(max(0.,hallN.z),5.);
      light*=wick*(.77+.23*cos(p.y*32.));
      tint=mix(tint,vec3(1.,.75,.32),.23*wick);
    }
    if(car){
      light=1.482;
      if(p.y< -5.56){
        if(behind> -1.98){
          tint=vec3(1.,.054,.014);
          light=1.982;
        }else if(ahead> -1.98){
          if(!warning)light=3.347;
        }else light=.074;
      }
      if(!warning&&abs(p.x)<1.38&&p.z>2.248&&hallN.z>.95){
        vec2 panel=p.xy*vec2(.36,2.71)+vec2(.5,10.285);
        float level=coord.y-1.;
        float glyph=textureLod(swSigns,(panel*vec2(480.,64.)+vec2(0.,level*64.))*vec2(1./1024.,1./2048.),
          clamp(log2(max(1.,width*175.)),0.,5.)).r;
        light=.025+1.57*glyph;
      }
    }
    outgoingLight=tint*light*(.527+.473*activeLoad);
  }
`

function lettering() {
  const sheet = document.createElement('canvas')
  sheet.width = 8 * 128
  sheet.height = 2048
  const pen = sheet.getContext('2d')
  pen.fillStyle = '#fff'
  pen.textAlign = 'center'
  for (let i = 0; i < 96; i++) {
    const x = 128 * (i % 8), y = 160 * Math.floor(i / 8)
    pen.font = 'bold 27px sans-serif'
    pen.fillText('L' + (1 + Math.floor(i / 24)), x + 64, y + 43)
    pen.font = '900 78px sans-serif'
    pen.fillText(String(i % 24 + 1).padStart(2, '0'), x + 64, y + 117, 108)
    pen.clearRect(x + 9, y + 84, 112, 3)
    pen.fillRect(x + 20, y + 130, 88, 5)
  }
  pen.font = 'bold 49px sans-serif'
  pen.fillText('L3　塔 冠 环 线', 240, 1969)
  pen.fillText('L2　星 港 环 线', 240, 2033)
  const texture = new T.CanvasTexture(sheet)
  texture.anisotropy = 4
  return texture
}

export function ringwayPaint(shared) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true })
  const alloy = alloyStock(mat)
  const swSigns = { value: lettering() }
  const lead = new T.Vector2()
  mat.addEventListener('dispose', () => swSigns.value.dispose())
  const deck = lightwell(mat, new URL('./media/platform.bin', import.meta.url))
  mat.name = 'A-01 / Transfer decks'
  mat.customProgramCacheKey = () => 'ringway-v2'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, alloy, deck.uniforms, { swSigns, swLead: { value: lead } })
    s.vertexShader =
      'attribute vec2 lightUV;\nattribute vec2 plate;\n' + vary +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + mount)
    s.fragmentShader =
      vary + reliefPrint + patinaPrint + shadePrint + yardLight + glassPrint + shiftRooms + stock +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + skin)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
        .replace('#include <normal_fragment_maps>', 'normal=sheetGradient(normal,dpX,dpY,relief);')
        .replace('#include <opaque_fragment>', lighting + '\n#include <opaque_fragment>')
        .replace('#include <fog_fragment>', portHaze)
    fadeSunShadow(s)
  }
  return { mat, attach: deck.attach, lead }
}
