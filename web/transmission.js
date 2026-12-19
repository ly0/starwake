import * as T from 'three'
import { echoSeconds } from './passagecue.js'

// A time-varying sheet in the real corridor from a receiver's aperture
// to the server's drop. Both the rings and the luminous filaments occupy
// world space; the hull and the solid gantries occlude them as usual.
const vertex = `
uniform float age, aperture, span, hull, twist, approach;
varying vec3 uvw;
const float tau=6.28318530718;
void main(){
  float s=position.x, a=position.y*tau;
  float t=age;
  float n=sin(a*5.+s*7.+1.7*t)+.58*sin(a*11.-s*17.+t*3.4)+.26*cos(a*27.+s*36.-4.3*t);
  float h=sin(3.14159265*s);
  // The throat opens out of the disk; a wave of light races back
  // from the receiving ship as the field decouples.
  float front=(1.-approach)*smoothstep(.03,.34,s+t*1.13-.94);
  float r=mix(aperture*.964,hull,s);
  // Keep the projected radius monotone at the near end. A pinched lip
  // would double the sheet back over itself and draw a hard circular edge.
  float mouth=.41*smoothstep(.82,1.,s)*(1.-approach);
  float billow=sqrt(max(.0,h+mouth))*mix(.39+.29*front+.19*t,.044,approach);
  r+=(r*n*.061+.074*n)*h+billow;
  r+=front*s*(.51*t+.064);
  float angle=a+.08*sin(t*3.5+5.*s)+s*(twist+.39*front);
  vec2 normal=vec2(cos(angle),sin(angle));
  vec3 p=vec3(normal*r,s*span);
  uvw=vec3(a,s,n);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`

const fragment = `
uniform float age,fade,approach;
uniform vec3 hue;
varying vec3 uvw;
const float tau=6.28318530718;
float ribs(float x,float rate){
 float k=.5+.5*cos(x);
 return pow(k,rate);
}
void main(){
 float a=uvw.x,s=uvw.y,n=uvw.z,t=age;
 float travel=mix(s+t*1.13,1.92-s-t*.72,approach);
 float tail=1.-smoothstep(1.02,1.69,travel);
 float wave=exp(-abs(travel-1.)*21.);
 float rim=exp(-abs(travel-1.)*148.);
 float gate=exp(-s*88.);
 float phase=s*19.-t*3.25;
 float spread=.29*sin(a*4.+phase*.7)+.103*sin(a*8.-phase*.38);
 float bundle=ribs(5.*a+spread+.81*n,2.6);
 float tracer=ribs(11.*a+.86*n+spread,31.);
 float vein=ribs(63.*a+.9*n+2.*sin(a*15.+phase*.36),10.);
 float panel=ribs(25.*a+.34*n+.6*sin(phase),4.);
 float cells=.52+.31*sin(17.*a+4.*s+5.*t)+.17*n;
 float seam=(.07+.52*tracer+.08*panel)*bundle+vein*(.04+.26*bundle);
 float rings=ribs(tau*(travel*5.1+.023*n),38.)*(.28+.72*bundle);
 float screen=(.046+seam)*(.62+.31*cells)+.13*rings;
 float field=screen*(.37+.63*tail);
 field+=wave*(.205+.154*bundle+.13*vein)+rim*(.69+.31*bundle)+gate*(.37+panel*.38);
 float glow=field*fade*(1.-smoothstep(mix(.879,.962,approach),1.,s));
 if (approach>.5) glow*=1.-smoothstep(.46+.38*t,.88+.1*t,s);
 vec3 thin=mix(hue,vec3(.224,.52,1.),.37+.27*n);
 vec3 bright=mix(thin,vec3(.82,.96,1.),clamp(.14+wave*.45+rim*.5+.25*tracer,.0,1.));
 gl_FragColor=vec4(bright,glow);
}`

