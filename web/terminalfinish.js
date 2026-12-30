import * as T from 'three'
import { finishMap, plateShader } from './finishgrain.js'
import { airportStock, surfacePrint } from './surfacestock.js'

// These meshes are already in metres. Read the surface in the component's
// own frame so the grain follows both the sliding hoist and turning aerial.
const finish = `
uniform sampler2D swBrushed, swTimber;
uniform vec3 swJoinery;
varying vec3 swMetal,swNormal;
varying vec2 swGrain;

vec3 yardStock(vec3 c){
  // The modeller bakes cavity lighting into the colour. Match the pigment
  // by channel ratios, preserving dark recesses cut into a bright panel.
  float warm = c.r / max(.0002, c.r+c.g+c.b);
  float blue = c.b / max(.0002, c.r+c.g+c.b);
  float cedar=(1.-smoothstep(.025,.052,abs(warm-.683)))*(1.-smoothstep(.013,.033,abs(blue-.084)));
  float paint=smoothstep(.104,.342,max(c.r,c.b)-min(min(c.r,c.b),c.g));
  float pale=smoothstep(.165,.48,sheetLight(c));
  return vec3(cedar,paint,pale);
}
float airPortSeed(vec2 cell){
  vec3 v=fract(cell.xyx*vec3(.237,.178,.201));
  v+=dot(v,v.yzx+27.31);
  return fract((v.x+v.y)*v.z);
}
`

