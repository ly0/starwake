// Sunlit ceramic, working decks, and the seams of the loading bays share
// the metres used in the station mesh. On the turned hulls swCourse
// remains continuous across a ring of facets.
import { vacuumSkin } from './orbitfinish.js'

export const claddingTools =
  vacuumSkin +
  `
uniform sampler2D swQuarters;
uniform vec3 swCabins;
uniform float swPier;
`

export const stationLayer = `
  vec2 wall=vNormalMapUv*512.;
  float repeatCode=fract(dot(floor(leafSpan*8.),vec2(.38517,.10913))+.561*swPier);
  vec2 continuous=swCourse*vec2(32100.,17550.);
  float serial=mix(repeatCode,fract(.314*coating+swPier),formed);
  vec2 zoneUV=mix(wall,continuous,formed);
  float perPixel=max(.01,max(length(dFdx(zoneUV)),length(dFdy(zoneUV))));
  float tallDeck=smoothstep(27.,118.,rib);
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

  // Exposed rails and thermal blankets are the large scale. Above the
  // shutters one storey is about seven metres high. Project the cabins
  // on inhabited deck faces only. The dark windows are in the sheet.
  // Orient habitable rows along the span. Celestial up may point
  // across U on one wall and against V on the opposite side of a pier.
  vec2 upwards=leafShade.zw;
  vec2 elevation=vec2(dot(wall,vec2(upwards.y,-upwards.x)),dot(wall,upwards));
  vec2 cabinUV=elevation/vec2(145.,139.)+serial;
  vec2 run=elevation/vec2(607.,161.);
  vec2 foot=max(fwidth(run),vec2(.00001));
  run.x+=.255*floor(run.y);
  vec2 districts=floor(run);
  float zone=flightSalt(districts+floor(serial*93.));
  float blockType=flightSalt(districts.yx*1.3+7.26);
  vec2 extent=vec2(.368+.099*zone,.192+.15*blockType);
  vec2 offset=fract(run)-.5;
  offset.y+=.229*(zone-.5);
  vec2 d=abs(offset);
  float notchDoor=max(0.,d.x-extent.x+.041);
  d.y+=notchDoor*2.96;
  vec2 edge=(extent-d)*vec2(607.,161.);
  vec2 aa=max(foot*vec2(607.,161.),vec2(.0001));
  float closeBy=1.-smoothstep(3.31,15.4,perPixel);
  float residential=deck*swCabins.x*tallDeck*(1.-formed);
  float districtWeight=residential*smoothstep(.145,.196,zone)*closeBy;
  float shutOld=(1.-smoothstep(5.,27.43,perPixel))*residential;
  vec2 ledge=smoothstep(-.54*aa,2.+.54*aa,edge);
  float shutters=districtWeight*ledge.x*ledge.y;
  float surround=min(edge.x,edge.y);
  float undercut=districtWeight*(1.-smoothstep(.53,3.9+perPixel*.68,abs(surround+1.1)));
  float riser=districtWeight*(1.-smoothstep(.39,2.13+perPixel*.87,abs(surround+5.38)));
  float railSeat=districtWeight*(1.-smoothstep(1.05,2.72+perPixel*.82,abs(surround+10.4)));
  float detailWeight=1.-smoothstep(3.41,13.1,perPixel);
  vec3 units=vec3(.511);
  float breadth=1.+.428*(zone-.5);
  vec2 ddx=dFdx(cabinUV)*breadth,ddy=dFdy(cabinUV)*breadth;
  vec2 imprint=cabinUV*breadth+vec2(.831*serial,.957*zone);
  vec2 projected=insideTray(elevation,vViewPosition,8.9)/vec2(145.,139.);
  imprint+=projected*detailWeight;
  if(shutters>.001)units=textureGrad(swQuarters,imprint,ddx,ddy).rgb;
  float faded=sheetLight(units);
  float ports=shutters*(1.-smoothstep(.074,.254,faded));
  float paintLine=smoothstep(.079,.172,units.r-units.g);
  vec2 aperture=floor(imprint*vec2(5.,18.));
  float warm=flightSalt(aperture);
  float occupied=step(.398,warm)*(.316+.785*flightSalt(floor(imprint*vec2(41.,18.))));
  vec3 bulbs=ports*occupied*mix(vec3(.453,1.153,1.85),vec3(2.12,.921,.331),step(.546,warm));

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
  // The old emissive district atlas resolves the city at a distance.
  // At plate range use the marked opening itself, not a bloom mask.
  vec3 shelterPaint=cleanPaint*(.552+.537*clamp(shelter,0.,1.));
  vec3 baseLayer=mix(diffuseColor.rgb,shelterPaint,shutOld*.997);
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
  bulbs+=track*workLamp*(1.-shutters)*serviceWeight*vec3(.847,.619,.338);
  vec3 quarters=mix(vec3(.217,.225,.231),cleanPaint*.831,.618);
  quarters*=clamp((units-.126)*2.032,.03,1.62);
  quarters=mix(quarters,vec3(.212,.038,.029),paintLine*.817);
  float floorBand=abs(fract(imprint.y*4.77)-.5);
  float inShadow=clamp(.19+.74*smoothstep(-2.,22.,surround)+.173*floorBand,.09,1.);
  diffuseColor.rgb=mix(diffuseColor.rgb,quarters*inShadow,shutters);
  diffuseColor.rgb*=max(.061,1.-undercut*.861-railSeat*.417);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.301,.329,.338),riser*.791);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006,.013,.023),ports);
  shelter*=1.-.319*serviceWeight*blanket.well;
  float emboss=serviceWeight*(blanket.height+.261*panelGrain+.083*depthGrain);
  emboss=mix(emboss,.591*(faded-.511)-.092*ports,shutters)-.74*undercut+.143*riser-.166*railSeat;
`

// Let the painted side roll gently into the white point. The optic's
// separate solar-disc measuring marks are composited after this step.
export const reflectance = `
    vec3 broad=outgoingLight;
    float peak=max(broad.r,max(broad.g,broad.b));
    float shoulder=max(0.,peak-.475);
    float mappedPeak=.475+shoulder/(1.+2.104*shoulder);
    outgoingLight*=mix(1.,min(1.,mappedPeak/max(.001,peak)),max(.663*formed,.991*serviceWeight));
`
