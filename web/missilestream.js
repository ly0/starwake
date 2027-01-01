import * as T from 'three'
import { fireUniforms, hullLighting } from './battlelight.js'
import { gasField } from './astralfog.js'

// A station on a trail records a point the motor has already passed.
// Head corrections can turn the live missile without sweeping its old
// exhaust sideways. No projectile or hit originates in this renderer.
const steps = 72
// Profile coordinates in the rocket mesh, including the projecting fins.
export const rackRound = { calibre: 0.161, nose: 0.534, tail: -0.426, fin: 0.177, sweep: -0.277, roll: 0.385 }
const liveLimit = 80
const historyLimit = 128
const cool = 1.05
const vertex = `
  attribute vec3 tangent;
  attribute vec4 exhaust;
  attribute vec2 detail;
  varying vec3 station;
  varying vec3 sideRay, columnRay;
  varying vec3 viewPoint;
  varying vec2 st;
  varying vec4 mist;
  varying float range, plume;
  varying vec3 trail;
  void main() {
    vec3 eye=(viewMatrix*vec4(position,1.)).xyz;
    vec3 aim=mat3(viewMatrix)*tangent;
    vec3 side=cross(aim,-eye);
    side*=inversesqrt(max(1.e-14,dot(side,side)));
    float age=max(0.,exhaust.z);
    float width=.029+.112*sqrt(age)+.095*age;
    range=-eye.z;
    plume=step(1.5,exhaust.w)*smoothstep(8.,74.,range);
    float screen=clamp(-eye.z/projectionMatrix[1][1],.0001,65.);
    width=clamp(width,screen*(.006+.0045*age),screen*(.086+.072*age));
    width*=1.+1.25*plume;
    station=position;
    sideRay=side*mat3(viewMatrix);
    columnRay=cross(tangent,sideRay);
    eye+=side*width*exhaust.x;
    viewPoint=eye;
    st=vec2(exhaust.y,exhaust.x);
    trail=vec3(age,detail);
    mist=vec4(exhaust.w>.5?vec3(.23,.702,1.):vec3(1.,.432,.103),smoothstep(.012,.199,-eye.z));
    gl_Position=projectionMatrix*vec4(eye,1.);
  }
`
const fragment = `
  uniform highp sampler3D vapour;
  varying vec2 st;
  varying vec4 mist;
  varying vec3 trail;
  varying vec3 station;
  varying vec3 sideRay, columnRay;
  varying vec3 viewPoint;
  varying float range, plume;

  float cloud(vec3 q){
    float a=texture(vapour,q).r-.5;
    float b=texture(vapour,q*2.61+a*.053).r-.5;
    float c=texture(vapour,q*7.36+b*.024).r-.5;
    return a+.71*b+.45*c;
  }
  void main(){
    float age=trail.x;
    float grain=trail.y;
    float cool=trail.z;
    float edge=1.-smoothstep(.63,1.,abs(st.y));
    float close=1.-smoothstep(.63,4.77,range);
    float fading=(1.-smoothstep(.08,1.05,cool))*(1.-smoothstep(1.,2.77,age));
    float fade=fading*mist.a*edge*smoothstep(0.,.032,st.x);
    if(fade<.002)discard;
    // A cross section of the expanding exhaust, anchored to the actual
    // path in kilometres. Move the knots very slowly after the burn.
    vec3 uv=station*.103+vec3(.032,.006,-.019)*age+grain*.037;
    float coarse=texture(vapour,uv*.39).r-.5;
    vec3 q=uv+coarse*.091;
    vec3 across=sideRay*(.023+.019*age);
    vec3 axis=columnRay*(.023+.019*age);
    float turn=cloud(q+across*st.y);
    float fold=cloud(q+across*st.y+axis*.46);
    float eddy=cloud(q+across*st.y-axis*.46);
    float flow=clamp(.45+.48*turn+.32*fold+.39*eddy,0.,1.);
    float rise=smoothstep(.0,.32,age);
    float v=st.y+(.38*coarse+.33*turn)*rise+.021*fold;
    float radius=v*v;
    float turbulence=.085+1.34*flow+.25*fold;
    float center=exp2(-radius*(4.8+2.*turn)-age*1.22);
    float coil=exp2(-abs(abs(v)-.285-.178*eddy)*14.)*rise;
    float vapor=center*(turbulence+.37*coil);
    // The star picks out the edge facing the light. A passing discharge
    // can illuminate older, detached exhaust without reigniting its motor.
    vec3 illumination=vec3(.036,.049,.08);
    if(hasSun){
      vec3 normal=mat3(viewMatrix)*(sideRay*v+columnRay*(.39+.24*fold));
      float wrap=clamp(dot(normal,stellarRay)+.42+.38*eddy,.02,1.);
      illumination+=vec3(.38,.265,.147)*wrap*wrap*admission*unblocked(viewPoint,normal);
    }else illumination+=vec3(.064,.079,.093);
    for(int i=0;i<flashCount;i++){
      vec3 d=flashPos[i].xyz-viewPoint;
      float r2=dot(d,d)*flashPos[i].w;
      float fall=max(0.,1.-r2);
      illumination+=flashColor[i].rgb*(.148*fall*fall/(1.+r2*7.));
    }
    vec3 ash=(illumination+mist.rgb*.038)*(.41+.82*flow);
    float wave=1380.*age/(1.+age*13.);
    float cells=cos(wave)*.5+.5;
    float rings=exp2(-age*31.)*cells;
    float pencil=exp2(-radius*(25.+42.*rings)-age*43.)*(1.+rings);
    float feather=exp2(-radius*(8.+9.*rings)-age*17.);
    float nozzle=exp2(-radius*18.-age*83.);
    vec3 flame=mist.rgb*(.94*feather+2.92*pencil)+vec3(3.3,2.86,2.04)*(pencil+1.71*nozzle);
    // Close to the drive, a hard core narrows between shock cells.
    float focus=1.-smoothstep(.003,.047,age);
    float shock=exp2(-abs(.106+.32*cells-abs(v))*24.-age*88.);
    float diamond=exp2(-radius*(5.+51.*rings)-age*61.);
    float tail=exp2(-radius*9.-age*17.)*(.52+flow);
    float spine=clamp(.06+focus+turn*.38,0.,1.4)*diamond;
    vec3 drive=mist.rgb*(.53*tail+spine*.91+shock*1.76);
    drive+=vec3(.56,.79,1.)*(spine*(.21+.79*focus)+nozzle*.46);
    drive+=vec3(.86,.95,1.)*exp2(-abs(v)*34.-age*48.)*(.56+1.4*focus);
    // A hot leading column decays into a broken trail at fleet range.
    float filament=exp2(-radius*18.-age*2.8);
    float sheath=exp2(-radius*5.-age*1.47);
    flame+=plume*(.54+flow)*mist.rgb*(1.68*filament+.26*sheath);
    float light=1.-smoothstep(.0,.31,cool);
    float alpha=clamp(vapor*.66,0.,.81);
    gl_FragColor=vec4((ash*alpha+mix(flame,drive,close)*light)*fade,alpha*fade);
  }
`