const wrap = `
    vec3 unlitPanel=diffuseColor.rgb;
    vec3 alloyID=yardStock(swMetal);
    vec3 skinAxis=normalize(swNormal);
    vec3 extent=abs(skinAxis);
    // A change of angle must not move the grain. Use the component's
    // basis instead of reconstructing its axes from screen derivatives.
    vec3 local=canopyLocal;
    vec2 hallVector=canopyLocal.xz-vec2(30.,76.);
    float atHall=1.-step(544.,dot(hallVector,hallVector));
    if(atHall>.5){
       mat2 inverseTurn=mat2(.930155,.367167,-.367167,.930155);
       local.xz=inverseTurn*hallVector;
       skinAxis.xz=inverseTurn*skinAxis.xz;
    }
    vec2 shed=canopyLocal.xz-vec2(74.,-42.);
    if(dot(shed,shed)<585.){
       mat2 frame=mat2(.975132,.221621,-.221621,.975132);
       local.xz=frame*shed;
       skinAxis.xz=frame*skinAxis.xz;
    }
    vec3 projection=abs(skinAxis);
    bool level=projection.y>max(projection.x,projection.z);
    vec2 anchor=level?local.xz:projection.x>projection.z?local.zy:local.xy;
    if(atHall>.5&&alloyID.x>.05&&swJoinery.y>.5)anchor=swGrain;
    vec2 gx=dFdx(anchor),gy=dFdy(anchor);
    float aperture=max(length(gx),length(gy));
    float segment=1.-smoothstep(.069,.512,aperture);
    float macro=1.-smoothstep(.016,.179,aperture);
    float polish=1.-smoothstep(.004,.044,aperture);
    float veneer=swJoinery.y*alloyID.x*atHall;
    float colorCoat=alloyID.y;
    float porcelain=alloyID.z;
    vec2 mast=factory.xz-vec2(-76.,-38.);
    float foundation=1.-smoothstep(.71,1.51,factory.y);
    float colonnade=1.-smoothstep(8.9,12.5,length(mast));
    float brightStone=porcelain*(1.-colorCoat);
    float castWall=brightStone*(.161+.761*max(foundation,colonnade));
    float terrace=(1.-smoothstep(.08,.36,sheetLight(swMetal)))*foundation*extent.y;
    float castLevel=clamp(max(castWall,terrace),0.,1.)*(1.-veneer);
    // Large workshop shells, retaining concrete and hand-scale trim use
    // different courses. Evaluate filter derivatives before the cell offset.
    vec2 block=anchor/vec2(8.53,6.97);
    float code=airPortSeed(floor(block)+vec2(9.,2.8));
    vec2 atlas=fract(block)*vec2(.751,.809)+vec2(.117,.091)+vec2(code-.5)*.158;
    vec2 slope=vec2(.751,.809)/vec2(8.53,6.97);
    vec3 ocean=vec3(.568),roughCast=vec3(.54),hardware=vec3(.231);
    if(segment>.0){
       if(swFinish.x>.5)ocean=textureGrad(swPlate,atlas,gx*slope,gy*slope).rgb;
       if(swFinish.y>.5)roughCast=textureGrad(swRock,anchor*.211,gx*.211,gy*.211).rgb;
       if(swFinish.z>.5)hardware=textureGrad(swRecess,anchor*.0791+.18,gx*.0791,gy*.0791).rgb;
    }
    vec3 metal=vec3(.616,.58,.541);
    if(swJoinery.x>.5&&macro>0.){
       vec2 scale=vec2(.409,.426);
       metal=textureGrad(swBrushed,anchor*scale,gx*scale,gy*scale).rgb;
    }
    vec3 boards=vec3(.604,.455,.357);
    if(veneer>.001&&segment>0.){
       vec2 timberUV=anchor*vec2(.361,.302);
       vec2 tx=gx*vec2(.361,.302),ty=gy*vec2(.361,.302);
       boards=textureGrad(swTimber,timberUV,tx,ty).rgb;
    }
    float oxide=clamp(sheetLight(ocean)-.568,-.433,.22)*segment;
    float concrete=clamp(sheetLight(roughCast)-.54,-.267,.311)*segment;
    float fittings=clamp(sheetLight(hardware)-.231,-.165,.317)*segment;
    float rub=clamp(sheetLight(metal)-.587,-.221,.183)*macro;
    float saw=clamp(sheetLight(boards)-.49,-.27,.28)*segment;
    float framework=clamp(.32+.59*porcelain+.32*colorCoat,.31,.941);
    float lap=clamp(.29+.43*framework-.19*atHall,.163,.827);
    float plateHeight=mix(fittings,oxide,framework)*lap;
    // Wall seams are several metres wide. A tyre or a headlamp needs
    // the finer rolled stock, without the wall's recesses and bolt rows.
    vec3 equipment=equipmentFinish(factory,1.-bayExposure,aperture);
    float gear=equipment.x;
    float rubber=equipment.y;
    float dust=.22*(fine-.5)+.47*(grit-.51);
    plateHeight=mix(plateHeight,.25*rub+.042*dust,gear)+.23*equipment.z;
    float well=max(.0,-plateHeight);
    float polishHeight=(rub+.147*concrete)*(.71+atHall*.16);
    float rail=1.-smoothstep(.012,.097,abs(sheetLight(swMetal)-.04));
    float nick=smoothstep(.088,.242,-oxide)*smoothstep(.0,.141,abs(oxide)+.37*rub);
    float scuff=clamp(.46+3.2*oxide+4.7*rub+1.2*concrete,.0,1.);
    float press=(1.-.413*castLevel-.91*veneer)*(1.-.965*rubber);
    float rainwater=film*(.71+.48*(1.-scuff));
    float boot=smoothstep(.47,.8,grit)*foundation;
    vec3 galvanized=mix(vec3(.74,.835,.91),vec3(1.021,1.,.949),porcelain);
    galvanized=mix(galvanized,vec3(1.061,.907,.738),colorCoat*.72);
    vec3 base=unlitPanel*galvanized*mix(.739,1.,framework);
    base*=clamp(1.+2.82*plateHeight+4.29*polishHeight+.247*concrete,.193,1.49);
    base+=vec3(.197,.23,.262)*max(.0,fittings+.45*rub)*(.51+.85*rail);
    base=mix(base,vec3(.121,.106,.079)*(.39+.48*scuff)*(.44+.81*porcelain),nick*.49);
    vec3 mineral=unlitPanel*mix(vec3(.769,.846,.897),vec3(1.),brightStone);
    mineral*=max(.152,.96+2.73*concrete+.51*plateHeight+.167*rub);
    vec3 timberTint=boards*boards*vec3(.716,.583,.449);
    vec3 wood=(unlitPanel*.42+timberTint*.48)*clamp(1.+saw*3.12,.294,1.45);
    vec3 dressed=mix(mix(base,mineral,castLevel),wood,veneer);
    vec3 enamel=unlitPanel*galvanized*clamp(1.03+2.27*rub+dust,.32,1.42);
    float bruise=smoothstep(.062,.18,-rub)*(.218+.553*colorCoat);
    enamel=mix(enamel,vec3(.127,.102,.073)*(.98+dust),bruise);
    vec3 tread=unlitPanel*(1.+1.47*dust+2.03*rub+2.68*equipment.z);
    tread+=vec3(.004,.003,.002)+vec3(.036,.025,.019)*max(0.,.87-factory.y)*(.63+fine);
    dressed=mix(mix(dressed,enamel,gear),tread,rubber);
    dressed*=clamp(1.-.271*boot-.19*well-.33*rainwater,.297,1.);
    float activeSkin=(1.-glazing)*segment*min(1.,swFinish.x+swFinish.y+swFinish.z+swJoinery.x);
    diffuseColor.rgb=mix(unlitPanel,max(vec3(.0004),dressed),activeSkin);
    float workHeight=.012*plateHeight+.009*polishHeight-.00062*joint*polish;
    workHeight=mix(workHeight,.018*concrete,castLevel);
    workHeight=mix(workHeight,.009*saw,veneer)*activeSkin;
    float spec=clamp(.336+.145*colorCoat+.054*rail+.113*nick-.427*rub+.091*(1.-scuff),.18,.63);
    spec=mix(spec,.74+.37*concrete,castLevel);
    spec=mix(spec,.48-.51*saw,veneer);
    spec=mix(spec,.82-.217*dust,rubber);
`

