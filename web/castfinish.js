// The archived parts of a station may be a few metres wide or span an
// entire citadel. Apply the installed scale in local space. The material
// survives changes of viewpoint, including the exterior inspection lens.
import * as T from 'three'
import { stationStock } from './surfacestock.js'
import { vacuumSkin } from './orbitfinish.js'
import { fieldMetal } from './fieldmetal.js'
import { quayMetal } from './quaymetal.js'

const regions = {
  quay: `
    vec3 stockPoint=relief*swGauge.x;
    vec3 stockAxis=axis;
    vec3 dye=pigment;
    vec4 mixCode=glaze;
    float inhabitedZone=city;
    float enamel=1.;
    float ambient=cavity;
  `,
  site: `
    vec3 stockPoint=sitePoint*swGauge.x;
    vec3 stockAxis=axis;
    vec3 dye=pigment;
    vec4 mixCode=glaze;
    float inhabitedZone=0.;
    float enamel=1.;
    float ambient=ao;
  `,
  array: `
    vec3 stockPoint=skin*swGauge.x;
    vec3 stockAxis=direction;
    vec3 dye=alloy;
    vec4 mixCode=layer;
    float inhabitedZone=0.;
    float enamel=1.-dish*.916;
    float ambient=.31+.69*layer.w;
  `,
}
const exterior = `
    vec3 sideOf=abs(stockAxis);
    // The castings are Z up. Keep the storeys level and choose the
    // projection from the undeformed face, before the surface gradient.
    vec2 sheetPos=sideOf.z>max(sideOf.x,sideOf.y)?stockPoint.xy:
      sideOf.x>sideOf.y?stockPoint.yz:stockPoint.xz;
    float serial=fract(swGauge.z+.41*dot(dye,vec3(.23,.55,.87)));
    float pitch=swGauge.y*(.872+.312*serial);
    vec2 dx=dFdx(sheetPos),dy=dFdy(sheetPos);
    float dpp=max(.0001,max(length(dx),length(dy)));
    float tooth=1.-smoothstep(.16,.69,dpp/pitch);
    float detail=1.-smoothstep(2.9,14.3,dpp);
    float chalk=smoothstep(.043,.361,sheetLight(dye));
    float traffic=smoothstep(.023,.36,dye.r-dye.b);
    float curtain=step(.012,mixCode.z);
    float overhang=enamel*(1.-curtain)*min(1.,swSheets.x+swSheets.y);
    Shield shell=thermalPanels(sheetPos,serial,.117+.847*chalk,pitch);
    vec3 crack=vec3(.231);
    vec2 shelf=sheetPos/vec2(89.,57.)+serial;
    vec2 sx=dFdx(shelf),sy=dFdy(shelf);
    if(detail>0.&&swSheets.y>.5)
      crack=textureGrad(swBelly,shelf,sx,sy).rgb;
    float score=(sheetLight(crack)-.231)*detail;
    float reliefWeight=overhang*tooth;
    vec3 process=mix(vec3(.829,.914,1.071),vec3(1.078,1.024,.971),chalk);
    process=mix(process,vec3(1.129,.967,.832),traffic*.92);
    float exposed=min(1.,.21+.79*ambient);
    vec3 wall=mix(diffuseColor.rgb,dye*exposed,.43);
    vec3 leaf=wall*shell.finish*process*clamp(1.+1.43*score,.321,1.52);
    leaf+=shell.foil*vec3(.061,.071,.079)*exposed;
    leaf*=1.-shell.well*.361;
    // Retain the livery across thin strips. Blank dark areas behind
    // the habitable floors to reveal the inside face of the shutters.
    // Separate longitudinal service spines from working and sleeping
    // decks. Vary the number of consecutive floors behind a single seal.
    vec2 district=sheetPos/vec2(873.,428.)+vec2(.397,serial);
    float crewWing=flightSalt(floor(district)+vec2(31.,19.));
    float promenade=flightSalt(floor(district*.5)+61.2);
    vec2 moduleSize=vec2(218.+139.*step(.38,crewWing),71.+42.*floor(promenade*3.));
    vec2 coursePos=sheetPos/moduleSize+vec2(.397,serial);
    coursePos.x+=.216*floor(coursePos.y)*step(.733,promenade);
    vec2 field=floor(coursePos);
    float batch=flightSalt(field+swGauge.z*.167);
    vec2 clearance=(.5-abs(fract(coursePos)-.5))*moduleSize;
    clearance-=vec2(9.+17.*batch,12.+7.*flightSalt(field.yx+71.4));
    float edge=min(clearance.x,clearance.y);
    float outerDeck=1.-smoothstep(13.5,38.,dpp);
    float office=swCabins.x*smoothstep(.011,.419,inhabitedZone)*outerDeck;
    float seal=office*smoothstep(.074,.316,batch)*smoothstep(.079,.312,crewWing);
    float shutter=seal*smoothstep(-.54*dpp,1.9+.54*dpp,edge);
    float gasket=seal*(1.-smoothstep(.379,1.48+.51*dpp,abs(edge+1.17)));
    float rimBand=seal*(1.-smoothstep(.33,1.55+.51*dpp,abs(edge+4.3)));
    vec2 span=vec2(128.,143.);
    vec2 shift=insideTray(sheetPos,vViewPosition,6.2);
    vec2 rooms=(sheetPos+shift*detail)/span+vec2(batch*.82,.419*serial);
    vec3 cab=vec3(.524);
    if(shutter>.001)cab=textureGrad(swQuarters,rooms,dx/span,dy/span).rgb;
    float cabinet=sheetLight(cab);
    float transparentPanel=shutter*(1.-smoothstep(.087,.261,cabinet));
    float temperature=flightSalt(floor(rooms*vec2(5.,18.)));
    float floorPower=step(.384,temperature)*(.233+.932*flightSalt(floor(rooms*vec2(36.,18.))));
    vec3 fromInside=transparentPanel*floorPower*mix(vec3(1.93,.882,.291),vec3(.407,1.04,1.52),step(.773,temperature));
    // Aggregate a group of distant cabins into an illuminated gallery.
    // Their sub-pixel lamps must retain some energy through the mip chain.
    vec2 rayStep=sheetPos/vec2(48.,21.);
    vec2 footprint=max(fwidth(rayStep),vec2(.0001));
    vec2 along=abs(fract(rayStep)-.5);
    vec2 shelter=1.-smoothstep(vec2(.407,.134)-.58*footprint,vec2(.438,.221)+.54*footprint,along);
    shelter=mix(shelter,vec2(.82,.38),smoothstep(.48,1.13,footprint));
    vec2 tier=floor(rayStep);
    float strip=flightSalt(tier+floor(serial*11.));
    float cluster=flightSalt(floor(tier/vec2(5.,1.))+.2);
    float transit=smoothstep(.46,.65,cluster)*smoothstep(.19,.329,strip);
    float degree=smoothstep(1.27,5.8,dpp);
    float litDeck=shutter*degree*shelter.x*shelter.y*transit;
    fromInside=fromInside*(1.-degree)+litDeck*mix(vec3(.839,.477,.217),vec3(.249,.671,.917),step(.723,cluster));
    vec3 cityMetal=mix(leaf,dye*exposed*shell.finish,office*.519);
    cityMetal=mix(cityMetal,(cab*cab*.641+dye*.311)*exposed,shutter*.941);
    cityMetal*=1.-.73*gasket;
    cityMetal+=vec3(.269,.297,.318)*rimBand;
    vec2 lampTile=sheetPos/vec2(3.46,3.12);
    vec2 lensOffset=fract(lampTile)-.5;
    vec2 lampAA=max(fwidth(lampTile),vec2(.00001));
    vec2 glassCover=1.-smoothstep(.325-.52*lampAA,.439+.52*lampAA,abs(lensOffset));
    float hood=glassCover.x*glassCover.y;
    float hot=exp(-9.*dot(lensOffset,lensOffset));
    // A continuous navigation strip spans several independent banks.
    // Resolve low-current cells up close, circuit breakers farther out.
    vec2 rail=lampTile/vec2(8.,5.);
    vec2 railFreq=lampAA/vec2(8.,5.);
    vec2 trim=abs(fract(rail)-.5);
    vec2 retainer=1.-smoothstep(.387-.491*railFreq,.443+.48*railFreq,trim);
    retainer=mix(retainer,vec2(.817),smoothstep(.35,.966,railFreq));
    float fineLamp=1.-smoothstep(.33,1.48,dpp);
    float baffle=mix(.581,.087+hood*(.786+.48*hot),fineLamp);
    float power=flightSalt(floor(rail)+serial);
    power=mix(.884,.184+.91*power,1.-smoothstep(4.,14.,dpp));
    vec2 housing=rail/vec2(5.,3.);
    vec2 bankAA=railFreq/vec2(5.,3.);
    vec2 border=abs(fract(housing)-.5);
    vec2 bank=1.-smoothstep(.418-.52*bankAA,.466+.53*bankAA,border);
    bank=mix(bank,vec2(.887),smoothstep(.41,.96,bankAA));
    float set=flightSalt(floor(housing)+serial);
    float terminal=mix(.813,.32+.91*set,1.-smoothstep(17.,46.,dpp));
    float lensFade=curtain*(1.-smoothstep(31.,123.,dpp));
    float fixture=mix(1.,.022+bank.x*bank.y*retainer.x*retainer.y*terminal*baffle*power*1.64,lensFade);
    diffuseColor.rgb=mix(diffuseColor.rgb,max(cityMetal,vec3(.0008)),.896*reliefWeight)*fixture;
    vec3 recall=vec3(.078,.093,.114)*(1.-hood)*lensFade*fineLamp;
    diffuseColor.rgb+=recall;
    roughnessFactor=mix(roughnessFactor,clamp(roughnessFactor+.087+shell.rough*.79-.144*transparentPanel,.256,.779),reliefWeight);
    metalnessFactor=clamp(metalnessFactor+reliefWeight*(.166*shell.foil-.212*shell.well),.049,.946);
    float emboss=mix(shell.height+.137*score,.417*(cabinet-.524),shutter);
    emboss=reliefWeight*(emboss-.71*gasket+.23*rimBand);
    normal=hullGradient(normal,-vViewPosition,stockPoint,emboss);
    totalEmissiveRadiance*=fixture*(1.-.997*office)*(1.-reliefWeight*.29);
    totalEmissiveRadiance+=fromInside;
`

