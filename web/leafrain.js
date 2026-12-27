// The same rain history that darkens the ground stays on exposed
// branches after a shower. Keep the broad colour change on portraits.
// The small highlights fade out before the branch fans fold away.
export function wetCanopy(shader, storm, distant, snow) {
  shader.uniforms.crownWeather = storm
  const stain = `
    float rainSkin=crownWeather.z${snow ? '*(1.-smoothstep(.025,.49,mantle))' : ''};
    float caught=rainSkin*(.37+.63*skyPass);
    diffuseColor.rgb *= 1.-caught*vec3(.24,.22,.18);
  `
  const film = `
    float surfaceFilm=0.;
    float wetShine=0.;
    if(caught>.0001){
      vec3 towardEye=normalize(vViewPosition);
      float facing=abs(dot(normal,towardEye));
      float edge=1.-min(facing,1.);
      float fresnel=.025+.261*edge*edge*edge*edge*edge;
      vec3 back=reflect(-towardEye,normal);
      float aperture=clamp(window.a+dot(through,back),0.,1.);
      float upwards=clamp(dot(back,crownBasis[1])*.7+.31,0.,1.);
      float foliage=step(.5,max(vMapUv.x,vMapUv.y));
      float roundLeaf=step(.5,vMapUv.x)*(1.-step(.5,vMapUv.y));
      float closeLeaf=1.-smoothstep(92.,332.,length(vViewPosition));
      // A fractured stem absorbs more than a waxy blade. Read the
      // original spray texture before its colour is tinted by the tree.
      float polish=.19+foliage*(.10+.65*smoothstep(.28,.92,bladeTone)+.18*roundLeaf);
      float exposed=.48+.52*smoothstep(.18,.73,aperture);
      surfaceFilm=caught*closeLeaf*polish;
      wetShine=surfaceFilm*fresnel;
      // Many needle normals share a single branch fan. Broaden
      // the grazing peak on needles but keep the broadleaf response.
      float needles=foliage-roundLeaf;
      wetShine/=1.+9.*needles*wetShine;
      diffuseColor.rgb*=1.-caught*closeLeaf*(.17-.09*foliage);
      #if NUM_HEMI_LIGHTS > 0
        totalEmissiveRadiance+=hemisphereLights[0].skyColor*(wetShine*aperture*exposed*(.20+.8*upwards)*2.8);
      #endif
    }
  `
  const sun = `
    #if UNROLLED_LOOP_INDEX == 0
      if(surfaceFilm>.0001){
        // Read the sun after the branch shadow and canopy occlusion.
        vec3 lobe=reflect(-directLight.direction,normal);
        float shine=max(0.,dot(lobe,geometryViewDir));
        float inc=max(0.,dot(normal,directLight.direction));
        totalEmissiveRadiance+=directLight.color*(inc*wetShine*pow(shine,18.)*2.46);
      }
    #endif
  `
  let source = shader.fragmentShader
  if (!distant) {
    source = source
      .replace('#include <color_fragment>', 'float bladeTone=diffuseColor.g;\n#include <color_fragment>')
      .replace(
        /(getDirectionalLightInfo\( directionalLight, directLight \);[^]*?)(RE_Direct\( directLight,)/,
        '$1' + sun + '$2',
      )
  }
  shader.fragmentShader =
    'uniform vec4 crownWeather;\n' +
    source.replace(
      '#include <emissivemap_fragment>',
      stain + (distant ? '' : film) + '\n#include <emissivemap_fragment>',
    )
}
