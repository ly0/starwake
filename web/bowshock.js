// Sample the depth of a hot layer around the bow. Distortion increases
// downwind. Its attitude is independent of the camera.
import * as T from 'three'
import { entryFlow } from './entryflow.js'

const field = `
  uniform sampler2D grain;
  uniform float clock, strength;
  uniform vec3 aft;
  varying vec3 ray, gas;
  varying vec2 profile;
  float flowNoise(vec3 p) {
    vec3 b = floor(p), a = fract(p);
    a = a*a*(3.-2.*a);
    vec2 uv = b.xz + a.xz + b.y * vec2(37.,17.);
    vec2 texel = textureLod(grain, (uv+.5)/256., 0.).rg;
    return mix(texel.r,texel.g,a.y);
  }
`
const vertex =
  field +
  `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main(){
    float angle = 6.2831853 * fract(uv.x);
    vec2 crosswind = vec2(cos(angle),sin(angle));
    float depth = position.z;
    float m = uv.y*(.29+.71*uv.y);
    float s = m * 103.;
    vec3 transverse=abs(aft.x)<.98?vec3(1.,0.,0.):vec3(0.,1.,0.);
    vec3 side=normalize(transverse-aft*dot(transverse,aft));
    vec3 dorsal = cross(aft,side);
    float upright = abs(aft.y);
    float nose = mix(8.,18.6,abs(aft.z));
    float radius = sqrt(1.-exp(-s*.134));
    float fan = sqrt(1.-exp(-s*.201));
    float heat = .65+.35*strength;
    float tumble = smoothstep(3.,54.,s);
    float phase = s*.083-clock*3.3;
    float billow = (flowNoise(vec3(crosswind*1.51,phase*.73))-.5)*2.;
    float curl = (flowNoise(vec3(crosswind*4.27+billow,phase*1.24+depth*.47))-.5)*2.;
    vec2 r = vec2(radius*(14.97+.161*s),fan*(5.6+upright*9.6+.146*s));
    vec2 rim = crosswind*r;
    rim.y *= 1.-.16*pow(abs(crosswind.x),3.);
    float displacement=(billow*.205+curl*.108)*tumble + curl*.026*smoothstep(2.,14.,s);
    rim*=1.+depth*(.165+.228*tumble)+displacement;
    vec3 p=aft*(s-nose-depth*2.33)+side*rim.x+dorsal*rim.y;
    p += dorsal*(.023*billow*s*heat);
    gas = vec3(crosswind, s);
    profile = vec2(depth, m);
    vec4 eye = modelViewMatrix * vec4(p,1.);
    ray = eye.xyz;
    gl_Position=projectionMatrix*eye;
    #include <logdepthbuf_vertex>
  }
`
const fragment =
  field +
  `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main(){
    #include <logdepthbuf_fragment>
    vec3 face = normalize(cross(dFdx(ray),dFdy(ray)));
    float tangent=clamp(1.-abs(dot(face,normalize(ray))),0.,1.);
    vec2 point=normalize(gas.xy);
    float s=gas.z, outer=profile.x;
    float onset=smoothstep(0.,8.,s);
    float wing=smoothstep(.60,.995,abs(point.x));
    float aftward=s*.178-clock*7.45 + .45*outer;
    float unroll=smoothstep(6.,43.,s);
    float width=mix(.15,1.,smoothstep(0.,5.,s));
    vec3 origin=vec3(point*3.4*width,aftward*.48);
    float n=flowNoise(origin);
    vec3 lane=vec3(point*8.7*width+(n-.5)*(.95+2.76*unroll), aftward*.81);
    float roll=flowNoise(lane);
    float veil=flowNoise(vec3(lane.xy*2.31+roll*1.61, aftward*.62));
    float jet=flowNoise(vec3(lane.xy*4.81+veil*2.4, aftward+roll*1.85));
    float small=1.-smoothstep(.12,1.5,length(fwidth(lane.xy)));
    float swirls=(.46*n+.32*roll+.22*mix(.5,veil,small));
    float narrow=pow(smoothstep(.29,.94,jet*.6+roll*.23+veil*.17),2.)*small;
    float windward=smoothstep(-.46,.78,-point.y);
    float region=.43+windward*.54+wing*.48;
    float front=exp(-s*.098);
    float seam=exp(-s*.051);
    float shock=pow(tangent,1.53)*(1.-smoothstep(.83,1.,tangent)*.71);
    float edge=pow(1.-smoothstep(.28,1.,tangent),1.54);
    float hot=(.039+.48*shock+.15*front)*region;
    float fire=.17*smoothstep(.46,.69,swirls)+1.27*narrow;
    float spark=1.-smoothstep(.013,.135,abs(roll*.45+veil*.41+jet*.14-.68));
    float threads=fire+spark*spark*.37*small;
    float flare=onset*exp(-s*.046)*(.24+wing*2.51+windward*.75);
    float breakUp=mix(1.,smoothstep(.26,.66,swirls)*1.76,onset);
    float alpha=(hot*seam*breakUp+threads*flare)*(1.-smoothstep(.41,1.,profile.y));
    alpha*=mix(.977,.08,outer)*strength*smoothstep(7.,34.,length(ray));
    alpha+=outer*edge*strength*.083*exp(-s*.055)*smoothstep(15.,45.,length(ray));
    float white=clamp(.018+.43*shock+.335*front+.236*swirls+.58*narrow-.42*outer,0.,1.);
    vec3 amber=mix(vec3(1.,.061,.008),vec3(1.,.568,.134),white);
    vec3 hotgas=mix(amber,vec3(1.,.957,.818),smoothstep(.51,1.,white));
    vec3 c=mix(hotgas,vec3(.31,.29,.82),smoothstep(17.,83.,s)*.67);
    gl_FragColor=vec4(c,clamp(alpha,0.,1.));
  }
`

