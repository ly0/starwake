import { ShaderChunk } from 'three'

// The sun uses a 350 m orthographic shadow map on the lander. Buildings
// and tall trees can cross its sides or depth planes well inside the
// view. Fade the map alone at the border; the wider contact layer stays.
export function fadeSunShadow(shader) {
  const base = ShaderChunk.lights_fragment_begin
  const strength = 'directionalLightShadow.shadowIntensity'
  const chunk = base.replace(strength, '(' + strength + '*sunEdge(vDirectionalShadowCoord[ i ]))')
  shader.fragmentShader =
    `
    float sunEdge(vec4 point) {
      vec3 edge=abs(point.xyz/point.w*2.-1.);
      return 1.-smoothstep(.65,.97,max(max(edge.x,edge.y),edge.z));
    }
  ` + shader.fragmentShader.replace('#include <lights_fragment_begin>', chunk)
}
