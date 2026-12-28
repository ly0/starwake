// Light transport for the lift's overhead banks. Each aperture is behind
// a set of baffles. Keep the reflected source in the frame of the bank,
// and the machine marks in the frame of the moving blades.
import * as T from 'three'
import { portHaze } from './foundrypaint.js'
import { lightwell } from './lightwell.js'
import { fadeSunShadow } from './shadowfade.js'
import { alloyStock, reliefPrint } from './surfacestock.js'
import { shadePrint } from './yardshade.js'
import { yardLight } from './docklight.js'

const varying = `
  varying vec4 rigPoint;
  varying vec3 rigN;
  varying vec3 millPoint;
  varying vec3 bankEye;
  varying vec2 fixtureUV;
  varying float rowId;
`

const mount = `
  millPoint=(batchingMatrix*vec4(position,1.)).xyz;
  rigPoint=vec4(position,plate.x);
  rigN=normal;
  fixtureUV=lightUV;
  vec3 observer=-(modelViewMatrix*vec4(millPoint,1.)).xyz;
  bankEye=transpose(mat3(modelViewMatrix)*mat3(batchingMatrix))*observer;
  vec3 center=batchingMatrix[3].xyz;
  rowId=mod(floor(atan(center.x,center.z+3260.)*3.81971863+.5)+24.,24.);
`

const primer = `
  uniform sampler2D swPool,swAlloy,swCover,swSector;
  uniform float swLit,millSun,millLoad;
  uniform vec2 swScale;
  uniform vec3 swTemper,keyDir;
  uniform mat3 localNormal;
  // Intersect the reflected ray with a pair of short, recessed panels.
  // A receiver above the glass or behind the shroud cannot see it.
  float reflection(vec3 p, vec3 v, float rough) {
    float gap=max(p.z-13.383,.0);
    float t=gap/max(.11,-v.z);
    vec2 spot=p.xy+v.xy*t;
    float y=13.6*clamp(floor((spot.y+14.)/13.6+.5),0.,5.)-14.;
    vec2 lamp=vec2(abs(spot.x)-7.59,spot.y-y);
    vec2 size=vec2(3.79,4.48);
    float blur=.13+t*(.06+rough*rough);
    vec2 e=max(abs(lamp)-size,0.)/blur;
    vec2 footprint=min(vec2(1.),size/blur);
    return smoothstep(.0,.62,gap)*smoothstep(.12,.51,-v.z)*footprint.x*footprint.y/pow(1.+dot(e,e),2.);
  }

  // Retain the projected width of the four outer slats when the
  // separate meshes are out of range. The central cross stays. The
  // pitch and cut-off depths come from the projector in downlights.py.
  float aperture(vec2 q, vec3 view, float pixel) {
    vec2 slope=view.xy/max(abs(view.z),.07*length(view));
    vec2 cell=vec2(abs(q.x)-7.59,mod(q.y+20.8,13.6)-6.8);
    float aa=clamp(.48*pixel,.025,1.);
    vec2 outer=max(abs(cell),abs(cell+slope*vec2(1.20,1.07)));
    vec2 side=1.-smoothstep(vec2(3.85,4.59)-aa,vec2(3.85,4.59)+aa,outer);
    float foil=.093+.245*abs(slope.y);
    float y=abs(cell.y+.245*slope.y);
    float slot=min(abs(y-1.54),abs(y-3.05));
    float open=smoothstep(foil-aa,foil+aa,slot);
    open=mix(open,max(0.,1.-foil/1.148),smoothstep(.42,1.48,pixel));
    return .024+.786*open*side.x*side.y;
  }
`