function gasRibbon() {
  const geo = new T.BufferGeometry()
  const stride = 12
  const pairs = (steps + 2) * historyLimit
  const data = new T.InterleavedBuffer(new Float32Array(2 * stride * pairs), stride)
  data.setUsage(T.DynamicDrawUsage)
  const index = new T.BufferAttribute(new Uint16Array(6 * pairs), 1)
  index.setUsage(T.DynamicDrawUsage)
  geo.setIndex(index)
  for (const [name, n, offset] of [
    ['position', 3, 0],
    ['tangent', 3, 3],
    ['exhaust', 4, 6],
    ['detail', 2, 10],
  ])
    geo.setAttribute(name, new T.InterleavedBufferAttribute(data, n, offset))
  const mesh = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { vapour: { value: gasField() } },
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      premultipliedAlpha: true,
      side: T.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  const light = hullLighting(),
    lamps = fireUniforms()
  light.wire(mesh.material)
  lamps.wire(mesh.material)
  mesh.material.onBeforeRender = (_, scene) => {
    light.use(scene)
    lamps.use(scene)
  }
  mesh.renderOrder = 8
  mesh.name = 'Torpedo exhaust'
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  let at = 0,
    count = 0
  const behind = new T.Vector3()
  const tangent = new T.Vector3(),
    p = new T.Vector3()
  function emit(row, point, phase, coast, first) {
    if (at >= data.array.length) return
    const base = at / stride
    const values = data.array
    tangent.normalize()
    behind.copy(point).addScaledVector(tangent, -(0.419 + row.nose) * row.calibre)
    for (let side = -1; side <= 1; side += 2) {
      behind.toArray(values, at)
      tangent.toArray(values, at + 3)
      values[at + 6] = side
      values[at + 7] = phase - (row.release?.at || 0)
      values[at + 8] = (row.phase - phase) * row.life + coast
      values[at + 9] = row.capital ? 2 : Number(row.friendly)
      values[at + 10] = row.salt
      values[at + 11] = coast
      at += stride
    }
    if (first) return
    const idx = index.array
    idx[count++] = base - 2
    idx[count++] = base - 1
    idx[count++] = base
    idx[count++] = base
    idx[count++] = base - 1
    idx[count++] = base + 1
  }
  function write(row, coast) {
    const n = row.n
    const begin = Math.max(
      Math.ceil(steps * (row.release?.at || 0)),
      Math.floor(steps * (row.phase - (2.77 - coast) / row.life)),
    )
    for (let i = begin; i < n; i++) {
      p.fromArray(row.points, i * 3)
      tangent.fromArray(row.points, Math.min(n, i + 1) * 3)
      if (i > 0) {
        const j = (i - 1) * 3
        tangent.x -= row.points[j]
        tangent.y -= row.points[j + 1]
        tangent.z -= row.points[j + 2]
      } else tangent.sub(p)
      emit(row, p, i / steps, coast, i === begin)
    }
    tangent.copy(row.direction)
    if (n > begin) emit(row, row.head, row.phase, coast, false)
  }
  function flush(scene) {
    mesh.visible = count > 0
    geo.setDrawRange(0, count)
    if (count) {
      if (!mesh.parent) scene.add(mesh)
      data.clearUpdateRanges()
      data.addUpdateRange(0, at)
      data.needsUpdate = true
      index.clearUpdateRanges()
      index.addUpdateRange(0, count)
      index.needsUpdate = true
    }
    at = count = 0
  }
  return { write, flush }
}

