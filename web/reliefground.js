import * as T from 'three'
import { grain } from './longlens.js'
import { basis, unitPoint } from './geodesy.js'
import { facesFor } from './reliefgrid.js'

// Work in metres on a tangent plane. Send the remainder of the large
// planetary origin separately, before it loses precision in a float.
const fragment = `
uniform highp sampler3D grit;
uniform mat3 axes;
uniform vec3 anchor;
uniform float landscapeType;
varying vec3 at,lev;
varying float pool,occlusion;
float micro,hotGlow;
#ifdef SW_REFLECT_SEA
uniform mat4 seaView;
uniform sampler2D seaImage;
uniform float glint;
#endif
float stone(vec3 p){
  // Power-of-two scales share a periodic volume. Derivatives suppress
  // detail smaller than the projected footprint, including on cliff faces.
  return texture(grit,p/64.).r-.5;
}
vec4 rockFace(){
  vec3 pos=anchor+axes*at;
  float a=stone(pos/1024.), b=stone(pos/256.);
  float c=stone(pos/64.), d=stone(pos/16.);
  float e=stone(pos/4.), f=stone(pos),g=stone(pos*4.);
  float field=a+.64*b+.44*c+.33*d+.17*e+.096*f+.057*g;
  float loam=b*.39+.47*c+.44*d+.41*e+.43*f+.28*g;
  float water=smoothstep(-.33,.28,pool);
  micro=(e*.44+f*.28+d*.77+c)*.79;
  hotGlow=0.;
  float h=at.y;
  float cliff=smoothstep(.07,.46,1.-normalize(lev).y+.114*e+.085*d);
  float frost=smoothstep(1310.,1940.,h+field*670.);
  float stripe=sin(h*.123+field*16.);
  float face=sin(h*.625+field*32.4);
  float seams=clamp(1.-fwidth(h)*.037,.0,1.)*(.057*stripe+.027*face);
  vec3 stonework=mix(vec3(.213,.208,.185),vec3(.524,.512,.468),.5+field*.56);
  vec3 soil;
  float rough=.91;
  if(landscapeType==2.){
    float ash=smoothstep(-.38,.55,field+.44*b);
    soil=mix(vec3(.094,.082,.098),vec3(.479,.265,.187),ash);
    stonework*=vec3(.94,.73,.68);
    soil*=1.-.32*exp(-19.*abs(field-.24*c));
    soil=mix(soil,vec3(.294,.107,.054),.57*exp(-.016*max(0.,h))*(.89+d));
  }else if(landscapeType==3.){
    soil=mix(vec3(.26,.472,.593),vec3(.76,.84,.876),smoothstep(-.6,.18,field+h*.00066));
    float split=exp(-38.*abs(field+.32*d));
    soil*=1.-split*vec3(.59,.31,.14);
    stonework*=vec3(.76,.93,1.16);
    rough=.58;
  }else if(landscapeType==4.){
    soil=mix(vec3(.235,.25,.28),vec3(.594,.564,.552),smoothstep(-.53,.54,field+.42*d));
    stonework*=vec3(.99,.96,1.);
  }else if(landscapeType==5.){
    soil=mix(vec3(.476,.251,.155),vec3(.891,.634,.372),smoothstep(-.61,.55,field+.19*b));
    // Elongated wind ripples with a short lee side. Resolve the three
    // scales independently to avoid moving bands at grazing incidence.
    float wind=dot(pos,vec3(.831,.342,.44));
    float dune=wind*.0071+5.9*a;
    float ridge=wind*.049+7.3*b+1.8*c;
    float sand=wind*.721+4.1*d+1.6*e;
    vec3 phase=vec3(dune,ridge,sand);
    vec3 fringe=sin(phase+.61*sin(phase))*(1.-smoothstep(vec3(.36),vec3(2.8),fwidth(phase)));
    soil*=1.+dot(fringe,vec3(.093,.081,.043));
    micro+=dot(fringe,vec3(1.42,.77,.42));
    stonework*=vec3(1.45,.81,.53);
  }else{
    vec3 green=landscapeType==7.?vec3(.22,.327,.202):vec3(.19,.317,.185);
    soil=mix(vec3(.089,.175,.14),green,smoothstep(-.62,.3,field));
    soil=mix(soil,vec3(.54,.46,.29),smoothstep(.24,.89,field+.3*loam));
    float sand=1.-smoothstep(.36,8.7,-pool+field*5.);
    soil=mix(soil,vec3(.73,.65,.452),sand*.87);
    stonework*=vec3(.97,.96,.93);
  }
  soil=mix(soil,stonework+seams,cliff);
  if(landscapeType==7.||landscapeType==0.)soil=mix(soil,vec3(.76,.828,.85),frost*(1.-cliff*.7));
  soil*=clamp(1.+(landscapeType==5.?.24:.36)*loam+.085*g,.61,1.37)*occlusion;
  float tide=max(0.,pool);
  float crestWidth=max(.79,fwidth(tide)*1.19);
  vec3 colour=soil;
  if(landscapeType==2.){
    // A frozen lid breaks into plates above the hotter channel floor.
    float edge=abs(.59*c+.38*d+.158*e+.082*f+.115*b);
    float plates=smoothstep(.14,.285,edge+.065*loam);
    float hot=clamp(.42+.34*field+.68*exp(-28.*edge)+.29*loam-.62*plates,0.,1.);
    float skin=mix(.53,1.,smoothstep(.2,26.,pool));
    vec3 metal=mix(vec3(.285,.055,.031),vec3(.994,.277,.023),smoothstep(.04,.52,hot));
    metal=mix(metal,vec3(1.,.737,.246),smoothstep(.47,1.,hot));
    hotGlow=water*hot*skin;
    colour=mix(soil,metal*skin,water);
  }else if(water>.0){
    vec3 shelf=mix(vec3(.45,.83,.766),vec3(.042,.411,.48),1.-exp(-tide*.119));
    vec3 deep=mix(shelf,vec3(.025,.137,.226),1.-exp(-tide*.009));
    deep*=1.+b*.36+c*.17;
    micro=mix(micro,(e*.15+f*.11+d*.25+c*.18),water);
    float foam=1.-smoothstep(.19,crestWidth,tide+.48*e);
    deep+=vec3(.104,.221,.197)*foam;
    colour=mix(soil,deep*(1.+loam*.16),water);
    rough=mix(rough,.328,water);
  }
  return vec4(sRGBTransferEOTF(vec4(max(vec3(.004),colour),1.)).rgb,rough);
}
`

