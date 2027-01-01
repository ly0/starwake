// Welded cladding at three scales. All dimensions are in metres. Keep
// the paint, inspection decks and tiny bright windows stable across LODs.
import * as T from 'three'
import { fadeSunShadow } from './shadowfade.js'
import { surfaceStock, surfacePrint } from './surfacestock.js'
import { glassPrint, shadePrint } from './yardshade.js'
import { apronLamps, shiftCladding, shiftRooms } from './shiftroom.js'
import { yardLight } from './docklight.js'

export const portHaze = `

      #ifdef USE_FOG
        vec3 look=inverseTransformDirection(-(isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition)),viewMatrix);
        float len=length(vViewPosition);
        float density=clamp(fogDensity*5420.,0.,1.);
        float slope=abs(look.y);
        float column=fogDensity*len*(.397-.179*slope);
        float marine=clamp(1.-millPoint.y*.000265,.04,1.);
        float depth=(.000062*len*marine+.000016*len)*(1.-.64*slope);
        float along=clamp(dot(look,keyDir),0.,1.);
        float silver=pow(along,7.);
        vec3 tint=mix(fogColor,vec3(.44,.53,.61),.33*millSun);
        tint=mix(tint,vec3(.94,.86,.76),millSun*silver*.81);
        float weight=1.-exp(-column*column-depth*density*(.74+silver));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,tint,weight);
      #endif
    `

// The same exposed metal weathers on three length scales. The broad
// wash and the narrow weep lines run with gravity. Chip scale stays
// close to the 19 m field of the dry coating. Read as unlit data.
export const patinaPrint = `
uniform sampler2D oxidation;
uniform vec3 swLevels;
vec3 portPatina(vec2 p) {
  vec3 wash=texture2D(oxidation,p/vec2(133.,251.)+.151).rgb;
  vec3 run=texture2D(oxidation,p/vec2(-43.,114.)+vec2(.61,.39)).rgb;
  vec3 chip=texture2D(oxidation,p/19.).rgb;
  float film=.47+(.58-sheetLight(wash))*4.63;
  float drip=.42+(.58-sheetLight(run))*4.1+(.58-sheetLight(chip))*2.1;
  float primer=dot(chip+.46*run+.21*wash,vec3(1.,0.,-1.));
  vec3 pigment=vec3(clamp(film,0.,1.),clamp(drip,0.,1.),smoothstep(.024,.172,primer));
  return mix(vec3(.47,.42,0.),pigment,swLevels.z);
}
`

// Port letters and bay numbers share one spray mask. The face still
// carries the jacket relief, grime and panel joints underneath the ink.
function stencil() {
  const c = document.createElement('canvas'),
    p = c.getContext('2d')
  c.width = 2048
  c.height = 1024
  p.fillStyle = '#fff'
  for (let i = 0; i < 4; i++) {
    p.save()
    p.translate((i % 2) * 1024, i < 2 ? 512 : 0)
    p.font = '900 349px sans-serif'
    p.textAlign = 'left'
    p.save()
    p.scale(0.79, 1)
    p.fillText(i < 2 ? '01' : '02', 201, 373)
    p.restore()
    p.clearRect(239, 86, 8, 344)
    p.clearRect(428, 86, 8, 344)
    p.clearRect(120, 243, 460, 7)
    p.fillRect(579, 110, 5, 267)
    p.font = '900 90px sans-serif'
    p.fillText(i % 2 ? 'E' : 'W', 633, 188)
    p.font = 'bold 28px sans-serif'
    p.fillText((i < 2 ? 'A–01' : 'A–02') + '  /  LIFT', 637, 313)
    p.fillText('QUAY   ' + (i + 1), 637, 362)
    for (let j = 0; j < 3; j++) p.fillRect(638 + j * 52, 224, 41, 15)
    p.restore()
  }
  const map = new T.CanvasTexture(c)
  map.anisotropy = 4
  return map
}

