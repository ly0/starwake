// Paint for the K-8 survey formation. Keep the fine wear in airframe
// space. Reflections and working lights are sampled in the quay frame.
import * as T from 'three'
import { portHaze } from './foundrypaint.js'
import { glassPrint, shadePrint } from './yardshade.js'
import { yardLight } from './docklight.js'
import { alloyStock, reliefPrint } from './surfacestock.js'
import { fadeSunShadow } from './shadowfade.js'

function numbers() {
  const page = document.createElement('canvas')
  page.width = 1536
  page.height = 768
  const p = page.getContext('2d')
  for (let i = 0; i < 22; i++) {
    p.save()
    p.translate(i % 6 * 256, (3 - Math.floor(i / 6)) * 192)
    p.fillStyle = '#fff'
    p.font = '900 131px sans-serif'
    p.textAlign = 'center'
    p.fillText(String(i + 1).padStart(2, '0'), 128, 150)
    p.clearRect(38, 99, 180, 4)
    p.clearRect(85, 55, 3, 103)
    p.clearRect(168, 55, 3, 103)
    p.font = 'bold 19px sans-serif'
    p.fillText(i < 10 ? 'K-8    /    HARBOUR' : 'K-8    /    SKYLINE', 128, 40)
    p.fillRect(46, 163, 112, 4)
    for (let j = 0; j < 3; j++) p.fillRect(165 + j * 16, 163, 12, 4)
    p.restore()
  }
  const atlas = new T.CanvasTexture(page)
  atlas.anisotropy = 4
  return atlas
}

