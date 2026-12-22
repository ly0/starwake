import * as T from 'three'
import { upwelling } from './upwelling.js'
import { sources, branches } from './fissures.js'

const streams = 17
const beads = 31
const fragments = 246
const span = streams * beads + fragments
// Packs launch lag, fraction of vertical speed, total throw and bearing,
// then the fan, throat and fragment geometry. All jets stay inside the
// open basin inspected by mouths(), even on a low gravity moon.
export function sprayPattern() {
  let seed = 7249813
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const paths = []
  for (let j = 0; j < streams; j++) {
    const az = next() * Math.PI * 2
    const lift = 0.44 + 0.56 * next()
    const range = (j < 3 ? 1.74 : 4.1) + 7.71 * next()
    const start = 0.06 + 0.54 * next()
    const fan = 0.31 + 0.47 * next()
    const width = 0.274 + 0.308 * next()
    for (let i = 0; i < beads; i++) {
      const u = i / (beads - 1)
      paths.push([
        start + u * fan,
        lift * (1 - 0.53 * u) + 0.12 * (next() - 0.5),
        range * (0.81 + 0.206 * u + 0.357 * next()),
        az + 0.794 * next(),
        width * (0.116 + 0.192 * u) * (0.725 + 0.718 * next()),
        1.115 + 2.63 * next(),
        1.158 * next(),
        next(),
      ])
    }
  }
  for (let i = 0; i < fragments; i++)
    paths.push([
      1.37 * next(),
      0.38 + 0.62 * next(),
      3.55 + 13.39 * next(),
      next() * Math.PI * 2,
      0.033 + 0.102 * next(),
      1.17 + 1.72 * next(),
      1.463 * next(),
      next(),
    ])
  return paths
}
const vertexShader = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec4 location[${branches}];
uniform vec4 pressure[${branches}];
attribute float sourceIndex;
attribute vec4 splash;
attribute vec4 shape;
varying vec3 crust;
varying float air;
void main(){
  int i=int(sourceIndex);
  vec4 jet=pressure[i];
  vec4 p=location[i];
  float g=jet.y;
  float v=jet.x*min(1.,splash.y);
  float t=p.w-splash.x;
  float life=2.*v/max(.1,g);
  if(jet.w<=0. || t<0. || t>=life){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  float arc=t/life;
  float age=arc*arc;
  float spin=jet.z+splash.w;
  vec3 radial=vec3(cos(spin),0.,sin(spin));
  vec3 side=vec3(radial.z,0.,-radial.x);
  vec3 up=vec3(0.,1.,0.);
  float rise=v*t-.5*g*t*t;
  float fan=splash.z*arc;
  vec3 pos=p.xyz+radial*(shape.z+fan)+up*rise;
  vec3 tangent=normalize(radial*(splash.z/life)+up*(v-g*t));
  vec3 normal2=cross(tangent,side);
  vec3 n=side*position.x+tangent*position.y+normal2*position.z;
  float width=jet.w*shape.x*(1.-.39*arc);
  float stretch=shape.y*(1.-.26*sin(arc*PI));
  vec3 bulb=side*position.x+tangent*position.y*stretch+normal2*position.z;
  vec3 surface=pos+bulb*width;
  vec4 eye=modelViewMatrix*vec4(surface,1.);
  gl_Position=projectionMatrix*eye;
  #include <logdepthbuf_vertex>
  float distanceToEye=length(eye.xyz);
  float temp=1.03-.228*age-.13*shape.w-.094*position.y;
  float facing=clamp(dot(n,normalize(cameraPosition-pos)),0.,1.);
  float rim=pow(1.-facing,2.);
  crust=vec3(temp,shape.w,rim);
  air=1.-exp(-distanceToEye*.000473);
}
`
const fragmentShader = `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 crust;
varying float air;
void main(){
  #include <logdepthbuf_fragment>
  float t=crust.x;
  float rim=crust.z;
  vec3 fresh=vec3(1.,.117+.604*smoothstep(.684,.992,t),.295*smoothstep(.834,1.072,t));
  vec3 cooled=vec3(.22,.046,.029);
  vec3 color=mix(cooled,fresh,smoothstep(.312,.553,t));
  color*=1.-rim*(.211+.431*crust.y);
  gl_FragColor=vec4(mix(color,vec3(.291,.178,.153),air),1.);
}
`
export function spatter(c) {
  if (!c.solid || c.terrain !== 2) return null
  const sample = sources(c)
  const paths = sprayPattern()
  const geometry = new T.InstancedBufferGeometry()
  const mesh = new T.IcosahedronGeometry(1, 0)
  geometry.setAttribute('position', mesh.getAttribute('position'))
  mesh.dispose()
  const count = branches * span
  const index = new Float32Array(count),
    values = new Float32Array(count * 4),
    shapes = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const path = paths[i % span]
    index[i] = Math.floor(i / span)
    values.set(path.slice(0, 4), i * 4)
    shapes.set(path.slice(4), i * 4)
  }
  geometry.setAttribute('sourceIndex', new T.InstancedBufferAttribute(index, 1))
  geometry.setAttribute('splash', new T.InstancedBufferAttribute(values, 4))
  geometry.setAttribute('shape', new T.InstancedBufferAttribute(shapes, 4))
  const rows = () => Array.from({ length: branches }, () => new T.Vector4())
  const location = rows(),
    pressure = rows()
  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { location: { value: location }, pressure: { value: pressure } },
    transparent: true,
    depthWrite: true,
  })
  const root = new T.Mesh(geometry, material)
  const sheet = upwelling(location, pressure)
  root.add(sheet)
  root.frustumCulled = false
  root.name = 'Lava fountains'
  root.renderOrder = 3.31
  root.visible = false
  const field = new Float32Array(4 * branches)
  function update(at, h, seconds) {
    let active = 0
    field.fill(0)
    for (const { v, x, y, z, age, heading, speed, pulse, distance } of sample(at, h, seconds)) {
      const size = v.size * (1 - T.MathUtils.smoothstep(distance, 1410, 2490))
      if (distance < 965) {
        const q = active * 4
        field.set(
          [x, y, z, (0.477 + 0.81 * pulse) * size * (1 - T.MathUtils.smoothstep(distance, 777, 965))],
          q,
        )
      }
      location[active].set(x, y, z, age)
      pressure[active].set(speed, v.gravity, heading, size)
      active++
    }
    root.visible = active > 0
    geometry.instanceCount = active * span
    sheet.geometry.instanceCount = active
  }
  return {
    root,
    update,
    field,
    dispose() {
      geometry.dispose()
      material.dispose()
      sheet.geometry.dispose()
      sheet.material.dispose()
    },
  }
}
