import * as T from 'three'

// The undisturbed grains have fixed positions in the local navigation
// frame. Re-centre individual cells behind their radial fade, never at
// the camera plane. There is no clock-driven motion in this layer.
const vertexShader = `
attribute vec4 grain;
uniform vec2 screen;
uniform vec3 motion;
uniform float brightness;
varying vec2 strip;
varying vec3 color;
varying float span;
void main(){
  float side=grain.w<.19 ? 2.4 : 8.7;
  vec3 delta=side*(fract(grain.xyz-cameraPosition/side+.5)-.5);
  float r=length(delta);
  float z=r/side;
  vec3 p=mat3(viewMatrix)*delta;
  if(z>.49||p.z>-.07){
   gl_Position=vec4(2.,2.,2.,1.);
   return;
  }
  float seed=fract(grain.w*37.89);
  // Actual exposure of a stationary grain under translation. Projection
  // includes roll, pitch, and the camera's off-centre view. No radial
  // screen-space blur and no fake outward rays while flying backwards.
  vec3 travel=mat3(viewMatrix)*motion*(.0095+.0045*seed);
  vec4 front=projectionMatrix*vec4(p,1.);
  vec4 back=projectionMatrix*vec4(p+travel,1.);
  vec2 trail=(back.xy/max(.04,back.w)-front.xy/front.w)*screen*.5;
  float l=length(trail);
  vec2 axis=l>.0001 ? trail/l : vec2(1.,0.);
  float extent=min(36.,l);
  float width=clamp(screen.y/1080.,.86,1.65)*(1.18+.69*seed);
  vec2 ortho=vec2(-axis.y,axis.x);
  float along=mix(-width,extent+width,position.x*.5+.5);
  vec2 sh=axis*along+position.y*ortho*width;
  gl_Position=front;
  gl_Position.xy+=sh*front.w*(2./screen);
  strip=vec2(along/width,position.y);
  span=extent/width;
  float fade=smoothstep(.082,.38,r)*(1.-smoothstep(.27,.49,z));
  float weight=brightness*fade*(.20+.55*seed*seed)*sqrt(12./(l+12.));
  color=mix(vec3(.56,.78,1.),vec3(1.,.82,.58),smoothstep(.47,.82,grain.w))*weight;
}`
const fragmentShader = `
varying vec2 strip;
varying vec3 color;
varying float span;
void main(){
 float dx=strip.x-clamp(strip.x,0.,span);
 float f=strip.y*strip.y+dx*dx;
 float body=exp2(-4.6*f)*(1.-smoothstep(.66,1.,f));
 float edge=1.-.54*smoothstep(0.,max(.7,span+.01),strip.x);
 gl_FragColor=vec4(color,body*edge);
}`

export function flightDust(scene) {
  const g = new T.InstancedBufferGeometry()
  const count = 2850
  const seeds = new Float32Array(count * 4)
  // A reproducible sparse sample, independent of the frame rate.
  let u = 72
  function next() {
    u = (Math.imul(1664525, u) + 1013904223) >>> 0
    return u / 4294967296
  }
  for (let i = 0; i < seeds.length; i++) seeds[i] = next()
  g.setAttribute('grain', new T.InstancedBufferAttribute(seeds, 4))
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.instanceCount = count
  const screen = { value: new T.Vector2() },
    motion = { value: new T.Vector3() },
    brightness = { value: 0 }
  const layer = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { screen, motion, brightness },
      vertexShader,
      fragmentShader,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    }),
  )
  layer.name = 'Local light scatter'
  layer.frustumCulled = false
  layer.visible = false
  scene.add(layer)
  // Measure in km and seconds along the path actually drawn. Packet velocity
  // can already point astern while interpolation still moves us forwards.
  // Using the hull instead of the camera also excludes zoom and orbit input.
  const last = new T.Vector3()
  let tracking = null,
    clock = 0,
    stamp,
    received = 0
  function reset() {
    tracking = null
    layer.visible = false
  }
  function frame(anchor, t, frameID, range, w, h) {
    const dt = t - clock
    const continuous = anchor && anchor === tracking && dt > 0 && dt <= 0.25
    if (frameID !== stamp || !continuous) received = t
    stamp = frameID
    clock = t
    tracking = anchor
    layer.visible = false
    if (!anchor) return false
    if (continuous) motion.value.subVectors(anchor, last).multiplyScalar(1 / dt)
    last.copy(anchor)
    // Stale tracks ease back to their last confirmed point after 1.35s.
    // Do not turn the correction, grid changes or a cut into reverse thrust.
    const fade =
      (1 - T.MathUtils.smoothstep(t - received, 1.06, 1.34)) * (1 - T.MathUtils.smoothstep(range, 5, 18))
    if (!continuous || fade <= 0) return false
    const v = motion.value.length()
    if (!(v > 0.025 && v <= 20)) return false
    screen.value.set(w, h)
    brightness.value =
      fade * T.MathUtils.smoothstep(v, 0.025, 0.45) * (0.54 + 0.46 * T.MathUtils.smoothstep(v, 0.45, 1.8))
    layer.visible = true
    return true
  }
  return { frame, reset }
}