const vary = `
  varying vec3 millPoint,blade;
  varying vec4 tool;
  flat varying float serial;
`
const surface = `
  uniform sampler2D swAlloy,swPlate,flightMarks,swCover;
  uniform mat3 localNormal;
  uniform mat4 drivePose;
  uniform vec2 swScale;
  uniform vec3 swTemper,swFinish,keyDir;
  uniform float millSun,millLoad,millFire;
  // Filter the lap joints before they narrow below a pixel.
  float lap(vec2 p,vec2 pitch,float width,float dx) {
    vec2 e=abs(fract(p/pitch+.5)-.5)*pitch;
    return (1.-smoothstep(width,width+dx,min(e.x,e.y)))*(1.-smoothstep(.043,.26,dx));
  }
`
const paint = `
  if(swScale.x>0.){
    float mask=texture2D(swCover,gl_FragCoord.xy*swScale).r;
    if(mask>.01&&gl_FragCoord.w+.68*fwidth(gl_FragCoord.w)<exp2((mask-1.)*16.))discard;
  }
  float mode=floor(tool.a+.5);
  vec3 p=tool.xyz;
  vec3 n=abs(blade);
  vec2 face=n.z>max(n.x,n.y)?p.xy:n.x>n.y?p.zy:p.xz;
  vec2 uv=face+vec2(.17,.41)*serial;
  float dx=max(.0001,max(length(dFdx(p)),length(dFdy(p))));
  vec3 dpX=dFdx(-vViewPosition),dpY=dFdy(-vViewPosition);
  float focus=1.-smoothstep(.055,.365,dx);
  float wash=swTemper.x*clamp((sheetLight(texture2D(swAlloy,uv*vec2(.119,.206)).rgb)-.36)*4.38,-.54,.67);
  float grit=swTemper.x*clamp((sheetLight(texture2D(swAlloy,uv*vec2(.72,.42)).rgb)-.36)*4.6,-.63,.61);
  float tile=swFinish.x*clamp(sheetLight(texture2D(swPlate,uv*vec2(.124,.17)).rgb)-.552,-.36,.34);
  vec2 seamAt=face+vec2(.077,.22);
  float joinLine=lap(seamAt,vec2(2.418,1.841),.012,dx);
  vec2 screw=abs(fract(seamAt/vec2(2.418,.283)+.5)-.5)*vec2(2.418,.283);
  float stud=(1.-smoothstep(.012,.017+dx,length(screw-vec2(.071,.05))))*(1.-smoothstep(.014,.06,dx));
  vec3 base=diffuseColor.rgb;
  float white=smoothstep(.165,.421,base.b);
  float stripe=smoothstep(.14,.29,base.r-base.b);
  float alloy=(1.-white)*(1.-stripe);
  float peel=smoothstep(.375,.561,.292*wash+.672*grit+.322*tile)*focus;
  float light=clamp(1.031+.239*wash+.186*grit+.94*tile,.276,1.645);
  float lacquer=clamp(1.-.68*joinLine+.288*stud,.157,1.4);
  float stripeWidth=max(.018,dx);
  float x=abs(p.x);
  if(x>10.023&&x<15.88&&abs(p.y)<.951&&mode==0.){
    float band=1.-smoothstep(.339-stripeWidth,.339+stripeWidth,abs(x-14.332));
    float edge=1.-smoothstep(.068,.068+stripeWidth,abs(x-13.81));
    float flap=1.-smoothstep(.084,.084+stripeWidth,abs(p.z-3.204-.268*x));
    base=mix(base,vec3(.493,.076,.019),band);
    lacquer*=1.-.56*max(flap,edge)*focus;
  }
  if(mode==4.){
    vec2 plaque=vec2((9.237-p.z)*sign(blade.x)/2.261,(p.y-2.932)/1.571)+.5;
    vec2 cell=vec2(mod(serial,6.),floor(serial/6.));
    float ink=texture2D(flightMarks,(cell+clamp(plaque,0.,1.))/vec2(6.,4.)).a;
    float band=1.-smoothstep(.345,.345+stripeWidth,abs(p.y-4.971));
    float crown=smoothstep(5.48-stripeWidth,5.48+stripeWidth,p.y);
    float sides=smoothstep(.55,.812,n.x);
    float label=1.-step(.497,max(abs(plaque.x-.5),abs(plaque.y-.5)));
    base=mix(base,vec3(.59,.079,.012),band);
    base=mix(base,vec3(.054,.078,.102),crown);
    base=mix(base,vec3(.022,.036,.051),ink*label*sides*(.97-peel*.601));
  }
  // The blade tips, nozzles and the bright recognition stripes have
  // very different roughness even where their albedos happen to match.
  base=mix(base,vec3(.218,.204,.19),peel*(.59+.259*stripe));
  // Oxidation runs from straw to blue on the hot end of each
  // nickel petal. The lip is scoured back to bare metal.
  vec2 axis=vec2(x-7.7,p.y);
  float radial=length(axis);
  float throat=step(7.,p.z)*(1.-step(11.05,p.z))*(1.-step(2.03,radial));
  float stain=smoothstep(7.78,10.9,p.z+.31*grit+.22*wash);
  float oxide=throat*(1.-smoothstep(10.79,11.02,p.z));
  vec3 temper=mix(vec3(1.12,.841,.617),vec3(.406,.432,.612),stain);
  base*=mix(vec3(1.),temper,oxide);
  diffuseColor.rgb=base*light*mix(lacquer,1.,throat);
  float metal=clamp(.174+.531*alloy+.179*peel-.064*stripe,.07,.93);
  float rough=clamp(.443-.127*alloy+.184*grit+.162*wash+.154*peel,.232,.748);
  rough=mix(rough,.253+.11*wash+.135*stain,throat);
  float height=focus*(.00137*grit+.00269*wash+.00718*tile-.00344*joinLine+.0041*stud);
  if(mode==1.){
    height*=.043;
    metal=.272;
    rough=.155;
  }
`
const illuminate = `
  vec3 eye=normalize(vViewPosition);
  vec3 facing=localNormal*inverseTransformDirection(normal,viewMatrix);
  vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
  vec3 localRay=localNormal*ray;
  float open=portVisibility(millPoint,facing);
  float grazed=pow(1.-clamp(dot(eye,normal),0.,1.),3.7);
  float line=exp2(-7.22*abs(localRay.y-.017));
  float solar=pow(max(0.,dot(keyDir,ray)),91.);
  vec3 upper=mix(vec3(.186,.216,.238),vec3(.093,.188,.317),smoothstep(-.217,.67,localRay.y));
  vec3 sky=upper*(.43+1.46*line)+vec3(1.,.71,.382)*solar*1.68;
  sky*=.142+.858*millSun;
  vec3 lamp=yardIrradiance(millPoint+facing*16.);
  vec3 source=drivePose[3].xyz-millPoint;
  float dist=max(1.,length(source));
  vec3 arc=source/dist;
  float power=millFire*max(0.,arc.y)*(1.-smoothstep(700.,2310.,dist));
  vec3 heat=vec3(1.,.341,.118)*power;
  vec3 returned=heat*pow(max(0.,dot(arc,localRay)),6.)*1.34;
  vec3 fire=heat*max(0.,dot(arc,facing))*.89;
  float jet=exp2(-.232*(radial*radial+(p.z-11.39)*(p.z-11.39)));
  jet*=.24+.76*(1.-smoothstep(1.132,1.45,radial));
  vec3 plume=vec3(.188,.583,1.)*jet;
  vec3 shine=(sky+returned+plume)*(.059+.371*metal+.542*grazed)*(1.-rough);
  vec3 incident=mix(vec3(.063,.088,.132),vec3(.12,.162,.216),millSun)+lamp*.81+fire+plume*.45;
  outgoingLight*=mix(vec3(.298,.361,.413),vec3(.932),open);
  outgoingLight+=diffuseColor.rgb*incident+shine*mix(.31,1.,open);
  if(mode==1.){
    vec3 seen=portMirror(millPoint,facing,localRay,sky);
    outgoingLight=(seen+.47*returned)*(.581+1.428*grazed)+.096*lamp;
    outgoingLight+=vec3(.011,.044,.068)*(.36+.49*millSun)+.049*fire;
    outgoingLight*=1.+.066*wash;
    diffuseColor.a=clamp(.398+.597*grazed+.119*solar,.384,.919);
  }else if(mode==2.){
    outgoingLight=vColor.rgb*(1.387+.271*abs(blade.z));
    if(throat>.5)outgoingLight*=vec3(.386,.625,.904);
  }else if(mode==3.){
    float rim=exp2(-134.*(radial-.853)*(radial-.853));
    float core=exp2(-5.3*radial*radial);
    float vanes=cos(18.*atan(axis.y,axis.x+.0001)+1.38*radial);
    float slot=1.-.627*smoothstep(.48,.91,vanes)*focus;
    outgoingLight=vec3(.099,.44,1.)*(.236+2.314*rim*slot)+vec3(.886,.98,1.)*core*2.301;
  }
`

