// Rack-lift paint and lighting. The side plates are metre-scale sheets,
// the openings and carriage guides are real edges. Each storey shares a
// light receiver, the moving receiver uses the two travelling lamps.
import * as T from 'three'
import { patinaPrint, portHaze } from './foundrypaint.js'
import { glassPrint, shadePrint } from './yardshade.js'
import { yardLight } from './docklight.js'
import { shiftRooms } from './shiftroom.js'
import { alloyStock, reliefPrint } from './surfacestock.js'
import { lightwell } from './lightwell.js'
import { fadeSunShadow } from './shadowfade.js'

// The Blender export splits vertices at sharp edges and finish changes.
// Join triangles by their shared indices before projecting each flat
// patch. This keeps the wear off tessellation diagonals and gives the
// four rectangular margins in metres even on adjacent narrow sections.
export function plateMargins(geometry) {
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  const index = geometry.index.array
  const parent = new Uint32Array(position.count)
  for (let i = 0; i < parent.length; i++) parent[i] = i
  function root(v) {
    while (v !== parent[v]) v = parent[v] = parent[parent[v]]
    return v
  }
  for (let i = 0; i < index.length; i += 3) {
    const r = root(index[i])
    parent[root(index[i + 1])] = r
    parent[root(index[i + 2])] = r
  }
  const box = new Float32Array(position.count * 4).fill(Infinity)
  const edge = new Uint16Array(position.count * 4)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < position.count; i++) {
      const x = Math.abs(normal.getX(i)), y = Math.abs(normal.getY(i)), z = Math.abs(normal.getZ(i))
      const u = x > Math.max(y, z) ? position.getZ(i) : position.getX(i)
      const v = y >= Math.max(x, z) ? position.getZ(i) : position.getY(i)
      const j = 4 * root(i)
      if (pass === 0) {
        box[j] = Math.min(box[j], u)
        box[j + 1] = Math.min(box[j + 1], v)
        box[j + 2] = Math.min(box[j + 2], -u)
        box[j + 3] = Math.min(box[j + 3], -v)
      } else {
        // 3 mm steps, enough room for a continuous 142 m web.
        edge[4 * i] = Math.round(320 * (u - box[j]))
        edge[4 * i + 1] = Math.round(320 * (v - box[j + 1]))
        edge[4 * i + 2] = Math.round(320 * (-u - box[j + 2]))
        edge[4 * i + 3] = Math.round(320 * (-v - box[j + 3]))
      }
    }
  }
  return new T.BufferAttribute(edge, 4)
}