const skin = `
  if(swScale.x>0.){
    float cover=texture2D(swCover,gl_FragCoord.xy*swScale).r;
    if(cover>.01&&gl_FragCoord.w+.68*fwidth(gl_FragCoord.w)<exp2((cover-1.)*16.))discard;
  }
  bool coarse=rigPoint.w>15.5;
  bool fan=!coarse&&rigPoint.w>7.5;
  float kind=floor(rigPoint.w+.5)-(coarse?16.:fan?8.:0.);
  vec3 p=rigPoint.xyz;
  vec3 source=diffuseColor.rgb;
  vec3 n=abs(rigN);
  float dist=max(length(dFdx(p)),length(dFdy(p)));
  float close=1.-smoothstep(.092,.67,dist);
  float polished=step(.5,kind)*(1.-step(1.5,kind));
  float alloy=smoothstep(.049,.414,sheetLight(source));
  float copper=smoothstep(.078,.338,source.r-source.b);
  vec2 plane=n.z>max(n.x,n.y)?p.xy:n.y>n.x?p.xz:p.zy;
  vec2 offset=fract(vec2(.517,.209)*rowId);
  vec3 wash=texture2D(swAlloy,plane*vec2(.034,.017)+offset).rgb;
  vec3 hair=texture2D(swAlloy,plane*vec2(.168,.58)-offset.yx).rgb;
  float patina=clamp((sheetLight(wash)-.367)*swTemper.x*6.,-.7,.86);
  float nick=clamp((sheetLight(hair)-.367)*swTemper.x*4.,-.56,.68);
  float grain=.74*nick+patina*.42;
  vec3 base=source*clamp(.965+grain*.96+(offset.y-.5)*.192,.36,1.44);
  float bare=smoothstep(.28,.588,grain)*alloy;
  base=mix(base,vec3(.48,.455,.396),.38*bare);
  // Paint is abraded near clamps and left in better condition on
  // replacement plates. Residue collects around the return line.
  float swap=fract(offset.x+.417*floor((p.y+20.8)/13.6)+.327*step(0.,p.x));
  float stain=exp2(-.18*abs(abs(p.x)-19.76))*smoothstep(-.39,.73,patina+.47*nick);
  base*=mix(vec3(1.),vec3(.543,.403,.319),stain);
  float clampRail=smoothstep(12.5,14.2,abs(p.x))*(1.-smoothstep(15.83,17.,abs(p.x)));
  base*=mix(vec3(1.),vec3(.48,.49,.54)+swap*.88,clampRail);
  if(fan) base=mix(base,vec3(.105,.11,.117)*(.93+nick*.74),.53);
  float cell=length(p.xy-(fan?vec2(0.):vec2(0.,-75.)));
  float lip=step(19.43,cell)*step(cell,22.53)*step(14.43,p.z)*n.z;
  float mill=cos(cell*55.68)*lip*(1.-smoothstep(.014,.098,dist));
  float alloyN=clamp(.53*alloy+.35*copper+.38*polished+.297*bare+.09*mill,.14,.861);
  float rough=clamp(.637-.373*alloyN+.18*patina+.132*nick-.062*lip,.189,.86);
  float relief=(.011*nick+.022*patina+.0027*mill)*close;
  float intake=step(16.43,cell)*step(cell,22.58)*step(14.43,p.z)*n.z;
  float a=atan(p.x,p.y+75.00001)*5.092958;
  float joint=1.-smoothstep(.004,.017+dist*.125,abs(fract(a+.5)-.5));
  float gasket=intake*joint*(1.-smoothstep(.16,.64,dist));
  base*=1.-.83*gasket;
  relief-=.045*gasket;
  rough=clamp(rough+.124*stain+.22*gasket-.065*(fan?1.:0.),.196,.899);

  // A maintenance crew approaching along the tower radius sees the
  // plate between the two brass edge strips. Break the paint at chips.
  vec2 number=vec2(p.x,p.y-87.)/vec2(20.67,10.79)+.5;
  float row=floor(rowId+.5);
  vec2 uv=(vec2(mod(row,4.),7.-floor(row*.25))+number)/vec2(4.,8.);
  float label=texture2D(swSector,uv).r;
  float board=step(14.91,p.z)*step(p.z,15.07)*step(.98,rigN.z);
  label=label*step(max(abs(number.x-.5),abs(number.y-.5)),.472)*board;
  // The contactor doors flank a locked-out service panel. Use the
  // two spare rows in the same type plate as the large bay numbers.
  vec2 door=vec2(p.x,p.y-(p.y>0.?67.45:-27.42));
  vec2 printAt=vec2(door.x/8.,door.y/8.)+.5;
  vec2 seal=vec2((mod(row,4.)+printAt.x)*.25,(step(0.,p.y)+printAt.y)*.125);
  float stamp=texture2D(swSector,seal).r;
  float panelFace=step(14.375,p.z)*step(p.z,14.426)*step(.98,rigN.z);
  label+=panelFace*stamp*step(max(abs(door.x),abs(door.y)),3.94);
  float line=1.-smoothstep(.043,.137+dist*.35,abs(max(abs(door.x)-3.84,abs(door.y)-4.37)));
  float gasketLine=line*panelFace*(1.-smoothstep(.16,.56,dist));
  base*=1.-.86*gasketLine;
  relief-=.051*gasketLine;
  label*=clamp(.86+.44*nick+.23*patina,.153,1.);
  base=mix(base,vec3(.706,.667,.523),label);
  alloyN*=1.-label*.78;
  rough=mix(rough,.517,label);
  diffuseColor.rgb=base;
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
`