const sparkVertex = `
uniform float age,span,hull,aperture;
varying vec2 skin;
varying float level;
float scatter(float n){
 return fract(sin(n*45.63)*1845.123);
}
void main(){
 float k=position.z;
 float a=6.28318531*scatter(k+3.3);
 float q=scatter(k+7.46);
 float v=age*(.64+.86*scatter(k+4.66));
 float start=fract(scatter(k+8.93)+v);
 float s=start-(1.-position.x)*(.006+.076*q);
 float angle=a+s*.49+.43*age;
 vec2 n=vec2(cos(angle),sin(angle));
 float r=(mix(aperture,hull,s)+age*.37)*(.32+.68*scatter(k+31.26));
 r+=.19*sin(3.14*s);
 vec3 p=vec3(n*r,s*span);
 vec4 mv=modelViewMatrix*vec4(p,1.);
 vec2 facing=normalize(vec2(mv.y,-mv.x)+vec2(.00001));
 float w=.00061+.0024*q-.0019*mv.z;
 mv.xy+=facing*(w*position.y);
 gl_Position=projectionMatrix*mv;
 level=(.34+.66*q)*smoothstep(.06,.18,s)*(1.-smoothstep(.87,1.,s));
 skin=position.xy;
}`
const sparkFragment = `
uniform vec3 hue;
uniform float fade;
varying vec2 skin;
varying float level;
void main(){
 float hot=pow(max(0.,1.-abs(skin.y)),2.8);
 float amount=hot*level*fade*pow(max(.0,skin.x),1.7);
 gl_FragColor=vec4(mix(hue,vec3(.86,.95,1.),hot*.74),amount);
}`

function mesh(u, spark) {
  const a = [],
    idx = []
  if (spark) {
    for (let j = 0; j < 455; j++) {
      const i = a.length / 3
      a.push(0, -1, j, 0, 1, j, 1, -1, j, 1, 1, j)
      idx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
    }
  } else {
    const n = 128,
      m = 160
    for (let x = 0; x <= n; x++)
      for (let y = 0; y <= m; y++) {
        const i = a.length / 3
        a.push(x / n, y / m, 0)
        if (x < n && y < m) idx.push(i, i + 1, i + m + 1, i + m + 1, i + 1, i + m + 2)
      }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(a, 3))
  geometry.setIndex(idx)
  const shell = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: spark ? sparkVertex : vertex,
      fragmentShader: spark ? sparkFragment : fragment,
      transparent: true,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      depthWrite: false,
      forceSinglePass: true,
    }),
  )
  shell.frustumCulled = false
  shell.renderOrder = 1
  shell.raycast = () => {}
  return shell
}
export function transmission(scene, canvas) {
  const root = new T.Group()
  const u = { hue: { value: new T.Color() } }
  for (const key of ['age', 'aperture', 'span', 'hull', 'twist', 'fade', 'approach'])
    u[key] = { value: 0 }
  let bound = null
  const end = new T.Vector3(),
    scale = new T.Vector3()
  const direction = new T.Vector3(),
    normal = new T.Vector3()
  function clear() {
    if (!bound) return
    root.removeFromParent()
    delete canvas.dataset.passage
    delete canvas.dataset.sheath
    bound = null
  }
  function position(disk, length) {
    disk.getWorldPosition(root.position)
    disk.getWorldScale(scale)
    root.lookAt(end)
    u.span.value = root.position.distanceTo(end)
    u.aperture.value = scale.x * 607
    u.hull.value = Math.max(0.115, length * 0.93)
    u.hue.value.copy(disk.material.uniforms.tone.value)
  }
  function bind(value) {
    if (bound === value) return
    clear()
    if (!root.children.length) root.add(mesh(u, false), mesh(u, true))
    scene.add(root)
    bound = value
  }
  function draw(q, t, disk, length, departure, target, km) {
    if (!q || !disk) {
      if (!departure || !(km < 4.43)) return clear()
      end.copy(target)
      position(departure, length)
      const incidence = Math.abs(
        direction
          .subVectors(end, root.position)
          .normalize()
          .dot(departure.getWorldDirection(normal)),
      )
      if (incidence < 0.18) return clear()
      bind(departure)
      canvas.dataset.sheath = 'true'
      u.twist.value = 0.88
      u.approach.value = 1
      const charge = 1 - T.MathUtils.smoothstep(km, 2.55, 4.43)
      u.age.value = charge
      u.fade.value = Math.pow(charge, 1.45) * T.MathUtils.smoothstep(incidence, 0.18, 0.6) * 1.37
      return
    }
    if (bound !== q) {
      bind(q)
      end.set(q.x, q.z || 0, -q.y)
      position(disk, length)
      u.approach.value = 0
      u.twist.value = 0.54 + Math.min(q.ly * 0.33, 1.68)
      canvas.dataset.passage = q.dest + '/' + q.entry
    }
    const age = Math.max(0, t - q.at)
    u.age.value = age
    const decay = Math.max(0, 1 - age / echoSeconds)
    u.fade.value = decay * decay * (1.38 + 0.64 * Math.exp(-age * 7))
  }
  return { draw, clear }
}