export function terrainSheet(tile, c, ocean) {
  const geo = new T.BufferGeometry()
  const { vertices, depth, axis, cells } = tile
  const count = cells + 1
  geo.setAttribute('position', new T.BufferAttribute(vertices, 3))
  geo.setIndex(new T.BufferAttribute(facesFor(cells), 1))
  geo.computeVertexNormals()
  // The per-vertex ambient term is independent of the key light and shadows.
  // Compare adjacent banks at three baselines without darkening flat slopes.
  const ambient = new Float32Array(count * count)
  for (let j = 0; j < count; j++)
    for (let i = 0; i < count; i++) {
      const k = j * count + i
      let cavity = 0
      for (const step of [1, 4, 12]) {
        const dx = Math.min(step, i, cells - i),
          dz = Math.min(step, j, cells - j)
        if (dx && dz) {
          const x =
            (vertices[(k + dx) * 3 + 1] + vertices[(k - dx) * 3 + 1] - 2 * vertices[k * 3 + 1]) /
            (axis[i + dx] - axis[i - dx])
          const z =
            (vertices[(k + count * dz) * 3 + 1] +
              vertices[(k - count * dz) * 3 + 1] -
              2 * vertices[k * 3 + 1]) /
            (axis[j + dz] - axis[j - dz])
          cavity += Math.max(-0.25, Math.min(0.62, x + z))
        }
      }
      ambient[k] = Math.max(0.55, 0.99 - 0.33 * cavity)
    }
  // Contact shadow at the measured footprint. This also grounds a tree
  // or a boulder in the absence of the directional shadow pass.
  for (const obj of tile.props) {
    const r = Math.max(tile.step, obj.w * (obj.kind === 1 ? 0.84 : 1.36))
    const x = axis.findIndex((a) => a > obj.x - r),
      z = axis.findIndex((a) => a > obj.z - r)
    for (let j = z; j < count && axis[j] < obj.z + r; j++) {
      const v = (axis[j] - obj.z) / r
      for (let i = x; i < count && axis[i] < obj.x + r; i++) {
        const u = (axis[i] - obj.x) / r
        const a = 1 - u * u - v * v
        const k = j * count + i
        if (a > 0) ambient[k] = Math.max(0.42, ambient[k] * (1 - a * a * 0.34))
      }
    }
  }
  geo.setAttribute('draft', new T.BufferAttribute(depth, 1))
  geo.setAttribute('openSky', new T.BufferAttribute(ambient, 1))
  const m = new T.MeshStandardMaterial({ roughness: 0.92 })
  const noise = grain()
  noise.generateMipmaps = true
  noise.minFilter = T.LinearMipmapLinearFilter
  noise.needsUpdate = true
  const { e, n, u } = basis(tile.centre)
  const axes = new T.Matrix3().fromArray([...e, ...u, ...n.map((v) => -v)])
  const base = unitPoint(tile.centre, c.R).map((x) => x % 65536)
  if (ocean) m.defines.SW_REFLECT_SEA = 1
  m.customProgramCacheKey = () => 'sw-raised-survey'
  m.onBeforeCompile = (s) => {
    if (ocean) Object.assign(s.uniforms, ocean)
    s.uniforms.grit = { value: noise }
    s.uniforms.axes = { value: axes }
    s.uniforms.anchor = { value: new T.Vector3(...base) }
    s.uniforms.landscapeType = { value: c.terrain }
    s.vertexShader =
      'attribute float draft,openSky; varying float pool,occlusion; varying vec3 at,lev;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    pool=draft;at=position;lev=normal;occlusion=openSky;`,
      )
    s.fragmentShader =
      fragment +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      vec4 crust=rockFace();
      diffuseColor.rgb=crust.rgb;
      totalEmissiveRadiance+=crust.rgb*hotGlow*1.92;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
       roughnessFactor=crust.w;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
       // Surface derivatives in the camera plane. Never perturb silhouettes
       // or the terrain used for navigation.
       normal=normalize(normal-.21*vec3(dFdx(micro),dFdy(micro),0.));`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       #ifdef SW_REFLECT_SEA
         if(glint>.5 && pool>0. && abs(at.y)<.035) {
           vec2 uv=(seaView*vec4(at.x,0.,at.z,1.)).xy*.5+.5;
           vec3 world=anchor+axes*at;
           vec2 ripples=vec2(stone(world/39.)+.31*stone(world/11.),stone(world/54.+2.)+.43*stone(world/16.));
           vec2 ripple=ripples*vec2(.017,.043)+normal.xy*.003;
           vec3 sky=texture(seaImage,clamp(uv+ripple,.0,1.)).rgb;
           float path=1.-max(.0,normal.z);
           float reflected=(.041+.52*path*path)*smoothstep(.18,5.,pool);
           outgoingLight=mix(outgoingLight,sky,reflected);
         }
       #endif
       #include <opaque_fragment>`,
        )
  }
  const mesh = new T.Mesh(geo, m)
  mesh.name = 'Survey elevations'
  mesh.castShadow = mesh.receiveShadow = true
  return {
    mesh,
    dispose() {
      geo.dispose()
      m.dispose()
      noise.dispose()
    },
  }
}