const vary = `
  varying vec3 webN,localEye,millPoint;
  varying vec4 localPoint,edgeDist;
  varying vec2 lightAt;
  varying vec4 stopCode;
`
const mount = `
  millPoint=(batchingMatrix*vec4(position,1.)).xyz;
  vec3 eye=-(modelViewMatrix*vec4(millPoint,1.)).xyz;
  localEye=transpose(mat3(modelViewMatrix)*mat3(batchingMatrix))*eye;
  localPoint=vec4(position,plate.x);
  webN=normal;
  float id=float(getIndirectIndex(gl_DrawID));
  int hoist=int(floor(id/frameCount));
  float stop=id-frameCount*float(hoist);
  stopCode=vec4(float(hoist),stop,liftTravel[hoist]);
  lightAt=lightUV;
  edgeDist=margin/320.;
`
const stock = `
  uniform sampler2D swPool,swAlloy,swCover,swRiser,swPlate;
  uniform float swLit,millSun,millLoad;
  uniform vec3 swFinish,swTemper,keyDir;
  uniform vec2 swScale;
  uniform mat3 localNormal;
`
const skin = `
  if(swScale.x>0.){
    float mask=texture2D(swCover,gl_FragCoord.xy*swScale).r;
    if(mask>.01&&gl_FragCoord.w+.68*fwidth(gl_FragCoord.w)<exp2((mask-1.)*16.))discard;
  }
  vec3 p=localPoint.xyz;
  float tag=floor(localPoint.w+.5);
  bool cab=tag>=16.&&tag<40.;
  bool stop=tag<16.;
  float aligned=stopCode.w;
  float kind=mod(tag,8.);
  vec2 cell=floor(stopCode.xy+.5);
  float hoist=cell.x;
  float storey=cell.y;
  float y=p.y+(stop?(storey-2.)*100.:cab?stopCode.z-(tag>=32.?6.394:0.):storey==8.?182.9:-250.);
  float meet=aligned*(1.-step(.03,abs(stopCode.z-((storey-2.)*100.-27.13))));
  bool glass=kind==1.&&webN.z>.93;
  vec3 source=diffuseColor.rgb;
  float span=max(length(dFdx(p)),length(dFdy(p)));
  float focus=1.-smoothstep(.073,.709,span);
  vec3 mag=abs(webN);
  vec2 uv=mag.z>max(mag.x,mag.y)?p.xy:mag.y>mag.x?p.xz:p.zy;
  vec2 offset=vec2(roomSeed(cell+17.),roomSeed(cell.yx-9.));
  vec2 face=uv+vec2(.391,.971)*floor(dot(p,webN)*6.)+offset*147.;
  vec3 dirt=portPatina(face*vec2(2.236,1.734));
  vec3 wash=texture2D(swAlloy,face*vec2(.081,.042)).rgb;
  vec3 fleck=texture2D(swAlloy,face*vec2(.412,.278)).rgb;
  float wear=swTemper.x*clamp((sheetLight(wash)-.36)*5.73,-.629,.723);
  float grain=swTemper.x*clamp((sheetLight(fleck)-.36)*4.87,-.598,.704);
  float panel=sheetLight(texture2D(swPlate,face*(cab?.184:.0358),1.1).rgb)-.568;
  panel*=swFinish.x*smoothstep(.872,1.,max(mag.x,max(mag.y,mag.z)))*(cab?.357:.684);
  float joinLine=smoothstep(.053,.181,-panel);
  float lip=smoothstep(.052,.152,panel);
  float warm=smoothstep(.014,.122,source.r-source.b);
  float wipe=smoothstep(.029,.18,source.g);
  float rust=dirt.z*smoothstep(.293,.949,dirt.x+.487*dirt.y);
  float stain=.416*(.44-dirt.x)+.397*(.42-dirt.y)+.41*wear+.167*grain;
  // Wide expanses carry a quiet oxide wash. Rust is strongest under
  // the shoes, whereas the running strip is polished by the brake.
  vec3 base=source*clamp(1.024+stain+1.39*panel,.299,1.806);
  float run=exp2(-.072*abs(abs(p.x)-60.86));
  float streak=.36+.57*run+.19*smoothstep(0.,18.,p.y);
  // Damp, oil-streaked runnels follow the seal and the pin sockets.
  vec2 shoe=vec2(abs(p.x)-16.5,p.y+18.04);
  vec2 stud=vec2(abs(p.x)-57.13,p.y-32.93);
  float liquid=max(exp2(-.152*dot(vec2(shoe.x,max(0.,-shoe.y-4.)),vec2(shoe.x,max(0.,-shoe.y-4.)))),
                   exp2(-.117*dot(vec2(stud.x,max(0.,-stud.y-5.)),vec2(stud.x,max(0.,-stud.y-5.)))));
  float oil=stop?(1.-smoothstep(4.36,5.03,min(length(shoe),length(stud)))):0.;
  float rain=sheetLight(texture2D(swAlloy,(p.xy+offset*127.)*vec2(.337,.013)).rgb);
  oil=clamp(.29*oil+liquid*(stop?.511:0.)+.38*run,0.,1.)*clamp((.49-rain)*6.,0.,1.);
  base*=vec3(1.)-vec3(.313,.437,.532)*oil;
  base=mix(base,base*vec3(1.39,.615,.31),rust*streak);
  if(stop){
    float striping=smoothstep(.2,.8,offset.y);
    base*=mix(vec3(.964,.98,1.),vec3(1.075,1.021,.938),striping);
    if(abs(p.x)>55.1&&p.z>3.21)base*=mix(.59,1.32,offset.x);
    if(mag.z>.87&&abs(p.x)>12.&&p.z>5.3){
      float seal=step(abs(length(shoe)-4.38),.37)+step(abs(length(stud)-4.38),.37);
      base*=1.-.32*seal;
      if(p.y< -33.3||p.y>35.) base*=mix(vec3(.663,.727,.791),vec3(1.21,1.01,.748),offset.y);
    }
    if(warm>.61&&abs(p.x)>14.)base=mix(base,base.bgr,.294*offset.x);
  }
  float exposed=clamp(lip+.46*smoothstep(.34,.571,stain),0.,1.)*wipe;
  base=mix(base,vec3(.362,.349,.316),exposed*.579);
  float metal=clamp(.371+.32*wipe+.244*exposed-rust*.323-warm*.25,.138,.827);
  float rough=clamp(.736-.451*metal+wear*.106+grain*.056+rust*.173-.061*exposed-.143*oil,.226,.886);
  float relief=focus*(.000771*grain+.00247*wear+.017*panel-.012*joinLine+.009*lip);
  float track=1.-smoothstep(.177,.387,abs(abs(p.x)-6.816));
  if(stop&&track>0.&&p.z>4.52){
    base=mix(base,vec3(.338,.392,.449),track);
    rough=mix(rough,.228,track);
    metal=mix(metal,.846,track);
  }
  vec2 area=vec2(abs(p.x)-61.796,p.y-4.73);
  vec2 printAt=vec2(p.x-sign(p.x)*61.796,p.y-4.73)/vec2(10.907,24.729)+.5;
  bool topSign=tag==40.&&abs(p.z-5.7665)<.014;
  if(topSign)printAt=vec2(p.x-sign(p.x)*65.334,p.y+12.473)/vec2(8.746,15.291)+.5;
  vec2 sheet=(vec2(hoist+8.*step(0.,p.x),4.-min(storey,4.))+printAt)/vec2(16.,5.);
  float paint=texture2D(swRiser,sheet).r;
  if((topSign||(stop&&abs(p.z-5.1405)<.014))&&webN.z>.97&&max(abs(printAt.x-.5),abs(printAt.y-.5))<.494){
    vec3 primer=p.x<0.?vec3(.63,.55,.426):vec3(.556,.193,.043);
    if(topSign)primer*=1.32;
    base=mix(base,primer,paint*clamp(.82+stain*.61-.54*oil,.169,1.));
    metal*=1.-paint*.661;
  }
  if(glass){base=vec3(.028,.039,.048);metal=.432;rough=.159+.048*wear;relief*=.093;}
  // The flange often loses its colour first. Under the lip water
  // gathers in a broader, much darker band. Keep this stable as the
  // pixel footprint grows, including on the narrow deck railings.
  vec2 border=min(edgeDist.xy,edgeDist.zw);
  float gap=min(border.x,border.y);
  float halfPitch=.5*min(edgeDist.x+edgeDist.z,edgeDist.y+edgeDist.w);
  float scale=smoothstep(.067,.34,halfPitch);
  float width=clamp(halfPitch*.047,.008,.044);
  float peeled=smoothstep(.294,.671,.51+wear*.691+.62*dirt.z-.376*dirt.x-.367*oil);
  float chips=smoothstep(.168,.637,.24+grain*.583+wear*.221+(.42-rain)*1.37)*peeled;
  float feather=clamp(.51*span,.018,.218);
  float nick=width*(.14+chips*1.87);
  float rim=(1.-smoothstep(nick-feather,nick+feather,gap))*focus*(.056+.821*chips);
  float cut=focus*(1.-smoothstep(0.,width*1.91+feather,gap));
  float seal=scale*exp2(-gap*2.96)*(.37+(1.-dirt.y)*.57);
  float drip=exp2(-edgeDist.w*1.274)*scale*(.281+.82*smoothstep(.241,.52,rain));
  if(!glass){
    base*=clamp(1.-.432*seal-.211*drip,.317,1.);
    base=mix(base,base*vec3(1.06,.633,.401),smoothstep(.11,.624,seal)*oil);
    float bare=rim*(.23+.57*chips);
    base=mix(base,vec3(.231,.213,.172)*(.55+chips*.73),bare);
    metal=mix(metal,.86,bare);
    rough=clamp(rough+.09*drip-.237*bare,.211,.915);
    relief+=.0047*bare-.006*seal-.41*cut*width;
  }
  diffuseColor.rgb=base;
  vec3 dpX=dFdx(-vViewPosition),dpY=dFdy(-vViewPosition);
`
const shade = `
  vec3 eye=normalize(vViewPosition);
  vec3 worldN=inverseTransformDirection(normal,viewMatrix);
  vec3 facing=localNormal*worldN;
  vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
  float open=portVisibility(millPoint,facing);
  float fresnel=pow(1.-clamp(dot(eye,normal),0.,1.),4.);
  float horizon=exp2(-6.84*abs((localNormal*ray).y-.031));
  float sunlight=pow(max(0.,dot(keyDir,ray)),27.);
  vec3 sky=mix(vec3(.078,.132,.242),vec3(.74,.441,.227),sunlight);
  sky*=.37+horizon*1.416+sunlight*.45;
  sky*=.121+.879*millSun;
  vec3 ambient=yardIrradiance(millPoint+facing*12.);
  vec3 white=vec3(.648,.82,1.), gold=vec3(1.,.514,.211);
  vec2 size=max(abs(dFdx(lightAt)),abs(dFdy(lightAt)))*2048.;
  float px=max(size.x,size.y);
  float baked=swLit*(1.-smoothstep(1.37,4.3,px))*step(tag,7.);
  vec4 pool=textureLod(swPool,lightAt,clamp(log2(max(1.,px)),0.,1.));
  vec3 flux=max(vec3(0.),(pool.gba*255.-1.)/254.);
  flux*=flux;
  float ao=mix(.803,pool.r,baked);
  float load=.21+.79*millLoad;
  vec3 bounce=(white*flux.x*4.8+gold*flux.y*5.1+vec3(1.,.283,.047)*flux.z*6.7)*baked;
  float shift=mod(y+80.,100.)-50.;
  if(stop){
    float below=1./(1.+.137*pow(abs(p.y+29.34),2.));
    bounce+=white*.359*below;
    bounce+=mix(white,gold,step(0.,p.x))*.329*exp2(-.00446*dot(area-vec2(0.,9.),area-vec2(0.,9.)));
    float fall=y-stopCode.z;
    vec2 under=vec2(p.x*.88,fall-7.06);
    vec2 back=vec2(p.x,fall+6.85);
    bounce+=white*.749*exp2(-dot(under,under)*.017)+gold*.487*exp2(-dot(back,back)*.031);
    vec2 gate=vec2(abs(p.x)-11.88,p.y+32.);
    bounce+=vec3(.16,.723,.57)*meet*.673*exp2(-.062*dot(gate,gate));
    ao*=1.-.62*(1.-smoothstep(4.1,7.12,abs(p.x)))*(1.-smoothstep(6.5,9.87,abs(fall)));
  }else if(tag==40.){
    bounce+=(p.x<0.?white:gold)*.41*exp2(-.096*abs(p.y+5.));
    bounce+=gold*.33*exp2(-.015*p.x*p.x);
  }else if(cab){
    bounce+=white*(.061+.277*exp2(-.028*shift*shift));
    bounce+=gold*(.052+.162*exp2(-.225*pow(abs(p.y+1.71),2.)));
    ao*=.75+.23*smoothstep(2.,6.93,p.z);
  }
  outgoingLight*=mix(vec3(.241,.283,.349),vec3(.948),open)*(.073+.927*ao);
  outgoingLight+=(ambient+.31*sky)*(.041+1.68*base)*(.209+.791*ao);
  outgoingLight+=bounce*(.048+2.51*base)*(.133+.867*ao)*load;
  outgoingLight+=sky*(.79*metal+.63*fresnel)*(1.-rough)*ao;
  outgoingLight+=(sky+ambient+.33*bounce*load)*rim*(.119+.42*chips)*(.21+.79*ao);
  if(glass){
    vec2 stepSize=cab?vec2(5.09,3.33):vec2(5.568,3.14);
    vec2 origin=cab?vec2(2.545,4.816):vec2(2.784,-30.981);
    vec2 pane=floor((p.xy-origin)/stepSize+.5);
    vec2 at=p.xy-origin-pane*stepSize;
    vec2 salt=cell*vec2(12.,7.)+pane+19.;
    vec3 seed=vec3(roomSeed(salt),roomSeed(salt.yx+15.),roomSeed(salt-47.));
    vec2 slope=-localEye.xy/max(1.,localEye.z);
    vec2 radius=stepSize*.523;
    if(cab){
      // The cab is one room. Look through the mullions into the
      // same aisle, workbench and rear door from either side.
      at=vec2(p.x*.821,p.y-4.507);
      slope.x*=.821;
      radius=vec2(4.21,2.04);
      seed=vec3(.433+.497*mod(hoist,2.),.173,.069);
    }
    vec3 interior=bayInterior(at,slope,radius,seed,clamp(log2(max(.1,span*36.)),0.,3.));
    vec3 tint=cab?vec3(.97,.748,.511):mix(gold,white,smoothstep(.43,.62,seed.x));
    float shiftOn=cab?.773:.164+.77*smoothstep(.154,.432,seed.y);
    vec3 transmitted=mix(vec3(.136),interior,swCrew.x)*tint*2.211*shiftOn*load;
    transmitted/=1.+.414*max(transmitted.r,max(transmitted.g,transmitted.b));
    // Salt deposits sit on the outside of the laminate. Keep them
    // fixed against the rubber retainers while the view turns.
    float grit=clamp(.45+stain*.76+.91*(rain-.45),0.,1.);
    float smoked=exp2(-gap*5.67)*(.318+.403*grit);
    float angle=pow(1.-clamp(normalize(localEye).z,0.,1.),2.4);
    vec3 mirror=portMirror(millPoint,facing,localNormal*ray,sky);
    vec3 reflection=mirror*(.691+angle*2.461)+ambient*.131;
    vec3 lampTint=mix(vec3(.513,.708,.893),vec3(.923,.763,.577),grit);
    vec3 crust=lampTint*(.019+.121*millSun)*(.36+grit);
    outgoingLight=mix((1.-.937*angle)*transmitted+reflection,crust,smoked);
    outgoingLight*=.95+.127*grit;
  }
  if(kind>=2.){
    vec3 tint=kind>=3.?vec3(1.,.204,.024):source.r>source.b?gold:white;
    if(cab){
      if(kind>3.5||abs(p.y-1.347)<.27) tint=mix(gold,vec3(.186,1.,.727),aligned);
    }else if(stop&&abs(p.x)<21.&&(p.y< -24.||p.y>44.)){
      tint=mix(tint,vec3(.186,1.,.727),meet);
    }
    float bulb=cab?1.225:kind>=3.?.684:.942;
    outgoingLight=tint*bulb*load*(1.+.197*wear)*(.77+.23*abs(webN.z));
    // Sealed floodlights. The front seal and the honeycomb at the
    // back of the glass separate in an oblique view. Blend each bowl
    // to its average before the reflector drops below a few pixels.
    if(webN.z>.95){
      vec2 bounds=max(vec2(.01),edgeDist.xy+edgeDist.zw);
      vec2 size=vec2(round(bounds.x/.334),round(bounds.y/.334));
      vec2 stepSize=bounds/max(size,vec2(1.));
      float pitch=min(stepSize.x,stepSize.y);
      float footprint=span/pitch;
      float blend=1.-smoothstep(.135,.488,footprint);
      vec3 line=normalize(localEye);
      vec2 shift=-.119*line.xy/max(.373,line.z);
      vec2 centre=fract(edgeDist.xy/stepSize)-.5;
      vec2 bowl=centre+shift;
      float r=length(centre);
      float seal=smoothstep(.446-.52*footprint,.446+.52*footprint,r);
      float beam=exp2(-26.*dot(bowl,bowl));
      float ring=exp2(-121.*pow(abs(length(bowl)-.267),2.));
      float rim=exp2(-407.*pow(abs(r-.395),2.));
      float reflector=.026+1.622*beam+.367*ring+.342*rim;
      float mask=mix(reflector,.016+.041*rim,seal);
      float frame=.103+.897*smoothstep(.012-.34*span,.038+.51*span,gap);
      vec3 cover=sky*(.046+.294*fresnel)+.023*white*rim;
      vec3 closeUp=outgoingLight*mask*frame*1.042+cover;
      outgoingLight=mix(outgoingLight*.677,closeUp,blend);
    } else {
      outgoingLight=outgoingLight*.043+base*(.081+load*.107)+sky*.039;
    }
  }
`

