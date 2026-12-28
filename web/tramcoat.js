// Paint stays in the frame of each hopper, with a different projection
// for the rolled pressure vessels. Dirt accumulates below the stiffeners
// and on the uphill edge of a pan. Avoid decorative seams on the glass.
import * as T from 'three'
import { fadeSunShadow } from './shadowfade.js'
import { reliefPrint, tramStock } from './surfacestock.js'
import { portHaze } from './foundrypaint.js'
import { shadePrint } from './yardshade.js'
import { yardLight } from './docklight.js'

const vary = `
  varying vec4 freight;
  varying vec3 millPoint;
  varying vec3 bodyPoint;
  varying vec3 facing;
  varying vec3 axle;
`
const project = `
  millPoint=(batchingMatrix*vec4(position,1.)).xyz;
  facing=mat3(batchingMatrix)*normal;
  axle=batchingMatrix[0].xyz;
  bodyPoint=position;
  vec3 a=abs(normal);
  vec2 uv=a.y>max(a.x,a.z)?position.xz:(a.z>a.x?position.xy:position.zy);
  freight=vec4(uv,plate);
`
const surface = `
  uniform sampler2D swCover,swScuff,swOre,swRoll;
  uniform vec2 swScale;
  uniform vec4 swGates[4];
  uniform vec3 swWorn,swLoad,keyDir,swPress;
  uniform float millSun;
  uniform mat3 localNormal;
  float tramBand(float p, float h, float f){
    return 1.-smoothstep(max(.0,h-f),h+f,abs(p));
  }
  float spacing(float p,float l){return abs(mod(p+.5*l,l)-.5*l);}
`
const skin = `
  if(swScale.x>0.){
    float cover=texture2D(swCover,gl_FragCoord.xy*swScale).r;
    float nearest=gl_FragCoord.w+.68*fwidth(gl_FragCoord.w);
    if(cover>.01&&nearest<exp2((cover-1.)*16.))discard;
  }
  float mode=floor(freight.z+.5);
  float kind=floor(freight.w+.5);
  bool lamp=mode==2.;
  bool glass=mode==3.;
  bool ore=mode==4.;
  float tool=float(mode==1.);
  vec3 base=diffuseColor.rgb;
  vec2 uv=freight.xy;
  vec3 norm=normalize(facing);
  float top=smoothstep(.51,.91,norm.y);
  vec3 ray=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
  vec3 aim=localNormal*ray;
  float pane=1.-clamp(dot(norm,aim),0.,1.);
  if(kind==2.&&abs(dot(norm,axle))<.52){
    vec2 radial=bodyPoint.yz+vec2(7.348,14.36);
    uv=vec2(bodyPoint.x,atan(radial.y,radial.x)*7.82);
  }
  float px=max(.005,max(length(dFdx(uv)),length(dFdy(uv))));
  float fine=1.-smoothstep(.037,.274,px);
  float mid=1.-smoothstep(.183,1.29,px);
  // Offset left and right hand fittings. All lookups use the same
  // scratched metal and rock scans as the receiving plant.
  vec2 coord=uv+vec2(1.155,-1.437)*kind+vec2(.61,.349)*sign(bodyPoint.z);
  vec3 scars=texture2D(swScuff,coord*vec2(.156,.135)).rgb;
  vec3 flow=texture2D(swScuff,coord*vec2(.414,.074)+vec2(.485,.312)).rgb;
  vec3 grit=texture2D(swScuff,coord*vec2(.927,1.04)).rgb;
  vec3 vein=texture2D(swOre,coord*vec2(.559,.607)).rgb;
  vec3 sheet=mix(vec3(.54),scars,swWorn.x);
  float bare=(sheetLight(sheet)-.536);
  float grain=(sheetLight(grit)-.532)*swWorn.x;
  float scale=(sheetLight(flow)-.537)*swWorn.x;
  float rust=smoothstep(.031,.172,sheet.r-sheet.b-.11*grain+.124*scale);
  float falloff=smoothstep(.0,.226,-scale)*(.8-.6*top);
  float dust=clamp(.27*top+.128-.72*bare+.31*falloff,.03,.63);
  float repair=smoothstep(.026,.137,bare+grain*.31+.07*scale);
  float steel=clamp(tool+.59*repair,0.,1.);
  vec3 enamel=base*clamp(vec3(1.)+3.67*(sheet-.54)+1.43*grain+2.34*scale,.211,1.93);
  enamel=mix(enamel,vec3(.372,.381,.361),.634*repair);
  enamel*=mix(vec3(1.),vec3(.57,.33,.21),rust*(1.-tool));
  enamel*=1.-.52*dust;
  float dent=0.,spot=0.,lip=0.,flank=0.;
  if(kind==1.){
    vec3 b=bodyPoint;
    float slope=abs(b.z)-(.281*b.y+4.04);
    flank=smoothstep(-.154,.035,slope)*float(b.y>6.11);
    float cap=tramBand(b.y-17.13,.55,px);
    float rib=spacing(b.x-2.335,4.67);
    dent=tramBand(rib,.059,px)*flank*mid;
    spot=tramBand(length(vec2(rib,b.y-16.16)),.139,px)*flank*fine;
    float trail=tramBand(rib,.634,px)*flank;
    float crust=tramBand(b.y-16.63,.89,px);
    float enamelLoss=clamp(.14*trail+.52*crust+.47*falloff+.23*rust+.29*dust,0.,1.);
    enamel*=1.-.31*trail-.37*dent;
    enamel=mix(enamel,vec3(.146,.069,.034)*(.41+repair),.53*enamelLoss);
    lip=clamp(cap+spot,0.,1.);
    // Paired white load marks on the outside of the two pans.
    float stripe=tramBand(abs(b.x)-9.33,1.5,px)*tramBand(b.y-13.71,1.68,px);
    float ink=tramBand(spacing(b.x+.43*b.y,1.31),.271,px);
    float stencil=stripe*mid*flank*(1.-smoothstep(.053,.131,-grain-.55*bare));
    enamel=mix(enamel,vec3(.551,.497,.402),.81*stencil*ink);
  }else if(kind==2.){
    float seam=spacing(uv.x-4.2,8.41);
    dent=tramBand(seam,.074,px)*mid;
    lip=tramBand(seam-.173,.086,px)*fine;
    float clampLine=tramBand(abs(uv.x)-16.21,2.79,px);
    enamel*=1.-.33*dent-.34*clampLine;
  }else if(kind==3.){
    vec2 wall=abs(bodyPoint.xy-vec2(35.42,8.016));
    float side=step(7.49,abs(bodyPoint.z));
    dent=tramBand(max(wall.x-3.31,wall.y-1.04),.055,px)*side*mid;
    float slot=tramBand(max(wall.x-2.98,wall.y-.83),.129,px)*side*mid;
    enamel*=1.-.61*dent-.22*slot;
    float stripe=tramBand(bodyPoint.y-6.93,.53,px)*tramBand(abs(bodyPoint.z)-3.48,2.03,px)*step(44.74,bodyPoint.x);
    enamel=mix(enamel,vec3(.691,.384,.094),stripe*mid*tramBand(spacing(bodyPoint.z-.51*bodyPoint.y,1.16),.265,px));
  }
  enamel+=vec3(.081,.092,.107)*lip*(.51+repair);
  float height=(.089*bare+.035*grain-.022*falloff)*fine+.077*spot+.038*lip-.11*dent;
  float metal=clamp(.257+.48*steel-.139*dust-.199*rust+.094*lip,.067,.88);
  float rough=clamp(.621-.232*steel+.134*dust+.142*rust-.114*lip-.51*bare,.189,.87);
  vec3 mineral=mix(vec3(.375),vein,swLoad.x);
  if(ore) {
    float chip=sheetLight(mineral)-.372;
    vec3 fragment=pow(mineral,vec3(2.34))*(.69+base*3.51);
    enamel=mix(base*(1.+.65*bare),fragment,swLoad.x)*(.59+.48*top);
    enamel+=vec3(.197,.141,.077)*smoothstep(.121,.34,chip);
    metal=.177+.19*smoothstep(.11,.38,chip);
    rough=clamp(.792-.33*chip,.49,.94);
    height=(.116*chip+.024*grain)*fine;
  }
  // The four imprints match the actual folds, not a tiling grid. Keep
  // the cab on the side sheets and use a separate die on the two ends.
  vec2 cell=vec2(0.), q=(vec2(bodyPoint.x,top>.5?bodyPoint.z+12.:bodyPoint.y)-vec2(20.,4.))/vec2(26.,16.);
  float axial=abs(dot(norm,axle));
  float useDie=float(kind==3.);
  if(kind==1.){
    cell.x=1.;
    q=vec2((axial>.5?bodyPoint.z*1.57:bodyPoint.x)+15.,bodyPoint.y-5.)/vec2(30.,14.);
    useDie=1.;
  }else if(kind==2.){
    cell=vec2(1.);
    q=vec2(uv.x/38.,uv.y/49.1345)+.5;
    useDie=1.-smoothstep(.31,.71,axial);
  }else if(kind==4.||kind==3.&&axial>.64){
    cell=vec2(0.,1.);
    float sx=kind==4.?bodyPoint.z+14.36:bodyPoint.z;
    q=vec2(sx+9.,bodyPoint.y+(kind==4.?17.:-.34))/vec2(18.,24.);
    useDie=kind==3.? .86:step(61.,abs(bodyPoint.x));
  }else if(kind==5.){
    cell=vec2(1.,1.);
    q=vec2(fract(bodyPoint.x/23.41-.07),(top>.51?bodyPoint.z+14.5:bodyPoint.y+3.)/29.);
    useDie=1.-smoothstep(.42,.87,axial);
  }else if(kind==0.&&!ore){
    cell=vec2(0.);
    q=vec2(bodyPoint.x/89.+.5,top>.6?.5+bodyPoint.z/17.:(bodyPoint.y-.11)/6.);
    useDie=.94;
  }
  vec2 rimSize=min(q,1.-q);
  float activeDie=useDie*smoothstep(.0,.022,min(rimSize.x,rimSize.y))*mid*swPress.x;
  vec2 du=dFdx(q),dv=dFdy(q);
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  float handed=sign(du.x*dv.y-dv.x*du.y);
  vec3 tx=(dv.y*dx-du.y*dy)*handed;
  vec3 ty=(du.x*dy-dv.x*dx)*handed;
  tx*=inversesqrt(max(1.e-18,dot(tx,tx)));
  ty*=inversesqrt(max(1.e-18,dot(ty,ty)));
  vec4 die=vec4(.5,.5,.55,.5);
  if(activeDie>.001&&!(glass||lamp)){
    vec2 uvPress=(clamp(q,.009,.991)+cell)*.5;
    vec4 cut=textureGrad(swRoll,vec2(uvPress.x,1.-uvPress.y),du*vec2(.5,-.5),dv*vec2(.5,-.5));
    die=mix(die,cut,activeDie);
  }
  float bevel=smoothstep(.098,.457,length(die.xy-.5));
  float deep=1.-smoothstep(.041,.465,die.z);
  float wear=smoothstep(.546,.739,die.z);
  float dryPatch=clamp(3.4*(grain+.36*bare-.64*scale)+.26*rust+.59*bevel,.0,1.);
  float wornPaint=smoothstep(.014,.228,base.r-base.b)*smoothstep(.55,.829,dryPatch);
  enamel*=clamp(.203+1.46*die.z-.12*deep,.066,1.63);
  enamel=mix(enamel,vec3(.311,.306,.27)*(.81+bare),(.697*wear+.407*wornPaint)*(1.-deep));
  enamel+=vec3(.119,.137,.148)*bevel*(.47+repair);
  enamel*=1.-.412*deep;
  metal=clamp(metal+.071*wear+.16*bevel-.17*deep,.094,.85);
  rough=clamp(rough-.097*wear-.121*bevel+.147*deep,.164,.94);

  if(glass||lamp){
    height=0.;
    rough=.167+.058*grain;
    metal=.219;
    enamel=base*.67;
  }
  diffuseColor.rgb=max(enamel,vec3(.001));

`

