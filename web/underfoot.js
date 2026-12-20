// Large-scale glacial cuts, sediment layers and dark volcanic shelves
// share the collision lattice. Fine albedo and normal detail remains
// locked to the bedrock while the tangent origin moves with the camera.
import * as T from 'three'
import {
  terrainGrid,
  terrainPatch,
  terrainProps,
  localPoint,
  contactField,
  contactSize,
  contactLand,
} from './terrainkit.js'
import { basis, unitPoint, rangeBearing, dot3, smooth, saturate } from './crust.js'
import { localFrame } from './lowerair.js'

const stoneVertex = `
attribute vec4 ground;
varying vec4 bed;
varying vec3 place;
varying vec3 trueNormal;
uniform vec3 bedOffset;
uniform mat3 stoneAxes;
varying vec2 patchUv;
uniform vec3 stationCenter;
varying vec2 pathXZ;
`
const common = `
varying vec4 bed;
varying vec3 place;
uniform sampler2D rockMap,planetPaint,grain,canopy;
uniform vec3 mist,upper,daylight;
uniform vec2 weatherOrigin;
uniform float kind,starTime,heightEye,dust,groundAir,baseLight;
float ramp(float v){return clamp(v,0.,1.);}
float ridge(vec2 p){return texture2D(grain,p/256.).r;}
float soil(vec2 p){return texture2D(rockMap,p).r;}
float layers(vec2 p){
 vec2 r=mat2(.8,.6,-.6,.8)*p;
 float x=soil(p*.00243),y=soil(r*.02071+vec2(.217,.13)),m=soil(p*.13351);
 return x*.51+y*.31+m*.18;
}
float serviceRoad(vec2 p, vec2 a, vec2 b){
  vec2 step=b-a;
  return length(p-a-step*clamp(dot(p-a,step)/dot(step,step),0.,1.));
}
float veil(float d){
 float k=1.-exp(-pow(max(0.,d-56.)*dust,1.09));
 return k;
}
`
const strata = `
  vec3 n=normalize(trueNormal);
  vec3 side=abs(n);
  vec3 cliff=pow(max(side,vec3(.001)),vec3(5.));
  cliff/=dot(cliff,vec3(1.));
  vec2 st=place.xz;
  float longWave=ridge(st*.0195);
  float slope=1.-ramp(n.y);
  float w=layers(st)*cliff.y+layers(place.xy)*cliff.z+layers(place.zy)*cliff.x;
  float line=sin(place.y*1.91+3.*w+bed.w*1.7);
  float stones=mix(longWave,ridge(st*.34),.36)*.38+w*.97;
  float grit=ridge(st*47.);
  float veins=ridge(place.zx*.081)*.37+ridge(st*.375)*.27+w*.36;
  float h=bed.x;
  vec3 pigment=vec3(.38,.349,.286);
  vec3 crag=vec3(.44,.394,.331)*(.64+.44*w+.069*line);
  float chalk=smoothstep(.075,.57,slope+bed.w*.07+w*.127);
  if(kind==7.||kind==0.){
     vec3 turf=mix(vec3(.165,.277,.206),vec3(.47,.532,.267),smoothstep(-.19,.98,bed.y*.56+longWave*.72+bed.w*.48));
     float edge=smoothstep(-.6,.58,bed.y+bed.w*.19);
     turf=mix(vec3(.521,.448,.294),turf,.51+edge*.49);
     if(kind==0.)turf=mix(turf,vec3(.198,.385,.245),.29);
     turf=mix(turf,vec3(.375,.317,.218),smoothstep(.554,.76,veins)*.78);
     vec3 strand=mix(vec3(.55,.453,.315),vec3(.836,.759,.579),ramp(h*.21+w*.33));
     float grown=smoothstep(4.,14.,h+bed.z*11.+(longWave-.5)*5.);
     pigment=mix(strand,turf,grown);
     crag=mix(crag,vec3(.202,.206,.183),.31*edge);
     pigment=mix(pigment,crag,chalk);
     pigment=mix(pigment,vec3(.854,.865,.809),smoothstep(675.,1124.,h+bed.z*125.+bed.y*104.)*(1.-smoothstep(.28,.71,slope)));
     pigment*=.79+.34*veins;
  }else if(kind==3.){
     float edge=smoothstep(.22,.66,veins+h*.004+bed.w*.12);
     vec3 blue=mix(vec3(.08,.315,.461),vec3(.234,.648,.723),smoothstep(.28,.6,veins));
     pigment=mix(blue,vec3(.73,.825,.894),edge);
     pigment=mix(pigment,vec3(.248,.481,.644)*(.77+stones*.41),chalk*.92);
     pigment=mix(pigment,vec3(.71,.833,.906),smoothstep(.012,.058,h/570.)*(1.-chalk)*.53);
  }else if(kind==4.){
     pigment=mix(vec3(.257,.246,.242),vec3(.55,.547,.546),smoothstep(-.29,.86,bed.z*.68+longWave));
     pigment=mix(pigment,crag*.72,chalk);
     pigment*=.47+.65*stones;
  }else if(kind==2.){
     pigment=mix(vec3(.132,.12,.12),vec3(.435,.333,.288),smoothstep(.32,.69,veins+bed.y*.06));
     pigment=mix(pigment,crag*.66,.75*chalk);
  }else{
     float layer=sin(h*.102+sin(h*.491)*.33+bed.y*4.47+w*2.2+sin(st.x*.012)*.55);
     vec3 bank=mix(vec3(.476,.211,.118),vec3(.769,.467,.286),ramp(stones*.59+layer*.104+bed.z*.46));
     vec3 loess=mix(vec3(.642,.412,.297),vec3(.893,.652,.419),longWave*.57+bed.w*.43);
     pigment=mix(loess,bank,smoothstep(.09,.25,slope+bed.z*.163));
     float ribs=sin(place.x*4.38+place.z*2.98+4.*veins+bed.w*3.);
     pigment*=1.+.055*ribs*(1.-smoothstep(0.,74.,length(vViewPosition)));
  }
  float minerals=.72+stones*.38+.21*(grit-.5);
  float occlude=1.-.12*smoothstep(.59,.8,veins);
  // Use the same cloud advection as the dome to break up large flats.
  float cloudShade=.73+.27*smoothstep(.18,.67,ridge((st+starTime*18.)/1386.)+.18*ridge(st/327.));
  if(groundAir<.05)cloudShade=1.;
  pigment*=minerals*occlude*cloudShade;
  if(kind==7.||kind==0.)pigment*=mix(1.,.69,smoothstep(-.39,-.15,bed.y)*smoothstep(180.,1060.,length(vViewPosition))*(1.-chalk));
  if(dot(pathXZ,pathXZ)<14920.){
     // The ground crews can walk from the elevator to the dock, lab,
     // relay and tank farm. All service paint lies flat on the usable
     // level apron, so it never creates an unmodelled obstruction.
     float radius=length(pathXZ);
     float service=abs(radius-46.);
     service=min(service,serviceRoad(pathXZ,vec2(-29.,-33.),vec2(-75.,-38.)));
     service=min(service,serviceRoad(pathXZ,vec2(-27.,36.),vec2(-68.,47.)));
     service=min(service,serviceRoad(pathXZ,vec2(32.,-27.),vec2(74.,-42.)));
     service=min(service,serviceRoad(pathXZ,vec2(27.,35.),vec2(83.,29.)));
     service=min(service,serviceRoad(pathXZ,vec2(.0,-44.),vec2(.0,-91.)));
     float ribbon=service+.075*(grit-.5);
     float tracks=1.-smoothstep(.14,.31,abs(ribbon-1.58));
     float worn=1.-smoothstep(3.7,8.6,service+veins*2.7-1.);
     float yard=1.-smoothstep(37.,42.,radius);
     pigment=mix(pigment,vec3(.32,.316,.285)*(.63+.49*stones),max(yard,worn)*.89);
     vec3 tarmac=mix(vec3(.19,.216,.232),vec3(.348,.357,.357),w);
     tarmac+=.058*tracks+.064*grit;
     tarmac+=vec3(.512,.357,.071)*(1.-smoothstep(.04,.141,abs(ribbon-2.96)))*smoothstep(.21,.38,veins);
     tarmac*=1.-.127*(1.-smoothstep(.013,.08,min(abs(fract(pathXZ.x*.35)-.5),abs(fract(pathXZ.y*.35)-.5))));
     pigment=mix(pigment,tarmac,1.-smoothstep(3.34,3.65,service));
     pigment*=.63+.37*smoothstep(35.,40.,radius);
  }
  float floorDirt=texture2D(canopy,patchUv).r;
  float contact=1.-floorDirt*1.08*(.89+.31*longWave)*(1.-smoothstep(1170.,1660.,length(vViewPosition)));
  pigment*=max(.33,contact);
  diffuseColor.rgb*=pigment*pigment;
`
const perturb = `
  vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
  vec3 tu=cross(py,normal),tv=cross(normal,px);
  float det=dot(px,tu);
  float amplitude=mix(.192,.82,chalk);
  float relief=amplitude*(w*.72+.28*veins+grit*.022);
  vec3 bump=dFdx(relief)*tu+dFdy(relief)*tv;
  normal=normalize(abs(det)*normal-sign(det)*bump);
`
function bedMaterial(shared) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.91, metalness: 0.027, fog: false })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared)
    s.vertexShader =
      stoneVertex +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       place=stoneAxes*position+bedOffset;
       patchUv=position.xz/${contactLand.toFixed(1)}+.5;
       pathXZ=position.xz-stationCenter.xz;
       trueNormal=normal;
       bed=ground;
    `,
      )
    s.fragmentShader = common + 'varying vec2 patchUv,pathXZ;varying vec3 trueNormal;\n' + s.fragmentShader
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', strata)
      .replace('#include <normal_fragment_maps>', perturb)
      .replace(
        '#include <emissivemap_fragment>',
        `
          if(kind==2.){
             float fissure=max(0.,1.-smoothstep(.0,.013,abs(w-.42)))*smoothstep(.29,.78,bed.y);
             totalEmissiveRadiance+=vec3(1.,.155,.016)*fissure*(.41+.28*longWave)*(1.-smoothstep(312.,3200.,length(vViewPosition)));
          }
       `,
      )
      .replace(
        '#include <fog_fragment>',
        `
          float distanceToEye=length(vViewPosition);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,veil(distanceToEye));
       `,
      )
  }
  return m
}
const waterVertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 ground;
varying vec4 bed;
varying vec3 place,eyeDiff;
uniform float starTime;
uniform vec3 bedOffset;
uniform mat3 stoneAxes;
void main(){
   vec3 p=position;
   place=stoneAxes*p+bedOffset;bed=ground;
   p.y+=.18*sin(place.x*.081+starTime*1.43)+.24*sin(place.z*.161-place.x*.08+starTime);
   vec4 world=modelMatrix*vec4(p,1.);
   eyeDiff=world.xyz-cameraPosition;
   gl_Position=projectionMatrix*viewMatrix*world;
   #include <logdepthbuf_vertex>
}
`
const waterFragment =
  common +
  `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 eyeDiff;
uniform float filmOpacity,observingDepth,hullTide;
uniform vec3 wakeLine;
float wave(vec2 uv,float t){
  mat2 g=mat2(1.53,1.37,-1.37,1.53);
  float a=.49*ridge(uv+vec2(.32,.47)*t);uv=g*uv;
  a+=.255*ridge(uv+vec2(.09,-.34)*t);uv=g*uv;
  a+=.15*ridge(uv+vec2(-.33,.65)*t);uv=g*uv;
  return a+.105*ridge(uv+.37*t);
}
void main(){
   #include <logdepthbuf_fragment>
   float dist=length(eyeDiff);
   vec3 ray=eyeDiff/dist;
   vec2 st=place.xz;
   float h=-bed.x;
   float time=starTime;
   vec2 q=st*vec2(.074,.136);
   float v=wave(q,time),v2=wave(q*1.931+.071,time*.71);
   vec3 color;
   if(kind==2.){
      float a=soil(st*.003253+vec2(time*.00089,0.));
      float crust=smoothstep(.31,.58,v*(a+.55)+v2*.19);
      float hot=smoothstep(.39,.64,v2*.67+a*.5);
      color=mix(vec3(1.,.283,.034),vec3(1.,.83,.32),hot);
      color=mix(color,vec3(.243,.071,.034)*(.82+v2),crust*.89);
      color+=vec3(.52,.144,.029)*(1.-smoothstep(.0,3.5,h));
   }else{
      vec3 n=normalize(vec3((v-.5)*.41,1.,(v2-.5)*.53));
      float f=pow(1.-ramp(dot(n,-ray)),4.);
      float spec=pow(ramp(dot(daylight,reflect(ray,n))),92.);
      float crest=smoothstep(.643,.80,v2+.052*v);
      vec3 depth=vec3(.015,.165,.228)*(.92+.29*bed.z);
      vec3 lagoon=mix(vec3(.044,.45,.537),vec3(.225,.739,.68),.27+.56*bed.y+v*.31);
      float inner=exp(-max(.0,h)*.034);
      color=mix(depth,lagoon,inner);
      color=mix(color,vec3(.39,.8,.76),.71*exp(-max(.0,h)*.126));
      float run=h+v*1.19+v2*.86;
      float surf=smoothstep(.36,.63,.42*v+.71*v2+.16*sin(run*1.65-time*1.65));
      float bank=1.-smoothstep(.5,11.7,h);
      float foam=bank*(.44+.56*surf)*(.31+.69*crest)+.17*crest+(1.-smoothstep(.4,2.1,run-.64));
      color=mix(color,mix(upper,mist,.74),f*.91);
      color+=.092*(v-.44)+.061*(v2-.42);
      // Fine capillary ripples and a trailing displacement wave above a
      // tracked swimmer. Actual sea level is the chart's zero.
      float nearWater=1.-smoothstep(64.,240.,dist);
      if(nearWater>.01){
          float ripple=wave(st*vec2(2.1,3.61),time*2.23);
          color+=vec3(.125,.154,.175)*(ripple-.4)*nearWater;
          color+=vec3(.55,.53,.46)*pow(max(0.,2.3*(ripple-.47)),6.)*nearWater;
          if(observingDepth>0.){
             vec3 atSea=eyeDiff+cameraPosition;
             float behind=dot(atSea.xz,-wakeLine.xz);
             float side=abs(dot(atSea.xz,vec2(wakeLine.z,-wakeLine.x)));
             float trace=abs(side-max(.1,wakeLine.y+.24*behind+1.47*(ripple-.52)));
             float wavefront=1.-smoothstep(.13,1.7,trace);
             float spray=smoothstep(.19,.69,ripple+.28*v2);
             foam+=spray*wavefront*smoothstep(-wakeLine.y*3.,.13,behind)*(1.-smoothstep(3.,24.,behind))*hullTide;
          }
      }
      color=mix(color,vec3(.907,.956,.94),ramp(foam));
      color*=mix(.36,1.,baseLight);
      color+=vec3(1.,.893,.728)*spec*(.23+1.78*crest);
   }
   color=mix(color,mist,veil(dist));
   gl_FragColor=vec4(color,filmOpacity*(1.-observingDepth*(1.-smoothstep(12.,76.,dist))));
}
`