const lighting = `
  // Average light from the neighbouring sectors is distinct from the
  // three circuits in the well. Reduce only the latter with plant load.
  vec3 eye=normalize(vViewPosition);
  vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
  vec3 worldN=inverseTransformDirection(normal,viewMatrix);
  vec3 lampN=localNormal*worldN;
  float edge=pow(1.-clamp(dot(eye,normal),0.,1.),4.);
  float open=portVisibility(millPoint,lampN);
  float grazing=pow(max(0.,dot(keyDir,ray)),7.);
  float horizon=exp2(-9.7*abs((localNormal*ray).y));
  float run=.074+.926*millLoad;
  float circuit=step(3.5,mod(floor(rowId+.5),6.));
  vec3 cool=mix(vec3(.424,.716,1.),vec3(.896,.76,.517),circuit*.73);
  vec3 amber=vec3(1.,.434,.137);
  float bright=.815+.163*sin(7.2*rowId+1.64);
  // The two rails in each bank are wired independently. Some older
  // units have a dim reflector. The difference is fixed to the lamp.
  float feed=mix(1.,.21,1.-smoothstep(.034,.101,swap));
  float fixture=step(-21.,p.y)*step(p.y,60.)*step(abs(p.x),12.);
  bright*=mix(1.,feed,fixture);
  vec3 sky=vec3(.125,.247,.424)+horizon*mix(vec3(.338,.5,.74),vec3(1.,.532,.211),grazing);
  vec3 ambient=yardIrradiance(millPoint+lampN*16.);
  vec3 gleam=sky*(.078+.922*millSun)*open*(1.-rough)*(.192*alloyN+.312*edge);
  // The chart has two texels of padding. Stop before another island
  // can bleed into this one. Resolve the distant pool in metres.
  vec2 footprint=max(abs(dFdx(fixtureUV)),abs(dFdy(fixtureUV)))*2048.;
  float px=max(footprint.x,footprint.y);
  float baked=swLit*(1.-smoothstep(1.59,4.21,px))*((fan||coarse)?0.:1.);
  vec4 light=textureLod(swPool,fixtureUV,clamp(log2(max(1.,px)),0.,1.));
  vec3 flux=max(vec3(0.),(light.gba*255.-1.)/254.);
  flux*=flux;
  float ao=mix(.82,light.r,baked);
  vec2 delta=vec2(abs(p.x)-7.59,p.y-20.);
  delta=max(abs(delta)-vec2(3.85,38.7),0.);
  float flood=1./(1.+.024*dot(delta,delta));
  float halo=1./(1.+.12*pow(abs(cell-15.),2.));
  float faces=smoothstep(-1.57,10.,p.z);
  vec3 local=cool*bright*(.307*flood*faces+flux.x*baked*2.49);
  vec3 falloff=p-vec3(-25.74,3.7,17.7);
  local+=vec3(1.,.501,.153)*2.66/(1.+.139*dot(falloff,falloff));
  local+=vec3(1.,.626,.286)*flux.y*baked*1.93;
  local+=amber*run*(flux.z*baked*2.12+.465*halo);
  vec2 corner=vec2(abs(p.x)-15.78,p.y-87.);
  local+=vec3(1.,.694,.363)*(.971/(1.+.036*dot(corner,corner)));
  local+=amber*.241/(1.+.063*pow(abs(abs(p.x)-34.)+abs(p.y-86.),2.));
  if(fan){
    // The second surface of each vane catches the light through
    // the rear grille. Its broad reflection falls back towards the
    // dark hub. Brush marks stay attached to the turning blades.
    float blade=smoothstep(6.8,17.4,cell);
    float hotEdge=pow(clamp(.46-rigN.x*.24+rigN.y*.49,0.,1.),3.);
    local=.145*cool+.27*amber*run*halo;
    local+=vec3(1.,.254,.052)*run*blade*(.173+.55*hotEdge);
  }
  vec3 reflected=reflect(-normalize(bankEye),normalize(rigN));
  float shape=fan?0.:reflection(p,reflected,rough);
  float glint=shape*bright*smoothstep(.0,.028,flood)*(.17+.72*alloyN+edge)*(1.-rough);
  outgoingLight*=mix(vec3(.331,.393,.457),vec3(1.),open)*(.126+.874*ao);
  outgoingLight+=(ambient+.062*sky*millSun)*(.049+base*1.28)*(.33+.67*ao);
  vec3 rim=vec3(.118,.168,.259)*(.31+.69*millSun);
  float scuff=1.-rough*.73;
  vec3 warmBand=vec3(1.,.387,.074)*run*exp2(-.323*abs(cell-20.2));
  outgoingLight+=(rim+warmBand*.414)*(.019+base*.994)*(.23+ao);
  outgoingLight+=gleam*ao+cool*glint+local*(.029+base*2.16)*(.16+.84*ao);
  outgoingLight+=edge*scuff*(.24*cool+.186*warmBand)*(.063+alloyN)*ao;
  if(kind>1.5){
    float gate=.136+.864*smoothstep(.052,.941,rigN.z);
    float lens=1.-.18*abs(sin(p.x*9.52))*close;
    if(kind<2.5){
      vec3 tint=source.b>source.r?cool:vec3(1.,.644,.313);
      tint*=mix(vec3(1.,.79,.594),vec3(1.),mix(1.,smoothstep(.035,.161,swap),fixture));
      // Distant baffles have the same projected opening. Shut out
      // a ray which would hit the side of the hood at a low angle.
      float opening=coarse?mix(1.,aperture(p.xy,bankEye,dist),fixture):1.;
      float shade=1.-.38*smoothstep(1.81,4.74,abs(mod(p.y+20.8,13.6)-6.8));
      outgoingLight=tint*gate*lens*bright*(1.55+.17*nick)*opening*mix(1.,shade,fixture);
    }else if(kind<3.5){
      float field=.473+.48*exp2(-.32*abs(cell-14.5));
      float ring=.76+.19*cos(7.33*cell)+.07*cos(5.62*cell);
      outgoingLight=vec3(1.,.167,.021)*run*(coarse?.65:1.)*(.23+1.65*gate+.23*grain)*field*ring;
    }else outgoingLight=amber*(.47+.26*gate);
    outgoingLight+=gleam;
  }
`

