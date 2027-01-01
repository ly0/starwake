// Metre-scale cladding, illumination and weathering for the outlying works.
// The camera origin changes every frame. All three fields stay attached to
// the surveyed site, including the indirect light on the moving machinery.
import * as T from 'three'
import { finishMap, plateShader } from './finishgrain.js'
import { surfacePrint, surfaceStock } from './surfacestock.js'
import { occluders } from './yardshade.js'
import { fadeSunShadow } from './shadowfade.js'
import { patinaPrint, portHaze } from './foundrypaint.js'
import { slantPath } from './aircolumn.js'
import { limbGlow } from './weather.js'

const w = 80,
  h = 60,
  d = 72,
  step = 72
export const worksLight = `
 uniform highp sampler3D yardFlux;
 vec3 yardUV(vec3 p){return (p+vec3(2880.,432.,2592.))/vec3(5760.,4320.,5184.);}
 vec3 yardIrradiance(vec3 p) {
   vec3 q=yardUV(p);
   vec3 v=texture(yardFlux,q).rgb;
   vec3 edge=abs(q-.5);
   return v*v*(1.-smoothstep(.44,.5,max(max(edge.x,edge.y),edge.z)));
 }
`

function lampField(lights) {
  const bins = new Float32Array(w * h * d * 3)
  // Accumulate in linear light, then encode a soft shoulder. Small lamps
  // share a volume with the hot faces of the boilers and the casting pits.
  for (const [at, color, power, radius] of lights) {
    const x = at.x / step + w * 0.5 - 0.5,
      y = at.y / step + 5.5,
      z = at.z / step + d * 0.5 - 0.5
    const r = radius / step
    for (let k = Math.max(1, Math.ceil(z - r)); k <= Math.min(d - 2, z + r); k++) {
      const dz = (k - z) ** 2
      for (let j = Math.max(1, Math.ceil(y - r)); j <= Math.min(h - 2, y + r); j++) {
        const dist = dz + (j - y) ** 2
        if (dist >= r * r) continue
        for (let i = Math.max(1, Math.ceil(x - r)); i <= Math.min(w - 2, x + r); i++) {
          const offset = 3 * (i + w * (j + h * k))
          const t = Math.max(0, 1 - ((i - x) ** 2 + dist) / (r * r))
          const a = t * t * t * power
          bins[offset] += a * color.r
          bins[offset + 1] += a * color.g
          bins[offset + 2] += a * color.b
        }
      }
    }
  }
  const pixels = new Uint8Array(w * h * d * 4)
  for (let i = 0; i < bins.length; i += 3) {
    const j = (i / 3) * 4
    for (let k = 0; k < 3; k++) {
      const l = bins[i + k]
      pixels[j + k] = Math.round(255 * Math.sqrt(l / (1 + l)))
    }
  }
  const tex = new T.Data3DTexture(pixels, w, h, d)
  tex.needsUpdate = true
  tex.minFilter = tex.magFilter = T.LinearFilter
  return tex
}

function serial(plan, terrain) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const p = c.getContext('2d')
  p.fillStyle = '#fff'
  p.translate(38, 6)
  p.font = 'bold 54px monospace'
  p.fillText(
    'S / ' +
      String(terrain).padStart(2, '0') +
      '    –    ' +
      ['', 'TRANSFER', 'RESERVE', 'POWER'][plan.kind],
    31,
    69,
  )
  p.fillRect(27, 92, 895, 9)
  p.font = '900 365px sans-serif'
  const txt =
    String.fromCharCode(65 + Math.floor((plan.index - 1) / 3)) +
    String(((plan.index - 1) % 3) + 1).padStart(2, '0')
  p.fillText(txt, 12, 408)
  p.transform(1, 0, -0.45, 1, 0, 0)
  for (let i = 0; i < 22; i++) p.fillRect(243 + i * 41, 433, 26, 44)
  const tex = new T.CanvasTexture(c)
  tex.anisotropy = 4
  return tex
}