// Normal shadow receivers still use the planet's cloud cover, PCF and
// horizon. A broad sky reflection and the amber bounce off the hot throat
// remain visible when the sun is hidden behind a loading floor.
export function foundryPaint(showers, survey = false) {
  const mark = stencil()
  const shared = {
    keyDir: { value: new T.Vector3(0, 1, 0) },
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
    swRailRows: { value: Array.from({ length: 4 }, () => new T.Vector4(0, -1e6, 0, 0)) },
    swRoads: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
  }
  const mat = new T.MeshStandardMaterial({ roughness: 0.68, metalness: 0.23 })
  Object.assign(shared, surfaceStock(mat, true))
  mat.name = 'Tidal / cladding and plant floors'
  mat.customProgramCacheKey = () => survey ? 'kiln-map' : 'kiln-jacket-v8'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared)
    s.vertexShader =
      `
      attribute vec2 plate;
      #ifdef USE_BATCHING
        varying vec4 apron;
      #endif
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
      #ifdef USE_BATCHING
        mat4 fittingMatrix=batchingMatrix;
        apron=vec4(position,plate.y);
      #else
        mat4 fittingMatrix=instanceMatrix;
      #endif
      vec3 gauge=vec3(length(fittingMatrix[0].xyz),length(fittingMatrix[1].xyz),length(fittingMatrix[2].xyz));
      vec3 n=abs(normal), m=position*gauge;
      vec2 tile=n.y>.66?m.xz:(n.x>n.z?m.zy:m.xy);
      if(mod(plate.x,20.)>=10. && n.y<.66)tile=(uv-.5)*vec2(gauge.x*3.14159,gauge.y);
      vec2 size=n.y>.66?gauge.xz:n.x>n.z?gauge.zy:gauge.xy;
      float cyl=float(mod(plate.x,20.)>=10.);
      if(cyl>.5&&n.y<.66)size=vec2(gauge.x*3.14159,gauge.y);
      #ifdef SW_CASTING
        // The press shop stores vertices in metres. Its instance scale
        // is a fit adjustment. It says nothing about the width of a face.
        size=vec2(41.,64.);
      #endif
      skinRect=vec4(tile,size);
      skinNormal=vec4(normalize(mat3(fittingMatrix)*(normal/max(gauge*gauge,vec3(.0000001)))),cyl);
      millWall=vec4(tile/103.+vec2(plate.y,plate.y*.581),mod(plate.x,10.),plate.y);
      // The light shelf and the directed window wall have opaque
      // backs and steel returns where they meet the cooling shoe.
      if(millWall.z>7.5)millWall.z=normal.z<.98?0.:(millWall.z>8.5?1.:8.);
      #ifdef SW_CASTING
        millWall.w=fract(dot(floor(fittingMatrix[3].xyz*.063),vec3(.14541,.2387,.1318)));
      #endif
      #ifdef USE_BATCHING
        // The patina travels with a train instead of changing every
        // sixteen metres as it crosses a new stationary panel.
        if(plate.y<-.5)millWall.w=.32;
      #endif
      millUV=uv;
      #ifdef SW_CASTING
        if(plate.x==4.)millUV=position.xy;
      #endif
      millPoint=(fittingMatrix*vec4(position,1.)).xyz;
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
      // Three defines USE_BATCHING only in the vertex shader. The
      // lamps and moving finish need the same switch in the fragment.
      ${s.batching ? '#ifndef USE_BATCHING\n#define USE_BATCHING 1\n#endif' : ''}
      uniform sampler2D hullTile,hullMark;
      #ifdef USE_BATCHING
        varying vec4 apron;
      #endif
      vec2 skinAt(vec2 p,float side){
        return vec2((fract(p.x)*.996+.002+side)*.5,p.y);
      }
      uniform vec2 swScale;
      uniform sampler2D swCover;
      ${yardLight}
      ${surfacePrint}
      ${shadePrint}
      ${patinaPrint}
      ${glassPrint}
      ${shiftRooms}
      uniform sampler2D swTower;
      uniform vec4 portRain;
      uniform vec4 swRailRows[4],swRoads[4];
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
      #ifdef SW_CASTING
        // A forged corner has an actual bevel. Skip the virtual one.
        edge=.0;
        faceSeal=1.;
        shoulder=4.;
      #endif
      float large=smoothstep(38.,114.,spread);
      float bulk=large*(.37+side*.63);
      float steelDeck=smoothstep(21.,89.,spread)*(1.-side);
      float signage=band>4.5&&band<5.5?1.:0.;
      float office=band>.5&&band<1.5?side:0.;
      #ifdef SW_CASTING
        office=0.;
      #endif
      float phosphor=band>1.5&&band<4.5?1.:0.;
      // The two longitudinal stock strips are 102.4 m across. Cladding
      // bridges a span, while the narrow service pockets expose the core.
      // Take derivatives before folding the sheets at a physical seam.
      vec2 dx=dFdx(metre),dy=dFdy(metre);
      float tether=step(5.5,band)*(1.-step(6.5,band));
      float girder=mod(skinNormal.w,2.);
      float tall=step(size.x,size.y);
      vec2 local=tall>.5?metre:metre.yx;
      vec2 objectSize=tall>.5?size:size.yx;
      float switchBank=step(.613,fract(serial*19.63));
      float cable=1.-smoothstep(.021,.123,luma);
      float well=step(.5,cable+.36*switchBank)*(1.-girder*.91)*(1.-office)*(1.-signage);
      well=step(.5,well)*step(4.,spread);
      float scale=mix(.193,.787,smoothstep(5.,98.,spread))*mix(1.14,.734,well);
      #ifdef SW_CASTING
        well=step(.83,cable)*switchBank;
        scale=.216+.193*fract(7.2811*serial);
      #endif
      float turn=serial>.5?1.:-1.;
      vec2 repeatSize=vec2(102.4,204.8)*scale;
      float repeats=max(1.,floor(objectSize.x/repeatSize.x+.436));
      repeatSize.x=mix(repeatSize.x,objectSize.x/repeats,smoothstep(.58,1.,objectSize.x/repeatSize.x));
      vec2 datum=vec2(.5*repeats,fract(serial*9.713));
      #ifdef SW_CASTING
        datum.x+=fract(serial*3.818);
        repeatSize.x=102.4*scale;
      #endif
      vec2 piece=local*vec2(turn,1.)/repeatSize+datum;
      vec2 du=dFdx(piece),dv=dFdy(piece);
      // Project the eye into each tangent before following the relief.
      vec3 viewX=dFdx(-vViewPosition),viewY=dFdy(-vViewPosition);
      vec3 outN=normalize(vNormal),eye=(isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition));
      vec3 bX=cross(viewY,outN),bY=cross(outN,viewX);
      float area=dot(viewX,bX);
      float orient=sign(area)/max(abs(area),1.e-8);
      vec3 xAxis=(du.x*bX+dv.x*bY)*orient*repeatSize.x;
      vec3 yAxis=(du.y*bX+dv.y*bY)*orient*repeatSize.y;
      vec3 toPanel=-eye/max(dot(outN,eye),.393);
      float profile=scale*clamp(1.-.135*proximity,.0,1.);
      vec2 trace=profile*vec2(dot(xAxis,toPanel),dot(yAxis,toPanel))/repeatSize;
      vec2 da=du*vec2(.5,1.),db=dv*vec2(.5,1.);
      vec2 cutUV=piece;
      vec4 skins=vec4(.5,.5,mix(.69,.46,well),.896);
      float relief=swLevels.y*smoothstep(.85,4.8,spread)*(1.-phosphor)*(1.-tether)*(1.-office*.959);
      #ifdef SW_CASTING
        // Keep the locking hardware distinct from the large laminated
        // jacket even where it uses the same tint.
        relief*=.37+.49*casing;
      #endif
      if(relief>.001) {
        vec4 pressed=textureGrad(hullTile,skinAt(piece,well),da,db);
        float depth=max(.0,.918-pressed.w)*3.745;
        if(proximity<1.44 && dot(trace,trace)>1.e-9){
          vec2 inner=piece+trace*min(1.38,depth);
          vec4 rear=textureGrad(hullTile,skinAt(inner,well),da,db);
          float reach=max(.0,.918-rear.w)*3.745;
          cutUV=piece+trace*min(1.69,.47*depth+.53*reach);
          vec4 closeWall=textureGrad(hullTile,skinAt(cutUV,well),da,db);
          pressed=mix(pressed,closeWall,.86*nearFace);
        }
        skins=mix(skins,pressed,relief);
      }
      // The elevator is a bundle of tension members. Run the strands
      // around each duct, with a helical lay and separate locking bands.
      float turns=metre.x/max(.001,size.x)*max(7.,floor(size.x/2.37))+.026*metre.y;
      float serving=metre.y/38.;
      float strandWidth=fwidth(turns);
      float servingWidth=fwidth(serving);
      float strand=0.,rise=0.,core=0.,binding=0.;
      if(tether>.5) {
        strand=1.-smoothstep(.11,.42,strandWidth);
        rise=cos(turns*6.2831853);
        core=1.-smoothstep(.001,.396,1.-rise);
        binding=(1.-smoothstep(.018,.025+servingWidth*.52,abs(fract(serving)-.5)))*(1.-smoothstep(.09,.37,servingWidth));
        skins=vec4(.5,.5,.693,.867);
      }
      vec2 tangent=clamp((skins.xy-.5)*2.062,vec2(-1.),vec2(1.));
      float enamelFace=smoothstep(.26,.78,skins.z);
      float back=clamp((.882-skins.w)*2.37,0.,1.);
      float crease=1.-smoothstep(.129,.591,skins.z);
      float scar=smoothstep(.071,.529,length(tangent));
      float sheenFactor=.399+.24*enamelFace+.19*scar;
      vec3 steel=vec3(.72+.338*(skins.z-.63),.0,sheenFactor);
      // Keep the stains vertical across a joint, even on the sides
      // of a tapered stack. Use the casting frame on moving pieces.
      vec2 wallUV=faceUp>.69?millPoint.xz:vec2(abs(skinNormal.x)>abs(skinNormal.z)?millPoint.z:millPoint.x,millPoint.y);
      if(skinNormal.w>1.5)wallUV=metre;
      #ifdef USE_BATCHING
        if(apron.w<-.5)wallUV=metre;
      #endif
      vec3 stain=portPatina(wallUV);
      float bayNumber=step(.0,millPoint.x);
      float quay=step(millPoint.z,-3260.);
      vec2 decal=(millUV*.992+.004+vec2(bayNumber,quay))*.5;
      vec2 dmx=dFdx(millUV)*.496,dmy=dFdy(millUV)*.496;
      #ifdef SW_CASTING
        float ID=0.;
      #else
        float ID=signage>.5&&size.x>130.?textureGrad(hullMark,decal,dmx,dmy).a:0.;
      #endif

      // Service decks have a physical pitch independent of the span. Align
      // risers on the panel and orient the maintenance ledges vertically.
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
      float span=side*large*(1.-tether)*(1.-signage)*(1.-girder*.87)*(1.-ivory*.984)*(1.-.872*office);
      #ifdef SW_CASTING
        // These finishes sit on actual conduits. A second image of a
        // pipe bank projected over them would also waste a texture unit.
        float service=0.;
      #else
        float service=span*(.181+.805*interrupted)*(.55+.45*detail);
      #endif
      service*=.69+.31*(1.-smoothstep(.284,.47,leg));
      float concrete=smoothstep(14.,104.,spread)*clamp(.13+.81*ivory+.65*steelDeck,0.,1.);
      concrete*=(1.-.94*lacquer)*(1.-.83*office)*(1.-.93*signage)*(1.-girder*.61);
      #ifdef USE_BATCHING
        float grate=0.;
        concrete=0.;
      #else
        float grate=smoothstep(8.,32.,spread)*(1.-casing*.87)*(1.-.85*service)*(1.-signage);
      #endif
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
      float rust=smoothstep(.23,.84,.64*stain.r+.23*stain.g+.53*stain.b);
      float salt=1.-smoothstep(0.,126.,millPoint.y);
      float runoff=clamp(.54*stain.r+.48*stain.g-.126+.167*salt,0.,1.);
      float pale=smoothstep(.05,.18,max(0.,enamel)+.018*grit+.099*edge);
      float strip=abs(fract(metre.y/36.1+.049*serial)-.5);
      float course=1.-smoothstep(.009,.025+proximity*.017,strip);
      float sidePier=smoothstep(.245,.334,leg)*(1.-smoothstep(.424,.488,leg));
      float drained=smoothstep(.23,.65,stain.g)*sidePier;
      float plateLight=.921+.107*steel.r;
      float film=clamp(max(portRain.z,portRain.x),0.,1.)*(.36+.64*max(skinNormal.y,0.));
      float deposits=clamp(.43*runoff+.16*rust+salt*.15+.51*max(-enamel,0.),0.,1.);
      float spall=max(stain.b,smoothstep(.031,.104,panel.r-panel.b+.035*salt+.028*rust));
      float grain=clamp(enamel*1.91+grit*.76+brick*concrete*.78,-.71,.59);
      #ifdef USE_BATCHING
        grain*=.57;
      #endif
      float materialGloss=(.22+.73*steel.b)*(1.-.79*concrete);
      float worn=clamp(.33*pale+.44*edge+.031*stain.b,0.,1.)*(1.-.7*concrete);
      // Use neutral, salt-bleached faces. The iron oxide is left on
      // service stripes, drains and exposed primer, never on an entire bay.
      // Gravity streaks are coherent through the changing shield course.
      // Runoff gathers under the recesses, breaks up on the rubbed lip.
      float catchment=step(.5,side)*smoothstep(.374,.439,leg)*(1.-smoothstep(.46,.49,leg));
      float patina=smoothstep(.417,.846,stain.g*.753+stain.r*.31+.169*back-.19*scar+.22*catchment);
      float eroded=side*(.173+.827*detail)*patina;
      vec3 weathering=mix(vec3(1.092,1.105,1.13),vec3(.37,.329,.271),deposits*.927);
      weathering*=mix(vec3(1.),vec3(.571,.464,.356),eroded*.86);
      float ochre=smoothstep(.16,.56,lacquer);
      vec3 calm=mix(vec3(.761,.868,.948),vec3(1.062,1.028,.943),smoothstep(.12,.473,luma));
      vec3 colorCode=luma*calm;
      #ifdef SW_CASTING
        float stockHue=fract(serial*8.7);
        colorCode*=mix(vec3(.809,.883,.944),vec3(1.11,1.093,1.057),stockHue);
        colorCode=mix(colorCode,alloy,.41);
        colorCode+=vec3(.013,.018,.024)*(1.-casing);
      #endif
      colorCode=mix(colorCode,mix(vec3(.203,.089,.043),vec3(.329,.184,.097),ivory),ochre*.86);
      colorCode=mix(colorCode,vec3(.303,.305,.273),signage);
      colorCode*=mix(.87,1.087,fract(.17+11.35*serial));
      vec3 steelBody=mix(colorCode,vec3(.261,.268,.258),worn*.242*detail);
      steelBody*=max(.24,1.+.88*grain)*plateLight*weathering;
      steelBody=mix(steelBody,steelBody*vec3(.66,.43,.271),spall*.69);
      vec3 hard=mix(vec3(.179,.194,.187),colorCode,.724);
      float wallWear=smoothstep(.481,.79,stain.g*.75+stain.r*.34+.165*course);
      float tide=smoothstep(.45,.94,salt+.15*(stain.r-.5));
      hard*=max(.183,1.+brick*3.806+enamel*.19)*weathering*(1.-wallWear*.351);
      hard*=mix(vec3(1.),vec3(.296,.381,.316),.78*tide);
      vec3 finish=mix(steelBody,hard,concrete);
      if(skinNormal.w>1.5)finish*=vec3(.633,.69,.76);
      vec3 wells=(.021+.933*colorCode)*max(vec3(.057),recess*3.62-.044);
      wells*=vec3(.79,.892,1.021);
      float grease=.64+.54*steel.r;
      finish=mix(finish,wells*grease,grate*.73);
      vec3 shafts=stacks*(.305+2.526*stacks);
      shafts*=mix(vec3(.106,.119,.125),colorCode,.593)*weathering;
      shafts*=1.-drained*.36;
      shafts*=clamp(.912+.64*grain+.31*manifold,.44,1.2);
      finish=mix(finish,shafts,service);
      finish*=1.-.479*service*bayShadow;
      finish*=1.-.134*drained*bulk;
      finish*=1.-.238*bulk*course*detail;
      finish*=.84+.16*faceSeal;
      vec2 enamelUV=abs(millUV-.5);
      float safety=signage*step(130.,size.x)*smoothstep(.336,.34,enamelUV.x)*(1.-smoothstep(.452,.459,enamelUV.x));
      finish=mix(finish,finish*vec3(1.29,.496,.148),safety*(.812-.37*spall));
      finish=mix(finish,vec3(.027,.04,.043)*(.86+.56*grain),ID*(.936-.33*spall));
      ${shiftCladding}
      float skinFloor=clamp(.172+1.03*skins.z*skins.z+skins.z*.393,.051,1.34);
      float pressedWeight=relief*mix(.784,.877,well);
      finish*=mix(1.,skinFloor*(1.-.32*back),pressedWeight);
      finish+=vec3(.016,.021,.026)*well*(.18+.51*detail+.31*millSun)*(.486+skins.z);
      finish=mix(finish,finish*1.31+vec3(.013,.018,.019),scar*detail*(1.-crease));
      finish*=1.-.131*crease*deposits;
      float indicator=smoothstep(.31,.66,lacquer)*side*smoothstep(2.1,6.1,size.y)*(1.-smoothstep(13.,21.,size.y));
      float bars=abs(fract((metre.x+.55*metre.y)*.138)-.5);
      float quiet=smoothstep(.039,.25,abs(metre.x/max(1.,size.x)));
      float warning=indicator*(1.-smoothstep(.188,.239,bars))*detail*quiet;
      finish=mix(finish,finish*vec3(.199,.252,.263),warning*.81);
      if(tether>.5){
        float wires=.82+.201*rise*strand+.152*grain-.456*core*strand;
        vec3 strandColour=mix(vec3(.086,.104,.123),vec3(.337,.341,.315),smoothstep(.056,.273,luma));
        vec3 collar=vec3(.393,.373,.319)*(.561+.27*grain);
        finish=mix(strandColour*wires,collar,binding)*weathering;
      }
      // Contact lands are in metres and run continuously through every
      // pier. Only the bolted plinth repeats at the expansion joints.
      float guide=0.,burnished=0.,teeth=0.,trackRelief=0.;
      if(band>6.5&&band<7.5&&skinNormal.y>.9){
        guide=1.;
        float transverse=abs(metre.y);
        float blur=clamp(proximity,.012,.7);
        float joint=abs(mod(metre.x+8.17,16.34)-8.17);
        float clipPitch=abs(mod(metre.x+.827,1.654)-.827);
        float bed=1.-smoothstep(3.231-blur,3.281+blur,transverse);
        float wash=1.-smoothstep(.414-blur,.523+blur,abs(transverse-2.951));
        float runner=1.-smoothstep(.212-blur,.256+blur,abs(transverse-2.946));
        float ridge=1.-smoothstep(.048-blur,.078+blur,abs(transverse-3.487));
        float bolt=1.-smoothstep(.124-blur,.171+blur,length(vec2(clipPitch,transverse-3.733)));
        float pad=1.-smoothstep(.166-blur,.214+blur,abs(clipPitch-.55));
        float notch=1.-smoothstep(.03-blur,.08+blur,joint);
        float comb=1.-smoothstep(1.62-blur,1.69+blur,transverse);
        float gutter=1.-smoothstep(.134-blur,.21+blur,abs(transverse-2.084));
        float paint=(1.-smoothstep(.026-blur,.081+blur,abs(transverse-size.y*.5+.42)))*step(8.15,size.y);
        float stripe=1.-smoothstep(.12,.51,abs(joint-4.17));
        vec3 laid=finish*(.29+.41*bed+.64*ridge)*(.867+.263*grain);
        laid=mix(laid,vec3(.051,.069,.083)*(.61+.748*pad),comb);
        laid=mix(laid,vec3(.012,.016,.024),gutter*.91);
        laid=mix(laid,vec3(.203,.227,.241)*(.67+.38*grain),wash);
        laid=mix(laid,vec3(.39,.431,.458)*(.84+.16*grain),runner);
        laid+=vec3(.281,.302,.31)*bolt*detail;
        laid=mix(laid,vec3(.511,.257,.069),paint*(.39+.5*stripe)*detail);
        finish=laid*(1.-notch*detail*.62);
        trackRelief=(.048*bed+.073*runner+.037*wash+.053*bolt-.166*gutter-.067*pad*comb-.082*notch)*detail;
        burnished=runner;
        teeth=comb;
        tangent*=.193;
      }
      // The cooling shoe has seven horizontal outlets on each cheek
      // and two vertical risers. Only the slits radiate. The lid, returns,
      // bolts and saddles remain opaque even when the hearth is at load.
      float outlet=0.;
      #ifdef SW_CASTING
      if(band>3.5&&band<4.5) {
        float horiz=step(18.,abs(millUV.x));
        float u=mix(millUV.y+24.,abs(millUV.x)-46.,horiz);
        float v=mix(abs(millUV.x)-4.,mod(millUV.y+24.65,7.3)-3.65,horiz);
        float falloff=mix(1.,.465,horiz);
        float plates=mix(8.3125,2.75,horiz);
        float joint=abs(mod(u+.5*plates,plates)-.5*plates);
        float w=clamp(proximity*.55,.016,.72);
        float collar=1.-smoothstep(.076-w,.179+w,joint/plates);
        float opening=1.-smoothstep(.49-w,.617+w,abs(v)/falloff);
        float hot=1.-smoothstep(.16-w,.31+w,abs(v)/falloff);
        float gap=1.-smoothstep(.052-w,.084+w,abs((fract(u*.91)-.5)));
        float lip=1.-smoothstep(.012-w,.074+w,abs(abs(v)/falloff-.767));
        float nearSeal=1.-smoothstep(.23,1.18,proximity);
        float ribbed=opening*.47+.611*hot;
        float visible=mix(.258,ribbed*(1.-.96*collar)*(1.-.51*gap),nearSeal);
        outlet=visible*clamp(millFire,0.,1.)*(.477+.36*grain);
        finish=vec3(.127,.144,.151)*(.81+.27*grain)*(.52+.98*lip+.22*collar-.39*opening);
        windowBar+=nearSeal*(.35*collar+.182*lip-.29*opening);
        phosphor=0.;
      }
      #endif
      ${apronLamps}
      diffuseColor.rgb=mix(max(vec3(.001),finish)*(1.-.286*film),alloy,phosphor);
      // The full harbour already occupies sixteen fragment samplers.
      // Read the scratches and broken enamel from the existing detail
      // plate. Reuse this exact mask for colour, normal, metal and gloss.
      float clinker=concrete*(1.-service);
      float paintSkin=(1.-glazing)*(1.-phosphor)*(1.-windowMask);
      float flake=smoothstep(.049,.183,grit+.14*edge+.09*scar-.047*runoff);
      float exposedSteel=clamp(.65*flake+.26*worn,0.,1.)*paintSkin*(1.-clinker)*(1.-.76*rust);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.399,.406,.402)*(.83+grain*.71),exposedSteel*.54);
      vec3 kilnBase=diffuseColor.rgb;
      float highSpot=smoothstep(.056,.25,bright);
      float polish=mix(.32+.33*worn,.03,concrete);
      polish=mix(polish,.34+.154*highSpot,service);
      float portOpen=pow(portVisibility(millPoint,normalize(skinNormal.xyz)),1.53);
      float heightFine=.043*enamel+.064*brick*concrete+.009*grit-.001*stain.b;
      #ifdef SW_CASTING
        heightFine*=.38;
      #endif
      float heightBroad=.19*faceSeal-.13*bulk*course+.184*windowBar-.119*glazing;
      float heightField=heightFine*nearFace+heightBroad*detail;
      heightField+=mix(.14*manifold*grate,.52*(bright-.431),service)*detail;
      heightField*=1.-phosphor;
      heightField=mix(heightField,.071*binding+strand*(.082*rise-.051*core),tether);
      heightField+=trackRelief+.026*nearFace*paintSkin*(grit-.52*flake);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.68-.43*materialGloss+.141*runoff-windowMask*.32-.096*grain+.138*stain.b,.16,.92);
      roughnessFactor=mix(roughnessFactor,.742,concrete*(1.-service));
      roughnessFactor=clamp(roughnessFactor+.15*back-.176*scar-.049*ivory,.191,.92);
      #ifdef SW_CASTING
        roughnessFactor=clamp(roughnessFactor+.008+.122*patina,.281,.821);
      #endif
      #ifdef USE_BATCHING
        roughnessFactor=mix(roughnessFactor,.573,.48);
      #endif
      roughnessFactor=mix(roughnessFactor,.389+.097*patina-.088*binding,tether);
      roughnessFactor=mix(roughnessFactor,.221+.089*runoff,film);
      roughnessFactor=mix(roughnessFactor,.519-.28*burnished+.121*teeth,guide);
      roughnessFactor=clamp(roughnessFactor+paintSkin*(.15*clinker+.12*deposits
                             -.24*exposedSteel-.174*grit)*(1.-film),.158,.963);
    `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
      #include <metalnessmap_fragment>
      metalnessFactor=mix(clamp(polish+.119*well+.214*scar,.021,.74),.591,tether);
      metalnessFactor=mix(metalnessFactor,.48+.31*burnished,guide);
      float conductor=smoothstep(.22,.7,metalnessFactor)*(1.-clinker)*(1.-.57*rust);
      metalnessFactor=mix(metalnessFactor,mix(conductor,.92,exposedSteel),paintSkin);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      // Surface gradient in view space. Perspective filtering weakens
      // millimetre seams before they can sparkle at cruising speed.
      normal=sheetRelief(normal,-vViewPosition,heightField);
      vec3 grooves=tangent.x*xAxis+tangent.y*yAxis;
      float magnitude=dot(tangent,tangent);
      float bevel=sqrt(max(.149,1.-magnitude));
      vec3 sculpt=normalize(normal*bevel+grooves*.921);
      normal=mix(normal,sculpt,(1.-smoothstep(.31,1.35,proximity))*.92);
      normal=normalize(mix(normal,outN,.95*glazing));
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 worldN=inverseTransformDirection(normal,viewMatrix);
      vec3 skyRay=inverseTransformDirection(reflect(-(isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition)),normal),viewMatrix);
      float fresnel=pow(max(0.,1.-abs(dot((isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition)),normal))),4.);
      float sheen=mix(.024,.293,fresnel)*smoothstep(-.32,.5,skyRay.y);
      // The covered yard has relatively little view of the sky. On the
      // outside of the truss the ocean remains a large blue reflector.
      vec3 offset=millPoint-vec3(0.,1000.,-3260.);
      float under=(1.-smoothstep(580.,1310.,length(offset.xz)))*(1.-smoothstep(-220.,-70.,offset.y));
      float inside=1.-smoothstep(380.,852.,length(offset.xz));
      float shaded=1.-smoothstep(-.32,.89,worldN.y);
      float indirect=clamp(1.-.25*shaded-.19*under-.11*inside,.31,1.);
      float traced=clamp(dot(reflectedLight.directDiffuse,vec3(.333))/(.021+sheetLight(kilnBase)),0.,1.);
      float faces=mix(.147,1.,portOpen)*(1.-.47*back);
      vec3 lambert=reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular;
      outgoingLight-=lambert*(1.-faces)*.87;
      outgoingLight*=indirect*mix(vec3(.311,.378,.426),vec3(1.),sqrt(portOpen));
      float ambientOcclusion=faces*indirect;
      float sunset=1.-smoothstep(.029,.421,keyDir.y);
      float blueHour=.17+.83*millSun;
      vec3 skylight=vec3(.247,.469,.713)*blueHour*ambientOcclusion;
      float horizon=smoothstep(-.41,.47,worldN.y);
      outgoingLight+=kilnBase*skylight*(.128+.343*horizon)*(.68+.58*sunset);
      outgoingLight*=mix(vec3(.861,.904,.971),vec3(1.197,1.163,1.136),smoothstep(.029,.249,traced));
      outgoingLight+=kilnBase*(.051+.147*max(0.,-worldN.y))*vec3(.38,.64,.76)*millSun*faces;
      vec3 roomTone=vec3(.21,.32,.449)*(.096+.737*millSun+.16*sunset);
      outgoingLight+=roomTone*(.081*well+.075*service)*portOpen*(.198+.71*skins.z);
      vec3 skyTint=mix(vec3(.211,.362,.45),vec3(.599,.684,.721),1.-abs(skyRay.y));
      vec3 officeShade=mix(vec3(.085,.141,.189),skyTint,smoothstep(.02,.068,skyRay.y));
      outgoingLight+=officeShade*glazing*ambientOcclusion*(.013+.178*fresnel)*blueHour;
      outgoingLight+=skyTint*sheen*(.024+millSun)*(.074+steel.b)*ambientOcclusion*(.93-.642*concrete);
      float keyDot=clamp(dot(skyRay,keyDir),0.,1.);
      float keyLight=pow(keyDot,24.)*.16+pow(keyDot,150.)*.76;
      float daylight=mix(.052,1.,smoothstep(.021,.253,traced));
      vec3 lowSun=mix(vec3(.955,.898,.745),vec3(1.,.535,.261),sunset);
      // Thin warm bounce from the low horizon, attenuated behind beams.
      float raking=pow(max(0.,dot(skyRay.xz,keyDir.xz)),6.);
      float bandLight=exp(-abs(skyRay.y-.06)*5.1);
      float horizonGlint=bandLight*(.09+1.021*raking)*(.291+1.37*fresnel+scar*.296);
      outgoingLight+=lowSun*horizonGlint*millSun*faces*(1.-.89*roughnessFactor)*(.24+.76*sunset);
      outgoingLight+=vec3(1.,.84,.59)*millSun*keyLight*indirect*steel.b*(.092+fresnel)*daylight;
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
      outgoingLight+=pool*(kilnBase*.79+.014*spec)*(.21+.87*(1.-millSun));
      float bayLamp=smoothstep(.739,.9,bright)*service*(.063+.146*(1.-millSun));
      vec2 serialDeck=floor((metre*vec2(.281,.221)+vec2(.12,serial))/vec2(29.,4.));
      float neighbourhood=fract(dot(serialDeck,vec2(.683,.6468))+serial*12.35);
      float lampMix=smoothstep(.452,.668,fract(millWall.w*17.31+.58*neighbourhood));
      vec3 windows=mix(vec3(1.,.537,.223),vec3(.467,.756,1.),lampMix);
      outgoingLight+=bayLamp*windows*(.42+.58*millLoad);
      if(glazing>.003) {
        vec3 sky=localNormal*skyRay;
        float coat=.038+.42*fresnel;
        vec3 tint=mix(vec3(.31,.56,.686),vec3(.881,.712,.612),horizonGlint);
        vec3 glaze=tint*skyTint*blueHour*(.11+.71*smoothstep(-.17,.36,skyRay.y));
        vec3 echo=portMirror(millPoint,localNormal*worldN,sky,glaze);
        outgoingLight+=glazing*coat*echo*(.86+.57*wetDock);
      }
      outgoingLight+=roomLight+wetSill+warningLight;
      // Seventeen upward reflectors under the stencil. Their cones
      // overlap as the wall rises. Leave dark sectors behind each airlock.
      if(signage>.5&&size.x>130.) {
        float x=metre.x*194.88/size.x;
        float y=metre.y+size.y*.5+4.47;
        float s=abs(fract((x-1.529)/11.2+.5)-.5)*11.2;
        float spread=1.287+y*.258;
        float cut=1.-smoothstep(89.,96.,abs(x));
        float hot=exp2(-1.43*s*s/(spread*spread));
        float farLamp=(.37+.57*hot)*exp(-.023*y);
        float rimLamp=hot*4.1/(1.+.007*y*y);
        float k=(.093+.91*(1.-millSun))*(.71+.29*millLoad);
        vec3 cool=vec3(.613,.811,1.);
        outgoingLight+=kilnBase*cool*cut*k*(farLamp*.67+rimLamp*.41)*(.95-.36*patina);
        outgoingLight*=1.-.58*smoothstep(112.,121.,y);
      }
      #ifdef USE_BATCHING
        if(apron.w<-1.5){
          // In the carriage frame the blue uphill and amber downhill
          // headlamps live on the cab. The container cars carry four
          // recessed work lights and the tankers two pairs of markers.
          float row=-apron.w;
          vec2 p=abs(apron.xy);
          vec3 lamp;
          if(row<3.5){
            float d=length(vec2(apron.y-6.76,max(0.,p.x-4.31)));
            float side=length(vec2(max(0.,abs(apron.y-4.46)-.85),p.x-6.21));
            float pool=.76/(1.+d*d*1.38)+.63/(1.+side*side*1.98);
            lamp=mix(vec3(.317,.682,1.),vec3(1.,.328,.057),step(2.5,row))*pool;
            float foot=length(vec2(apron.y+8.26,max(0.,abs(p.x-3.8)-1.67)));
            lamp+=vec3(1.,.631,.219)*(.423/(1.+foot*foot*2.46));
          }else{
            vec2 origin=row<4.5?vec2(6.81,11.21):vec2(4.33,10.61);
            float d=length(vec2(max(0.,abs(p.x-origin.x)-(row<4.5?.83:1.66)),p.y-origin.y));
            lamp=vec3(1.,.537,.156)*(.518/(1.+d*d*1.8));
          }
          outgoingLight+=lamp*smoothstep(6.1,8.71,apron.z)*(.073+kilnBase*1.62)*(1.-.71*phosphor);
        }
        if(apron.w>.5) {
          // Warm working lights over the two pressure doors light the
          // rail and floor. Cold pools belong to the stencil floodlights.
          vec3 toDoor=vec3(83.-abs(apron.x),3.41-apron.y,-2.03-apron.z);
          float doorLight=3.21/(1.+.29*dot(toDoor*vec3(.56,.86,1.),toDoor));
          float lamp=abs(fract((apron.x-1.529)/11.2+.5)-.5)*11.2;
          float fall=lamp*lamp+.92*apron.y*apron.y+pow(abs(1.+apron.z),2.);
          float upward=.689+.29*skinNormal.y;
          vec3 spill=vec3(1.,.577,.293)*doorLight+vec3(.428,.755,1.)*.94/(1.+fall);
          outgoingLight+=spill*upward*(.036+kilnBase*1.58)*(.209+.87*(1.-millSun));
        }
      #endif
      outgoingLight*=1.-.18*ID;
      outgoingLight+=vec3(1.,.194,.026)*outlet;
      if(phosphor>.5) {
        float glow=band<2.5?1.:band<3.5?millLoad:millFire;
        float grille=smoothstep(.9,6.6,spread);
        vec2 vent=fract((metre+size*.5)*vec2(.24,.54));
        float gap=step(.129,vent.x)*step(.071,vent.y);
        float lampField=mix(.813,gap,detail*.91);
        float aperture=mix(.231,1.,smoothstep(.142,.319,shoulder/max(1.,spread)));
        lampField*=aperture;
        float socket=smoothstep(.81,2.38,shoulder);
        float reflectionMask=mix(.833,.11+.78*lampField+.091*socket+.129*grain,grille);
        vec3 lens=mix(kilnBase,kilnBase*vec3(1.194,.733,.55),step(3.5,band));
        outgoingLight*=reflectionMask;
        outgoingLight+=lens*glow*(band>3.5?1.84:1.16)*reflectionMask;
      }
      if(guide>.5){
        float shadeTrack=1.,entry=0.;
        vec3 bounceTrack=vec3(0.);
        for(int i=0;i<4;i++){
          vec4 track=swRailRows[i];
          vec3 over=millPoint-track.xyz;
          float ingress=abs(over.x)-track.w;
          if(abs(over.y)<.17&&abs(over.z)<59.&&ingress<256.){
            bool uphill=over.z>0.;
            vec2 units=uphill?swRoads[i].xy:swRoads[i].zw;
            vec2 separation=millPoint.x-units;
            float delta=(abs(separation.x)<abs(separation.y)?separation.x:separation.y)*(uphill?1.:-1.);
            shadeTrack=.219+.781*smoothstep(42.,51.,abs(delta));
            entry=smoothstep(-5.,37.,ingress);
            float pool=exp2(-.163*abs(delta-56.))*smoothstep(43.,52.,delta);
            float tail=exp2(-.29*abs(delta+51.))*smoothstep(43.,49.,-delta);
            float lampRay=exp2(-1.19*abs(abs(metre.y)-3.891));
            float streak=.31+.71*burnished+.68*lampRay-.23*teeth;
            bounceTrack=(.248*vec3(.594,.787,1.)*pool+.183*vec3(1.,.278,.071)*tail)*streak;
            bounceTrack+=vec3(.036,.074,.116)*exp2(-.103*abs(ingress-9.))*(.17+burnished);
          }
        }
        outgoingLight=mix((outgoingLight+bounceTrack)*shadeTrack,vec3(.001,.0013,.0016),entry);
      }
      #include <opaque_fragment>
    `,
        )
        .replace('#include <fog_fragment>', survey ? '#include <fog_fragment>' : portHaze)
    if (!survey) fadeSunShadow(s)
  }
  return {
    mat,
    shared,
    dispose() {
      mat.dispose()
      mark.dispose()
      shared.portMask.value?.dispose()
      shared.yardFlux.value?.dispose()
    },
  }
}
