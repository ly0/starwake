// A pilot-local optical approach path. Camera offsets are in ship lengths.
// Every illuminated plane is fixed to the server's line, even while the
// pilot changes the lens or the ship turns to meet its thrust vector.
import * as T from 'three'
import { hasPassed } from './lightplan.js'
const v = () => new T.Vector3()
const normal = new T.Vector3(0, 1, 0)
const transparent = {
  depthWrite: false,
  side: T.DoubleSide,
  transparent: true,
  blending: T.AdditiveBlending,
  forceSinglePass: true,
}

function optic(finish) {
  const geo = new T.PlaneGeometry(2.85, 2.85)
  const mat = new T.ShaderMaterial({
    ...transparent,
    uniforms: {
      ink: { value: new T.Color() },
      clock: { value: 0 },
      finale: { value: +finish },
      flash: { value: 0 },
      alpha: { value: 1 },
    },
    vertexShader: `varying vec2 q;
 void main(){
  q=position.xy;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    fragmentShader: `
 varying vec2 q;
 uniform vec3 ink;
 uniform float clock,finale,flash,alpha;
 const float pi=3.14159265;
 float box(float x,float radius,float pad){
  return 1.-smoothstep(radius-pad,radius+pad,abs(x));
 }
 void main(){
  float r=length(q);
  if(r>1.4||r<.41)discard;
  vec2 e=q/r;
  float a=atan(q.y,q.x)/pi;
  float w=clamp(fwidth(r),.0008,.066);
  float tower=abs(fract(a*4.+.5)-.5);
  float phase=fract(a*1.5+.5-clock*.033);
  float sweeper=exp(-phase*13.);
  float u=r-1.;
  float f=abs(fract(a*24.+.5)-.5);
  float stripe=box(u,.0028,w)*(.71+.13*sweeper);
  stripe+=box(u+.027,.0015,w)*(.21+.36*box(tower,.17,w));
  stripe+=box(u-.068,.002,w)*.36*box(tower,.34,w);
  stripe+=box(u+.099,.003,w)*box(f,.149,w)*(.39+.27*sweeper);
  float wedge=abs(fract(a*2.+.5)-.5);
  float chevron=box((u+.19)-wedge*1.55,.015,w)*box(wedge,.083,w);
  float pointers=box(u-.053,.049,w)*box(tower,.013,w);
  float track=fract(a*6.+clock*.027+.5)-.5;
  float rim=box(u-.018,.012,w)*box(track,.38,w)*(.54+.56*sweeper);
  float fine=box(u+.032,.03,w)*box(tower,.006,w);
  float glow=.24*exp(-abs(u)*21.)+.13*exp(-abs(u)*8.)+.31*sweeper*exp(-abs(u-.07)*22.);
  float cover=exp(-abs(u+.19-wedge*1.55)*41.)*box(wedge,.08,w);
  float beacon=exp(-length(vec2(tower*.89,u-.14))*29.);
  float grade=finale*(box(u-.167,.002,w)+.7*box(u+.165,.004,w)*box(tower,.25,w));
  float light=glow+.48*stripe+.32*chevron+.54*rim+.51*pointers+.28*grade+.31*cover+beacon;
  float core=stripe*.65+pointers+beacon+fine*.71+chevron*.77+grade*.56;
  vec3 c=ink*light+mix(ink,vec3(1.),.61)*core;
  c+=ink*flash*(exp(-abs(u)*5.)*.31+box(u+.19,.028,w)*.71);
  gl_FragColor=vec4(max(c,vec3(0.)),alpha);
 }`,
  })
  const disc = new T.Mesh(geo, mat)
  disc.renderOrder = 8
  return disc
}

function skidLights() {
  // Perpendicular halos are paired with short axial streaks, projected at
  // a fixed world spacing. The material keeps sub-pixel distant lights dim.
  const points = [],
    uv = [],
    ids = [],
    indices = []
  for (let j = 0; j < 72; j++)
    for (const side of [-1, 1]) {
      const p = points.length / 3
      for (const [u, w] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        points.push(side * 0.65, -0.47, 0)
        uv.push(u, w)
        ids.push(j)
      }
      indices.push(p, p + 1, p + 2, p + 2, p + 3, p)
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('gate', new T.Float32BufferAttribute(ids, 1))
  geo.setIndex(indices)
  const mat = new T.ShaderMaterial({
    ...transparent,
    uniforms: {
      start: { value: 0 },
      end: { value: 10 },
      interval: { value: 0.4 },
      width: { value: 1 },
      clock: { value: 0 },
    },
    vertexShader: `attribute float gate;
  uniform float start,end,interval,width,clock;
  varying vec2 v;
  varying float amp;
  varying float bell;
  void main(){
    float stepID=start+gate;
    float z=stepID*interval;
    bell=smoothstep(end-3.,end,z);
    v=uv;
    vec4 q=modelViewMatrix*vec4(position.xy*width,z,1.);
    amp=stepID>=1.&&z<=end?1.:0.;
    amp*=.44+.8*exp(-fract(clock*.62-stepID*.14)*6.);
    amp*=1.-smoothstep(10.,35.,-q.z);
    vec2 size=vec2(.11,.07)*width+clamp(-q.z,0.,8.)*.009;
    q.xy+=uv*size;
    gl_Position=projectionMatrix*q;
  }`,
    fragmentShader: `varying vec2 v;
  varying float amp;
  varying float bell;
  void main(){
   float r=length(v*vec2(1.,.72));
   float dotCentre=exp(-r*r*110.);
   float mist=exp(-r*5.)*.41+exp(-abs(v.y)*34.-abs(v.x)*4.)*.49;
   vec3 colour=mix(vec3(.15,.76,1.),vec3(1.,.46,.12),bell);
   gl_FragColor=vec4((colour*mist+dotCentre*mix(colour,vec3(1.),.59))*amp,1.);
  }`,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  return mesh
}

export function lightArches(scene, canvas) {
  const root = new T.Group()
  root.name = '港外试航灯'
  root.visible = false
  scene.add(root)
  const across = v(),
    up = v(),
    axis = v(),
    aim = v(),
    offset = v(),
    line = v()
  const matrix = new T.Matrix4()
  let rings, string, pulseAt, epoch, finishAt, lastRun
  const basis = (values) => {
    axis.set(values[0], values[2], -values[1])
    across.crossVectors(normal, axis)
    if (across.lengthSq() < 0.00001) across.set(1, 0, 0)
    up.crossVectors(axis, across).normalize()
    across.crossVectors(up, axis).normalize()
    matrix.makeBasis(across, up, axis)
    root.quaternion.setFromRotationMatrix(matrix)
  }
  return (s, cam, center, length, w, h, t, still) => {
    const ui = s.lightDesk
    const r = ui?.sight()
    root.visible = !!r
    if (!r) {
      if (canvas.dataset.lightArc) delete canvas.dataset.lightArc
      return
    }
    if (!rings) {
      rings = [optic(false), optic(false), optic(true)]
      string = skidLights()
      root.add(...rings, string)
    }
    basis(r.axis)
    const [x, y, z] = r.base
    root.position.set(x * 1e-6, z * 1e-6, -y * 1e-6)
    const progress = line.subVectors(center, root.position).dot(axis)
    const span = 0.68 + 0.83 * length
    const tip = r.target * 0.001
    const clock = still ? 0 : t
    const done = r.stage === 'finish'
    if (lastRun !== r.start) {
      pulseAt = finishAt = null
      lastRun = r.start
      epoch = t
    }
    if (r.stage !== 'power') pulseAt ??= t - Math.max(0, r.steps - (r.cut || 0)) * 0.2
    if (done) finishAt ??= t
    for (const [i, m] of rings.entries()) {
      const last = i === 2
      const gate = r.gates[i]
      m.visible = last || !!gate.mark
      if (!m.visible) continue
      const mark = last ? tip : gate.mark * 0.001
      const scale = last ? span * 0.82 : span
      m.position.z = mark
      m.scale.setScalar(scale)
      const u = m.material.uniforms
      const a = Math.abs(mark - progress)
      const through = r.through?.[i]
      const passed = last ? done : through
      const success = last ? r.medal : hasPassed(gate, through)
      u.ink.value.set(passed ? (success ? 0x5fffd9 : 0xff675a) : last ? 0xffbc5f : i ? 0x73acf9 : 0x5ee4ff)
      u.clock.value = clock * 0.66 + i * 0.28
      u.flash.value = still ? 0 : Math.exp(-a * 3.2)
      u.alpha.value = (1 - T.MathUtils.smoothstep(a, 9, 28)) * (s.saver ? 0.59 : 0.87)
    }
    const stroke = string.material.uniforms
    const spacing = Math.min(1.32, 0.38 + 0.61 * length)
    stroke.interval.value = spacing
    stroke.width.value = span
    stroke.start.value = Math.max(0, Math.floor(progress / spacing) - 10)
    stroke.end.value = tip
    stroke.clock.value = clock
    const mode = ui.lens()
    const key = r.start + '/' + mode
    if (canvas.dataset.lightArc !== key) canvas.dataset.lightArc = key
    if (mode === 'free') return
    // Keep the reference line and the moving hull on different thirds.
    // Offset from the rendered hull, not from its last 5 Hz sample.
    const narrow = w / h < 1
    const fade =
      mode === 'flank'
        ? 1
        : mode === 'track' && !still && pulseAt != null
          ? T.MathUtils.smootherstep(t - pulseAt, 0.95, 7.5)
          : 0
    const reveal =
      mode === 'track' && !still && pulseAt != null ? T.MathUtils.smootherstep(t - pulseAt, 6.3, 13.6) : 0
    const settle = done && finishAt != null ? (still ? 1 : T.MathUtils.smootherstep(t - finishAt, 0, 1.7)) : 0
    const glint = !still ? 0.021 * Math.sin((t - epoch) * 0.27) : 0
    const side = 0.152 + fade * 1.19 + reveal * 0.78 + glint
    const shoulder = 0.136 + fade * 0.164 - reveal * 0.14
    const lengthFactor = narrow ? Math.max(3.2, (1.33 * h) / w) : 2.83
    const factor = T.MathUtils.lerp(lengthFactor, narrow ? Math.max(2.3, (1.48 * h) / w) : 2.7, fade)
    const arm = Math.max(
      0.3,
      length *
        T.MathUtils.lerp(factor, narrow ? Math.max(2.4, (1.49 * h) / w) : Math.max(1.97, (3.02 * h) / w), reveal),
    )
    aim.copy(center)
    offset.copy(axis).multiplyScalar(-arm * Math.cos(side))
    offset.addScaledVector(across, arm * Math.sin(side))
    offset.addScaledVector(up, arm * shoulder)
    cam.position.copy(center).add(offset)
    cam.up.copy(up)
    cam.lookAt(aim)
    cam.near = 0.003
    cam.far = 1200
    cam.fov = narrow ? 58 : 47
    const low = h < 490,
      portraitResult = w <= 715 && !low
    const level = T.MathUtils.lerp(
      (low ? 0.43 : narrow ? 0.464 : 0.486) * h,
      portraitResult ? Math.max(122, (h - 373) * 0.52 + 38) : h * 0.49,
      settle,
    )
    const targetX = portraitResult ? 0 : Math.min(w * 0.22, 236)
    cam.setViewOffset(w, h, -0.034 * w * (1 - fade) - settle * targetX, h * 0.5 - level, w, h)
  }
}
