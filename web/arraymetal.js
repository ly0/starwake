import * as T from 'three'
import { plateStock } from './casttextures.js'
import { pressedMetal } from './pressmetal.js'
import { waveMount } from './phasearray.js'

// Polar etching follows the glass, independent of flight attitude or camera.
// The blue and amber specular streaks are evaluated in reflection space.
// At distance, integrate the engraved lines into a continuous coating.
let material
export function arrayMetal() {
  if (material) return material
  const m = (material = new T.MeshStandardMaterial({ metalness: 0.7, roughness: 0.26 }))
  const stock = plateStock()
  const stamp = { value: 0 }
  stock.ready.then((images) => {
    stamp.value = +images.every(Boolean)
  })
  const alignment = new T.Matrix4().makeRotationFromEuler(new T.Euler(...waveMount))
  const toPlate = new T.Matrix3().setFromMatrix4(alignment).transpose()
  m.customProgramCacheKey = () => 'sw-control-array-1'
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      toPlate: { value: toPlate },
      stamp,
      casting: { value: stock.texture },
      codes: { value: stock.label },
    })
    const vary = `varying vec3 skin, alloy, axis;
    varying vec4 layer;
   `
    shader.vertexShader =
      vary +
      `
    attribute vec3 paint;
    attribute vec4 finish;
   ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     skin=position;
     alloy=paint;
     axis=normal;
     layer=finish;
   `,
      )
    shader.fragmentShader =
      vary +
      pressedMetal +
      `
    uniform mat3 toPlate;
    uniform sampler2D casting,codes;
    uniform float stamp;
    float border(float p, float halfWidth) {
      float width=max(.0001,fwidth(p));
      float line=abs(fract(p+.5)-.5);
      float edge=1.-smoothstep(halfWidth-width*.5,halfWidth+width*.5,line);
      return mix(edge,2.*halfWidth,smoothstep(.34,.95,width));
    }
   ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 sheet=toPlate*skin;
      float radius=max(length(sheet.xy),.001);
      float theta=atan(sheet.y,sheet.x)*.159154943;
      float major=border(theta*24.,.013);
      float petal=border(theta*96.,.007);
      float track=border(radius*74.,.019);
      float grid=border(radius*307.,.053);
      float dish=step(.85,layer.x);
      float unlit=1.-step(.02,layer.z);
      vec3 direction=normalize(axis);
      vec3 weights=swCoverage(direction);
      vec3 bump;
      vec2 grit=swRoll(casting,skin*1.56,weights,bump);
      vec4 marks=swSheet(codes,skin*1.63,weights);
      float etch=max(major,max(petal*.58,track*.66));
      float panel=mix(.98,clamp(grit.y*1.11,.67,1.28)*marks.a,stamp);
      vec3 join=(1.-layer.w)*vec3(.5,.56,.6);
      vec3 steel=alloy*(vec3(panel)-join);
      steel=mix(steel,vec3(.69,.267,.079),marks.r*.64*stamp);
      steel=mix(steel,vec3(.72,.78,.81),marks.g*.64*stamp);
      vec3 mirror=alloy*(.986-.565*etch-.29*grid)*mix(1.,panel,.15);
      diffuseColor.rgb=mix(alloy,mix(steel,mirror,dish),unlit);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
     float roughnessFactor=mix(clamp(layer.y+.047+.27*(1.-panel),.20,.82),.193+.188*etch+.056*grid,dish);
   `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
     float metalnessFactor=layer.x;
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
     normal=swEmboss(bump*stamp*unlit*mix(.66,.041,dish),direction,normal);
   `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
     totalEmissiveRadiance+=alloy*(layer.z*.68+.044*layer.w);
     totalEmissiveRadiance+=unlit*(1.-dish)*stamp*vec3(.1,.28,.44)*marks.b;
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
     vec3 eye=normalize(vViewPosition);
     float fresnel=pow(clamp(1.-abs(dot(normal,eye)),0.,1.),3.);
     vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
     float curtain=dot(ray,vec3(.494,.79,-.37))+.116;
     float haze=exp(-17.*curtain*curtain);
     float line=exp(-340.*curtain*curtain);
     float gold=dot(ray,vec3(-.72,.43,.546))-.47;
     vec3 sky=vec3(.03,.073,.113)+haze*vec3(.064,.169,.23)+line*vec3(.16,.21,.218);
     sky+=exp(-101.*gold*gold)*vec3(.31,.175,.064);
     outgoingLight+=sky*sqrt(alloy)*dish*(1.-etch*.87-grid*.08)*(.64+fresnel);
     outgoingLight+=fresnel*vec3(.045,.137,.18)*layer.w;
     #include <opaque_fragment>
   `,
        )
  }
  return m
}
