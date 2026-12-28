// Welded cladding at three scales. All dimensions are in metres. Keep
// the paint, inspection decks and tiny bright windows stable across LODs.
import * as T from 'three'
import { surfaceStock, surfacePrint } from './surfacestock.js'
import { shadePrint } from './yardshade.js'
import { yardLight } from './docklight.js'

export const portHaze = `

      #ifdef USE_FOG
        vec3 look=inverseTransformDirection(-normalize(vViewPosition),viewMatrix);
        float len=length(vViewPosition);
        float density=clamp(fogDensity*5420.,0.,1.);
        float slope=abs(look.y);
        float column=fogDensity*len*(.42-.166*slope);
        float marine=clamp(1.-millPoint.y*.000265,.04,1.);
        float depth=(.000076*len*marine+.000018*len)*(1.-.61*slope);
        float along=clamp(dot(look,keyDir),0.,1.);
        float silver=pow(along,7.);
        vec3 tint=mix(fogColor,vec3(.44,.53,.61),.33*millSun);
        tint=mix(tint,vec3(.94,.86,.76),millSun*silver*.81);
        float weight=1.-exp(-column*column-depth*density*(.74+silver));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,tint,weight);
      #endif
    `

function cladding() {
  const c = document.createElement('canvas'),
    p = c.getContext('2d')
  c.width = c.height = 1024
  let seed = 731
  const roll = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  // R: paint and recesses. G: work lights. B: rough reflective sheets.
  function rect(x, y, w, h, r, g = 0, b = 70) {
    p.fillStyle = 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')'
    p.fillRect(x, y, w, h)
  }
  rect(0, 0, 1024, 1024, 48)
  function plate(x, y, w, h) {
    const paint = 163 + roll() * 69,
      gloss = 64 + roll() * 104
    rect(x + 1, y + 1, w - 2, h - 2, 246, 0, 90)
    rect(x + 1, y + 3, w - 4, h - 4, paint, 0, gloss)
    rect(x + 1, y + h - 4, w - 4, 2, 105)
    if (h > 58 && w > 52) {
      if (roll() < 0.36) {
        const n = 6 + Math.floor(roll() * 8)
        rect(x + 7, y + 11, 27, n * 3 + 4, 53, 0, 39)
        for (let k = 0; k < n; k++) rect(x + 8, y + 12 + k * 3, 25, 1, 191)
      } else if (roll() < 0.43) {
        rect(x + w - 45, y + h - 22, 39, 15, 74)
        for (let k = 0; k < 5; k++) rect(x + w - 43 + k * 7, y + h - 20, 5, 11, 202)
      }
      for (const i of [5, w - 9]) for (const j of [6, h - 9]) rect(x + i, y + j, 3, 3, 85)
      for (let k = 0; k < 9; k++) {
        const x0 = x + 4 + roll() * (w - 16)
        p.globalAlpha = 0.079
        rect(x0, y + 3, 1 + roll() * 8, h * (0.1 + roll() * 0.87), 43)
      }
      p.globalAlpha = 1
    }
  }
  for (let i = 0; i < 1024; i += 256)
    for (let j = 0; j < 1024; j += 128) {
      const n = roll() < 0.43 ? 2 : roll() < 0.63 ? 1 : 4
      for (let k = 0; k < n; k++) plate(i + (256 * k) / n, j, 256 / n, 128)
    }
  for (let y = 0; y < 1024; y += 64)
    for (let x = 0; x < 1024; x += 48) {
      const v = roll()
      if (v > 0.69) {
        // The window channel is independent of the plate layout.
        p.globalCompositeOperation = 'lighter'
        rect(x + 5, y + 14, 28, 8, 0, roll() < 0.24 ? 221 : 92, 39)
        rect(x + 6, y + 14, 25, 2, 0, 22, 32)
        p.globalCompositeOperation = 'source-over'
      }
    }
  const map = new T.CanvasTexture(c)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 2
  return map
}