const light = `
  vec3 ref=localNormal*inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
  float open=portVisibility(millPoint,norm);
  vec3 flux=yardIrradiance(millPoint);
  float day=.154+.846*millSun;
  float fresnel=pow(pane,4.);
  float horizontal=exp2(-12.*abs(ref.y+.107));
  float sunward=pow(clamp(dot(ref,keyDir),0.,1.),16.);
  vec3 horizon=mix(vec3(.096,.162,.246),vec3(.46,.69,.913),smoothstep(-.31,.37,ref.y));
  horizon+=vec3(.94,.58,.32)*sunward*1.43;
  vec3 bounce=day*horizon*(.564+.436*open)*(.31+.54*horizontal);
  outgoingLight*=mix(vec3(.411,.539,.734),vec3(1.),open);
  outgoingLight+=bounce*(.18*metal+.43*fresnel)*(1.-.69*rough)*(.28+.72*smoothstep(.03,.25,sheetLight(enamel)));
  outgoingLight+=flux*(enamel+.043)*.77;
  outgoingLight+=vec3(.297,.47,.678)*day*enamel*(.22+.116*(1.-top));
  if(glass){
    // Interior lamps and the far pillars move behind the glass as
    // the pilot overtakes a cab. Keep a broad quiet sky reflection.
    vec3 across=cross(axle,vec3(0.,1.,0.));
    float windscreen=step(.53,axial);
    float lateral=mix(bodyPoint.x,bodyPoint.z,windscreen);
    float wall=mix(dot(aim,axle),dot(aim,across),windscreen);
    vec2 parallax=vec2(wall,aim.y)/max(.361,1.-pane);
    vec2 behind=vec2(lateral,bodyPoint.y)-parallax*2.32;
    float mullion=tramBand(spacing(behind.x+.284,3.19),.217,px);
    float blind=tramBand(behind.y-16.641,.151,px)*tramBand(spacing(behind.x,4.69),1.43,px);
    float dash=tramBand(bodyPoint.y-.86*parallax.y-13.762,.122,px);
    float block=tramBand(spacing(lateral-1.27*parallax.x,2.167),.49,px);
    vec3 room=(vec3(.339,.163,.04)*blind+vec3(.071,.181,.191)*dash*block)*(1.-mullion);
    vec3 cold=bounce*(.184+.97*fresnel);
    float shade=mix(.49,1.,smoothstep(.029,.5,ref.y));
    outgoingLight=vec3(.005,.011,.017)+.113*outgoingLight+cold*shade+room*mid+flux*.052;
  }
  if(lamp){
    float guard=tramBand(spacing(freight.x,.312),.024,px)*fine;
    outgoingLight=base*vec3(2.88,2.39,2.26)*(1.-.68*guard);
  }
  // Light the car as it passes the physical lamps, then let the long
  // receiving hall absorb the headlights before the hidden turnaround.
  if(kind!=2.&&kind!=4.) {
    float inside=0.;
    float portal=0.;
    for(int i=0;i<4;i++){
      vec4 line=swGates[i];
      vec3 relative=millPoint-line.xyz;
      float along=abs(relative.x)-line.w;
      if(abs(relative.z)<65.&&along<144.&&abs(relative.y)<26.){
        inside=max(inside,along);
        portal=max(portal,1.-smoothstep(.05,7.1,abs(along)));
      }
    }
    float dark=smoothstep(3.,26.,inside);
    float bank=exp2(-.124*abs(inside-13.47));
    float spill=mix(0.,.21*bank+.122*portal,smoothstep(.13,.7,.38+norm.y));
    vec3 sunlit=outgoingLight;
    vec3 lit=vec3(.431,.686,1.)*(enamel+.038)*spill;
    float housed=kind==5.&&(abs(bodyPoint.z)>11.11||bodyPoint.y>21.32&&norm.y>.01)?0.:1.;
    float tunnel=1.-housed*smoothstep(16.,40.,inside);
    outgoingLight=mix(outgoingLight,outgoingLight*(1.-.879*dark)+lit,housed);
    if(lamp)outgoingLight=sunlit;
    outgoingLight=mix(vec3(.001,.0013,.0016),outgoingLight,tunnel);
  }
`

export function tramCoat(shared, openings) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true })
  mat.name = 'A-01 / rolling stock'
  const stock = tramStock(mat)
  mat.customProgramCacheKey = () => 'tram-steel-1'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, stock, { swGates: { value: openings } })
    s.vertexShader =
      'attribute vec2 plate;\n' +
      vary +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + project)
    s.fragmentShader =
      vary +
      shadePrint +
      yardLight +
      reliefPrint +
      surface +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + skin)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
        .replace(
          '#include <normal_fragment_maps>',
          `normal=sheetGradient(normal,dx,dy,height);
          vec2 slopeDie=clamp(die.xy*2.-1.,-.89,.89);
          normal=normalize(normal*sqrt(max(.28,1.-dot(slopeDie,slopeDie)))+.841*(slopeDie.x*tx+slopeDie.y*ty));`,
        )
        .replace('#include <opaque_fragment>', light + '\n#include <opaque_fragment>')
        .replace('#include <fog_fragment>', portHaze)
    fadeSunShadow(s)
  }
  return mat
}