export function terminalFinish(metal, terrain) {
  const look = {}
  const bind = { swFinishMap: finishMap(metal) }
  for (const name of ['swPlate', 'swRock', 'swRecess', 'swBrushed', 'swTimber', 'swFinish', 'swJoinery']) {
    const fallback = ['swFinish', 'swJoinery'].includes(name) ? new T.Vector3() : null
    bind[name] = {
      get value() {
        return look[name]?.value ?? fallback
      },
    }
  }
  const open = () => {
    if (!look.swFinish) Object.assign(look, airportStock(metal, terrain === 7 || terrain === 0))
  }
  function apply(shader) {
    Object.assign(shader.uniforms, bind)
    shader.vertexShader =
      'varying vec3 swMetal,swNormal;varying vec2 swGrain;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        '#include <color_vertex>\n swMetal=color.rgb;swNormal=normal;swGrain=uv;',
      )
    shader.fragmentShader =
      plateShader +
      surfacePrint +
      finish +
      shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', wrap + '\n#include <roughnessmap_fragment>')
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        roughnessFactor=mix(roughnessFactor,mix(spec,.192,clamp(.95*rainwater,.0,1.)),activeSkin);
        float metalFraction=clamp(.496-.216*colorCoat+.097*scuff-.29*nick,.035,.863);
        metalnessFactor=mix(metalnessFactor,metalFraction*press*(1.-castLevel),activeSkin);
        normal=sheetRelief(normal,-vViewPosition,workHeight);
      weatherPlate(anchor,1.53,castLevel,rainwater,activeSkin*press*(1.-rubber)*(1.-veneer),
                   -vViewPosition,normal,diffuseColor.rgb,roughnessFactor,metalnessFactor);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec3 coatView=normalize(vViewPosition);
        float coast=pow(1.-clamp(dot(coatView,normal),.0,1.),4.);
        vec3 direction=inverseTransformDirection(reflect(-coatView,normal),viewMatrix);
        float line=smoothstep(-.134,.194,direction.y);
        vec3 high=mix(airLine*airLine,airTop*airTop,smoothstep(.0,.72,direction.y));
        vec3 deep=mix(vec3(.033,.037,.036),high,line);
        float reflectance=.049+.188*coast+.111*metalnessFactor;
        outgoingLight+=deep*((.088+.912*dusk)*reflectance*activeSkin*(1.-roughnessFactor)*(.494+.53*scuff));
        #include <opaque_fragment>
      `,
        )
  }
  return { open, apply, bind }
}

// A strip can be a few centimetres wide on a handrail. Filter the
// individual diodes down to their mean flux before the approach halo
// becomes the only part that can still be resolved.
export function airportLights() {
  const material = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(1.7, 1.54, 1.31) })
  material.name = 'Concourse / lens trays'
  material.customProgramCacheKey = () => 'terminal-lens-1'
  material.onBeforeCompile = (shader) => {
    const v = 'varying vec3 lampMetres, lampAxis;\n'
    shader.vertexShader =
      v +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n lampMetres=position;lampAxis=abs(normal);',
      )
    shader.fragmentShader =
      v +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
       #include <color_fragment>
       vec2 line=lampAxis.y>max(lampAxis.x,lampAxis.z)?lampMetres.xz:
            lampAxis.x>lampAxis.z?lampMetres.zy:lampMetres.xy;
       vec2 diode=line/.052;
       vec2 spread=max(fwidth(diode),vec2(.0001));
       float range=max(spread.x,spread.y);
       vec2 pad=abs(fract(diode)-.5);
       vec2 hood=1.-smoothstep(.319-.46*spread,.411+.53*spread,pad);
       vec2 group=diode/vec2(9.,7.);
       vec2 cut=abs(fract(group)-.5);
       vec2 hoodAA=spread/vec2(9.,7.);
       vec2 retaining=1.-smoothstep(.437-.52*hoodAA,.495+.52*hoodAA,cut);
       float tray=mix(.083+retaining.x*retaining.y*.919,1.,smoothstep(2.,6.,range));
       float core=.121+hood.x*hood.y*(.974+.241*exp(-19.*dot(pad,pad)));
       float flux=tray*mix(core,1.,smoothstep(.24,1.04,range));
       diffuseColor.rgb*=flux;
    `,
      )
  }
  return material
}