// Packed paint erosion. Salt follows vertical joints, while the coarse
// two-dimensional deposit crosses multiple plates. No view-space noise.
function oxideMap() {
  const n = 256,
    p = new Uint8Array(n * n * 4)
  let x = 182712
  const noise = new Float32Array(256 * 256)
  for (let i = 0; i < noise.length; i++) {
    x = (x * 1664525 + 1013904223) >>> 0
    noise[i] = x / 4294967296
  }
  const grain = (i, j) => noise[((j & 255) << 8) + (i & 255)]
  const lerp = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t)
  function at(x, y, u, v) {
    const i = Math.floor(x / u),
      j = Math.floor(y / v),
      a = x / u - i,
      b = y / v - j
    const I = (i + 1) % (n / u),
      J = (j + 1) % (n / v)
    return lerp(lerp(grain(i, j), grain(I, j), a), lerp(grain(i, J), grain(I, J), a), b)
  }
  for (let y = 0, k = 0; y < n; y++)
    for (let i = 0; i < n; i++) {
      const f = grain(i, y)
      const stain = 0.44 * at(i, y, 64, 64) + 0.28 * at(i, y, 32, 32) + 0.17 * at(i, y, 8, 8) + 0.11 * f
      p[k++] = Math.min(255, Math.max(0, (stain - 0.24) * 477))
      p[k++] = 255 * (0.42 * at(i, y, 1, 64) + 0.37 * at(i, y, 4, 32) + 0.21 * at(i, y, 8, 64))
      p[k++] = 255 * f
      p[k++] = 255
    }
  const t = new T.DataTexture(p, n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipMapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

function stencil() {
  const c = document.createElement('canvas'),
    p = c.getContext('2d')
  c.width = 1024
  c.height = 512
  p.fillStyle = '#f4f1d9'
  p.font = '900 364px sans-serif'
  p.textAlign = 'center'
  p.fillText('01', 510, 364)
  p.font = '800 46px sans-serif'
  p.fillText('A   /   T I D A L     L I F T', 512, 450)
  p.fillRect(86, 67, 852, 13)
  for (let i = 0; i < 7; i++) {
    const y = 137 + i * 34
    p.fillRect(86, y, 58, 17)
    p.fillRect(880, y, 58, 17)
  }
  p.clearRect(294, 89, 8, 307)
  p.clearRect(170, 231, 660, 6)
  const map = new T.CanvasTexture(c)
  map.anisotropy = 4
  return map
}

// Normal shadow receivers still use the planet's cloud cover, PCF and
// horizon. A broad sky reflection and the amber bounce off the hot throat
// remain visible when the sun is hidden behind a loading floor.
export function foundryPaint(showers) {
  const panel = cladding(),
    mark = stencil(),
    wear = oxideMap()
  const shared = {
    keyDir: { value: new T.Vector3(0, 1, 0) },
    oxidation: { value: wear },
    hullTile: { value: panel },
    yardFlux: { value: null },
    localNormal: { value: new T.Matrix3() },
    hullMark: { value: mark },
    portRain: showers || { value: new T.Vector4() },
    swScale: { value: new T.Vector2() },
    swCover: { value: null },
    portMask: { value: null },
    drivePose: { value: new T.Matrix4() },
    millSun: { value: 1 },
    millLoad: { value: 0 },
    millFire: { value: 0 },
  }
  const mat = new T.MeshStandardMaterial({ roughness: 0.68, metalness: 0.23 })
  Object.assign(shared, surfaceStock(mat, true))
  mat.name = 'Tidal / cladding and plant floors'
  mat.customProgramCacheKey = () => 'kiln-panel-v2'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared)
    s.vertexShader =
      `
      attribute vec2 plate;
      uniform mat4 drivePose;
      varying vec4 millWall;
      varying vec4 skinRect;
      varying vec4 skinNormal;
      varying vec3 millPoint;
      varying vec2 millUV;
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 gauge=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 n=abs(normal), m=position*gauge;
      vec2 tile=n.y>.66?m.xz:(n.x>n.z?m.zy:m.xy);
      if(mod(plate.x,20.)>=10. && n.y<.66)tile=uv*vec2(gauge.x*3.14159,gauge.y);
      vec2 size=n.y>.66?gauge.xz:n.x>n.z?gauge.zy:gauge.xy;
      float cyl=float(mod(plate.x,20.)>=10.);
      if(cyl>.5&&n.y<.66)size=vec2(gauge.x*3.14159,gauge.y);
      skinRect=vec4(tile,size);
      skinNormal=vec4(normalize(mat3(instanceMatrix)*(normal/max(gauge*gauge,vec3(.0000001)))),cyl);
      millWall=vec4(tile/103.+vec2(plate.y,plate.y*.581),mod(plate.x,10.),plate.y);
      millUV=uv;
      millPoint=(instanceMatrix*vec4(position,1.)).xyz;
      // The bearing uses a stationary material coordinate and a rotating
      // sample position in the shade and beacon volumes.
      if(plate.x>=20.){
        millPoint=(drivePose*vec4(millPoint,1.)).xyz;
        skinNormal.xyz=mat3(drivePose)*skinNormal.xyz;
        skinNormal.w+=2.;
      }
    `,
      )
    s.fragmentShader =
      `
      uniform sampler2D hullTile,hullMark,oxidation;
      uniform vec2 swScale;
      uniform sampler2D swCover;
      ${yardLight}
      ${surfacePrint}
      ${shadePrint}
      uniform vec3 swLevels;
      uniform sampler2D swTower;
      uniform vec4 portRain;
      uniform mat3 localNormal;
      uniform vec3 keyDir;
      uniform float millSun,millLoad,millFire;
      varying vec4 millWall;
      varying vec4 skinRect;
      varying vec4 skinNormal;
      varying vec3 millPoint;
      varying vec2 millUV;
    ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `

      #include <color_fragment>
      if(swScale.x>0.){
        float cover=texture2D(swCover,gl_FragCoord.xy*swScale).r;
        float inv=gl_FragCoord.w;
        float nearest=inv+.68*fwidth(inv);
        if(cover>.01&&nearest<exp2((cover-1.)*16.))discard;
      }
      float band=millWall.z;
      float serial=millWall.w;
      vec2 metre=skinRect.xy;
      vec2 size=skinRect.zw;
      vec3 alloy=diffuseColor.rgb;
      float luma=sheetLight(alloy);
      float casing=smoothstep(.064,.271,luma);
      float ivory=smoothstep(.13,.39,luma);
      float lacquer=clamp((alloy.r-alloy.b)*3.,0.,1.);
      float faceUp=abs(skinNormal.y);
      float spread=min(size.x,size.y);
      float side=1.-smoothstep(.17,.83,faceUp);
      float proximity=max(length(dFdx(metre)),length(dFdy(metre)));
      float nearFace=1.-smoothstep(.26,1.24,proximity);
      float detail=1.-smoothstep(.71,3.87,proximity);
      vec2 rimDistance=max(vec2(0.),size*.5-abs(metre));
      float shoulder=min(rimDistance.y,mix(rimDistance.x,12000.,mod(skinNormal.w,2.)));
      float edge=1.-smoothstep(.051,.37+proximity*.76,shoulder);
      float faceSeal=smoothstep(.068,.61+proximity*.69,shoulder);
      float large=smoothstep(38.,114.,spread);
      float bulk=large*(.37+side*.63);
      float steelDeck=smoothstep(21.,89.,spread)*(1.-side);
      float signage=band>4.5&&band<5.5?1.:0.;
      float office=band>.5&&band<1.5?1.:0.;
      float phosphor=band>1.5&&band<4.5?1.:0.;
      vec3 steel=texture2D(hullTile,millWall.xy).rgb;
      vec3 rivet=vec3(.761);
      vec2 tap=millWall.xy*3.823;
      vec2 drx=dFdx(tap),dry=dFdy(tap);
      if(detail>.001)rivet=mix(rivet,textureGrad(hullTile,tap,drx,dry).rgb,detail);
      vec2 wallUV=skinNormal.w>1.5?metre:vec2(millPoint.x+.61*millPoint.z,millPoint.y-.106*millPoint.z);
      vec3 wear=texture2D(oxidation,wallUV/283.).rgb;
      vec3 streak=texture2D(oxidation,vec2(wallUV.x,millPoint.y)/66.).rgb;
      vec2 dmx=dFdx(millUV),dmy=dFdy(millUV);
      float ID=signage>.5?textureGrad(hullMark,millUV,dmx,dmy).a:0.;

      // Service decks have a physical pitch independent of the span. Align
      // risers on the panel and orient the maintenance ledges vertically.
      float girder=mod(skinNormal.w,2.);
      float cells=max(1.,floor(size.x/128.+.36));
      float width=clamp(size.x/cells,70.,173.);
      float direction=serial>.5?1.:-1.;
      vec2 st=vec2(metre.x*direction/width+.5,metre.y/128.+serial*.71);
      vec2 grainUV=metre*.043+vec2(serial*3.,serial*.633);
      // Use gradients from the continuous face before selecting a finish.
      // The two walls of a subpixel rib may choose different stocks.
      float leg=abs(fract(st.x)-.5);
      // Preserve broad load-bearing piers between full-height equipment
      // shafts. Crossbars and narrow doors receive the smaller well stock.
      float interrupted=smoothstep(.096,.392,fract(serial*15.31));
      float span=side*large*(1.-signage)*(1.-girder*.87)*(1.-ivory*.984)*(1.-.872*office);
      float service=span*(.181+.805*interrupted)*(.55+.45*detail);
      service*=.69+.31*(1.-smoothstep(.284,.47,leg));
      float concrete=smoothstep(14.,104.,spread)*clamp(.13+.81*ivory+.65*steelDeck,0.,1.);
      concrete*=(1.-.94*lacquer)*(1.-.83*office)*(1.-.93*signage)*(1.-girder*.61);
      float grate=smoothstep(8.,32.,spread)*(1.-casing*.87)*(1.-.85*service)*(1.-signage);
      vec2 dx=dFdx(metre),dy=dFdy(metre);
      vec3 panel=marinePaint(grainUV);
      vec3 rock=vec3(.54), micro=vec3(.568), recess=vec3(.25);
      if(concrete>.035)
        rock=mix(rock,textureGrad(swRock,metre*.0331+vec2(.73*serial,.223*serial),dx*.0331,dy*.0331).rgb,swFinish.y);
      if(nearFace>.001)
        micro=mix(micro,textureGrad(swPlate,metre*.189+serial*.853,dx*.189,dy*.189).rgb,swFinish.x*nearFace);
      if(grate+service>.014){
        vec2 scale=1./vec2(59.,48.);
        recess=mix(recess,textureGrad(swRecess,metre*scale+vec2(serial*.831,.27*serial),dx*scale,dy*scale).rgb,swFinish.z);
      }
      // Project the view ray through the outer frame into the shaft.
      // The same projected footprint is used on both sides of a mullion.
      vec3 viewX=dFdx(-vViewPosition),viewY=dFdy(-vViewPosition);
      vec3 outN=normalize(vNormal),eye=normalize(vViewPosition);
      vec3 bX=cross(viewY,outN),bY=cross(outN,viewX);
      float area=dot(viewX,bX);
      vec3 toPanel=-eye/max(dot(outN,eye),.393);
      vec2 sx=dFdx(st),sy=dFdy(st);
      vec2 parallax=(sx*dot(bX,toPanel)+sy*dot(bY,toPanel))*sign(area)/max(abs(area),1.e-8);
      parallax*=1.81*side*large*detail;

      vec3 stacks=vec3(.431);
      if(service>.009&&swLevels.x>.5){
        stacks=textureGrad(swTower,st,sx,sy).rgb;
        if(dot(parallax,parallax)>.000000152){
          float cavity=1.-smoothstep(.09,.591,sheetLight(stacks));
          vec3 rear=textureGrad(swTower,st+parallax*cavity,sx,sy).rgb;
          stacks=mix(stacks,rear,.731*cavity);
        }
      }
      float bright=sheetLight(stacks);
      float bayShadow=1.-smoothstep(.092,.398,bright);
      float brick=sheetLight(rock)-.54;
      float enamel=sheetLight(panel)-.568;
      float grit=sheetLight(micro)-.568;
      float manifold=sheetLight(recess)-.25;
      float windowMask=office*steel.g*side;
      float floors=abs(fract(millWall.y*16.)-.5);
      float alias=smoothstep(.001,.08,fwidth(millWall.y));
      float shade=mix(smoothstep(.024,.094,floors),.84,alias);
      windowMask*=smoothstep(.03,.27,floors)*smoothstep(.17,.78,wear.r+.21*streak.g);
      float rust=smoothstep(.34,.72,wear.r*.65+streak.g*.31+streak.b*.13);
      float salt=1.-smoothstep(0.,126.,millPoint.y);
      float runoff=clamp(.51*wear.r+.39*streak.g-.104+.167*salt,0.,1.);
      float pale=smoothstep(.05,.18,max(0.,enamel)+.018*grit+.099*edge);
      float strip=abs(fract(metre.y/36.1+.049*serial)-.5);
      float course=1.-smoothstep(.009,.025+proximity*.017,strip);
      float sidePier=smoothstep(.245,.334,leg)*(1.-smoothstep(.424,.488,leg));
      float drained=smoothstep(.23,.65,streak.g)*sidePier;
      float plateLight=(.32+.88*steel.r)*(.65+.46*rivet.r);
      float film=clamp(max(portRain.z,portRain.x),0.,1.)*(.36+.64*max(skinNormal.y,0.));
      float deposits=clamp(.43*runoff+.16*rust+salt*.15+.51*max(-enamel,0.),0.,1.);
      float spall=smoothstep(.031,.104,panel.r-panel.b+.035*salt+.041*rust);
      float grain=clamp(enamel*1.99+grit*.97+brick*concrete*.78,-.71,.59);
      float materialGloss=(.22+.73*steel.b)*(1.-.79*concrete);
      float worn=clamp(.33*pale+.44*edge+.031*streak.b,0.,1.)*(1.-.7*concrete);
      vec3 weathering=mix(vec3(1.08,1.11,1.12),vec3(.336,.245,.172),deposits*.78);
      vec3 colorCode=mix(alloy*.86,alloy*1.211,casing);
      colorCode*=mix(vec3(.831,.915,1.008),vec3(1.14,.974,.802),max(ivory*.64,lacquer));
      colorCode=mix(colorCode,colorCode*vec3(1.31,.729,.636),lacquer*.79);
      vec3 steelBody=mix(colorCode,vec3(.414,.396,.342),worn*.41*detail);
      steelBody*=max(.12,1.+grain)*plateLight*weathering;
      steelBody=mix(steelBody,steelBody*vec3(.66,.41,.27),spall*.8);
      vec3 hard=mix(vec3(.201,.219,.227),colorCode,.763);
      // Tie marks and expansion joints belong to the concrete. Keep the
      // steel hatch pattern off the clear face of the caisson.
      float wallWear=smoothstep(.545,.813,streak.g*.75+wear.r*.34+.165*course);
      float tide=smoothstep(.45,.94,salt+.15*(wear.r-.5));
      hard*=max(.114,1.+brick*4.26+enamel*.19)*weathering*(1.-wallWear*.261);
      hard*=mix(vec3(1.),vec3(.296,.381,.316),.78*tide);
      vec3 finish=mix(steelBody,hard,concrete);
      if(skinNormal.w>1.5)finish*=vec3(.633,.69,.76);
      vec3 wells=(.016+.91*colorCode)*max(vec3(.029),recess*3.85-.064);
      wells*=vec3(.79,.892,1.021);
      float grease=.64+.54*steel.r;
      finish=mix(finish,wells*grease,grate*.78);
      vec3 shafts=stacks*(.305+2.526*stacks);
      shafts*=mix(vec3(.11,.127,.136),colorCode,.59)*weathering;
      shafts*=1.-drained*.36;
      shafts*=clamp(.912+.64*grain+.31*manifold,.44,1.2);
      finish=mix(finish,shafts,service);
      finish*=1.-.479*service*bayShadow;
      finish*=1.-.72*office*(1.-shade);
      vec2 lattice=metre*vec2(.132,.213)+vec2(.12,serial);
      vec2 zone=floor(lattice);
      vec2 trim=abs(fract(lattice)-.5);
      vec2 pixelWing=max(fwidth(lattice),vec2(.0001));
      vec2 blinds=1.-smoothstep(vec2(.367,.138)-pixelWing*.5,vec2(.367,.138)+pixelWing*.5,trim);
      float visor=blinds.x*blinds.y*(1.-smoothstep(.26,.91,pixelWing.y));
      float room=fract(sin(dot(zone,vec2(71.413,2.113))+serial*.57)*1077.27);
      float shift=fract(sin(dot(floor(zone/vec2(6.,1.)),vec2(4.481,26.986)))*874.21);
      float floorLight=office*side*visor*smoothstep(.58,.761,shift)*smoothstep(.05,.56,room);
      finish=mix(finish,vec3(.014,.027,.039),visor*.91*office);
      finish*=1.-.193*drained*bulk;
      finish*=1.-.391*bulk*course*detail;
      finish*=.84+.16*faceSeal;
      finish=mix(finish,vec3(.747,.731,.598)*(.76+.69*grain),ID*(.96-.26*spall));
      float indicator=smoothstep(.31,.66,lacquer)*side*smoothstep(2.1,6.1,size.y)*(1.-smoothstep(13.,21.,size.y));
      float bars=abs(fract((metre.x+.55*metre.y)*.138)-.5);
      float quiet=smoothstep(.039,.25,abs(metre.x/max(1.,size.x)));
      float warning=indicator*(1.-smoothstep(.188,.239,bars))*detail*quiet;
      finish=mix(finish,finish*vec3(.199,.252,.263),warning*.81);
      diffuseColor.rgb=mix(max(vec3(.001),finish)*(1.-.286*film),alloy,phosphor);
      vec3 kilnBase=diffuseColor.rgb;
      float highSpot=smoothstep(.056,.25,bright);
      float polish=mix(.39+.29*worn,.03,concrete);
      polish=mix(polish,.34+.154*highSpot,service);
      float portOpen=pow(portVisibility(millPoint,normalize(skinNormal.xyz)),1.31);
      float heightFine=.128*enamel+.16*brick*concrete+.047*grit;
      float heightBroad=(.282*steel.r+.118*rivet.r)*(1.-concrete)+.27*faceSeal-.174*bulk*course;
      float heightField=heightFine*nearFace+heightBroad*detail;
      heightField+=mix(.567*manifold*grate,1.28*(bright-.431),service)*detail;
      heightField*=1.-phosphor;
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.68-.43*materialGloss+.141*runoff-windowMask*.32-.096*grain,.16,.92);
      roughnessFactor=mix(roughnessFactor,.81,concrete*(1.-service));
      roughnessFactor=mix(roughnessFactor,.181+.089*runoff,film);
    `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
      #include <metalnessmap_fragment>
      metalnessFactor=polish;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      // Surface gradient in view space. Perspective filtering weakens
      // millimetre seams before they can sparkle at cruising speed.
      normal=sheetRelief(normal,-vViewPosition,heightField);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 worldN=inverseTransformDirection(normal,viewMatrix);
      vec3 skyRay=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float fresnel=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),4.);
      float sheen=mix(.024,.293,fresnel)*smoothstep(-.32,.5,skyRay.y);
      // The covered yard has relatively little view of the sky. On the
      // outside of the truss the ocean remains a large blue reflector.
      vec3 offset=millPoint-vec3(0.,1000.,-3260.);
      float under=(1.-smoothstep(580.,1310.,length(offset.xz)))*(1.-smoothstep(-220.,-70.,offset.y));
      float inside=1.-smoothstep(380.,852.,length(offset.xz));
      float shaded=1.-smoothstep(-.32,.89,worldN.y);
      float indirect=clamp(1.-.25*shaded-.19*under-.11*inside,.31,1.);
      outgoingLight*=indirect*mix(vec3(.236,.28,.308),vec3(1.),portOpen);
      outgoingLight+=kilnBase*(.08+.21*max(0.,-worldN.y))*vec3(.38,.64,.76)*millSun;
      vec3 skyTint=mix(vec3(.22,.39,.52),vec3(.67,.76,.78),1.-abs(skyRay.y));
      outgoingLight+=skyTint*sheen*(.038+millSun)*(.17+steel.b)*indirect;
      float keyDot=clamp(dot(skyRay,keyDir),0.,1.);
      float keyLight=pow(keyDot,24.)*.16+pow(keyDot,150.)*.76;
      outgoingLight+=vec3(1.,.84,.59)*millSun*keyLight*indirect*steel.b*(.42+fresnel);
      float bounce=length((millPoint-vec3(0.,825.,-3260.))*vec3(.0023,.003,.0023));
      vec3 spill=vec3(1.,.33,.105)*millFire*(1.-smoothstep(.37,2.33,bounce));
      outgoingLight+=(.009+kilnBase)*spill*(.442+.54*max(0.,worldN.y))*(.61+.39*portOpen);
      // Sample just outside the plating to bias the indirect light
      // toward the lamps facing this side of the housing.
      vec3 ln=localNormal*worldN;
      vec3 flux=yardIrradiance(millPoint+ln*36.);
      vec3 opposite=yardIrradiance(millPoint-ln*57.);
      vec3 pool=max(flux*.46,flux*1.46-opposite*.72);
      float spec=.44+1.17*fresnel+steel.b;
      float specularWake=(1.-roughnessFactor)*(.027+fresnel*.28+film*.16);
      vec3 reflected=mix(vec3(.038,.071,.094),skyTint,smoothstep(-.29,.031,skyRay.y));
      outgoingLight+=specularWake*reflected*(.055+.79*millSun)*portOpen*(.083+.84*polish)*(.43+.57*casing);
      float wetDock=clamp(portRain.y,0.,1.);
      outgoingLight+=kilnBase*(.042+.133*wetDock)*vec3(.52,.709,.93)*(.21+.79*millSun)*portOpen;
      outgoingLight*=mix(vec3(.73,.797,.838),vec3(1.12,1.075,1.013),smoothstep(.049,.314,luma));
      outgoingLight+=pool*(kilnBase*.94+.019*spec)*(.23+.96*(1.-millSun));
      float bayLamp=smoothstep(.739,.9,bright)*service*(.063+.146*(1.-millSun));
      vec3 windows=mix(vec3(1.,.62,.28),vec3(.61,.84,1.),step(.63,fract(millWall.w*17.31)));
      outgoingLight+=bayLamp*windows*(.42+.58*millLoad);
      outgoingLight+=windows*(windowMask*.492+floorLight*.565)*(.65+millLoad*.95)*(1.-.45*millSun);
      outgoingLight+=floorLight*vec3(.85,.465,.198)*(.21+.33*millLoad);
      outgoingLight=mix(outgoingLight,outgoingLight*1.184,ID);
      if(band>1.5&&band<4.5) {
        float glow=band<2.5?1.:band<3.5?millLoad:millFire;
        float grille=smoothstep(3.,18.,spread)*detail;
        float socket=smoothstep(.81,2.38,shoulder);
        float reflectionMask=mix(1.,.41+.51*socket+.129*grain,grille);
        vec3 lens=mix(kilnBase,kilnBase*vec3(1.194,.733,.55),step(3.5,band));
        outgoingLight*=reflectionMask;
        outgoingLight+=lens*glow*(band>3.5?1.74:1.22)*reflectionMask;
      }
      #include <opaque_fragment>
    `,
        )
        .replace('#include <fog_fragment>', portHaze)
  }
  return {
    mat,
    shared,
    dispose() {
      mat.dispose()
      panel.dispose()
      mark.dispose()
      wear.dispose()
      shared.portMask.value?.dispose()
      shared.yardFlux.value?.dispose()
    },
  }
}
