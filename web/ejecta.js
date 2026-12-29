import * as T from 'three'

// Ballistic ejecta. Each cluster carries the same orbital shear, while
// the sizes, tumbling axes and distance from the common plane vary.
// The origin and particle centres are independent of the camera.
function fragments() {
  let seed = 770913
  const r = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
  const dev = () => r() + r() + r() - 1.5
  const rings = [[], [], []]
  function stone(x, y, z, radius) {
    const sheet = radius > 1.28 ? 2 : radius > 0.33 ? 1 : 0
    rings[sheet].push(x, y, z, radius, 0.26 + 0.65 * r(), 0.23 + 0.67 * r(), r(), r())
  }
  function plume(bands, per, spread, start, end, reach, body, offset, thick) {
    for (let i = 0; i < bands; i++) {
      const x = (r() - 0.5) * reach
      const z = start + (end - start) * r() + 0.24 * x
      const y = 0.317 * x - 0.083 * z + offset + thick * dev() + 0.00048 * x * x
      const width = spread * (0.067 + r() ** 2)
      const size = body * (0.1 + r() ** 1.6)
      for (let j = 0; j < per; j++) {
        const s = j ? width * (0.036 + 1.47 * r() ** 2) : 0
        const dx = s * dev(),
          dz = s * dev()
        const radius = size * (j ? 0.025 + 0.32 * r() ** 6 : 1)
        stone(x + dx, y + 0.32 * dx - 0.08 * dz + s * 0.26 * dev(), z + dz, radius)
      }
    }
  }
  plume(370, 33, 18, -239, -104, 553, 3.06, 8, 8)
  plume(236, 25, 17, 104, 216, 434, 2.15, 7, 8)
  plume(130, 24, 9, -113, -45, 201, 1.2, -18, 4)
  plume(114, 17, 6, -48, 44, 136, 0.18, -10, 7)
  // Pairs of older fragments at the edges of the torn sheet.
  for (const [x, y, z, s] of [
    [-68, 2, -140, 7],
    [-76, 1, -137, 2.6],
    [62, 36, -159, 12],
    [59, 42, -171, 5],
    [-36, -24, 121, 6.2],
    [-47, -26, 142, 4],
    [123, 37, 64, 5],
    [-136, -26, -56, 9],
  ]) {
    stone(x, y, z, s)
    for (let i = 0; i < 61; i++) {
      const dx = s * 2.4 * dev(),
        dz = s * 1.6 * dev()
      stone(x + dx, y + 0.35 * dx - 0.06 * dz + s * 0.62 * dev(), z + dz, s * (0.009 + 0.114 * r() ** 4))
    }
  }
  for (let i = 0; i < 2040; i++) {
    const x = dev() * 58,
      z = dev() * 72
    stone(x, 0.28 * x - 0.085 * z + dev() * 14, z, 0.006 + r() ** 5 * 0.065)
  }
  return rings
}

