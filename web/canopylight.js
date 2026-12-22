// Transform visibility from the unscaled trunk into the current light
// frame. The upper rays see skylight even when the sun is behind a hill.
// Preserve the existing shadow map on the ground and the fine twigs.
export function canopyLight(shader, distant) {
  const frame = 'flat varying mat3 crownBasis;\n'
  const vertex = distant ? '' : 'attribute vec4 windowLight; varying vec4 crownLight;\n'
  shader.vertexShader =
    frame +
    vertex +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    mat3 branches=mat3(modelViewMatrix)*mat3(instanceMatrix);
    crownBasis=mat3(normalize(branches[0]),normalize(branches[1]),normalize(branches[2]));
    ${distant ? '' : 'crownLight=windowLight;'}
  `,
    )
  const input = distant ? 'uniform sampler2D canopyWindows;\n' : 'varying vec4 crownLight;\n'
  const read = distant
    ? `
    vec4 window=sampleRing(canopyWindows,vMapUv)/max(diffuseColor.a,.035);
  `
    : 'vec4 window=crownLight;'
  const direction = `
    // The first moment points out of the more open side of this
    // specific bough. The whole tree must not face the viewer.
    vec3 through=crownBasis*(2.*window.rgb-1.);
    float skyPass=clamp(window.a+.667*dot(through,crownBasis[1]),0.,1.);
  `
  const normal = distant
    ? `
    normal=normalize(.868*through+.488*crownBasis[1]);
  `
    : ''
  const fragment = shader.fragmentShader
    .replace('#include <color_fragment>', read + direction + '\n#include <color_fragment>')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normal)
    .replace(
      /(getDirectionalLightInfo\( directionalLight, directLight \);[^]*?)(RE_Direct\( directLight,)/,
      `$1
      #if UNROLLED_LOOP_INDEX == 0
        float sunPass=clamp(window.a+dot(through,directLight.direction),0.,1.);
        directLight.color*=.43+1.11*sunPass;
      #endif
      $2`,
    )
    .replace(
      '#include <lights_fragment_end>',
      `
      #include <lights_fragment_end>
      reflectedLight.indirectDiffuse*=mix(vec3(.757,.784,.836),vec3(1.296,1.282,1.226),skyPass);
    `,
    )
  shader.fragmentShader = frame + input + fragment
}
