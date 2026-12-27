import { pelage, tracePelage } from './pelage.js'
import { waterOnFur, wetNap, coatReflection } from './raincoat.js'
import { apparentShelf } from './waterlens.js'
import * as T from 'three'
import { gravel } from './gravel.js'

const vertex = `
attribute vec3 pigment;
attribute vec4 traits;
attribute vec2 mantle;
varying vec3 shell,bindSite;
varying vec4 finish;
varying vec2 camber;
`
const interfaceCode = `
varying vec3 shell,bindSite;
varying vec4 finish;
varying vec2 camber;
uniform sampler2D pores;
uniform vec3 mistTint,vault;
uniform vec4 life;
vec3 fleckHash(vec2 cell){
    vec3 p=fract(cell.xyx*vec3(.11369,.1071,.13787));
    p+=dot(p,p.yzx+33.33);
    return fract((p.xxy+p.yzz)*p.zyx);
}
// Jittered, isolated spots. Integrate the margin over the pixel instead
// of leaving blinking pinpoints at a shallow incidence.
float flecks(vec2 point,float limit){
    float edge=clamp(.54*length(fwidth(point)),.013,.42);
    vec3 cell=fleckHash(floor(point));
    vec2 d=fract(point)-(.22+.56*cell.xy);
    float r=.053+cell.z*cell.z*.149;
    float pulse=1.-smoothstep(r-edge,r+edge,length(d));
    return pulse*smoothstep(limit,limit+.14,cell.z)*(1.-smoothstep(.09,.36,edge));
}
`
export function iridescence(name, pigment, life, sky) {
  const m = new T.MeshStandardMaterial({ roughness: 0.5, metalness: 0.067 })
  m.customProgramCacheKey = () => name
  m.onBeforeCompile = (s) => {
    const fur = name === 'tine' ? 0.487 : name === 'bristle' ? 0.46 : 0
    if (fur) {
      s.uniforms.coatStorm = sky?.storm || { value: new T.Vector4() }
      s.uniforms.fibres = { value: pelage() }
    }
    s.uniforms.pores = { value: gravel() }
    s.uniforms.life = { value: life }
    s.uniforms.mistTint = sky?.mist || { value: new T.Vector3(0.389, 0.567, 0.771) }
    s.uniforms.vault = sky?.upper || { value: new T.Vector3(0.079, 0.248, 0.485) }
    s.vertexShader =
      (fur ? 'varying vec3 mantleNormal;\n' : '') +
      vertex +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      ${fur ? 'mantleNormal=normal;' : ''}
      shell=pigment;
      bindSite=position;
      camber=mantle;
      finish=traits;
    `,
      )
    if (name === 'pennant' || name === 'baleen') apparentShelf(s, sky)
    s.fragmentShader = interfaceCode + (fur ? tracePelage + waterOnFur : '') + s.fragmentShader
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', pigment)
      .replace(
        '#include <roughnessmap_fragment>',
        `
     #include <roughnessmap_fragment>
     roughnessFactor=clamp(finish.x+.156*(poresAt.r-.5)*binding+.04*grain,.128,.858);
     `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
     #include <normal_fragment_maps>
     vec3 dx=dFdx(-vViewPosition);
     vec3 dy=dFdy(-vViewPosition);
     vec3 nx=cross(dy,normal);
     vec3 ny=cross(normal,dx);
     float basisDet=dot(dx,nx);
     vec3 slope=(dFdx(bump)*nx+dFdy(bump)*ny)*sign(basisDet);
     normal=normalize(normal-.00206*slope/max(.000005,abs(basisDet)));
     ${fur ? wetNap(fur) : ''}
     `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
     #include <emissivemap_fragment>
     vec3 eye=normalize(vViewPosition);
     vec3 rayDir=reflect(-eye,normal);
     vec3 outer=inverseTransformDirection(rayDir,viewMatrix);
     float grazing=pow(1.-max(.001,dot(eye,normal)),3.);
     float up=smoothstep(-.08,.41,outer.y);
     vec3 glint=mix(.246*mistTint,mix(mistTint,vault,smoothstep(.013,.736,outer.y)),up);
     float pearl=finish.z;
     float nacre=.4+.39*cos(5.23*grazing+.816*ax+2.31*tintBias);
     totalEmissiveRadiance+=glint*(grazing*.281+.006)*(1.+pearl*2.7);
     totalEmissiveRadiance+=glint*pow(pearl,3.)*(.19+.72*exp(-abs(outer.y-.46)*9.));
     totalEmissiveRadiance+=back*face*vec3(.036,.243,.236)*(.25+grazing)*nacre*(.33+glint);
     totalEmissiveRadiance+=signal*diffuseColor.rgb*(1.513+.442*life.y);
     ${fur ? coatReflection : ''}
     `,
      )
  }
  return m
}