const vertex = `
 attribute vec4 finish;
 varying vec4 swPanel;
 varying vec4 swTrim;
 varying vec3 millPoint;
 varying vec3 worksN;
 uniform mat4 toWorks;
`
const metric = `
 mat4 mapPart=toWorks*modelMatrix*instanceMatrix;
 vec3 gauge=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 vec3 a=abs(normal);
 vec2 rect=a.y>.75?gauge.xz:vec2(a.x>a.z?gauge.z:gauge.x,gauge.y);
 if(finish.z>.5 && a.y<.75)rect=vec2(gauge.x*3.14159265,gauge.y);
 millPoint=(mapPart*vec4(position,1.)).xyz;
 worksN=normalize(mat3(mapPart)*(normal/(gauge*gauge)));
 #ifdef SW_FITTING
 vec2 planar=a.y>.76?position.xz:(a.x>a.z?position.zy:position.xy);
 swPanel=vec4(planar+vec2(150.),vec2(300.));
 #else
 swPanel=vec4(uv*rect,rect);
 #endif
 swTrim=finish;
`
const header = `
 varying vec4 swPanel;
 varying vec4 swTrim;
 varying vec3 millPoint;
 varying vec3 worksN;
 uniform vec3 keyDir;
 uniform float millSun,millLoad,worksTime,ageing;
 uniform vec4 storm;
 uniform vec3 daylight, mist, upper;
 uniform float dust, groundAir, heightEye, hasCells, worldR;
 ${slantPath}
 ${limbGlow}
 uniform vec3 climate;
 uniform sampler2D swTower,hullTile,swRooms,swSign;
 uniform highp sampler3D structureMask;
 ${surfacePrint}
 ${patinaPrint}
 ${worksLight}
 float nHash(vec2 p){
  vec3 r=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  r+=dot(r,r.yzx+33.33);
  return fract((r.x+r.y)*r.z);
 }
 float cavity(vec3 p,vec3 n){
  vec3 inv=1./vec3(176.,132.,168.);
  vec3 q=inv*(p/32.+vec3(88.,12.,84.));
  vec3 v=n*inv;
  float near=textureLod(structureMask,q+v*1.21,1.).r;
  float middle=textureLod(structureMask,q+v*2.36,2.).r;
  float far=textureLod(structureMask,q+v*4.76,3.).r;
  float sky=textureLod(structureMask,q+v*7.6+inv*vec3(0.,6.,0.),4.).r;
  return exp2(-max(0.,dot(vec4(near,middle,far,sky),vec4(1.08,1.,.89,.94))-.13));
 }
 float seam(vec2 p,vec2 px,float gauge){
   vec2 e=abs(fract(p+.5)-.5);
   vec2 v=1.-smoothstep(vec2(gauge),vec2(gauge)+px*.85,e);
   v*=1.-smoothstep(vec2(.07),vec2(.38),px);
   return max(v.x,v.y);
 }
`

