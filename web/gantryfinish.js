// Structural steel in its local metre frame. The primary shares the
// station depth pass, finite-disc shadows, eclipses and compact mode.
import * as T from 'three'
import { structureMaterial, directionalPass } from './sundial.js'
import { pressedMetal } from './pressmetal.js'
import { orbitalStock } from './surfacestock.js'
import { vacuumSkin } from './orbitfinish.js'
import { plateStock } from './casttextures.js'
import { liftRadius, fairway, railway } from './skyliftframe.js'

export function gantryFinish(milled, fitted = true) {
  const shell = new T.MeshStandardMaterial({ roughness: 0.416, metalness: 0.52 })
  const light = structureMaterial(shell)
  const { texture, label, cabin, ready } = plateStock()
  const plated = { value: 0 }
  ready.then((v) => (plated.value = +v.every(Boolean)))
  const shield = orbitalStock(shell, fitted)
  const openCovers = { value: 0 }
  shell.userData.openCovers = openCovers
  shell.customProgramCacheKey = () => 'sw-tidal-press-3'
  shell.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      ...shield,
      milled,
      openCovers,
      stripMap: { value: texture },
      paintMap: { value: label },
      deckMap: { value: cabin },
      plated,
      spanM: { value: liftRadius },
    })
    const vars = `
     varying vec3 yardPoint, yardNormal, edgeField;
     varying vec4 oxide;
     varying vec2 plate;
     varying vec4 flange;
     uniform float spanM;
   `
    shader.vertexShader =
      vars +
      `
     uniform float milled,openCovers;
     attribute vec3 enamel;
     attribute vec2 passivation;
     attribute vec2 foundry;
     attribute vec4 plateMetres;
   ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     // Retract complete proxy triangles only in the colour pass.
     // Keep the full hull in the shadow, collision and picking passes.
     bool cover=passivation.x<0.;
     if((cover && openCovers>.5)||(passivation.x>2.5 && passivation.x<3.5 && milled>.5))transformed=vec3(0.);
     yardPoint=position; yardNormal=normal;
     plate=vec2(cover?-1.-passivation.x:passivation.x,passivation.y);
     flange=plateMetres;
     oxide=vec4(enamel,foundry.x/255.);
     // Only true hard edges are milled. No glowing diagonal
     // outlines across the two triangles of a flat panel.
     int mask=int(foundry.y);
     int j=gl_VertexID%3;
     edgeField=vec3((mask&1)!=0?float(j==0):1.,
                    (mask&2)!=0?float(j==1):1.,
                    (mask&4)!=0?float(j==2):1.);
   `,
      )
    shader.fragmentShader =
      vars +
      pressedMetal +
      vacuumSkin +
      `
      uniform sampler2D stripMap, paintMap, deckMap;
      uniform float plated;
      float grit(vec2 gridCell){
        vec3 p=fract(gridCell.xyx*vec3(.1031,.103,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
   ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 P=yardPoint*spanM;
      vec3 N=normalize(yardNormal);
      if(plate.x>3.5){
          float rim=length(P.yz-vec2(${fairway}.,0.));
          float across=abs(abs(P.x)-${railway}.);
          float rib=abs(fract(atan(P.z,P.y-4750.)*(128./6.28318531)+.5)-.5);
          if((across<58.||rim>2642.)&&rim<2785.&&rib>.018)discard;
      }
      vec3 axis=swCoverage(N);
      vec3 slope;
      vec3 local=P/1860.+vec3(plate.y*.45,plate.y*1.03,.57);
      vec2 roll=swRoll(stripMap,local,axis,slope);
      vec4 livery=swSheet(paintMap,local*.544+vec3(.106,.41,.63),axis);
      vec4 decks=texture2D(deckMap,P.zy/vec2(567.,360.))*axis.x
                +texture2D(deckMap,P.xy/vec2(567.,360.))*axis.z;
      float lamps=step(1.5,plate.x)-step(2.5,plate.x);
      float metal=1.-lamps;
      float populated=step(.5,plate.x)*metal;
      float habitat=(1.-smoothstep(.28,.76,abs(N.y)))*
                      max(populated,(.026+.12*smoothstep(.84,.907,plate.y)));
      float cavity=.042+.958*pow(oxide.a,1.46);
      // The plate layout is constant in metres from the navigation
      // beacon down to a single surface of an intake or gantry.
      vec3 decks3=P/vec3(109.,53.,109.);
      vec3 cell=floor(decks3);
      vec3 steps3=max(fwidth(decks3),vec3(.00003));
      vec3 seam=smoothstep(.478-steps3*.55,.492+steps3*.5,abs(fract(decks3)-.5));
      seam*=(1.-axis)*(1.-smoothstep(vec3(.19),vec3(.81),steps3));
      float weld=max(max(seam.x,seam.y),seam.z);
      float spot=dot(axis,vec3(grit(cell.zy),grit(cell.xz),grit(cell.xy)));
      float fade=smoothstep(.29,1.,length(steps3*(1.-axis)));
      float grainTile=mix(mix(.816,1.13,spot),.975,fade);
      float course=grit(floor(vec2(P.x+P.z+245.7,P.y)/vec2(421.,122.)));
      float day=plated*(1.-.55*populated);
      float damp=mix(1.,.73+.41*roll.x,day);
      float clean=metal*plated;
      float strip=(1.-.37*weld)*grainTile*mix(.896,1.106,course)*damp;
      // On a close grazing pass, rub bright highlights on the worked
      // edges over a few metres. Attenuate before they become subpixel.
      vec3 df=max(fwidth(edgeField),vec3(1.e-6));
      vec3 edgePx=edgeField/df;
      float mpp=max(.04,length(fwidth(P))*.66);
      float edgeD=min(edgePx.x,min(edgePx.y,edgePx.z))*mpp;
      float cut=(1.-smoothstep(.32,2.15+mpp*.51,edgeD))*
                (1.-smoothstep(3.2,29.,mpp))*metal;
      vec3 alloy=pow(oxide.rgb,vec3(2.2));
      // The load paths, insulation and occupied cabins vary independently.
      float ceramic=smoothstep(.051,.348,sheetLight(alloy));
      Shield coat=thermalPanels(flange.xy,plate.y,ceramic,mix(209.,426.,plate.y));
      float tagRail;
      raceTrays(coat,flange,plate.y,vViewPosition,tagRail);
      float lampCover=lampFace(flange);
      float visor;
      vec3 cabins=habitatBand(flange.xy,plate.y,habitat*metal,visor);
      vec3 body=alloy;
      body=mix(body,vec3(.45,.113,.032),livery.r*clean*.52);
      body=mix(body,vec3(.57,.653,.699),livery.g*clean*.34);
      body=mix(body,vec3(.012,.027,.039),decks.b*habitat*clean*.842);
      vec3 macro=floor(P/vec3(336.,211.,336.));
      float alloyMix=dot(axis,vec3(grit(macro.zy),grit(macro.xz),grit(macro.xy)));
      body*=mix(1.,strip,.607)*cavity*(.85+.33*alloyMix);
      body*=coat.finish;
      body+=coat.foil*vec3(.093,.098,.104)*cavity;
      body=mix(body,vec3(.004,.010,.018),visor*.83);
      body=mix(body,vec3(.59,.62,.61),cut*.24*cavity);
      vec3 frame=mix(vec3(.031,.047,.057),alloy*.247,lampCover);
      diffuseColor.rgb=mix(body,frame,lamps);
      vec3 crew=(vec3(1.95,.765,.221)*decks.r+vec3(.41,1.023,1.99)*decks.g)*habitat;
      float litRow=step(.35,grit(floor(vec2(P.x+P.z,P.y)/vec2(262.,38.))));
      float radio=mix(.07,.69,litRow)*(.37+.75*plate.y);
      vec3 task=crew*radio+livery.b*vec3(.225,.401,.62);
      vec3 service=(clean*task*.68+cabins*1.34)*(.52+.48*cavity);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      normal=swEmboss(slope*.316*clean,N,normal);
      normal=hullGradient(normal,-vViewPosition,P,coat.height*metal);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      float roughnessFactor=clamp(.43+.18*plate.y-.13*clean*roll.x-.11*cut+.04*weld+coat.rough*metal+.024,.308,.836);
   `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
      float metalnessFactor=clamp(.44+.14*clean*roll.x+.26*cut-.14*populated+metal*(.31*coat.foil-.24*coat.well),.15,.86);
   `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      totalEmissiveRadiance+=alloy*lamps*2.174*lampCover+service;
      totalEmissiveRadiance+=mix(vec3(.72,1.37,1.87),vec3(1.94,.757,.179),step(.51,plate.y))*tagRail*metal;
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 viewAxis=normalize(vViewPosition);
      float fresnel=pow(1.-clamp(dot(normal,viewAxis),0.,1.),3.9);
      float glint=max(0.,dot(N,sourceLocal))*(1.-yardShadow)*beam*localFraction;
      vec3 reflectedSky=vec3(.06,.129,.226)*(.38+.42*max(0.,-N.y));
      outgoingLight*=mix(.76,1.,lamps)*mix(.86,1.,cavity);
      outgoingLight+=cavity*metal*fresnel*(reflectedSky+starTint*glint*1.35);
      outgoingLight+=vec3(.55,.67,.745)*cut*(.071+glint*.17);
      vec3 earth=vec3(.109,.168,.239)*(.38+.63*max(0.,-N.y));
      float shade=mix(.45,1.,cavity)*(1.-.61*coat.well);
      outgoingLight+=earth*(body+.025)*shade*metal;
      outgoingLight+=coat.foil*(.031+.158*fresnel)*metal*shade*mix(vec3(.62,.787,.94),starTint,glint);
      #include <opaque_fragment>
   `,
        )
    directionalPass(shader, light)
  }
  return shell
}