// A separate address on each bay, read from the approaching side.
function stencils() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const pen = canvas.getContext('2d')
  pen.fillStyle = '#fff'
  pen.textAlign = 'center'
  for (let i = 0; i < 24; i++) {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 128
    pen.font = '900 111px sans-serif'
    pen.fillText(String(i + 1).padStart(2, '0'), x + 153, y + 101, 143)
    pen.clearRect(x + 77, y + 61, 153, 3)
    pen.fillRect(x + 71, y + 22, 6, 79)
    pen.font = '900 34px sans-serif'
    pen.fillText('C', x + 41, y + 52, 36)
    for (let j = 0; j < 3; j++) pen.fillRect(x + 23, y + 66 + j * 11, 36, 6)
    pen.fillRect(x + 86, y + 109, 135, 3)
  }
  for (let i = 0; i < 8; i++) {
    const x = (i % 4) * 256, y = 768 + Math.floor(i / 4) * 128
    pen.save()
    pen.translate(x + 128, y)
    pen.scale(2, 1)
    pen.font = 'bold 22px sans-serif'
    pen.fillText(i < 4 ? '排风' : '分闸', 0, 35)
    pen.font = 'bold 31px monospace'
    pen.fillText('AV–' + (101 + i), 0, 72, 97)
    pen.restore()
    pen.fillRect(x + 34, y + 85, 188, 2)
    for (let j = 0; j < 12; j++) {
      const a = x + 32 + j * 15.3
      pen.beginPath()
      pen.moveTo(a, y + 111)
      pen.lineTo(a + 10, y + 94)
      pen.lineTo(a + 18, y + 94)
      pen.lineTo(a + 8, y + 111)
      pen.fill()
    }
  }
  const plate = new T.CanvasTexture(canvas)
  plate.anisotropy = 4
  return plate
}

export function downlightCoat(shared) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true })
  const alloy = alloyStock(mat)
  const swSector = { value: stencils() }
  mat.addEventListener('dispose', () => swSector.value.dispose())
  const lamps = lightwell(mat, new URL('./media/flux.bin', import.meta.url))
  mat.name = 'A-01 / Ventilation gallery'
  mat.customProgramCacheKey = () => 'crown-baffle-v1'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, alloy, lamps.uniforms, { swSector })
    s.vertexShader =
      'attribute vec2 lightUV;\nattribute vec2 plate;\n' + varying +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + mount)
    s.fragmentShader =
      varying + reliefPrint + shadePrint + yardLight + primer +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + skin)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=alloyN;')
        .replace('#include <normal_fragment_maps>', 'normal=sheetGradient(normal,dx,dy,relief);')
        .replace('#include <opaque_fragment>', lighting + '\n#include <opaque_fragment>')
        .replace('#include <fog_fragment>', portHaze)
    fadeSunShadow(s)
  }
  return { mat, attach: lamps.attach }
}
