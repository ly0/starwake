import * as T from 'three'
import { finishMap, plateShader } from './finishgrain.js'
import { surfacePrint, toolStock } from './surfacestock.js'
import { shopPrint } from './shoplight.js'

// All projections, including the mineral grain, travel with the piece.
// Only lighting is evaluated in the factory and planet frames. A pin on
// the rocking beam passes through the same rain and pools of light as a
// stationary handrail without swimming through its own scratch pattern.
export function machinePaint(feed, carriesOre) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.64, metalness: 0.27 })
  const stock = toolStock(mat, carriesOre)
  stock.swFinishMap = finishMap(mat)
  mat.name = 'Mill / enamel, burnished tools and broken ore'
  mat.customProgramCacheKey = () => 'sw-press-tools-2'
  const local = `
    varying vec4 toolUV;
    varying vec3 toolNormal;
    varying vec3 toolPosition;
  `
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, feed, stock)
    s.vertexShader =
      'attribute vec2 plate;\n' +
      local +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 q=abs(normal);
      vec2 p=q.y>max(q.x,q.z)?position.xz:(q.x>q.z?position.zy:position.xy);
      toolUV=vec4(p,plate);
      toolNormal=normalize(mat3(batchingMatrix)*normal);
      toolPosition=(batchingMatrix*vec4(position,1.)).xyz;
    `,
      )
    s.fragmentShader =
      local +
      plateShader +
      surfacePrint +
      shopPrint +
      `
      uniform vec4 stackRain;
      uniform sampler2D swScuff, swOre;
      uniform vec3 swWorn, swLoad;
      uniform vec3 stackSun;
    ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 base=diffuseColor.rgb;
      float rock=toolUV.w;
      float machined=1.-step(.25,abs(toolUV.z-1.));
      float pilotLamp=1.-step(.25,abs(toolUV.z-2.));
      float refractory=1.-step(.25,abs(toolUV.z-3.));
      vec2 metre=toolUV.xy;
      float footprint=max(length(dFdx(metre)),length(dFdy(metre)));
      float nearTool=1.-smoothstep(.009,.054,footprint);
      vec3 raw=mix(vec3(.545),texture2D(swScuff,metre*.841+vec2(.089,.197)).rgb,swWorn.x);
      vec3 dry=clamp(vec3(.568)+(raw-.533)*1.69,.301,.815);
      vec3 vein=texture2D(swOre,metre*1.64+vec2(.477,.597)).rgb;
      vec3 dirt=mix(vec3(.54),texture2D(swScuff,metre*vec2(.471,.22)+vec2(.731,.32)).rgb,swWorn.x);
      vec3 dust=mix(vec3(.54),texture2D(swScuff,metre*vec2(3.11,2.94)+vec2(.26,.275)).rgb,swWorn.x);
      dust=mix(dust,vein+vec3(.235),rock*swLoad.x);
      float pitting=sheetLight(dry)-.568;
      float casting=sheetLight(dirt)-.54;
      float roughOre=sheetLight(dust)-.54;
      float burnish=smoothstep(.011,.109,pitting+roughOre*.11);
      float rust=smoothstep(.042,.23,dry.r-dry.b+.17*casting);
      float up=clamp(toolNormal.y,0.,1.);
      float soot=clamp(.075+.17*up-1.73*casting-.36*pitting,.0,.75);
      float tin=clamp(machined+.85*burnish,0.,1.);
      float grain=clamp(roughOre+.78*casting,-.34,.31);
      vec3 enamel=base*clamp(vec3(1.)+(dry-.568)*2.18+vec3(grain*.88),.26,1.95);
      enamel=mix(enamel,vec3(.326,.325,.289),.57*burnish);
      enamel*=mix(vec3(1.),vec3(.67,.411,.238),rust*(1.-machined));
      enamel*=1.-.39*soot;
      vec3 ore=base*clamp(vec3(1.)+3.47*(dust-.54)+vec3(casting),.18,2.);
      vec3 chipped=pow(vein,vec3(2.31))*(.52+4.31*base);
      ore=mix(ore,chipped,swLoad.x);
      ore+=vec3(.216,.196,.166)*smoothstep(.115,.295,grain);
      vec3 faceN=inverseTransformDirection(normalize(vNormal),viewMatrix);
      float rain=clamp(max(stackRain.x,stackRain.z),0.,1.);
      float wet=rain*(.25+.75*max(.0,faceN.y))*(.44+.56*smoothstep(-.082,.05,casting));
      float relief=mix(.0091*pitting+.0066*grain,.037*grain,rock)*nearTool;
      float polish=mix(.16+.576*tin,.082*smoothstep(.12,.287,grain),rock);
      float finish=mix(.576+.13*soot-.289*tin-.41*grain,.689-.891*grain,rock);
      diffuseColor.rgb=mix(enamel,ore,rock)*(1.-(.29+.17*rock)*wet);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(mix(finish,.159,wet),.122,.96);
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
      normal=sheetRelief(normal,-vViewPosition,relief);
      weatherPlate(metre,.771,rock,wet,(1.-pilotLamp)*(1.-refractory),
                   -vViewPosition,normal,diffuseColor.rgb,roughnessFactor,metalnessFactor);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 V=normalize(vViewPosition);
      vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
      float grazed=pow(1.-clamp(dot(V,normal),0.,1.),4.);
      float skyLight=smoothstep(-.19,.37,stackSun.y);
      float glint=pow(max(.0,dot(R,stackSun)),76.)*(1.-.95*stackRain.y);
      vec3 sky=mix(vec3(.051,.058,.044),vec3(.478,.636,.769),smoothstep(-.179,.13,R.y));
      sky=mix(sky,vec3(.151,.333,.496),smoothstep(.13,.713,R.y));
      sky+=glint*vec3(.774,.623,.529);
      vec3 brdf=grazingLight(diffuseColor.rgb,metalnessFactor,roughnessFactor,dot(V,normal));
      vec3 indirect=sky*(.084+.916*skyLight)*brdf;
      outgoingLight+=indirect*(.67+.12*grazed+.21*wet);
      outgoingLight=shopLight(toolPosition,toolNormal,diffuseColor.rgb,outgoingLight);
      outgoingLight+=base*(pilotLamp*shopLights+refractory*shopKiln);
      #include <opaque_fragment>
    `,
        )
  }
  return mat
}
// The mouth uses a shallow perspective recess behind the metal bars.
// The volume source still consumes the real fire colour. A cold ingot
// bed stays dark when only the electrical work lights are running.
export function hearthPaint() {
  const mat = new T.MeshBasicMaterial({ color: 0xffffff })
  const cycle = { value: 0 }
  mat.name = 'Mill / refractory throat'
  mat.customProgramCacheKey = () => 'sw-hearth-1'
  mat.onBeforeCompile = (s) => {
    s.uniforms.flameCycle = cycle
    const local = `
      varying vec3 vent;
      varying vec2 furnaceView;
    `
    s.vertexShader =
      local +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      vent=vec3(position.xy+.5,instanceMatrix[3].x);
      vec3 ray=normalize(transpose(mat3(modelViewMatrix))*(-mvPosition.xyz));
      furnaceView=ray.xy/max(.46,abs(ray.z));
    `,
      )
    s.fragmentShader =
      local +
      `
      uniform float flameCycle;
      float kilnCoal(vec2 p){
        vec3 a=fract(p.xyx*vec3(.11369,.13787,.12341));
        a+=dot(a,a.yzx+19.19);
        return fract((a.x+a.y)*a.z);
      }
      float kilnSwirl(vec2 p){
        vec2 c=floor(p),u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(kilnCoal(c),kilnCoal(c+vec2(1,0)),u.x),
                   mix(kilnCoal(c+vec2(0,1)),kilnCoal(c+1.),u.x),u.y);
      }
    ` +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 inner=vent.xy-.5;
      vec2 v=vent.xy-furnaceView*vec2(.087,.196);
      vec2 face=abs(inner);
      float throat=smoothstep(.0,.154,.5-max(face.x,.64*face.y));
      float wall=smoothstep(.0,.16,.5-face.y)*smoothstep(.0,.093,.5-face.x);
      float lip=smoothstep(.0,.175,.5-abs(v.x-.5));
      float t=flameCycle;
      vec2 k=v*vec2(10.1,2.76)+vec2(vent.z*3.771,-1.914*t);
      float fuel=kilnSwirl(k);
      vec2 f=k*vec2(1.702,1.81)+vec2(2.67*fuel-.781,.573*fuel-1.62*t);
      float flame=kilnSwirl(f);
      float streak=kilnSwirl(vec2(4.813*f.x+.71*f.y,2.43*f.y+1.9*t));
      float tongue=.62*fuel+.29*flame+.09*streak;
      float fire=smoothstep(.22,.776,tongue+.13-.305*(v.y-.42));
      float base=1.-smoothstep(.079,.217,abs(v.y-.27));
      float heat=clamp((.138+.77*fire+.214*base)*(.63+.37*lip),0.,1.);
      vec3 embers=mix(vec3(.239,.011,.002),vec3(1.31,.221,.016),smoothstep(.0,.619,heat));
      embers=mix(embers,vec3(2.99,1.651,.477),smoothstep(.588,1.,heat));
      float hot=step(.5,diffuseColor.r);
      float edge=(.109+.891*wall)*(.427+.573*throat);
      float cycle=.38+.12*diffuseColor.r;
      vec3 cold=vec3(.008,.006,.005)*(.7+wall*.44);
      outgoingLight=mix(cold,embers*edge*cycle,hot);
      #include <opaque_fragment>
    `,
      )
  }
  return { mat, cycle }
}