export function cladCasting(base, family, metres, key, occupied) {
  const finish = base.clone()
  if (family === 'quay' && !occupied) finish.defines.SW_UNCREWED = 1
  const stock = stationStock(finish, occupied)
  const pitch =
    family === 'quay' && occupied
      ? Math.min(542, Math.max(104, metres * 0.094))
      : Math.min(163, Math.max(28, metres * 0.161))
  const gauge = { value: new T.Vector3(metres, pitch, ((key * 47) % 991) / 991) }
  const compile = base.onBeforeCompile
  const id = base.customProgramCacheKey()
  finish.name = 'Orbital plating / ' + family
  finish.customProgramCacheKey = () => id + '-thermals-1-' + family
  finish.onBeforeCompile = function (s, ...args) {
    compile.call(this, s, ...args)
    Object.assign(s.uniforms, stock, { swGauge: gauge })
    const before = '#include <lights_physical_fragment>'
    s.fragmentShader =
      vacuumSkin +
      'uniform sampler2D swQuarters; uniform vec3 swCabins,swGauge;\n' +
      s.fragmentShader.replace(before, '{\n' + regions[family] + exterior + '\n}\n' + before)
  }
  return finish
}

export function castingMetal(key, radius, bounds, quarters) {
  const family = quarters ? 'quay' : 'site'
  const base = quarters ? quayMetal() : fieldMetal()
  return cladCasting(base, family, radius / bounds, key, quarters)
}
