import * as T from 'three'
import { V } from './course.js'

// Visibility of the sky in the intact foundry. Bake the principal
// octants into one small depth atlas, independent of the camera. Live
// starlight and point sources still use the current rigid transforms.
const size = 768
const views = []
for (const x of [-1, 1])
  for (const y of [-1, 1])
    for (const z of [-1, 1]) {
      views.push(V(x + 0.139 * z, y - 0.131 * x, z - 0.172 * y).normalize())
    }
export function skylight(extent) {
  const camera = new T.OrthographicCamera(-extent, extent, extent, -extent, 0.001, 4 * extent)
  const matrices = views.map((v) => {
    camera.position.copy(v).multiplyScalar(extent * 2)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    return new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  })
  const atlas = new T.WebGLRenderTarget(size * 4, size * 2, {
    format: T.RedFormat,
    depthTexture: new T.DepthTexture(size * 4, size * 2, T.UnsignedIntType),
    magFilter: T.NearestFilter,
    minFilter: T.NearestFilter,
  })
  const uniforms = {
    vault: { value: atlas.depthTexture },
    skyView: { value: matrices },
    skyAxis: { value: views },
    skySize: { value: 0 },
  }
  let ready = false
  function bake(renderer, scene) {
    if (ready) return
    const save = renderer.getRenderTarget()
    const clear = renderer.autoClear
    try {
      renderer.setRenderTarget(atlas)
      renderer.autoClear = false
      renderer.clear()
      for (const [i, v] of views.entries()) {
        camera.position.copy(v).multiplyScalar(extent * 2)
        camera.lookAt(0, 0, 0)
        atlas.viewport.set((i % 4) * size, (i >> 2) * size, size, size)
        renderer.setRenderTarget(atlas)
        renderer.render(scene, camera)
      }
      ready = true
      uniforms.skySize.value = size
    } finally {
      renderer.autoClear = clear
      renderer.setRenderTarget(save)
    }
  }
  return { uniforms, bake, isReady: () => ready }
}

export const occlusion = `
  uniform sampler2D vault;
  uniform vec3 skyAxis[8];
  uniform mat4 skyView[8];
  uniform float skySize;
  float ambient(vec3 normal,float age) {
    if(skySize==0.)return .79;
    float lit=0.,weight=0.;
    for(int i=0;i<8;i++){
      float cosA=max(0.,dot(normal,skyAxis[i]));
      if(cosA<=0.)continue;
      vec3 q=(skyView[i]*vec4(restPoint,1.)).xyz*.5+.5;
      vec2 cell=vec2(i%4,i/4);
      vec2 st=(clamp(q.xy,.001,.999)+cell)*vec2(.25,.5);
      float distance=(q.z-texture(vault,st).r)*skySize;
      float attenuation=1.-smoothstep(.113,.762,distance-.326*(1.-cosA));
      lit+=cosA*attenuation;
      weight+=cosA;
    }
    float value=lit/max(weight,.01);
    float release=smoothstep(0.,4.7,age);
    return mix(.117+.883*value,.576+.424*value,release);
  }
`