export function surveyPaint(shared) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true })
  const alloy = alloyStock(mat)
  const marks = numbers()
  mat.name = 'K-8 / Survey enamel'
  mat.addEventListener('dispose', () => marks.dispose())
  mat.customProgramCacheKey = () => 'inspection-enamel-v1'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, alloy, { flightMarks: { value: marks } })
    s.vertexShader =
      'attribute vec2 plate;\nattribute float flightNumber;\n' + vary +
      s.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        millPoint=(instanceMatrix*vec4(position,1.)).xyz;
        blade=normal;
        tool=vec4(position,plate.x);
        serial=flightNumber;
      `)
    s.fragmentShader =
      vary + reliefPrint + shadePrint + yardLight + glassPrint + surface +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + paint)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
        .replace('#include <normal_fragment_maps>', 'normal=sheetGradient(normal,dpX,dpY,height);')
        .replace('#include <opaque_fragment>', illuminate + '\n#include <opaque_fragment>')
        .replace('#include <fog_fragment>', portHaze)
    fadeSunShadow(s)
  }
  const panes = mat.clone()
  panes.name = 'K-8 / Windscreen'
  panes.onBeforeCompile = mat.onBeforeCompile
  panes.customProgramCacheKey = mat.customProgramCacheKey
  panes.transparent = true
  panes.depthWrite = false
  return [mat, panes]
}