function stencil() {
  const canvas = document.createElement('canvas')
  canvas.width = 16 * 128
  canvas.height = 5 * 288
  const pen = canvas.getContext('2d')
  pen.textAlign = 'center'
  pen.fillStyle = '#fff'
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 5; j++) {
      const x = i * 128, y = j * 288
      pen.font = 'bold 26px sans-serif'
      pen.fillText('H ' + String(i + 1).padStart(2, '0'), x + 64, y + 46)
      pen.fillRect(x + 18, y + 58, 92, 4)
      pen.font = '900 114px sans-serif'
      pen.fillText(String(j + 1).padStart(2, '0'), x + 64, y + 174, 102)
      pen.clearRect(x, y + 129, 128, 4)
      pen.fillRect(x + 18, y + 199, 92, 3)
      pen.font = 'bold 21px sans-serif'
      pen.fillText('LIFT', x + 64, y + 229)
      for (let k = 0; k <= j; k++) pen.fillRect(x + 60 - 9 * j + 18 * k, y + 241, 9, 13)
      // The opposite edge carries the survey datum of the sill and
      // a tall hazard stripe that can be seen through the morning fog.
      const r = x + 8 * 128
      pen.font = 'bold 25px sans-serif'
      pen.fillText('+' + (1547 + 100 * j), r + 64, y + 46)
      pen.fillRect(r + 18, y + 58, 92, 4)
      pen.fillRect(r + 18, y + 247, 92, 5)
      for (let k = 0; k < 3; k++) {
        const h = y + 76 + 54 * k
        pen.beginPath()
        pen.moveTo(r + 21, h + 49)
        pen.lineTo(r + 21, h + 18)
        pen.lineTo(r + 106, h)
        pen.lineTo(r + 106, h + 31)
        pen.fill()
      }
    }
  }
  const mask = new T.CanvasTexture(canvas)
  mask.anisotropy = 4
  return mask
}

