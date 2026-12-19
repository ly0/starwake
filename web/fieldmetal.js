import * as T from 'three'
import { pressedMetal } from './pressmetal.js'
import { plateStock } from './casttextures.js'

// A store, a lifting cradle and an antenna must still read as machinery
// when the scene draws them at the same distance as an inhabited station.
// Place fine sheets and stencils in the part's frame. Only emitters from
// the casting or the small status lamps in the atlas light up.
let shared
export function fieldMetal() {
  if (shared) return shared
  const metal = new T.MeshStandardMaterial({ roughness: 0.39, metalness: 0.62 })
  const { texture, label, ready } = plateStock()
  const rolled = { value: 0 }
  ready.then((entries) => {
    rolled.value = +(entries[0] && entries[1])
  })
  metal.customProgramCacheKey = () => 'sw-lift-arm-1'
  metal.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      stock: { value: texture },
      detail: { value: label },
      stamped: rolled,
    })
    const surface = `
      varying vec3 sitePoint, siteNormal, pigment;
      varying vec4 glaze;
    `
    shader.vertexShader =
      surface +
      `
      attribute vec3 paint;
      attribute vec4 finish;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      sitePoint=position;
      siteNormal=normal;
      pigment=paint;
      glaze=finish;
    `,
      )
    shader.fragmentShader =
      surface +
      pressedMetal +
      `
      uniform sampler2D stock, detail;
      uniform float stamped;
      vec3 swChines(vec3 p){
        vec3 d=max(fwidth(p),vec3(.0001));
        vec3 crease=abs(fract(p+.5)-.5);
        vec3 v=1.-smoothstep(vec3(.009)-d*.48,vec3(.021)+d*.51,crease);
        return v*(1.-smoothstep(vec3(.24),vec3(.92),d));
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
         #include <color_fragment>
         vec3 axis=normalize(siteNormal);
         vec3 normalWeight=swCoverage(axis);
         vec3 gradient;
         vec2 plate=swRoll(stock,sitePoint*1.241,normalWeight,gradient);
         vec4 mark=swSheet(detail,sitePoint*1.047+vec3(.215,.619,.169),normalWeight);
         vec3 seam=swChines(sitePoint*vec3(7.,7.,10.))*(1.-normalWeight);
         float lip=max(max(seam.x,seam.y),seam.z);
         float sheet=stamped*(1.-step(.01,glaze.z));
         float ao=mix(.143,1.,glaze.w*glaze.w);
         float shade=mix(1.,plate.y*1.491*mark.a+.093*plate.x,sheet);
         float wear=sheet*plate.x;
         vec3 surface=mix(pigment,vec3(.378,.145,.027),mark.r*.59*sheet);
         surface=mix(surface,vec3(.819,.864,.921),mark.g*.787*sheet);
         diffuseColor.rgb=surface*ao*shade*(1.-lip*.327*sheet);
       `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
         normal=swEmboss(gradient*sheet*.589,axis,normal);
       `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
         float roughnessFactor=clamp(glaze.y+.036+.123*(1.-shade)-.088*wear+.056*lip,.173,.84);
       `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
         float metalnessFactor=clamp(glaze.x+.112*wear,.05,.885);
       `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
         totalEmissiveRadiance+=pigment*(glaze.z*.833+glaze.x*.046*ao)
              +vec3(.201,.512,.869)*sheet*mark.b*(.46+.54*ao);
       `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
         float limb=pow(1.-abs(dot(normal,normalize(vViewPosition))),4.);
         outgoingLight+=vec3(.073,.145,.241)*limb*ao;
         #include <opaque_fragment>
       `,
        )
  }
  shared = metal
  return metal
}
