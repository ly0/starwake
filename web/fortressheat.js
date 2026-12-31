import * as T from 'three'

// The installation has its own instance of the plated material. Illuminate
// its actual steel, and leave the moorings elsewhere in the system alone.
// Each light is in the same kilometre frame as the camera and the impact.
const uniforms = `
uniform vec4 swRupture;
uniform vec4 swMolten[5];
uniform vec3 swHeat[5];
`
const glow = `
  if (swRupture.w > -0.5) {
    float age = swRupture.w;
    vec3 epicentre = (viewMatrix * vec4(swRupture.xyz, 1.)).xyz;
    float rangeKm = length(epicentre+vViewPosition);
    // Buses fail in order of distance from the cut. The remaining dark
    // sections still reflect starlight and receive light from their peers.
    float lost = smoothstep(0., 1.4, age - rangeKm * .064);
    // Deck banks on a shared bus go dark in sequence. Keep the
    // hull's diffuse and specular response under the failing strips.
    vec3 delta = (epicentre+vViewPosition)*mat3(viewMatrix);
    float bank = floor(delta.y*.41) + 17.*floor(delta.x*.11) + 7.*floor(delta.z*.11);
    float stagger = .66 * fract(sin(bank * 18.492) * 348.327);
    float dropout = smoothstep(.0,.24,age - rangeKm * .064 - stagger);
    totalEmissiveRadiance *= 1. - .987 * mix(lost, dropout, .72);
    float charred = smoothstep(0., 1., age)*exp(-rangeKm*.054);
    diffuseColor.rgb *= 1. - .78 * charred;
    roughnessFactor = mix(roughnessFactor, .83, charred);
  }
  for (int j=0;j<5;j++) {
    vec4 l=swMolten[j];
    if(l.w<=0.)continue;
    vec3 toLight=(viewMatrix*vec4(l.xyz,1.)).xyz + vViewPosition;
    float d2=dot(toLight,toLight)/max(.001,l.w*l.w);
    float fall=max(0.,1.-d2);
    float rim=max(0.,dot(normal,normalize(toLight+vec3(.00001))));
    totalEmissiveRadiance+=swHeat[j]*fall*fall*(.032+.71*rim+1.32*exp(-d2*58.));
  }
`
const fade = `
  if(swRupture.w>22.) {
    float fade=smoothstep(22.,30.94,swRupture.w);
    // Dither in screen space so a fading foreground plate doesn't
    // continue to hide the sky at the end of the debris lifetime.
    float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    if(dither<fade)discard;
    outgoingLight*=1.-.79*fade;
  }
`

export function heatMaterial(plate) {
  const rupture = new T.Vector4(0, 0, 0, -1)
  const lights = Array.from({ length: 5 }, () => new T.Vector4(0, 0, 0, 0))
  const heat = lights.map(() => new T.Color())
  const compile = plate.onBeforeCompile,
    key = plate.customProgramCacheKey()
  plate.customProgramCacheKey = () => key + '-core-breach-1'
  plate.onBeforeCompile = function (shader, ...args) {
    compile.call(this, shader, ...args)
    Object.assign(shader.uniforms, {
      swRupture: { value: rupture },
      swMolten: { value: lights },
      swHeat: { value: heat },
    })
    const step = '#include <lights_physical_fragment>'
    const end = '#include <opaque_fragment>'
    shader.fragmentShader =
      uniforms + shader.fragmentShader.replace(step, glow + step).replace(end, fade + end)
  }
  let index = 0
  function reset() {
    index = 0
    for (const light of lights) light.w = 0
  }
  function light(point, width, hue, power) {
    if (index >= lights.length || !(width > 0 && power > 0)) return
    lights[index].set(point.x, point.y, point.z, width)
    heat[index++].setHex(hue).multiplyScalar(power)
  }
  function loss(point, age) {
    reset()
    rupture.set(point.x, point.y, point.z, age)
  }
  return { light, reset, loss }
}