export function riserFinish(shared, stride) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true })
  const alloy = alloyStock(mat)
  const travel = Array.from({ length: 8 }, () => new T.Vector2())
  const swRiser = { value: stencil() }
  mat.addEventListener('dispose', () => swRiser.value.dispose())
  const lights = lightwell(mat, new URL('./media/riserlight.bin', import.meta.url))
  mat.name = 'A-01 / Lift guides'
  mat.customProgramCacheKey = () => 'fin-hoists-v2'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, alloy, lights.uniforms, { swRiser, liftTravel: { value: travel } })
    s.vertexShader =
      `attribute vec4 margin;\nattribute vec2 lightUV;\nattribute vec2 plate;\nuniform vec2 liftTravel[8];\nconst float frameCount=${stride}.;\n` + vary +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + mount)
    s.fragmentShader =
      vary + reliefPrint + patinaPrint + shadePrint + yardLight + glassPrint + shiftRooms + stock +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + skin)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
        .replace('#include <normal_fragment_maps>', 'normal=sheetGradient(normal,dpX,dpY,relief);')
        .replace('#include <opaque_fragment>', shade + '\n#include <opaque_fragment>')
        .replace('#include <fog_fragment>', portHaze)
    fadeSunShadow(s)
  }
  return { mat, attach: lights.attach, travel }
}
