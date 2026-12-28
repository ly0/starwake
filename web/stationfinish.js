// Sunlit ceramic, working decks, and the seams of the loading bays share
// the metres used in the station mesh. On the turned hulls swCourse
// remains continuous across a ring of facets.
import { vacuumSkin } from './orbitfinish.js'
import { arcadeTools } from './arcades.js'

export const claddingTools =
  vacuumSkin +
  `
uniform sampler2D swQuarters;
uniform vec3 swCabins;
uniform float swPier;
` +
  arcadeTools

export const stationLayer = `
  vec2 wall=vNormalMapUv*512.;
  float repeatCode=fract(dot(floor(leafSpan*8.),vec2(.38517,.10913))+.561*swPier);
  vec2 continuous=swCourse*vec2(32100.,17550.);
  float serial=mix(repeatCode,fract(.314*coating+swPier),formed);
  serial=fract(serial+panelId*(1.-step(.93,swPier))*(1.-formed));
  vec2 zoneUV=mix(wall,continuous,formed);
  float perPixel=max(.01,max(length(dFdx(zoneUV)),length(dFdy(zoneUV))));
  float nearSheet=1.-smoothstep(12.,57.,perPixel);
  float ceramic=clamp(porcelain+smoothstep(.062,.46,sheetLight(cleanPaint))-.45*shadowWell,0.,1.);
  float plateScale=mix(392.,978.,serial)*mix(1.,.478,step(.93,swPier));
  Shield blanket=thermalPanels(zoneUV,serial,ceramic,plateScale);
  float armoured=1.-(.867-.77*nearSheet)*glass-.89*slit;
  float serviceWeight=(.887+.095*ceramic)*clamp(armoured,.06,1.)*min(1.,swSheets.x+swSheets.y);
  serviceWeight*=1.-.938*conservatory;
  serviceWeight*=1.-.47*gilding;
  serviceWeight*=1.-.42*formed;
  #ifdef SW_BEDROCK
    serviceWeight*=1.-rock;
  #endif

  // The old district lights describe whole city blocks. Let them act
  // only as the distant average of an inhabited wall. At closer range
  // both the lights and their housings come from the same section.
  float gate=step(.93,swPier);
  float detailWeight=1.-smoothstep(3.41,13.1,perPixel);
  vec2 along=faceAxis((leafUV-.5)*leafSpan,leafShade.zw);
  vec2 span=abs(faceAxis(leafSpan,leafShade.zw));
  vec2 ds=dFdx(along),dt=dFdy(along);
  vec2 footprint=max(vec2(.025),abs(ds)+abs(dt));
  vec3 towardEye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
  vec3 eye=tangentRay(dFdx(-vViewPosition),dFdy(-vViewPosition),ds,dt,towardEye);
  vec3 localSun=tangentRay(dFdx(yardPoint),dFdy(yardPoint),ds,dt,sourceLocal);
  float front=dot(yardNormal,sourceLocal);
  float occupied=deck*swCabins.x;
  float portPlate=(1.-gate)*(1.-formed)*pressedSurface*min(1.,swSheets.x+swSheets.y);
  float distanceFade=smoothstep(5.,38.,perPixel);
  float shutOld=portPlate*(1.-(.449+.271*occupied)*distanceFade);
  vec2 run=faceAxis(wall,leafShade.zw)/vec2(607.,161.);
  run.x+=.255*floor(run.y);
  float zone=flightSalt(floor(run)+floor(serial*93.));
  vec3 bulbs=vec3(0.);

  // Smaller replaceable strips and radiator fins sit between the wider
  // fields of the colour scheme. Derivatives are taken on the uncut run.
  vec3 cap=vec3(.581),trunk=vec3(.231);
  vec2 fineX=dFdx(zoneUV),fineY=dFdy(zoneUV);
  if(nearSheet>0.&&swSheets.x>.5)
    cap=textureGrad(swShield,zoneUV/145.+serial,fineX/145.,fineY/145.).rgb;
  if(detailWeight>0.&&swSheets.y>.5)
    trunk=textureGrad(swBelly,zoneUV/48.73+vec2(serial,.277),fineX/48.73,fineY/48.73).rgb;
  float panelGrain=(sheetLight(cap)-.581)*nearSheet;
  float depthGrain=(sheetLight(trunk)-.231)*detailWeight;
  float panelValue=panelGrain*1.659+depthGrain*.961;
  float recessAO=clamp(1.+panelValue,.239,1.488);
  float wide=step(.93,swPier);
  vec3 pigment=mix(vec3(.697,.792,.924),vec3(1.023,1.034,1.012),ceramic);
  float rust=smoothstep(.084,.181,cleanPaint.r-cleanPaint.b);
  pigment=mix(pigment,vec3(1.021,.896,.812),rust*.92);
  pigment=mix(pigment,vec3(.851,.956,1.113),shadowWell);
  pigment*=mix(1.,.843,wide);
  vec3 baseLayer=diffuseColor.rgb;
  vec3 jacket=baseLayer*blanket.finish*pigment*recessAO;
  jacket+=blanket.foil*vec3(.051,.056,.064);
  jacket*=1.-.293*blanket.well;
  float reinforce=smoothstep(.21,.474,flightSalt(floor(zoneUV/vec2(703.,283.))));
  float section=.594+.521*reinforce;
  jacket*=mix(1.,section,(1.-formed)*(.47+.53*nearSheet));
  diffuseColor.rgb=mix(baseLayer,jacket,serviceWeight);
  vec3 bluePlate=vec3(.547,.687,.872);
  vec3 neutral=vec3(.886,.932,.943);
  float unpainted=1.-smoothstep(.055,.123,cleanPaint.r-cleanPaint.b);
  vec3 undercoat=mix(bluePlate,neutral,ceramic);
  diffuseColor.rgb*=mix(vec3(1.),undercoat,unpainted*(1.-.89*formed)*.81);
  diffuseColor.rgb*=1.-.144*(1.-formed)*serviceWeight;
  float workLamp=swSheets.y*step(.67,zone)*step(.865,flightSalt(floor(zoneUV/vec2(37.,3.71))));
  float line=abs(fract(zoneUV.y/54.)-.5);
  float track=(1.-smoothstep(.009,.023+perPixel*.012,line))*(1.-smoothstep(1.56,7.11,perPixel));
  bulbs+=track*workLamp*serviceWeight*vec3(.847,.619,.338);
  shelter*=1.-.319*serviceWeight*blanket.well;
  float emboss=serviceWeight*(blanket.height+.261*panelGrain+.083*depthGrain);
  float glossChange=0.;
  float inWell=0.;
  if(portPlate>.001){
    Bay bay=visitBay(along,span,footprint,eye,localSun,front,ds,dt,serial,occupied,cleanPaint,
                    sheetLight(blanket.finish),sheetLight(trunk),panelGrain,depthGrain);
    float panel=portPlate*(.723-.31*distanceFade+.045*detailWeight+.214*bay.depth);
    diffuseColor.rgb=mix(diffuseColor.rgb,bay.metal,panel);
    glass=mix(glass,bay.glass,portPlate);
    bulbs=mix(bulbs,bay.lamps+bulbs*(1.-bay.depth)*.29,portPlate);
    shelter*=mix(1.,bay.occlusion,portPlate);
    glossChange=bay.polish*portPlate;
    inWell=bay.depth*portPlate;
    emboss=mix(emboss,bay.height+.719*blanket.height,panel);
    serviceWeight=max(serviceWeight,panel*.81);
  }
  exposed*=1.-.927*portPlate;
  bevel*=1.-portPlate;
`

// Let the painted side roll gently into the white point. The optic's
// separate solar-disc measuring marks are composited after this step.
export const reflectance = `
    // Reflected sunlight belongs to the exposed edge. A shadowed
    // cavity should not inherit the grazing highlight of its cover.
    outgoingLight-=starTint*rim*lit*1.63*portPlate*(.54+.407*inWell);
    outgoingLight=max(vec3(.0),outgoingLight);
    vec3 rimSteel=vec3(.058,.097,.147)*rim;
    outgoingLight+=portPlate*shelter*(1.-inWell)*(.54*rimSteel+.051*diffuseColor.rgb);
    outgoingLight*=1.-.174*inWell;
    vec3 broad=outgoingLight;
    float peak=max(broad.r,max(broad.g,broad.b));
    float shoulder=max(0.,peak-.475);
    float mappedPeak=.475+shoulder/(1.+2.104*shoulder);
    outgoingLight*=mix(1.,min(1.,mappedPeak/max(.001,peak)),max(.663*formed,.991*serviceWeight));
`