// Each layer closes continuously around the nose. Both the displacement
// and the optical field are evaluated in Cartesian coordinates on the seam.
export function shockGeometry() {
  const step = 112,
    along = 66
  const stride = step + 1,
    ring = stride * (along + 1)
  const vertices = new Float32Array(3 * ring * 3)
  const uv = new Float32Array(3 * ring * 2)
  const index = new Uint16Array(3 * step * along * 6)
  let cursor = 0
  for (let skin = 0; skin < 3; skin++)
    for (let j = 0; j <= along; j++)
      for (let i = 0; i <= step; i++) {
        const id = skin * ring + j * stride + i
        vertices[id * 3 + 2] = skin * 0.5
        uv[id * 2] = i / step
        uv[id * 2 + 1] = j / along
        if (i < step && j < along) {
          index[cursor++] = id
          index[cursor++] = id + 1
          index[cursor++] = id + stride
          index[cursor++] = id + stride
          index[cursor++] = id + 1
          index[cursor++] = id + stride + 1
        }
      }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(vertices, 3))
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  g.setIndex(new T.BufferAttribute(index, 1))
  g.boundingSphere = new T.Sphere(new T.Vector3(), 140)
  return g
}

export function bowShock(node, geometry, chart, grain) {
  const read = entryFlow(chart)
  const strength = { value: 0 },
    aft = { value: new T.Vector3(0, 0, 1) },
    wake = { value: new T.Vector3() }
  const material = new T.ShaderMaterial({
    uniforms: { strength, aft, clock: { value: 0 }, grain: { value: grain } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: vertex,
    fragmentShader: fragment,
  })
  material.forceSinglePass = true
  const mesh = new T.Mesh(geometry, material)
  mesh.scale.setScalar(1 / node.scale.x)
  mesh.visible = false
  mesh.renderOrder = 6
  node.add(mesh)
  const inverse = new T.Quaternion()
  function update(state, time) {
    const flow = read(state, time)
    strength.value = flow?.strength ?? 0
    mesh.visible = !!flow
    if (!flow) return
    wake.value.set(flow.x, flow.y, flow.z)
    aft.value.copy(wake.value).applyQuaternion(inverse.copy(node.quaternion).invert())
    material.uniforms.clock.value = time
  }
  return {
    strength,
    wake,
    mesh,
    update,
    dispose() {
      node.remove(mesh)
      material.dispose()
    },
  }
}