const panels = `
 float part=floor(swTrim.x+.1);
 float seed=swTrim.y;
 bool bare=part==1.||part==14.;
 bool poured=part==2.;
 bool recess=part==3.;
 bool cabin=part==4.;
 bool lamp=part==5.||part==10.||part==16.;
 bool coil=part==6.;
 bool reflective=part==7.||part==13.;
 bool plant=part==8.;
 bool face=part==11.;
 bool casting=part==12.;
 bool vane=part==15.;
 vec3 wn=normalize(worksN);
 vec2 uv=swPanel.xy/swPanel.zw;
 vec2 m=swPanel.xy+vec2(591.,97.)*seed;
 vec2 pix=max(fwidth(swPanel.xy),vec2(.003));
 vec2 edge=min(swPanel.xy,swPanel.zw-swPanel.xy);
 float bevel=1.-smoothstep(.12,.57+.71*min(pix.x,pix.y),min(edge.x,edge.y));
 vec2 block=m/vec2(23.7,11.3);
 vec2 field=m/vec2(101.,73.);
 float joint=seam(block,pix/vec2(23.7,11.3),.0065);
 float wide=seam(field,pix/vec2(101.,73.),.0062);
 vec3 wash=portPatina(m);
 vec3 fine=marinePaint(m/33.7);
 vec3 panel=mix(vec3(.47),texture2D(hullTile,m/vec2(55.,72.)).rgb,swLevels.y);
 vec3 bank=mix(vec3(.48),texture2D(swTower,m/vec2(120.,217.)).rgb,swLevels.x);
 vec3 detail=serviceBay(m/vec2(80.,53.));
 vec3 raw=formwork(m/vec2(81.,76.));
 float fleck=sheetLight(fine)-.557;
 float line=sheetLight(panel)-.478;
 float weld=sheetLight(bank)-.461;
 float gap=sheetLight(detail)-.288;
 float chip=sheetLight(raw)-.54;
 float fieldNoise=(nHash(floor(field))-.5)*.34;
 float noise=(nHash(floor(block))-.5)*(1.-smoothstep(3.,13.,max(pix.x,pix.y)));
 float scale=mix(2.7*line+1.59*weld+fleck,3.18*chip+1.46*fleck,float(poured));
 if(bare)scale=weld*1.91+gap*1.35+.82*fleck;
 if(recess||vane)scale=gap*4.35+weld*1.7;
 float patina=clamp(.57*wash.r+.4*wash.g+.28*wash.b-.225,0.,1.);
 float seamMask=max(wide*.71,joint*.49);
 float rust=smoothstep(.42,.8,patina+.28*ageing+.23*wash.b+.06*noise);
 float wear=clamp(ageing*(.28+.8*wash.g)+rust*.47,.0,1.);
 float grey=clamp(.78+scale+fieldNoise+noise*.206-.307*patina,.119,1.683);
 vec3 albedo=diffuseColor.rgb;
 vec3 liningHue=mix(vec3(1.),mix(vec3(.623,.789,.888),vec3(1.14,.909,.677),seed),.29);
 diffuseColor.rgb=albedo*grey*liningHue;
 if(!lamp && !casting && !coil){
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.173,.067,.027)*(.43+.83*grey),wear*(.22+.69*ageing));
   // Rust bleeds from the seams. Salt deposits concentrate below
   // the old splash line. On humid worlds exposed upper decks host moss.
   if(ageing>.29){
    float wreck=smoothstep(.34,.98,ageing);
    float streak=smoothstep(.54,.89,wash.r*.55+patina*.45+.3*wash.b+.12*line);
    float tide=climate.z*(1.-smoothstep(6.,72.,millPoint.y-25.*wash.g));
    float lichen=climate.z*clamp(wn.y*.57+streak+.51*tide-.23,0.,1.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.201,.067,.018)*(.44+grey),wreck*streak*.81);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.044,.078,.041)*(.37+grey+wash.g),wreck*lichen*.85);
    diffuseColor.rgb+=vec3(.092,.084,.07)*tide*clamp(wash.g+chip,0.,1.);
   }
   diffuseColor.rgb*=1.-seamMask;
   diffuseColor.rgb+=vec3(.058,.064,.073)*bevel*(1.-.5*patina);
 }
 if(plant)diffuseColor.rgb=vec3(.092,.172,.058)*(.59+grey+chip+gap*.8);
 if(reflective)diffuseColor.rgb=albedo*(.43+.39*grey)*(1.-.81*joint);
 if(face){
   float stencil=texture2D(swSign,uv).a*clamp(1.14-.37*wash.g-.5*rust+fleck,.0,1.);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.557,.47),stencil*(.74-.38*ageing));
 }
 float cap=clamp(wn.y*.97-.12+chip*.73+wash.g*.29,0.,1.);
 float frost=climate.x*smoothstep(.047,.59,cap);
 float sand=climate.y*smoothstep(.19,.85,cap);
 if(!lamp&&!coil&&!casting&&!plant){
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.65,.71)*(.87+.5*chip),frost*.83);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.154,.072)*(.9+chip),sand*.58);
 }
 vec2 room=m/vec2(7.5,5.1);
 vec2 cell=abs(fract(room)-.5);
 float windows=(1.-smoothstep(.30,.411,cell.x))*(1.-smoothstep(.18,.29,cell.y));
 float fill=nHash(floor(room)+seed*12.);
 float lit=windows*smoothstep(.32,.47,fill);
 lit=mix(lit,.218,smoothstep(2.1,10.6,max(pix.x,pix.y)));
 if(cabin){
   vec3 roomPrint=texture2D(swRooms,m/vec2(132.,35.)).rgb;
   diffuseColor.rgb*=.21+roomPrint;
   lit*=.54+.93*sheetLight(roomPrint);
 }
 float ripple=1.-smoothstep(.056,.34,abs(fract(m.y/7.53)-.5));
 if(coil||vane)diffuseColor.rgb*=.27+.8*ripple;
 float moisture=clamp(storm.x*.62+climate.z*.13+.22*wash.g,0.,1.);
 float gloss=reflective?.85:bare?.64:recess?.34:.18;
 float relief=(scale*.29+.24*fleck+noise*.038-seamMask*.14+bevel*.071)*mix(1.,.18,float(reflective||cabin));
 if(vane||coil)relief+=.265*ripple;
 if(lamp)relief=0.;
`