// Transform a patch from its original, high-precision tangent into the
// current tangent. World coordinates never accumulate from frame deltas.
export function chartMatrix(matrix, c, root, origin, altitude) {
  const point = localPoint(basis(root), c.R, origin)
  matrix.setFromMatrix3(localFrame(root).transpose().multiply(localFrame(origin)))
  matrix.setPosition(point[0], point[1] - altitude, point[2])
  return matrix
}
export function terrainRing(c, light, props) {
  const half = 36,
    levels = 11
  const grid = terrainGrid(half, levels)
  const root = new T.Group()
  root.matrixAutoUpdate = false
  const texture = new T.DataTexture(
    new Uint8Array(contactSize * contactSize),
    contactSize,
    contactSize,
    T.RedFormat,
  )
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  let textureHome
  const shared = {
    ...light.uniforms,
    canopy: { value: texture },
    stationCenter: { value: new T.Vector3() },
    stoneAxes: { value: new T.Matrix3() },
    bedOffset: { value: new T.Vector3() },
    filmOpacity: { value: 1 },
    observingDepth: { value: 0 },
    hullTide: { value: 0 },
    wakeLine: { value: new T.Vector3() },
  }
  const material = bedMaterial(shared)
  const stone = new T.Mesh(new T.BufferGeometry(), material)
  stone.geometry.setIndex(new T.BufferAttribute(grid.triangles, 1))
  stone.frustumCulled = false
  stone.receiveShadow = true
  root.add(stone)
  const ocean = c.liquid
    ? new T.Mesh(
        new T.BufferGeometry(),
        new T.ShaderMaterial({ uniforms: shared, vertexShader: waterVertex, fragmentShader: waterFragment }),
      )
    : null
  if (ocean) {
    ocean.geometry.setIndex(new T.BufferAttribute(grid.triangles, 1))
    ocean.frustumCulled = false
    root.add(ocean)
  }
  let anchor,
    busy = false,
    closed = false,
    worker,
    last,
    atmosphere = false
  const dynamic = (mesh, k, v, n) => {
    const g = mesh.geometry
    let a = g.getAttribute(k)
    if (!a) g.setAttribute(k, new T.BufferAttribute(v, n).setUsage(T.DynamicDrawUsage))
    else {
      a.array = v
      a.needsUpdate = true
    }
  }
  function accept(patch) {
    if (closed) return
    const { at, spacing, place, data, sea, normals } = patch
    busy = false
    if (last && rangeBearing(at, last, c.R).range > 15000 * spacing) return
    dynamic(stone, 'position', place, 3)
    dynamic(stone, 'ground', data, 4)
    dynamic(stone, 'normal', normals, 3)
    if (ocean) {
      dynamic(ocean, 'position', sea, 3)
      dynamic(ocean, 'ground', data, 4)
    }
    // Transform successive meshes into a stable tangent frame. Adding a
    // projected globe coordinate directly makes the rock slide under a
    // stationary boulder whenever the moving mesh changes its centre.
    if (!textureHome || rangeBearing(textureHome, at, c.R).range > 145000) {
      const home = c.chart.sites.find((q) => rangeBearing(q.at, at, c.R).range < 71000)
      textureHome = home?.at || at
    }
    shared.stoneAxes.value.copy(localFrame(textureHome).transpose().multiply(localFrame(at)))
    shared.bedOffset.value.fromArray(localPoint(basis(textureHome), c.R, at))
    const port = c.chart.sites.find((q) => rangeBearing(q.at, at, c.R).range < 3900)
    if (port) shared.stationCenter.value.fromArray(localPoint(basis(at), c.R, port.at, port.h))
    else shared.stationCenter.value.set(1e6, 0, 1e6)
    if (patch.props) {
      const field = patch.shade || contactField(c, at, patch.props)
      texture.image.data = field
      texture.needsUpdate = true
      props?.(at, patch.props, patch, grid)
    } else {
      texture.image.data.fill(0)
      texture.needsUpdate = true
    }
    anchor = { at, spacing, props: !!patch.props }
  }
  function bake(at, spacing, detail, sync) {
    busy = true
    const r = detail ? 1660 : 0
    if (!sync && typeof Worker !== 'undefined') {
      if (!worker) {
        worker = new Worker(new URL('./airworker.js', import.meta.url), { type: 'module' })
        worker.postMessage({ chart: c.chart })
        worker.onmessage = ({ data }) => accept(data.patch)
      }
      worker.postMessage({ at, spacing, props: r, half, levels })
    } else {
      const patch = terrainPatch(c, at, spacing, grid)
      if (r) patch.props = terrainProps(c, at, r, patch, grid)
      accept(patch)
    }
  }
  function update(at, h, force = false, follow = null) {
    last = at
    root.visible = false
    if (!c.solid || h > 34500) return
    const spacing = h < 1860 ? 2 : h < 6700 ? 4 : h < 14200 ? 9 : 18
    const detail = h < 4850
    const d = anchor ? rangeBearing(anchor.at, at, c.R).range : Infinity
    if (!anchor || d > spacing * 2048 || force) {
      bake(at, spacing, detail, true)
    } else if (!busy && (d > spacing * 21 || anchor.spacing !== spacing || (detail && !anchor.props))) {
      bake(at, spacing, detail, false)
    }
    if (!anchor) return
    root.visible = true
    chartMatrix(root.matrix, c, at, anchor.at, h)
    root.matrixWorldNeedsUpdate = true
    const wet = follow && (follow.kind === 1 || follow.kind === 2)
    const fading = h > 11900
    shared.observingDepth.value = wet ? 0.388 : 0
    if (wet) {
      shared.hullTide.value = smooth((h + 4.2) / 4.4)
      shared.wakeLine.value.set(
        Math.sin(follow.yaw),
        (follow.kind === 1 ? 1.02 : 4.24) * (follow.small ? 0.59 : 1),
        -Math.cos(follow.yaw),
      )
    }
    if (fading !== atmosphere) {
      for (const m of [material]) {
        m.transparent = fading
        m.depthWrite = !fading
        m.needsUpdate = true
      }
      atmosphere = fading
    }
    material.opacity = 1 - smooth((h - 11900) / 22600)
    if (ocean) {
      ocean.material.transparent = true
      ocean.material.depthWrite = false
      shared.filmOpacity.value = material.opacity
    }
  }
  return {
    root,
    update,
    dispose() {
      closed = true
      worker?.terminate()
      texture.dispose()
      for (const q of root.children) {
        q.material.dispose()
        q.geometry.dispose()
      }
    },
  }
}