// A common solid, with individual hot throats and four swept vanes.
// Axis +Z. This is the only depth-writing part of the missile.
function rocketSkin() {
  const profile = [
    [0, rackRound.nose],
    [0.014, 0.526],
    [0.022, 0.51],
    [0.041, 0.442],
    [0.056, 0.371],
    [0.056, 0.364],
    [0.051, 0.363],
    [0.051, 0.35],
    [0.06, 0.349],
    [0.063, 0.297],
    [0.063, 0.232],
    [0.059, 0.228],
    [0.059, 0.14],
    [0.068, 0.135],
    [0.068, 0.111],
    [0.064, 0.108],
    [0.064, -0.14],
    [0.067, -0.144],
    [0.067, -0.158],
    [0.064, -0.16],
    [0.064, -0.244],
    [0.076, -0.25],
    [0.077, -0.313],
    [0.059, -0.334],
    [0.059, -0.351],
    [0.067, -0.408],
    [0.069, -0.412],
    [0.069, -0.426],
    [0.049, -0.426],
    [0.04, -0.396],
    [0.036, -0.369],
    [0, -0.369],
  ]
    .reverse()
    .map(([r, z]) => new T.Vector2(r, z))
  const lathe = new T.LatheGeometry(profile, 24)
  const skin = lathe.rotateX(Math.PI * 0.5).toNonIndexed()
  const fin = new T.BoxGeometry(1, 1, 1).toNonIndexed()
  const vertices = [...skin.attributes.position.array]
  const parts = Array(vertices.length / 3).fill(0)
  // One solid per launch, with articulated-looking joints, a recessed
  // bell and four separated control surfaces. Fold the hardware into
  // the same instanced mesh so a salvo still costs one opaque draw.
  const block = fin.attributes.position
  function rib(tag, phi, radial, width, depth, z, length, sweep = 0, taper = 0) {
    const c = Math.cos(phi),
      s = Math.sin(phi)
    for (let j = 0; j < block.count; j++) {
      const u = block.getX(j) + 0.5
      const x = radial + u * width
      const y = block.getY(j) * depth * (1 - 0.48 * u)
      const f = z + block.getZ(j) * (length - taper * u) - sweep * u
      vertices.push(c * x - s * y, s * x + c * y, f)
      parts.push(tag)
    }
  }
  for (let i = 0; i < 4; i++) {
    const phi = i * Math.PI * 0.5 + rackRound.roll
    rib(1, phi, 0.058, 0.043, 0.013, 0.106, 0.121, 0.074, 0.078)
    rib(1, phi, 0.062, 0.115, 0.017, -0.206, 0.218, 0.15, 0.152)
    rib(1, phi, 0.093, 0.061, 0.012, -0.365, 0.056, 0.057, 0.026)
    rib(3, phi, 0.07, 0.022, 0.031, -0.206, 0.222, 0.047, 0.061)
    rib(2, phi, 0.064, 0.014, 0.02, -0.018, 0.258)
    const bay = phi + Math.PI / 4
    rib(3, bay, 0.062, 0.011, 0.043, -0.108, 0.269)
    rib(4, bay + 0.12, 0.071, 0.006, 0.008, -0.044, 0.211)
    rib(4, bay - 0.12, 0.071, 0.008, 0.006, -0.036, 0.198)
    rib(2, bay, 0.068, 0.015, 0.04, -0.21, 0.066)
    rib(2, bay, 0.062, 0.007, 0.038, 0.288, 0.096)
    rib(5, bay, 0.067, 0.004, 0.018, 0.285, 0.068)
  }
  for (let i = 0; i < 16; i++) {
    const phi = (i * Math.PI) / 8
    rib(3, phi, 0.058, 0.012, 0.02, -0.367, 0.077, 0.012, 0.02)
    rib(4, phi, 0.06, 0.007, 0.009, 0.181, 0.091)
    rib(5, phi, 0.066, 0.011, 0.016, -0.397, 0.049)
    rib(2, phi, 0.062, 0.012, 0.025, 0.105, 0.061)
  }
  const body = new T.BufferGeometry()
  body.setAttribute('part', new T.Float32BufferAttribute(parts, 1))
  body.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  body.computeVertexNormals()
  body.attributes.normal.array.set(skin.attributes.normal.array)
  return body
}
function torpedoes() {
  const geo = rocketSkin()
  const stripe = new T.InstancedBufferAttribute(new Float32Array(liveLimit), 1).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('stripe', stripe)
  geo.setAttribute(
    'thrust',
    new T.InstancedBufferAttribute(new Float32Array(liveLimit), 1).setUsage(T.DynamicDrawUsage),
  )
  const paint = new T.ShaderMaterial({
    vertexShader: `
      attribute float stripe, part, thrust;
      varying float hardware;
      varying vec3 n;
      varying vec3 lathe;
      varying vec3 view;
      varying float side;
      varying float burn;
      void main(){
        n=normalMatrix*mat3(instanceMatrix)*normal;
        lathe=position;
        side=stripe;
        burn=thrust;
        hardware=part;
        vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
        view=-p.xyz;
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader: `
      varying vec3 n;
      varying vec3 lathe;
      varying vec3 view;
      varying float side;
      varying float burn;
      varying float hardware;
      void main(){
        float tag=floor(hardware+.5);
        vec3 N=normalize(n), V=normalize(view);
        vec3 key=hasSun?stellarRay:normalize(vec3(-.47,.71,-.21));
        float visible=hasSun?unblocked(-view,N)*admission:1.;
        vec3 back=hasSun?planetRay:normalize(vec3(.67,.27,.39));
        float z=lathe.z,r=length(lathe.xy);
        vec3 flame=mix(vec3(1.,.248,.01),vec3(.033,.497,1.),side);
        // Periodic plating in missile space. Flat fins use their own
        // chordwise coordinate so the inspection hatches follow the wing.
        float ring=atan(lathe.y,lathe.x)*.15915494;
        float panel=fract(ring*16.+.02);
        float bay=fract(ring*4.-.245);
        float fine=1.-smoothstep(.003,.019,fwidth(z)+fwidth(r));
        float skin=tag<.5?1.:0.;
        float soot=fract(sin(floor(z*39.)+floor(ring*16.)*83.)*159.12);
        vec2 uv=tag==1.?vec2(r,z+1.29*r):vec2(ring*.448,z);
        float score=fract(sin(dot(floor(uv*417.),vec2(93.17,8.59)))*5181.43);
        vec3 alloy=vec3(.147,.158,.163);
        vec3 dark=vec3(.033,.039,.051);
        vec3 brass=vec3(.53,.159,.02);
        vec3 body=alloy;
        if(z>.228)body=vec3(.318,.311,.261);
        if(z<-.228 || abs(z-.121)<.022 || abs(z+.152)<.009 || (z>.348&&z<.371))body=dark;
        if((z>.30&&z<.326)||z<-.408&&r>.051)body=brass;
        if(z>.478 || z<-.27&&r>.052&&r<.072)body=vec3(.009,.012,.016);
        float relief=1.-smoothstep(.037,.073,panel);
        float stripe=fract(ring*24.);
        float vent=step(.53,fract(uv.y*78.));
        if(tag==1.){
          body=mix(dark,alloy,.51);
          relief=step(.88,fract(r*43.))*.67+step(.87,fract(uv.y*23.))*.43;
          if(r>.126&&r<.142&&z<-.15)relief+=vent*.67;
          if(r>.163)body=brass;
          if(r>.155&&r<.164)body=dark;
        }else if(tag==2.)body=vec3(.259,.262,.253);
        else if(tag==3.)body=dark;
        else if(tag==4.)body=vec3(.39,.184,.045);
        else if(tag==5.)body=dark*(1.-.71*vent*fine);
        if(skin>.5&&z>.237&&z<.263&&stripe<.46)body*=.067;
        float grate= z<-.02&&z>-.139&&bay>.16&&bay<.84?1.-smoothstep(.25,.5,fract(z*76.+bay*.35)):0.;
        body*=mix(1.,(.56+.57*soot+.25*score)*(1.-.69*min(1.,max(relief,grate))),fine);
        float rim=1.-max(0.,dot(N,V));
        float edge=rim*rim*rim;
        vec3 R=reflect(-V,N);
        float shine=pow(max(0.,dot(key,R)),31.+36.*score*fine);
        float bounce=pow(max(0.,dot(back,R)),6.);
        float heat=exp2(-abs(z+.40)*29.);
        vec3 sun=vec3(1.75,1.20,.724)*visible;
        vec3 sky=vec3(.219,.41,.62);
        float wrap=max(0.,dot(N,key)*.71+.29);
        vec3 lit=vec3(.044,.055,.079)+sun*wrap;
        lit+=sky*max(0.,dot(N,back))*.83;
        vec3 color=body*lit;
        color+=(vec3(.053)+body*.56+edge*.55)*(sun*shine*2.3+sky*bounce*.67);
        color+=edge*(sun*wrap*.14+sky*.098);
        // Black ceramic petals shield the engine. Inside the hot annulus
        // the throat is seen at a different depth from the external lip.
        color+=flame*heat*burn*(.084+.17*rim);
        if(abs(z-.342)<.006&&bay>.22&&bay<.47||z<-.278&&z>-.297&&panel<.37&&r<.081)
          color+=flame*1.41;
        if(z<-.36 && r<.05){
          float throat=1.-smoothstep(.029,.047,r);
          float cells=.55+.45*step(.19,panel);
          color=mix(color*.13,flame*(.19+cells*1.52+throat*3.6)+vec3(1.46,1.69,1.81)*throat,burn);
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
  })
  const light = hullLighting()
  light.wire(paint)
  paint.onBeforeRender = (_, scene) => light.use(scene)
  const mesh = new T.InstancedMesh(geo, paint, liveLimit)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.name = 'Rocket bodies'
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  return mesh
}

function payload() {
  return {
    points: new Float32Array(3 * (steps + 2)),
    n: 0,
    head: new T.Vector3(),
    target: new T.Vector3(),
    direction: new T.Vector3(),
    arc: new T.Vector3(),
    start: new T.Vector3(),
    side: new T.Vector3(),
  }
}
// Displacement of the armature along the track, measured from the
// firing position. The deck coils follow the same stroke as the shell.
export function railStroke({ at, feed, load, travel }, t) {
  if (t < 0) return -feed * T.MathUtils.smootherstep(-t, 0, load)
  const u = t / at
  return travel * (u < 1 ? u * u : 2 * u - 1)
}
function point(out, row, target, t) {
  if (row.release && t < 0) return out.copy(row.start).addScaledVector(row.exit, railStroke(row.release, t))
  const a = row.rack ? t * (0.55 + t * (0.95 - 0.5 * t)) : t
  const bow = row.rack ? 1.27 - 0.92 * t : 1
  const lateral = row.rack ? (1 - t) * Math.sin(t * 7.2) : 0
  // The exhibition computes its final skin contact along a sight line.
  // Finish the turn before entering the terminal run along that line.
  const guide = row.exit ? 1 - T.MathUtils.smoothstep(t, 0.552, 0.856) : 1
  out
    .lerpVectors(row.start, target, a)
    .addScaledVector(row.arc, 4 * t * (1 - t) * bow * guide)
    .addScaledVector(row.side, lateral * guide)
  if (row.release && t < 0.23) {
    // Straight cold ejection, followed by an inertial run and a smooth
    // handover to guidance. At the sill the nose has already travelled
    // one complete body length beyond the rear of the launch cradle.
    const advance = railStroke(row.release, t)
    const steer = T.MathUtils.smootherstep(t, row.release.at + 0.003, 0.23)
    out
      .multiplyScalar(steer)
      .addScaledVector(row.start, 1 - steer)
      .addScaledVector(row.exit, advance * (1 - steer))
  } else if (row.exit && t < 0.188) {
    // Cold launch on the tube axis. Cross-range thrust blends in only
    // after the tail has passed the collar, with continuous velocity.
    const blend = T.MathUtils.smoothstep(t, 0.028, 0.188)
    const advance = row.start.distanceTo(target) * t * (0.41 + 0.22 * t)
    out
      .multiplyScalar(blend)
      .addScaledVector(row.start, 1 - blend)
      .addScaledVector(row.exit, advance * (1 - blend))
  }
  return out
}

// A scripted camera and a live rack use the same flight equation. A
// scheduled leading round can be sampled on either side of a seek.
function setArc(row, signal, cross, up, altitude, first) {
  row.open = first?.open ?? signal.start
  row.bank = first?.bank ?? Math.sin((first?.seq ?? signal.seq) * 8.375) * 2.93
  const port = signal.start - row.open
  const spread = (port - 2) * 0.163
  const angle = row.bank + spread + 0.039 * Math.cos(signal.seq * 2.314)
  const y = altitude * (0.95 + 0.13 * Math.sin(signal.seq * 1.673))
  row.arc
    .copy(cross)
    .multiplyScalar(y * Math.sin(angle))
    .addScaledVector(up, y * Math.cos(angle))
  row.side.copy(cross).multiplyScalar(Math.cos(angle)).addScaledVector(up, -Math.sin(angle))
  row.side.multiplyScalar(y * (0.314 * Math.sin(signal.seq * 4.191) + spread * 0.8))
}

export function motorPower(series, phase) {
  const cold = series?.release
  return cold ? T.MathUtils.smoothstep(phase, cold.at, cold.at + 0.012) : 1
}
export function flightPath(start, target, signal, series = null) {
  const axis = new T.Vector3().subVectors(target, start).normalize()
  const cross = new T.Vector3(0, 1, 0)
  if (Math.abs(axis.y) >= 0.8) cross.set(0, 0, 1)
  cross.cross(axis).normalize()
  const up = new T.Vector3().crossVectors(axis, cross)
  const row = {
    start,
    release: series?.release,
    exit: series?.axis,
    arc: new T.Vector3(),
    side: new T.Vector3(),
    rack: true,
  }
  setArc(row, signal, cross, up, Math.min(start.distanceTo(target) * 0.206, 8.89), series)
  return (out, phase) => point(out, row, target, T.MathUtils.clamp(phase, -(row.release?.load || 0), 1))
}

export function leadFlight(start, target, seq) {
  return flightPath(start, target, { seq, start: 0 })
}

// A local XL feed is visible inside the hull's transponder rim. Blend
// only its photographed nose and exhaust into the existing track. The
// chart, fuze, range and the underlying step never see this offset.
export function clearTube(out, track, release, age) {
  const blend = T.MathUtils.smootherstep(age, 0.065, release.join)
  if (blend >= 1) return out.copy(track)
  const stroke = Math.max(0, age) * release.calibre * 22
  return out.copy(release.origin).addScaledVector(release.bore, stroke).lerp(track, blend)
}

export function missileStream(scene) {
  const trails = gasRibbon()
  const tracks = new Map()
  const free = []
  const heading = new T.Vector3(0, 0, 1),
    previous = new T.Vector3(),
    scratch = new T.Object3D()
  const shells = torpedoes()
  let stamp = 0,
    elapsed = 0,
    count = 0,
    place
  function begin(camera, time, sector) {
    if (!camera || time < elapsed || sector !== place) {
      for (const row of tracks.values()) free.push(row)
      tracks.clear()
    }
    elapsed = time
    place = sector
    stamp++
    count = 0
  }
  // The rack fires one round per simulation tick. Group only rounds
  // leaving the same ship for the same target in this five-tick burst.
  function guide(row, signal, cross, up, altitude) {
    let first
    if (signal.ship && signal.mark) {
      for (const other of tracks.values()) {
        if (row === other || other.ship !== signal.ship || other.mark !== signal.mark || !other.rack) continue
        const dt = signal.start - other.open
        if (dt >= 0 && dt < 5 && (!first || first.open > other.open)) first = other
      }
    }
    setArc(row, signal, cross, up, altitude, first)
  }
  function fly(signal, origin, target, cross, up, altitude, phase, friendly, rack, head, outNozzle, series) {
    if (count >= liveLimit) return false
    const id = signal.seq
    let row = tracks.get(id)
    if (
      !row ||
      row.startTick !== signal.start ||
      row.ship !== signal.ship ||
      row.mark !== signal.mark ||
      Math.max(0, phase) < row.phase - 0.065
    ) {
      if (!row && tracks.size >= historyLimit) {
        for (const [key, old] of tracks)
          if (old.stamp !== stamp) {
            tracks.delete(key)
            row = old
            break
          }
      }
      if (!row && tracks.size >= historyLimit) return false
      row ??= free.pop() || payload()
      row.start.copy(origin)
      row.exit = series?.axis ?? null
      row.release = series?.release
      // A scheduled rail supplies a tip position, not the midpoint
      // of the rocket. Its nose, tail bell and exhaust share this datum.
      row.nose = row.exit ? rackRound.nose : 0
      row.startTick = signal.start
      row.ship = signal.ship
      row.mark = signal.mark
      row.life = Math.max(0.2, (signal.end - signal.start || 15) * 0.2)
      row.salt = (id % 701) * 0.783
      row.friendly = !!friendly
      row.capital = !!series?.capital
      row.rack = rack
      // A scheduled salvo can be entered after its leading round has
      // expired. The live rack continues to group only actual launches.
      if (series) setArc(row, signal, cross, up, altitude, series)
      else if (rack) guide(row, signal, cross, up, altitude)
      else {
        row.arc.set(0, altitude, 0)
        row.side.set(0, 0, 0)
      }
      row.n = 0
      row.phase = 0
      tracks.set(id, row)
    }
    row.stamp = stamp
    const coast = series && phase >= 1
    row.last = coast ? elapsed - (phase - 1) * row.life : elapsed
    if (coast) phase = 1
    row.target.copy(target)
    const loading = row.release && phase < 0 ? phase : 0
    row.phase = phase = Math.max(row.release ? 0 : row.phase, phase)
    const n = Math.ceil(phase * steps)
    for (let s = row.n; s < n; s++) {
      point(previous, row, target, s / steps).toArray(row.points, s * 3)
    }
    row.n = n
    point(row.head, row, target, phase).toArray(row.points, n * 3)
    point(previous, row, target, Math.max(0, phase - 0.004))
    row.direction.subVectors(row.head, previous)
    if (row.direction.lengthSq() < 1e-12) {
      if (row.exit) row.direction.copy(row.exit)
      else row.direction.subVectors(target, origin)
    }
    row.direction.normalize()
    if (loading) point(row.head, row, target, loading)
    // A seek can start on a cooling trail with no earlier body to set the nozzle offset.
    row.calibre = Math.min(rack ? rackRound.calibre : 0.056, origin.distanceTo(target) * 0.083)
    if (coast) return false
    head.copy(row.head)
    scratch.position.copy(row.head).addScaledVector(row.direction, -row.nose * row.calibre)
    scratch.quaternion.setFromUnitVectors(heading, row.direction)
    outNozzle.copy(scratch.position).addScaledVector(row.direction, -0.428 * row.calibre)
    scratch.scale.setScalar(row.calibre)
    shells.geometry.attributes.stripe.setX(count, Number(row.friendly))
    shells.geometry.attributes.thrust.setX(count, row.release ? motorPower(series, phase) : 1)
    scratch.updateMatrix()
    shells.setMatrixAt(count++, scratch.matrix)
    return true
  }
  function tracked(nose, bore, calibre, burn, nozzle) {
    if (count >= liveLimit) return false
    scratch.position.copy(nose).addScaledVector(bore, -rackRound.nose * calibre)
    scratch.quaternion.setFromUnitVectors(heading, bore)
    nozzle.copy(scratch.position).addScaledVector(bore, rackRound.tail * calibre)
    scratch.scale.setScalar(calibre)
    shells.geometry.attributes.stripe.setX(count, 0)
    shells.geometry.attributes.thrust.setX(count, burn)
    scratch.updateMatrix()
    shells.setMatrixAt(count++, scratch.matrix)
    return true
  }
  function finish() {
    for (const [key, row] of tracks) {
      const coast = Math.max(0, elapsed - row.last)
      if (coast >= cool) {
        free.push(row)
        tracks.delete(key)
      } else trails.write(row, coast)
    }
    trails.flush(scene)
    shells.count = count
    shells.visible = count > 0
    if (count) {
      if (!shells.parent) scene.add(shells)
      shells.instanceMatrix.needsUpdate = true
      shells.geometry.attributes.stripe.needsUpdate = true
      shells.geometry.attributes.thrust.needsUpdate = true
    }
  }
  // A cut can keep travelling along the firing solution even after the
  // actual projectile arrives. Never hold a pooled row across the cut.
  function cameraPass(centre, clock, time = elapsed) {
    // The view is solved just before the current salvo is submitted.
    // Date the solution to the previous submission even at variable FPS.
    const delay = time - elapsed
    if (delay < 0 || delay > 0.115) return
    for (const row of tracks.values()) {
      if (
        row.stamp !== stamp ||
        !row.rack ||
        row.phase > 0.31 ||
        row.start.x > centre[0] - 24 ||
        row.target.x < centre[0] + 22 ||
        row.start.distanceTo(row.target) < 48
      )
        continue
      const start = row.start.clone(),
        target = row.target.clone()
      const arc = row.arc.clone(),
        side = row.side.clone()
      const course = { start, arc, side, rack: true }
      const release = clock - delay - row.phase * row.life
      const life = row.life
      return (out, now) => point(out, course, target, Math.max(0, Math.min(1, (now - release) / life)))
    }
  }
  return { begin, fly, tracked, finish, cameraPass }
}
