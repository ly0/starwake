import * as T from 'three'
import { hasSand } from './wadi.js'

// Several grains launch from one exposed stone. Reuse the exact
// spherical planting transforms, including both slope components.
// Changes of clipmap, dock and pilot never advance a private clock.
const vertexShader = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec4 lift;
uniform vec4 jets[12],jetSoil[3];
uniform int jetCount;
uniform vec4 cameraScale;
uniform vec3 lightVector;
varying vec2 point;
varying vec4 beam;
varying float haze;
varying vec2 curl;
float hash(float x) {
  vec3 p=fract(vec3(x)*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
void main(){
  point=position.xy;
  vec3 base=(modelMatrix*instanceMatrix[3]).xyz;
  float range=length(base);
  if(range>75.||abs(base.y)>57.){
     gl_Position=vec4(0.,0.,4.,1.);
     return;
  }
  mat3 bed=mat3(modelMatrix)*mat3(instanceMatrix);
  // The tilt changes with slope. The vertical column still holds
  // the original seeded scale, independently of where the chart starts.
  float s=length(instanceMatrix[1].xyz);
  float id=floor(s*6001.)+position.z*628.23;
  float q=hash(id+564.22),p=hash(id+12.48),k=hash(id-23.063);
  vec2 jet=vec2(0.);
  for(int i=0;i<jetCount;i++){
    vec4 f=jets[i];
    if(f.w<.001)continue;
    vec2 radial=(base.xz-f.xy)/f.z;
    float r2=dot(radial,radial);
    if(r2>19.)continue;
    float pulse=1.14+.146*sin(lift.z*6.2831853*1.5-2.87*r2);
    jet+=radial*jetSoil[i/4][i%4]*f.w*1.638*pulse*exp2(-.39*r2);
  }
  float push=clamp(length(jet),0.,1.);
  float gust=min(1.,lift.w+push);
  if(gust<.018){
    gl_Position=vec4(0.,0.,4.,1.);
    return;
  }
  float suspended=step(4.5,position.z);
  float cycles=mix(29.+floor(52.*p),7.+floor(11.*k),suspended);
  float age=fract((lift.z/32.)*cycles+q);
  float lifetime=32./cycles;
  vec2 w=lift.xy*(1.-push*.74)+jet*11.46;
  float speed=max(.5,length(w));
  vec2 direction=w/speed;
  curl=vec2(6.28318*(q+age*.378),k*6.28318-age*2.7);
  vec2 side=vec2(-direction.y,direction.x);
  float jitter=k-.5;
  vec2 offset=side*(jitter*1.157+.064*sin(age*5.+q*6.));
  vec3 normal=normalize(cross(bed[2],bed[0]));
  vec2 along=direction*min(3.9+8.7*push,speed*.721)*lifetime;
  along*=mix(1.,1.-.63*push,suspended);
  vec2 xz=offset+along*(.16+.84*p)*age;
  vec3 delta=vec3(xz.x,0.,xz.y);
  delta.y=-dot(normal,delta)/max(normal.y,.53);
  // A ballistic hop followed by a shorter rebound. Close the flight
  // on the same inclined plane. A few grains diffuse into a wisp.
  float rebound=.715;
  float t=age<rebound?age:age-rebound;
  float span=age<rebound?rebound:1.-rebound;
  float altitude=.037+.5*cameraScale.z*lifetime*lifetime*t*(span-t)*(1.+push*1.46);
  altitude=mix(altitude,.192+age*(.46+q*1.34+push*1.96),suspended);
  vec3 center=base+delta+vec3(0.,altitude,0.);
  vec3 eye=(viewMatrix*vec4(center,1.)).xyz;
  vec3 tangent=vec3(w.x*.75, .5*cameraScale.z*lifetime*(span-2.*t), w.y*.75);
  vec2 vel=(viewMatrix*vec4(tangent,0.)).xy;
  vec2 axis=normalize(vel+vec2(.001,.002));
  float metre=max(.00003,-eye.z*cameraScale.x);
  float width=(.0027+.0147*q)*(.634+gust*.52);
  float streak=min(.064,.0049*length(vel));
  vec2 rad=vec2(width+streak,width);
  float liftCloud=suspended*smoothstep(.11,.79,gust);
  rad=mix(rad,vec2(2.17+1.97*k,.275+.36*p)*(.43+.64*age),liftCloud);
  rad.y*=1.+.94*push*liftCloud;
  vec2 size=max(rad,vec2(metre*.93));
  float cover=min(1.,rad.x*rad.y/(size.x*size.y));
  vec2 advect=normalize((viewMatrix*vec4(w.x,0.,w.y,0.)).xy+vec2(.00013,.00021));
  axis=mix(axis,advect,suspended);
  eye.xy+=axis*position.x*size.x+vec2(-axis.y,axis.x)*position.y*size.y;
  gl_Position=projectionMatrix*vec4(eye,1.);
  #include <logdepthbuf_vertex>
  float life=smoothstep(.0,.125,age)*(1.-smoothstep(.673,1.,age));
  float fade=1.-smoothstep(33.,72.,range);
  fade*=smoothstep(.71,2.3,length(eye));
  float hit=clamp(dot(normal,lightVector),0.,1.);
  vec3 chalk=mix(vec3(.44,.194,.087),vec3(.976,.788,.512),.27+.73*q);
  beam.rgb=chalk*(.073+cameraScale.y*(.457+.517*hit));
  beam.a=cover*gust*life*fade*mix(.94,(.134+.087*push)*liftCloud,suspended);
  haze=suspended;
}
`
const fragmentShader = `
#include <logdepthbuf_pars_fragment>
varying vec2 point;
varying vec4 beam;
varying float haze;
varying vec2 curl;
void main(){
  float r=dot(point,point);
  float weight=1.-smoothstep(.127,.96,r);
  if(haze>.5){
    vec2 p=point;
    float bend=sin(p.x*3.1+curl.x)*.23+sin(p.x*7.3+curl.y)*.14;
    p.y+=bend*(1.-abs(p.y));
    float ripple=sin(p.y*23.+curl.y+1.67*sin(p.x*4.+curl.x));
    weight=exp(-dot(p,p)*3.2)*(1.-smoothstep(.61,1.,r))*(.912+.31*ripple);
  }
  if(beam.a*weight<.002)discard;
  #include <logdepthbuf_fragment>
  gl_FragColor=vec4(beam.rgb,beam.a*weight);
  #include <colorspace_fragment>
}
`

export function driftGrains(c, U) {
  if (!hasSand(c.chart)) return null
  const vertices = [],
    triangles = []
  for (let i = 0; i < 6; i++) {
    const s = i * 4
    vertices.push(-1, -1, i, 1, -1, i, 1, 1, i, -1, 1, i)
    triangles.push(s, s + 1, s + 2, s, s + 2, s + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(triangles)
  const lift = { value: new T.Vector4() },
    cameraScale = { value: new T.Vector4() }
  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    uniforms: {
      lift,
      cameraScale,
      lightVector: U.daylight,
      jets: U.jets,
      jetCount: U.jetCount,
      jetSoil: U.jetSoil,
    },
  })
  const emitters = new Set()
  function bind(parent) {
    const batch = new T.InstancedMesh(geometry, material, 0)
    batch.name = 'Windborne grit'
    batch.instanceMatrix = parent.instanceMatrix
    batch.frustumCulled = false
    batch.count = parent.count
    batch.visible = false
    batch.renderOrder = 11
    emitters.add(batch)
    parent.add(batch)
    parent.addEventListener('dispose', () => {
      emitters.delete(batch)
      batch.removeFromParent()
      batch.dispose()
    })
  }
  function update(sky, cam, scale, h) {
    const forced = U.jetCount.value > 0 && U.jetSoil.value.some((v) => v.lengthSq() > 0.0001)
    const active = !!(sky && (sky.load > 0.018 || forced) && h + cam.position.y < 3300)
    for (const layer of emitters) {
      layer.visible = active
      layer.count = layer.parent.count
    }
    if (!active) return
    const [e, n] = sky.wind
    lift.value.set(Math.max(1.9, e), -n, sky.seconds % 32, sky.load)
    cameraScale.value.set(
      2 / (scale * cam.projectionMatrix.elements[5]),
      U.baseLight.value,
      Math.max(1, c.chart.gravity),
      0,
    )
  }
  return {
    bind,
    update,
    dispose() {
      geometry.dispose()
      material.dispose()
      emitters.clear()
    },
  }
}