// Blend the harbour's close-range salt haze into the same air column
// as the terrain and sea. The lower air thins with height. Integrate
// along the line of sight to the crown instead of fogging the whole
// silhouette with the density at its foundations.
const districtHaze = `
  vec3 steelBeforeAir = gl_FragColor.rgb;
  ${portHaze}
  #ifdef USE_FOG
    if(viewRange>3350. && groundAir>0.){
      float layer = max(0.,millPoint.y)*.00118;
      float path = layer<.001 ? 1. : (1.-exp(-layer))/layer;
      float cover = smoothstep(.08,.93,max(storm.x,storm.y));
      vec3 farAir = overland(steelBeforeAir,viewRange*mix(path,1.,cover*.81));
      farAir = afterglow(farAir,look,viewRange);
      gl_FragColor.rgb = mix(gl_FragColor.rgb,farAir,smoothstep(3350.,13950.,viewRange));
    }
  #endif
`

const lighting = `
 float viewRange=length(vViewPosition);
 vec3 sight=isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
 float fresnel=pow(clamp(1.-abs(dot(normal,sight)),0.,1.),3.3);
 vec3 reflection=inverseTransformDirection(reflect(-sight,normal),viewMatrix);
 float exposure=cavity(millPoint,wn);
 float sky=smoothstep(-.45,.35,reflection.y);
 vec3 horizon=mix(vec3(.078,.069,.055),vec3(.291,.43,.67),sky);
 float sunset=1.-smoothstep(.03,.37,keyDir.y);
 vec3 solar=mix(vec3(1.,.925,.802),vec3(1.,.53,.253),sunset);
 float highlight=pow(max(.0,dot(reflection,keyDir)),reflective?72.:17.);
 vec3 patinaSky=horizon*(.141+millSun*.8)+solar*millSun*highlight*1.9;
 vec3 bounce=yardIrradiance(millPoint+wn*39.);
 vec3 indirect=max(bounce*.34,bounce*1.57-yardIrradiance(millPoint-wn*82.)*.76);
 vec3 plated=grazingLight(diffuseColor.rgb,metalnessFactor,roughnessFactor,
                          dot(normal,normalize(vViewPosition)));
 outgoingLight+=patinaSky*(plated*.57+fresnel*.116)*(1.-.53*patina);
 if(reflective){
  float stripe=.77+.19*smoothstep(.06,.18,abs(fract(room.y*.13)-.5))-.31*joint;
  outgoingLight=mix(outgoingLight,patinaSky*stripe*(.33+.52*fresnel+.37*highlight)+.12*albedo,.7-.35*wear);
 }
 outgoingLight*=mix(.29,1.,exposure);
 outgoingLight+=indirect*(diffuseColor.rgb*1.88+.05+gloss*.06+fresnel*.29)*millLoad;
 float pulse=.86+.14*cos(worksTime*.79+seed*24.);
 float power=(1.-.47*millSun)*millLoad;
 if(cabin){
   vec3 hue=mix(vec3(.52,.806,1.),vec3(1.,.618,.269),smoothstep(.34,.74,nHash(vec2(floor(room.x*.24),seed))));
   outgoingLight+=hue*lit*power*(1.19+.54*seed);
 }
 if(lamp){
   float flash=part==10.?.052+1.72*pow(max(0.,cos(worksTime*2.37+seed*2.)),9.):1.;
   float work=part==16.?1.-.29*millSun:power;
   outgoingLight=outgoingLight*.123+albedo*work*flash*swTrim.w;
 }
 if(coil){
   float wave=smoothstep(.29,1.,cos(worksTime*2.41+millPoint.z*.0037));
   outgoingLight+=albedo*(.26+.68*ripple)*(.183+.625*wave)*power*swTrim.w;
 }
 if(casting)outgoingLight+=albedo*power*swTrim.w*(.76+.46*fleck+.21*gap)*pulse;
 #include <opaque_fragment>
`

