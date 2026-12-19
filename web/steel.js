import { retryModel } from './modelrequest.js'
// One linear atlas for the fleet. A material may be painted, re-fitted or
// used at a different model scale without rebuilding a texture or a mesh.
import * as T from 'three'
import { pressedMetal } from './pressmetal.js'

let task, atlas
export function rollSteel() {
  if (typeof document === 'undefined') return
  return (task ??= retryModel(() =>
    new T.TextureLoader().loadAsync(new URL('./media/hulls/plates.png', import.meta.url).href),
  )
    .then((tex) => {
      tex.name = 'Starwake / fitted plates'
      tex.wrapS = tex.wrapT = T.RepeatWrapping
      tex.anisotropy = 4
      atlas = tex
    })
    .catch(() => {
      // The coarser hull-space paint and relief remain playable offline if
      // this optional asset is absent.
      task = undefined
    }))
}

export function steel(material) {
  if (!atlas) return false
  material.normalMap = atlas
  material.bumpMap = material.roughnessMap = null
  material.normalScale.set(0.74, 0.74)
  return true
}

// Plate pitch is a property of the real hull, independent of the orbit
// camera's scale. The broad weather pass and fine relief have different
// frequencies so the hull keeps some tonal structure in tactical views.
export function machine(shader, pitch) {
  shader.uniforms.swPitch = { value: pitch }
  const shell = 'varying vec3 swShell,swAxis;\n'
  shader.vertexShader =
    shell +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n swShell=position;swAxis=normal;',
    )
  shader.fragmentShader =
    shell +
    pressedMetal +
    'uniform float swPitch;\n' +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      vec3 swUnit=normalize(swAxis),swBias=swCoverage(swUnit),swStamp;
      vec3 swMetal=swShell*(swPitch/2.48);
      vec2 swPlate=swRoll(normalMap,swMetal,swBias,swStamp);
      vec3 swWash=swSheet(map,swShell*(.257+.143*swPitch),swBias).rgb;
      float swBare=swPlate.x;
      diffuseColor.rgb*=mix(vec3(1.),swWash,.62)*(swPlate.y*1.152);
    `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
      float roughnessFactor=clamp(roughness+.071-.345*swBare+.126*(1.-swPlate.y),.193,.81);
    `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `
      float metalnessFactor=clamp(metalness-.018+swBare*.31,.085,.9);
    `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      normal=swEmboss(swStamp*normalScale.x,swUnit,normal);
    `,
      )
}
