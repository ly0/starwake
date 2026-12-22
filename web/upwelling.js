import * as T from 'three'
import { branches } from './fissures.js'

// A continuous sheet at the mouth, split into filaments near its broken
// upper edge. θ is azimuth and v is the time since that band left the lake.
const vertexShader = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec4 location[${branches}];
uniform vec4 pressure[${branches}];
attribute float sourceIndex;
varying vec3 jetUV;
varying vec3 viewDir;
varying float span;
void main(){
  int i=int(sourceIndex);
  vec4 p=location[i];
  vec4 launch=pressure[i];
  float t=p.w;
  float size=launch.w;
  float g=launch.y;
  float speed=launch.x;
  float maxLife=2.*speed/max(.1,g);
  float spanTime=min(2.54,.87+.28*maxLife);
  if(t>maxLife+spanTime || size<=.001){
     gl_Position=vec4(2.,2.,2.,1.);
     return;
  }
  float theta=uv.x*6.28318531;
  float oldest=min(t,maxLife);
  float young=max(0.,t-spanTime);
  float age=mix(young,oldest,.11*uv.y+.89*uv.y*uv.y);
  float lag=t-age;
  float angle=theta+launch.z;
  float breaker=sin(theta*4.+2.1*lag+launch.z)+.56*sin(theta*7.-3.75*lag+launch.z);
  float core=cos(theta*3.+.514*sin(theta*4.+t)+launch.z);
  float folded=sin(theta*13.+6.3*lag+3.*core)+.57*sin(theta*19.-8.1*lag);
  float lobe=cos(theta+launch.z*.731+lag*.093);
  float torn=cos(theta*5.+lag*2.83+.54*core);
  float jet=clamp(.641+.128*breaker+.121*core+.026*folded+.177*lobe,.17,.912+.087*torn);
  float head=(1.-smoothstep(.13,1.,lag/spanTime))*jet;
  float v=speed*(.15+.823*head);
  float height=v*age-.5*g*age*age;
  float r=1.65+.33*breaker+.337*core+.143*folded;
  float face=angle+.052*folded*min(age,1.)+.093*core+.176*lobe;
  r*=size*(1.28+1.21*min(age,1.67))*(.81+.18*cos(theta*2.+.6*launch.z));
  vec2 x=vec2(cos(face),sin(face))*r;
  x+=vec2(sin(launch.z),cos(launch.z))*(.195*height+.52*core);
  vec3 point=p.xyz+vec3(x.x,max(-1.,height-.39),x.y);
  jetUV=vec3(x,height*.43+age*2.82);
  span=(age/max(.13,maxLife))*.94+.548*uv.y+.524*(lag/spanTime)+.56*smoothstep(spanTime+.12,spanTime+1.9,t);
  vec4 eye=modelViewMatrix*vec4(point,1.);
  viewDir=eye.xyz;
  gl_Position=projectionMatrix*eye;
  #include <logdepthbuf_vertex>
}
`
const fragmentShader = `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 jetUV;
varying vec3 viewDir;
varying float span;
float hash(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.39);
  return fract((p.x+p.y)*p.z);
}
float mass(vec3 p){
  vec3 a=floor(p);
  vec3 b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(mix(hash(a),hash(a+vec3(1.,0.,0.)),b.x),
                 mix(hash(a+vec3(0.,1.,0.)),hash(a+vec3(1.,1.,0.)),b.x),b.y),
             mix(mix(hash(a+vec3(0.,0.,1.)),hash(a+vec3(1.,0.,1.)),b.x),
                 mix(hash(a+vec3(0.,1.,1.)),hash(a+1.),b.x),b.y),b.z);
}
void main(){
  #include <logdepthbuf_fragment>
  vec3 n=normalize(cross(dFdx(viewDir),dFdy(viewDir)));
  vec3 p=jetUV*vec3(1.8,1.8,.93);
  float f=.67*mass(p)+.33*mass(p*2.57);
  if(f<.113+.546*span)discard;
  float rim=abs(dot(n,normalize(viewDir)));
  float heat=clamp(.52+.82*f+.191*rim-.36*span,0.,1.);
  float hot=smoothstep(.54,.973,heat);
  vec3 color=mix(vec3(.412,.053,.024),vec3(1.,.24,.009),hot);
  color+=vec3(.013,.393,.089)*smoothstep(.84,1.,heat)*f;
  color=mix(color,vec3(.362,.183,.147),1.-exp(-.000395*length(viewDir)));
  gl_FragColor=vec4(color,1.);
}
`
export function upwelling(location, pressure) {
  const plane = new T.PlaneGeometry(1, 1, 84, 31)
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute('position', plane.getAttribute('position'))
  geometry.setAttribute('uv', plane.getAttribute('uv'))
  geometry.setIndex(plane.getIndex())
  plane.dispose()
  const rows = Float32Array.from({ length: branches }, (_, i) => i)
  geometry.setAttribute('sourceIndex', new T.InstancedBufferAttribute(rows, 1))
  const material = new T.ShaderMaterial({
    uniforms: { location: { value: location }, pressure: { value: pressure } },
    vertexShader,
    fragmentShader,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: true,
  })
  material.forceSinglePass = true
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.name = 'Bursting lava'
  mesh.renderOrder = 3.28
  return mesh
}