export function monumentPaint(plan, terrain, sky, lights) {
  const mat = new T.MeshStandardMaterial({ roughness: 0.67, metalness: 0.27 })
  const age = plan.stage === 0 ? 0.98 : plan.ancient ? 0.46 : 0.096
  const uniforms = {
    ...surfaceStock(mat, true),
    swFinishMap: finishMap(mat),
    yardFlux: { value: lampField(lights) },
    swSign: { value: serial(plan, terrain) },
    toWorks: { value: new T.Matrix4() },
    keyDir: { value: new T.Vector3(0, 1, 0) },
    millLoad: { value: plan.stage === 3 ? 1 : plan.stage === 1 ? 0.19 : 0 },
    millFire: { value: plan.stage === 3 ? 1 : 0 },
    millSun: { value: 1 },
    worksTime: { value: 0 },
    ageing: { value: age },
    climate: {
      value: new T.Vector3(+(terrain === 3), +(terrain === 5), +(terrain === 0 || terrain === 7)),
    },
    storm: sky.storm,
    daylight: sky.daylight,
    mist: sky.mist,
    upper: sky.upper,
    dust: sky.dust,
    groundAir: sky.groundAir,
    heightEye: sky.heightEye,
    hasCells: sky.hasCells,
    worldR: sky.worldR,
    structureMask: { value: null },
  }
  mat.name = 'District / weathered lining'
  mat.customProgramCacheKey = () => sky.survey ? 'district-map' : 'district-cladding-2'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader =
      vertex + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + metric)
    s.fragmentShader =
      plateShader +
      header +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + panels)
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor=clamp(.73-.42*gloss+.16*patina-.22*moisture+.1*frost-.16*bevel+.11*ageing,.185,.943);',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          'float metalnessFactor=clamp(.11+.68*gloss-.19*frost-.19*wear,.02,.87);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      normal=sheetRelief(normal,-vViewPosition,relief);
      float sealed=float(lamp||plant||coil||casting||cabin||reflective);
      weatherPlate(m,14.7,float(poured),moisture,(1.-sealed)*(1.-.81*wear)*(1.-frost),
                   -vViewPosition,normal,diffuseColor.rgb,roughnessFactor,metalnessFactor);
      `,
        )
        .replace('#include <opaque_fragment>', lighting)
        .replace('#include <fog_fragment>', sky.survey ? '#include <fog_fragment>' : districtHaze)
    if (!sky.survey) fadeSunShadow(s)
  }
  return {
    mat,
    uniforms,
    bake(meshes) {
      const casts = meshes.map(({ geometry, instanceMatrix, count }) => ({
        code: new Uint8Array(2 * count),
        matrix: instanceMatrix.array,
        count,
        round: geometry.type === 'CylinderGeometry',
        top: geometry.parameters?.radiusTop,
        bottom: geometry.parameters?.radiusBottom,
      }))
      return occluders(
        { w: 176, h: 132, d: 168, step: 32, shift: [88, 12, 84], meshes: casts },
        uniforms.structureMask,
        mat,
        'District / contact shade',
      )
    },
    dispose() {
      mat.dispose()
      uniforms.structureMask.value?.dispose()
      uniforms.yardFlux.value.dispose()
      uniforms.swSign.value.dispose()
    },
  }
}
