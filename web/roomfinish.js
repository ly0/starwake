// The inspection cover and its contents occupy the same chord, but a
// moving train lights the recessed surfaces at different angles. Units
// remain metres here, even in a scaled orbit or on the folded grid.
import * as T from 'three'
import { shadowData, directionalPass } from './sundial.js'
import { liningStock, rollerStock } from './surfacestock.js'
import { sectorMask, maskPaint } from './dockstencil.js'
import { vacuumSkin } from './orbitfinish.js'
import { lightwell } from './lightwell.js'
import { bayPaint, loadingSlips } from './bayfinish.js'
import { fairway, liftRadius, railway } from './skyliftframe.js'

export function roomFinish(hull, heads) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.43, roughness: 0.49 })
  const mask = sectorMask()
  const slips = loadingSlips()
  const lamps = lightwell(material, new URL('./media/baylight.bin', import.meta.url))
  const swBrushed = { value: null }
  const swRollers = { value: new T.Vector3() }
  material.userData.illuminate = (targets, revision) => {
    const sheet = rollerStock(material)
    swBrushed.value = sheet.uniforms.texture
    swRollers.value = sheet.uniforms.flags
    return Promise.all([lamps.attach(targets, revision), sheet.ready]).then(([lit, [metal]]) => lit && metal)
  }
  material.defaultAttributeValues = { lightUV: [0, 0, 0, 0] }
  material.addEventListener('dispose', () => {
    mask.dispose()
    slips.dispose()
  })
  const sun = shadowData(hull)
  const stock = liningStock(material)
  material.customProgramCacheKey = () => 'sw-drum-skin-2'
  const fields = `
    varying vec3 yardPoint, yardNormal;
    varying vec4 cladding;
    varying vec3 shutter;
    varying vec3 apron,apronNormal,bayEye;
    varying vec4 bayLamp;
  `
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, stock, lamps.uniforms, {
      sectorMask: { value: mask },
      swTransit: { value: slips },
      swBrushed,
      swRollers,
      trainHead: { value: heads },
    })
    shader.vertexShader =
      fields +
      `
      attribute vec2 code;
      attribute vec4 lightUV;
      attribute vec3 cassette;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       yardPoint=(instanceMatrix*vec4(position,1.)).xyz;
       mat3 rig=mat3(instanceMatrix);
       vec3 factor=vec3(dot(rig[0],rig[0]),dot(rig[1],rig[1]),dot(rig[2],rig[2]));
       yardNormal=normalize(rig*(normal/factor));
       vec3 face=abs(normal);
       vec2 sheet=face.z>max(face.x,face.y)?position.xy:(face.x>face.y?position.zy:position.xz);
       cladding=vec4(sheet,position.z,code.x);
       shutter=cassette;
       apron=vec3(-position.z,position.y,position.x);
       apronNormal=vec3(-normal.z,normal.y,normal.x);
       vec3 observer=-(modelViewMatrix*vec4(yardPoint,1.)).xyz;
       vec3 gaze=(transpose(mat3(modelViewMatrix)*rig)*observer)*inversesqrt(factor);
       bayEye=vec3(-gaze.z,gaze.y,gaze.x);
       bayLamp=lightUV;
      `,
      )
    shader.fragmentShader =
      fields +
      vacuumSkin +
      maskPaint +
      `
      uniform vec2 trainHead;
      uniform sampler2D swScuff;
      uniform vec3 swWorn;
    ` +
      bayPaint +
      `
      // A broad field of baked dust crosses several seams. Shorter
      // brush and chip marks follow the replaceable piece. Both samples
      // use metres in the local casting, even when the port shrinks on a folded grid.
      vec3 surfaceWear(vec2 sheet,float serial,float ceramic){
        vec2 uv=sheet*mix(.087,.048,ceramic);
        vec2 dx=dFdx(uv),dy=dFdy(uv);
        float footprint=max(length(dx),length(dy));
        float weight=swWorn.x*(1.-smoothstep(.55,2.,footprint));
        if(weight<=0.)return vec3(0.);
        vec2 pos=vec2(serial*19.87,serial*29.19);
        mat2 turn=mat2(.861,.509,-.509,.861)*.19;
        vec3 field=textureGrad(swScuff,pos+turn*uv,turn*dx,turn*dy).rgb;
        vec3 detail=textureGrad(swScuff,uv+pos,dx,dy).rgb;
        float m=sheetLight(field)-.539;
        float v=sheetLight(detail)-.539;
        float chip=smoothstep(.033,.179,abs(v))*(1.-smoothstep(.024,.26,footprint));
        return vec3(clamp(3.42*m+1.88*v,-.232,.182),chip,v)*weight;
      }
      // The ledge carries two occupied bays. Evaluate a short area
      // source in each stall and the lintel above the window band.
      float strip(vec3 v,vec3 n,float w){
        v.x-=clamp(v.x,-w,w);
        float d=dot(v,v)+13.;
        return max(dot(v,n),0.)*inversesqrt(d)*max(0.,v.y)*inversesqrt(d)*42./(31.+d);
      }
      vec4 serviceLight(vec3 p,vec3 n){
        float u=p.x-mix(171.,221.,step(196.,p.x));
        float door=1.-smoothstep(20.,26.,abs(u));
        vec3 at=vec3(u,p.y,p.z);
        float main=strip(vec3(0.,2.8,51.)-at,n,9.36);
        float back=strip(vec3(0.,4.67,27.)-at,n,14.);
        float room=strip(vec3(0.,23.5,47.)-at,n,27.);
        // Boxes and parked tugs interrupt the pool from the overhead
        // lamps. Their contact hardens at the tyres, then diffuses.
        float floorMask=1.-smoothstep(.08,.94,abs(at.y+13.2));
        vec2 skid=vec2(u+4.3,p.z-51.1);
        float park=length(max(abs(skid)-vec2(7.3,2.7),vec2(0.)));
        vec2 pile=abs(vec2(u-13.67,p.z-35.));
        float stack=length(max(pile-vec2(7.9,4.4),vec2(0.)));
        float occlusion=smoothstep(.16,3.11,min(park,stack));
        float visible=mix(1.,.14+.86*occlusion,floorMask);
        float band=smoothstep(122.,145.,p.x)*(1.-smoothstep(245.,277.,p.x));
        float inner=smoothstep(16.,25.,p.z);
        float stall=1.-smoothstep(13.4,17.5,abs(p.y+5.7));
        float bridge=1.-smoothstep(7.4,10.3,abs(p.y-16.9));
        float toBeacon=abs(skid.x-2.8)+abs(skid.y-1.)*.64+abs(p.y+6.14);
        vec3 beam=vec3(1.,.603,.273)*main*9.1+vec3(.418,.663,1.)*back*4.1;
        beam+=vec3(.441,.217,.084)*exp(-toBeacon*.386);
        vec3 lamps=beam*stall*door+vec3(.74,.825,.882)*bridge*room*1.22;
        return vec4(lamps*visible*band*inner,visible);
      }
      // There are four seven-car trains in each race. Track the real
      // head and let the signal fade before the next.
      vec3 headlamp(vec3 p,vec3 N){
        vec2 path=p.yz-vec2(${fairway}.,0.);
        float radial=max(length(path),1.);
        float lane=step(0.,p.x);
        float theta=atan(path.y,path.x)-mix(trainHead.y,trainHead.x,lane);
        float along=(fract(theta*(2./3.14159265)+.5)-.5)*4238.*mix(-1.,1.,lane);
        vec2 toward=path/radial;
        vec3 lamp=vec3(sign(p.x)*${railway}.-p.x,toward*(2698.-radial));
        lamp.yz-=vec2(-toward.y,toward.x)*along*mix(-1.,1.,lane);
        float range=dot(lamp,lamp)+3900.;
        float facing=max(0.,dot(lamp,N)*inversesqrt(range));
        float lobe=exp(-abs(along-86.)*.0072)*smoothstep(-124.,58.,along);
        float pool=lobe*facing*(46800./range)*(1.-smoothstep(210.,497.,abs(lamp.x)));
        return mix(vec3(1.,.584,.201),vec3(.344,.68,1.),lane)*pool;
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
       #include <color_fragment>
       vec3 P=yardPoint*${liftRadius}.;
       vec3 N=normalize(yardNormal);
       vec2 uv=cladding.xy;
       float serial=shutter.x;
       float gear=step(7.5,cladding.w);
       float channel=cladding.w-8.*gear;
       float windows=step(1.5,channel);
       float armour=step(.5,channel)-windows;
       float panel=1.-windows;
       float housing=1.-step(-1.5,shutter.z);
       float lens=step(2.5,channel);
       float carriage=1.-step(-4.5,shutter.z);
       float golden=1.-step(-2.5-3.*carriage,shutter.z);
       vec3 radiator=mix(mix(vec3(.93,.914,.887),vec3(.286,.73,1.),carriage),vec3(1.,.363,.066),golden);
       float heightInCell=clamp(1.+cladding.z*mix(.026,.0029,housing),0.,1.);
       float skyView=mix(.26,.43,housing)+mix(.74,.57,housing)*heightInCell;
       // Irregular replacements from different heats of steel. The
       // large-scale shift follows a whole strip; the small one follows a panel.
       vec2 zone=floor(vec2(P.x*.00048, length(P.yz-vec2(${fairway}.,0.))*.000508)+.5);
       float batch=flightSalt(zone+1.63);

       Shield coating=thermalPanels(uv,serial,armour,62.+49.*armour);
       vec2 grid=uv/vec2(22.7,11.6)+serial*11.74;
       vec2 footprint=max(fwidth(grid),vec2(.00001));
       vec2 cut=abs(fract(grid)-.5);
       vec2 seam=smoothstep(.485-.51*footprint,.499+.62*footprint,cut)*
                 (1.-smoothstep(.172,.72,footprint));
       float joint=max(seam.x,seam.y);
       vec3 worn=surfaceWear(uv,serial,armour)*panel;
       float fit=flightSalt(floor(grid));
       vec3 base=diffuseColor.rgb;
       base=mix(base,radiator,lens);
       float value=dot(base,vec3(.2126,.7152,.0722));
       base=mix(base,vec3(value),panel*.091);
       base*=mix(.72,1.,smoothstep(.007,.122,value))*panel+windows;
       float use=shutter.y;
       vec3 paint=mix(vec3(.326,.389,.464),vec3(1.054,1.089,1.126),smoothstep(.151,.871,use));
       paint*=mix(vec3(.86,.873,.91),vec3(1.019,.98,.921),batch);
       paint=mix(paint,vec3(.662,.291,.14),1.-smoothstep(.031,.056,use));
       vec3 plate=base*mix(vec3(1.),paint,armour);
       plate*=mix(vec3(1.),coating.finish,.77-.36*armour);
       plate*=mix(.835+.268*fit,1.,smoothstep(.15,.63,max(footprint.x,footprint.y)));
       vec2 sampleAt=(uv-vec2(-79.,22.))/vec2(190.,84.)+.5;
       float yard=1.-step(.5,abs(shutter.z+4.));
       float sector=shutter.z;
       if(yard>.5){
         vec2 polar=P.yz-vec2(${fairway}.,0.);
         sector=floor(fract(atan(polar.y,polar.x)*.1591549431+1.03125)*16.);
         sampleAt=(apron.xy-vec2(194.,31.))/vec2(23.,11.6)+.5;
       }
       vec2 ink=registration(sampleAt,sector)*armour;
       // Paint the worn keep-clear chevrons on the approach sill.
       float run=(apron.x+apron.z*.73)*.31;
       float lineFoot=max(.0001,fwidth(run));
       float shadowMark=1.-smoothstep(.17,.36+lineFoot*.35,abs(fract(run)-.5));
       float warning=mix(shadowMark,.53,smoothstep(.07,.65,lineFoot));
       float lane=yard*(1.-smoothstep(.47,1.06,abs(apron.z-58.8)))*
                  (1.-smoothstep(.04,.51,abs(apron.y+13.2)));
       float intact=clamp(1.-coating.well*.91-.27*fit-.38*worn.y+1.41*worn.x,.027,1.);
       plate=mix(plate,vec3(.014,.018,.022),ink.x*intact*.935);
       plate=mix(plate,vec3(.429,.106,.034),ink.y*intact);
       plate=mix(plate,mix(vec3(.022,.026,.027),vec3(.43,.263,.099),warning),lane*intact);
       plate*=1.+1.61*worn.x;
       plate=mix(plate,vec3(.068,.073,.08)+.27*max(0.,worn.z),.43*worn.y);
       plate*=(1.-.48*joint)*skyView;
       // Shutter spill remains local to the recessed side of a baffle.
       vec4 dockLight=vec4(0.,0.,0.,1.);
       Bay bay=Bay(vec3(0.),1.,0.,.46,.41);
       float fitted=0.;
       if(yard>.5){
         vec3 aN=normalize(apronNormal);
         dockLight=serviceLight(apron,aN);
         float nearby=1.-smoothstep(.366,1.88,max(length(dFdx(apron)),length(dFdy(apron))));
         if(nearby>0.){
           bay=finishBay(apron,aN,normalize(bayEye),bayLamp,gear,windows,base,uv,worn,plate);
           fitted=nearby*swLit;
           dockLight=mix(dockLight,vec4(0.,0.,0.,1.),fitted);
         }
       }
       plate*=dockLight.w;
       float halo=housing*(1.-carriage)*(1.-yard)*panel*(1.-smoothstep(0.,21.,abs(cladding.z-12.)))*
                  (1.-smoothstep(43.,65.,abs(uv.x)))*(1.-smoothstep(16.,32.,abs(uv.y)));
       diffuseColor.rgb=mix(plate,base*.174,windows);
       vec3 lamp=headlamp(P,N);
       float edge=panel*(1.-smoothstep(.089,.486,max(footprint.x,footprint.y)));
       float recess=panel*(coating.height*.76-.064*joint-.012*worn.y+.052*worn.z);
       recess=mix(recess,bay.relief,fitted);
       `,
        )
        .replace('#include <normal_fragment_maps>', `normal=hullGradient(normal,-vViewPosition,P,recess);`)
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor=clamp(.475-.026*armour+.126*(1.-heightInCell)+.086*(use-.5)
        +.86*coating.rough+.126*joint+.66*worn.x-.135*worn.y,.269,.846);
       roughnessFactor=mix(roughnessFactor,clamp(bay.rough,.16,.91),fitted);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `float metalnessFactor=clamp(.48+.124*coating.foil-.116*armour-.17*coating.well+.16*worn.y,.119,.8);
       metalnessFactor=mix(metalnessFactor,clamp(bay.metal,.019,.898),fitted);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
       float slat=step(.17,fract(grid.x*3.));
       float reflecting=mix(.58+.43*slat,1.,smoothstep(.061,.23,footprint.x));
       // The six cells in a beacon contain rows of inset optics. Use
       // the projected cell size to merge them at viewing distance.
       vec2 cell=uv/vec2(3.48,3.85);
       vec2 alias=max(fwidth(cell),vec2(.0001));
       vec2 line=smoothstep(.355-alias*.5,.46+alias*.5,abs(fract(cell)-.5));
       float optic=mix(1.-.895*max(line.x,line.y),.728,smoothstep(.24,.82,max(alias.x,alias.y)));
       totalEmissiveRadiance+=windows*base*mix((1.34+1.19*use)*reflecting,optic*5.85,lens);
       totalEmissiveRadiance+=panel*dockLight.rgb*(vec3(.048)+plate);
       totalEmissiveRadiance+=radiator*(plate+.013)*halo*1.66;
       if(carriage>.5){
         vec3 v=apron-vec3(79.,0.,286.);
         float flash=exp2(-.046*abs(v.x)-.051*max(0.,abs(v.y)-38.)-.026*abs(v.z));
         totalEmissiveRadiance+=radiator*panel*(plate+.029)*flash*.774;
       }

       totalEmissiveRadiance+=panel*lamp*(plate+.091)*(.627+heightInCell*.18);
       `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       vec3 V=normalize(vViewPosition);
       float grazed=pow(1.-clamp(dot(normal,V),0.,1.),4.6)*skyView;
       float solar=max(0.,dot(N,sourceLocal))*(1.-yardShadow)*beam*localFraction;
       vec3 planet=vec3(.073,.117,.182)*(.45+.57*max(0.,-N.y));
       vec3 cool=planet*skyView;
       outgoingLight+=panel*(cool*(plate+.021)+grazed*(cool+starTint*solar*.613));
       outgoingLight+=coating.foil*(.017+.108*grazed)*edge*mix(vec3(.76,.76,.94),starTint,solar);
       outgoingLight*=mix(1.,bay.occlusion,max(panel,windows*step(14.6,apron.y)*fitted));
       outgoingLight+=panel*bay.glow;
       #include <opaque_fragment>
       `,
        )
    directionalPass(shader, sun)
    shader.vertexShader = shader.vertexShader.replace(
      'lightPos=sunProjection*position+.5;',
      'lightPos=sunProjection*yardPoint+.5;',
    )
  }
  return material
}
