import * as T from 'three'

// A station on a trail records a point the motor has already passed.
// Head corrections can turn the live missile without sweeping its old
// exhaust sideways. No projectile or hit originates in this renderer.
const steps = 72
const liveLimit = 80
const historyLimit = 128
const cool = 1.05
const vertex = `
  attribute vec3 tangent;
  attribute vec4 exhaust;
  attribute vec2 detail;
  varying vec2 st;
  varying vec4 mist;
  varying float range;
  varying vec3 trail;
  void main() {
    vec3 eye=(viewMatrix*vec4(position,1.)).xyz;
    vec3 aim=mat3(viewMatrix)*tangent;
    vec3 side=cross(aim,-eye);
    side*=inversesqrt(max(1.e-14,dot(side,side)));
    float age=max(0.,exhaust.z);
    float width=.029+.112*sqrt(age)+.095*age;
    range=-eye.z;
    float screen=clamp(-eye.z/projectionMatrix[1][1],.0001,65.);
    width=clamp(width,screen*(.006+.0045*age),screen*(.086+.072*age));
    eye+=side*width*exhaust.x;
    st=vec2(exhaust.y,exhaust.x);
    trail=vec3(age,detail);
    mist=vec4(exhaust.w>.5?vec3(.23,.702,1.):vec3(1.,.432,.103),smoothstep(.012,.199,-eye.z));
    gl_Position=projectionMatrix*vec4(eye,1.);
  }
`
const fragment = `
  varying vec2 st;
  varying vec4 mist;
  varying vec3 trail;
  varying float range;
  float rand(float x){return fract(sin(x)*419.13);}
  float fringe(float p){
    float x=fract(p);
    return mix(rand(floor(p)),rand(floor(p)+1.),x*x*(3.-2.*x));
  }
  void main(){
    float age=trail.x;
    float phase=st.x;
    float grain=trail.y;
    float cool=trail.z;
    float plume=phase*175.+grain;
    float gust=fringe(plume*.4+st.y*.34)-.5;
    float flow=fringe(plume+gust*2.);
    float ripple=fringe(plume*2.+st.y*3.);
    float roll=fringe(plume*3.8-2.1*ripple+st.y*1.8);
    float breakup=.045+flow*.69+ripple*.5+roll*.61;
    float v=st.y+(.55*gust+.21*(roll-.5))*smoothstep(0.,.35,age)+.056*(ripple-.5);
    float narrow=v*v;
    float edge=1.-smoothstep(.63,1.,abs(st.y));
    float wave=1290.*age/(1.+age*11.)+grain*.07;
    float cells=cos(wave)*.5+.5;
    float rings=exp2(-age*31.)*cells;
    float pencil=exp2(-narrow*(25.+42.*rings)-age*43.)*(1.+rings);
    float feather=exp2(-narrow*(8.+9.*rings)-age*17.);
    float nozzle=exp2(-narrow*18.-age*83.);
    float vapor=exp2(-narrow*4.2-age*1.54)*breakup;
    vec3 ash=mix(vec3(.13,.16,.20),mist.rgb,.046)*(.40+.52*flow+.42*roll);
    vec3 flame=mist.rgb*(1.13*feather+2.92*pencil)+vec3(3.3,2.86,2.04)*(pencil+1.71*nozzle);
    float close=1.-smoothstep(.63,4.77,range);
    float throat=exp2(-age*270.);
    float cascade=smoothstep(.006,.04,age);
    float inner=v+cascade*(gust*.24+.091*(roll-.54));
    float drift=mix(cells,flow,cascade);
    float band=exp2(-inner*inner*(9.+29.*drift)-age*52.)*(.05+drift*drift*.94);
    vec3 gas=mist.rgb*vec3(.883,.934,1.07);
    float diamonds=exp2(-abs(.37-abs(v)-cells*.31)*52.-130.*age);
    vec3 drive=gas*(.18*feather*breakup+band*.62+.27*nozzle+.825*diamonds)
      +vec3(.43,.64,1.)*pencil*(.89*throat+.13*band);
    drive+=vec3(.119,.175,.216)*exp2(-inner*inner*7.-age*40.)*ripple;
    flame=mix(flame,drive,close);
    float light=1.-smoothstep(.0,.31,cool);
    float fading=(1.-smoothstep(.08,1.05,cool))*(1.-smoothstep(1.,2.77,age));
    float fade=fading*mist.a*edge*smoothstep(0.,.032,phase);
    float alpha=min(.79,vapor*.59);
    gl_FragColor=vec4((ash*alpha+flame*light)*fade,alpha*fade);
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
    behind.copy(point).addScaledVector(tangent, -0.419 * row.calibre)
    for (let side = -1; side <= 1; side += 2) {
      behind.toArray(values, at)
      tangent.toArray(values, at + 3)
      values[at + 6] = side
      values[at + 7] = phase
      values[at + 8] = (row.phase - phase) * row.life + coast
      values[at + 9] = Number(row.friendly)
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
    const begin = Math.max(0, Math.floor(steps * (row.phase - (2.77 - coast) / row.life)))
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
    [0, 0.534],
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
  const lathe = new T.LatheGeometry(profile, 16)
  const skin = lathe.rotateX(Math.PI * 0.5).toNonIndexed()
  const fin = new T.BoxGeometry(1, 1, 1).toNonIndexed()
  const vertices = [...skin.attributes.position.array]
  for (let i = 0; i < 4; i++) {
    const phi = i * Math.PI * 0.5 + 0.385
    const c = Math.cos(phi),
      s = Math.sin(phi)
    for (const tip of [false, true]) {
      const a = fin.attributes.position
      for (let j = 0; j < a.count; j++) {
        const u = a.getX(j) + 0.5,
          v = a.getZ(j) + 0.5
        const x = 0.058 + u * (tip ? 0.036 : 0.137)
        const y = a.getY(j) * (0.017 - 0.012 * u)
        const z = tip
          ? 0.042 + v * (0.107 - 0.076 * u) - 0.041 * u
          : -0.272 + v * (0.226 - 0.158 * u) - 0.168 * u
        vertices.push(c * x - s * y, s * x + c * y, z)
      }
    }
  }
  const body = new T.BufferGeometry()
  body.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  body.computeVertexNormals()
  body.attributes.normal.array.set(skin.attributes.normal.array)
  return body
}
function torpedoes() {
  const geo = rocketSkin()
  const stripe = new T.InstancedBufferAttribute(new Float32Array(liveLimit), 1).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('stripe', stripe)
  const paint = new T.ShaderMaterial({
    vertexShader: `
      attribute float stripe;
      varying vec3 n;
      varying vec3 lathe;
      varying vec3 view;
      varying float side;
      void main(){
        n=normalMatrix*mat3(instanceMatrix)*normal;
        lathe=position;
        side=stripe;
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
      void main(){
        vec3 N=normalize(n), V=normalize(view);
        vec3 key=normalize(vec3(-.47,.71,-.21));
        vec3 back=normalize(vec3(.67,.27,.39));
        float z=lathe.z,r=length(lathe.xy);
        vec3 flame=mix(vec3(1.,.26,.028),vec3(.034,.39,.94),side);
        float ring=atan(lathe.y,lathe.x)*.15915494;
        float panel=fract(ring*16.+.02);
        float bay=fract(ring*4.-.245);
        // Grooves and detail break up at distance, leaving a readable sign.
        float fine=1.-smoothstep(.003,.012,fwidth(z));
        float soot=fract(sin(floor(z*32.)+floor(ring*16.)*83.)*159.12);
        float score=fract(sin(dot(floor(vec2(ring*689.,z*967.)),vec2(93.17,8.59)))*5181.43);
        vec3 body=vec3(.128,.147,.183);
        float fin=step(.079,r);
        if(fin>.5)body=vec3(.059,.066,.074);
        if(z>.139)body=vec3(.21,.203,.193);
        if(z<-.234 || abs(z-.121)<.022 || abs(z+.152)<.009 || (z>.348&&z<.371))body*=.149;
        if((z>.30&&z<.326)||r>.18||z<-.409&&r>.051)body=vec3(.71,.21,.032);
        if (z>.478 || z<-.27&&r>.052&&r<.072)body=vec3(.018);
        float stripe=fin>.5?fract((r+.139)*31.5+z*5.):fract(ring*24.);
        if((z>.237&&z<.26&&stripe<.44)||(fin>.5&&r>.147&&r<.174&&stripe<.36))body*=.071;
        float rib=1.-smoothstep(.035,.071,panel);
        float grate= z<-.027&&z>-.132&&bay>.16&&bay<.84?1.-smoothstep(.25,.5,fract(z*74.+bay*.35)):0.;
        if(fin>.5)rib=1.-smoothstep(.014,.027,fract((z+r*.85)*18.));
        body*=mix(1.,(.658+.37*soot+.165*score)*(1.-.75*max(rib,grate)),fine);
        float edge=pow(1.-max(0.,dot(N,V)),3.);
        vec3 spec=vec3(.22,.33,.51)*pow(max(0.,dot(normalize(back+V),N)),34.);
        spec+=vec3(.964,.704,.483)*pow(max(0.,dot(normalize(key+V),N)),67.);
        vec3 lit=vec3(.021,.041,.068)+vec3(1.33,.856,.57)*max(0.,dot(N,key));
        lit+=vec3(.27,.468,.85)*max(0.,dot(N,back));
        vec3 color=body*lit+spec*(.69+.31*score)+edge*vec3(.073,.15,.286);
        color+=flame*.093*exp2(-abs(z+.41)*27.);
        if(abs(z-.345)<.004&&bay>.27&&bay<.55||abs(z+.295)<.011&&panel<.33&&r<.081)color+=flame*.964;
        if(z<-.36 && r<.05)color+=flame*4.+vec3(.88);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
  })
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
function point(out, row, target, t) {
  const a = row.rack ? t * (0.55 + t * (0.95 - 0.5 * t)) : t
  const bow = row.rack ? 1.27 - 0.92 * t : 1
  const lateral = row.rack ? (1 - t) * Math.sin(t * 7.2) : 0
  return out
    .lerpVectors(row.start, target, a)
    .addScaledVector(row.arc, 4 * t * (1 - t) * bow)
    .addScaledVector(row.side, lateral)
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
    row.open = first?.open ?? signal.start
    row.bank = first?.bank ?? Math.sin(signal.seq * 8.375) * 2.93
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
  function fly(signal, origin, target, cross, up, altitude, phase, friendly, rack, head, outNozzle) {
    if (count >= liveLimit) return false
    const id = signal.seq
    let row = tracks.get(id)
    if (
      !row ||
      row.startTick !== signal.start ||
      row.ship !== signal.ship ||
      row.mark !== signal.mark ||
      phase < row.phase - 0.065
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
      row.startTick = signal.start
      row.ship = signal.ship
      row.mark = signal.mark
      row.life = Math.max(0.2, (signal.end - signal.start || 15) * 0.2)
      row.salt = (id % 701) * 0.783
      row.friendly = !!friendly
      row.rack = rack
      if (rack) guide(row, signal, cross, up, altitude)
      else {
        row.arc.set(0, altitude, 0)
        row.side.set(0, 0, 0)
      }
      row.n = 0
      row.phase = 0
      tracks.set(id, row)
    }
    row.stamp = stamp
    row.last = elapsed
    row.target.copy(target)
    row.phase = phase = Math.max(row.phase, phase)
    const n = Math.ceil(phase * steps)
    for (let s = row.n; s < n; s++) {
      point(previous, row, target, s / steps).toArray(row.points, s * 3)
    }
    row.n = n
    point(row.head, row, target, phase).toArray(row.points, n * 3)
    point(previous, row, target, Math.max(0, phase - 0.004))
    row.direction.subVectors(row.head, previous)
    if (row.direction.lengthSq() < 1e-12) row.direction.subVectors(target, origin)
    row.direction.normalize()
    head.copy(row.head)
    scratch.position.copy(row.head)
    scratch.quaternion.setFromUnitVectors(heading, row.direction)
    row.calibre = Math.min(rack ? 0.161 : 0.056, origin.distanceTo(target) * 0.083)
    outNozzle.copy(row.head).addScaledVector(row.direction, -0.428 * row.calibre)
    scratch.scale.setScalar(row.calibre)
    shells.geometry.attributes.stripe.setX(count, Number(row.friendly))
    scratch.updateMatrix()
    shells.setMatrixAt(count++, scratch.matrix)
    return true
  }
  function finish() {
    for (const [key, row] of tracks) {
      const coast = row.stamp === stamp ? 0 : Math.max(0, elapsed - row.last)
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
  return { begin, fly, finish, cameraPass }
}