const vertex = `
attribute vec4 origin;
attribute vec4 shape;
uniform float elapsed;
uniform bool close;
varying vec3 sight, body, facet;
varying float sampleID;
vec3 turn(vec3 v, vec3 axis, vec2 cs){
  return v*cs.x+cross(axis,v)*cs.y+axis*dot(axis,v)*(1.-cs.x);
}
void main(){
  vec3 p=position;
  vec3 axis=normalize(vec3(shape.xy-.51,shape.z-.5));
  float angle=shape.w*6.283+elapsed*(shape.z-.5)*.09;
  vec2 cs=vec2(cos(angle),sin(angle));
  float grain=.17*sin(11.*dot(p,axis)+47.*shape.w);
  p*=.85+grain+.094*sin(6.*p.z+8.5*p.y+shape.w*31.);
  p.y=min(p.y,.48+shape.z*.32);
  p.z+=p.x*.23*p.x;
  vec3 scale=vec3(1.,shape.xy);
  float d=length((modelViewMatrix*vec4(origin.xyz,1.)).xyz);
  float radius=origin.w*smoothstep(max(.04,origin.w*7.),max(.7,origin.w*24.),d);
  // Leave the playable mining volume to server-owned rocks.
  if(!close)radius*=smoothstep(38.,82.,length(origin.xyz));
  vec3 q=turn(p*scale,axis,cs)*radius;
  facet=turn(normal/scale,axis,cs);
  body=p;
  sampleID=shape.w;
  vec4 w=modelMatrix*vec4(origin.xyz+q,1.);
  sight=cameraPosition-w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}
`
const fragment = `
uniform vec3 sun;
uniform vec3 colour;
uniform float admission;
uniform highp sampler3D grit;
varying vec3 sight, body, facet;
varying float sampleID;
void main(){
  vec3 look=normalize(sight);
  vec3 n=normalize(mix(normalize(cross(dFdx(sight),dFdy(sight))),normalize(facet),.36));
  n=faceforward(n,-look,n);
  vec3 p=body+sampleID*32.;
  float a=texture(grit,p*.056).r;
  float b=texture(grit,p*.203).r;
  float c=texture(grit,p*.625).r;
  float rough=a*.7+b*.48+c*.31-.78;
  float cracks=smoothstep(.0,.08,abs(rough));
  float mineral=.37+.37*cracks+rough*.68;
  vec3 ridges=vec3(texture(grit,p*.29).r-.5,texture(grit,p*.36).r-.5,c-.5);
  float distanceFade=1.-smoothstep(.08,.55,length(fwidth(body)));
  n=normalize(n+ridges*(.47+.53*(1.-cracks))*distanceFade);
  float facing=max(0.,dot(sun,n));
  float glancing=pow(max(0.,1.-dot(n,look)),2.7);
  float sheen=pow(max(.0001,dot(sun,reflect(-look,n))),37.);
  float ice=sampleID*sampleID;
  vec3 rock=mix(vec3(.124,.104,.096),vec3(.48,.535,.651),ice);
  vec3 shadow=vec3(.019,.041,.065)*(.54+.45*n.y);
  vec3 key=colour*admission;
  vec3 light=rock*(shadow+key*.74*facing)*mineral;
  light+=key*(.29+1.75*ice)*sheen*b*b;
  light+=glancing*(vec3(.012,.032,.047)*ice+key*(.032+.65*b*b)*smoothstep(-.18,.19,dot(n,sun)));
  gl_FragColor=vec4(light,1.);
  #include <colorspace_fragment>
}
`

export function orbitalFragments(scene) {
  const group = new T.Group()
  group.name = 'Orbital ejecta'
  const u = {
    sun: { value: new T.Vector3() },
    colour: { value: new T.Color() },
    close: { value: false },
    elapsed: { value: 0 },
    admission: { value: 0 },
    grit: { value: null },
  }
  function build() {
    const material = new T.ShaderMaterial({ uniforms: u, vertexShader: vertex, fragmentShader: fragment })
    fragments().forEach((data, detail) => {
      const geo = new T.InstancedBufferGeometry().copy(
        new T.IcosahedronGeometry(1, detail === 2 ? 7 : detail),
      )
      const samples = new T.InstancedInterleavedBuffer(new Float32Array(data), 8)
      geo.setAttribute('origin', new T.InterleavedBufferAttribute(samples, 4, 0))
      geo.setAttribute('shape', new T.InterleavedBufferAttribute(samples, 4, 4))
      geo.instanceCount = data.length / 8
      const stones = new T.Mesh(geo, material)
      stones.frustumCulled = false
      group.add(stones)
    })
    scene.add(group)
  }
  function frame(focus, lamp, time, noise, near) {
    group.visible = !!focus
    if (!focus) return
    if (!group.parent) build()
    group.position.set(focus[0], focus[2], -focus[1])
    u.grit.value = noise
    u.close.value = near
    u.elapsed.value = time
    u.sun.value.copy(lamp.position).normalize()
    u.colour.value.copy(lamp.color)
    u.admission.value = Math.min(1, lamp.intensity * 0.52)
  }
  return frame
}
