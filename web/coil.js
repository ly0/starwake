// All distances are in kilometres. The same optical layers are available
// to the live batteries and to the exhibition. This renderer never chooses
// a victim or infers a hit from the end of a track.
import * as T from 'three'
import { gasField } from './astralfog.js'

export const warheadHues = [0, 0x779dff, 0xff4714, 0x73e3e6, 0xffac47]
const conduit = `
  varying vec2 st;
  varying vec4 light;
  varying vec3 phase;
  float random(float x) {
    vec3 p=fract(vec3(x)*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float knot(float u,float n,float salt){
    float i=floor(u*n);
    return mix(random(i+salt),random(i+salt+1.),fract(u*n))-.5;
  }
  void main(){
    float u=position.x*.5+.5;
    float t=tip.w, style=curve.y, seed=curve.z;
    vec3 delta=tip.xyz-origin.xyz;
    float lengthKm=max(.0001,length(delta));
    vec3 axis=delta/lengthKm;
    vec3 a=normalize(cross(axis,abs(axis.y)>.87?vec3(1.,0.,0.):vec3(0.,1.,0.)));
    vec3 b=cross(axis,a);
    float turn=seed*2.399963+u*(6.7+1.91*sin(seed))+1.23*sin(6.*u+seed-t*3.)-t*4.2;
    vec3 radial=a*cos(turn)+b*sin(turn);
    vec3 p=origin.xyz+delta*u;
    float veil=4.*u*(1.-u);
    float power=flux.a;
    float span=origin.w;
    if(style<.5){
      // A narrow hot core in a thicker moving sheath.
      span*=.91+.091*sin(turn*1.73)+.121*sin(turn*3.93);
    }else if(style<1.5){
      float pulse=.74+.17*sin(u*28.+seed-t*18.)+.08*cos(turn*2.);
      p+=radial*(curve.x*veil*pulse);
      power*=.66+.31*sin(turn*.93);
    }else if(style<2.5){
      // A leader wanders at several spatial scales. Keep the root and
      // contact fixed while the secondary discharges take other paths.
      float z=seed*27.;
      float f=sin(t*15.+seed);
      float s=knot(u,5.,z)+.41*knot(u,19.,12.+z)+.26*knot(u,71.,37.+z);
      float v=knot(u,6.,z+9.)+.36*knot(u,21.,z+51.)+.29*knot(u,71.,z+23.);
      float arc=curve.x*veil;
      p+=arc*(a*s+b*v+radial*(.113*f));
      span*=.32+random(floor(u*32.)+seed);
    }else if(style<3.5){
      float angle=6.283185*u;
      vec3 v=a*cos(angle)+b*sin(angle);
      vec3 w=a*sin(angle)-b*cos(angle);
      float n=.007*sin(angle*21.+seed+t*3.)+.013*sin(angle*11.-seed);
      p=origin.xyz+curve.x*((1.+n)*v+axis*(.019*sin(angle*3.+seed-t*2.)+.72*n));
      power*=smoothstep(-.56,.81,cos(angle*4.+t*3.)+.56*cos(angle*9.-t*5.+seed));
      axis=w;
    }else{
      float v=seed*2.399963+t*.53;
      vec3 offset=a*cos(v)+b*sin(v);
      p+=offset*curve.x*(.017+u*u*.38+u*.603);
      p+=radial*(curve.x*.044*veil);
      span*=.44+1.49*u;
      power*=.38+1.14*u;
    }
    vec3 point=(viewMatrix*vec4(p,1.)).xyz;
    vec3 tangent=mat3(viewMatrix)*axis;
    vec3 side=cross(tangent,-point);
    side*=inversesqrt(max(1.e-9,dot(side,side)));
    float unit=max(.0001,-point.z/projectionMatrix[1][1]);
    float width=clamp(span,.0021*unit,.081*unit);
    point+=side*position.y*width;
    st=vec2(u,position.y);
    light=vec4(flux.rgb,power*smoothstep(.01,.34,-point.z)*min(1.,span/width+.21));
    phase=vec3(t,style,seed);
    gl_Position=projectionMatrix*vec4(point,1.);
  }
`
const channel = `
  varying vec2 st;
  varying vec4 light;
  varying vec3 phase;
  void main(){
    float t=phase.x,code=phase.y,u=st.x,r=abs(st.y);
    float grain=.15*sin(u*213.-t*56.+phase.z)+.11*sin(u*89.+t*35.);
    float span=max(.047,.48*fwidth(r));
    float core=exp2(-r/(.064+span))*min(1.,.263/span);
    float sheath=exp2(-r*r*8.4);
    float f=.63+.27*cos(u*31.-t*17.+phase.z+grain*2.)+grain;
    float pulse=exp2(-abs(fract(u*3.-t*1.86)-.5)*24.);
    float end=code==3.?1.:smoothstep(0.,.024,u)*(1.-smoothstep(.965,1.,u));
    float energy=.47+f*.52+pulse*.66;
    if(code>3.5)energy*=.038+.19*pulse+smoothstep(.73,.96,f)*.185;
    if(code>2.5&&code<3.5)energy*=.46+.48*grain;
    vec3 c=light.rgb*(sheath*.97+1.39*core)+vec3(.91,.96,1.)*core*.83;
    gl_FragColor=vec4(c,light.a*energy*end*(1.-smoothstep(.71,1.,r)));
  }
`

// The shock is an annulus of ejecta in a world-space plane, not a
// screen-space circle. The near and far edges can straddle a ship.
const coronaVertex = `
  varying vec3 tile;
  varying vec4 hot;
  varying vec3 age;
  void main(){
    vec3 n=normalize(tip.xyz);
    vec3 right=normalize(cross(n,abs(n.z)>.81?vec3(0,1,0):vec3(0,0,1)));
    vec3 up=cross(n,right);
    float theta=3.14159265*position.x;
    vec3 r=right*cos(theta)+up*sin(theta);
    float s=.5+.5*position.y;
    float t=tip.w;
    float phase=curve.x;
    float fold=.041*sin(theta*7.+phase)+.029*cos(theta*16.+phase*.81)+.018*sin(theta*29.);
    float crest=.969+.025*sin(theta*4.+phase)+.48*fold;
    float distanceNow=mix(.32,1.084,s)*crest;
    vec3 dir=r*distanceNow+n*(.029*sin(2.*theta-phase)+fold*.32);
    vec3 p=origin.xyz+origin.w*dir;
    tile=vec3(r.x+r.z*.42,r.y-.76*r.z,s);
    age=vec3(t,phase,curve.y);
    hot=flux;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`
const coronaPixel = `
  uniform highp sampler3D pattern;
  varying vec3 tile;
  varying vec4 hot;
  varying vec3 age;
  float eddy(vec3 p){return texture(pattern,p).r-.5;}
  void main(){
    float s=tile.z;
    vec3 q=vec3(tile.xy*.253,.14*s-.12*age.x)+age.y;
    float a=eddy(q);
    float b=eddy(q*3.16+a*.039);
    float c=eddy(q*9.88+b*.027);
    float d=eddy(vec3(tile.xy*.83,s*.036-age.x*.05)+b*.024);
    float f=clamp(.48+.7*a+.52*b+.41*c,0.,1.);
    float x=s-.85-.066*a-.032*b-.011*c;
    float w=max(.003,fwidth(x));
    float crest=exp2(-abs(x)/(.0037+w))*.018/(.018+w);
    float pressure=exp2(-abs(x+.053+.038*b)*31.);
    float tongue=smoothstep(.013,.7,s)*exp2(-abs(x+.21)*3.)*smoothstep(.0,.48,d+a*.37);
    float mist=pressure*f+f*f*exp2(-abs(x+.15)*6.)*.6;
    float dust=(tongue+mist)*(1.-smoothstep(.88,1.,s));
    vec3 light=hot.rgb*(.52*dust+.27*mist)+vec3(.13,.24,.38)*dust;
    light+=mix(hot.rgb,vec3(.98,.95,.79),.42)*(.11+1.16*f)*crest;
    gl_FragColor=vec4(light*hot.a,smoothstep(.0,.16,s)*(1.-smoothstep(.96,1.,s)));
  }`

const surface = `
  varying vec3 local, ray;
  varying vec4 color;
  varying vec4 state;
  varying vec3 axis;
  void main(){
    axis=tip.xyz;
    vec3 p=origin.xyz+origin.w*position;
    local=position;
    ray=(cameraPosition-p)/origin.w;
    color=flux;
    state=vec4(tip.w,curve.xyz);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`
const shell = `
  uniform highp sampler3D grainMap;
  varying vec3 local,ray,axis;
  varying vec4 color,state;
  float haze(vec3 p){
    float a=texture(grainMap,p).r-.5;
    float b=texture(grainMap,2.6*p+a*.039).r-.5;
    float c=texture(grainMap,6.3*p+b*.03).r-.5;
    return a+.71*b+.44*c;
  }
  void main(){
    vec3 n=normalize(local);
    float t=state.x;
    float style=state.y;
    vec3 p=n*(.129+.027*sin(1.74*t))+state.z;
    vec3 side=cross(axis,n);
    float a=haze(p+axis*t*.041+side*.073);
    float b=haze(p*1.71+.081*side*t+a*.03);
    float grazing=1.-min(1.,abs(dot(n,normalize(ray))));
    float rim=grazing*grazing;
    float w=max(.02,fwidth(a)*.39);
    float curl=exp2(-abs(a+b*.39)/w)*min(1.,.072/w);
    float cone=dot(n,axis);
    float energy=clamp(.39+.82*a+.48*b,0.,1.);
    vec3 emission=color.rgb;
    float gain;
    if(style<.5){
      // Inward moving streams feeding the aperture.
      float arc=exp2(-abs(cone+.27*a+.15*sin(t*6.+b*3.))*16.);
      gain=(.21*rim+.43*arc+curl*(.39+.86*rim))*energy;
      emission+=vec3(.71,.86,1.)*arc*rim;
    }else if(style<1.5){
      // Radiant shock traversing a finite volume.
      float film=exp2(-abs(cone+.29*a-.46*sin(t*3.))*16.);
      gain=(rim*(.38+1.18*curl)+.11*film+.03)*energy;
    }else{
      float plasma=smoothstep(.27,.83,energy);
      emission+=vec3(1.,.42,.053)*(plasma*plasma+rim*.47);
      gain=(.18+.85*plasma+.42*curl+1.4*rim)*(.51+.71*energy);
    }
    gl_FragColor=vec4(emission,max(.0,gain*color.a));
  }
`

const clamp = T.MathUtils.clamp
const direction = new T.Vector3(),
  start = new T.Vector3(),
  end = new T.Vector3()
const u = new T.Vector3(),
  v = new T.Vector3(),
  temp = new T.Vector3()
const spec = new T.Vector4(),
  tint = new T.Color()

export function batteryLight(allocate, bank, flare) {
  const streams = allocate('Discharge channels', 512, conduit, channel, new T.PlaneGeometry(2, 2, 80, 1))
  const rings = allocate('Spall front', 14, coronaVertex, coronaPixel, new T.PlaneGeometry(2, 2, 160, 8), {
    uniforms: { pattern: { value: gasField() } },
  })
  const skins = allocate('Plasma surfaces', 32, surface, shell, new T.IcosahedronGeometry(1, 4), {
    side: T.FrontSide,
    uniforms: { grainMap: { value: gasField() } },
  })
  function axes(a, b) {
    direction.subVectors(b, a).normalize()
    u.set(0, 1, 0)
    if (Math.abs(direction.y) > 0.91) u.set(0, 0, 1)
    u.cross(direction).normalize()
    v.crossVectors(u, direction)
  }
  function filament(a, b, w, hue, gain, t, kind = 0, spread = 0, key = 0) {
    if (a.distanceToSquared(b) < 1e-8) return
    spec.set(spread, kind, key, 0)
    streams.add(a, w, b, t, tint.setHex(hue), gain, spec)
  }
  function globe(p, axis, r, hue, gain, t, kind = 0, key = 0) {
    if (r <= 0.0001) return
    spec.set(kind, key, 0, 0)
    skins.add(p, r, axis, t, tint.setHex(hue), gain, spec)
  }
  function sheet(p, n, r, hue, gain, time, key = 0) {
    if (r < 0.001) return
    spec.set(key % 47, 0, 0, 0)
    rings.add(p, r, n, time, tint.setHex(hue), gain, spec)
  }
  function light(p, r, hue, k) {
    if (k < 0.002) return
    flare(p, r, tint.setHex(hue), k)
    bank.lamp(p, null, hue, r * 2.75, k * 5.7)
  }
  function arc(a, b, w, hue, age, k, seed) {
    if (age < 0 || age > 1.54) return
    axes(a, b)
    const span = a.distanceTo(b)
    const fork = Math.min(span * 0.15, w * 12)
    const decay = k * (1 - T.MathUtils.smoothstep(age, 0.12, 1.54))
    const leader = clamp(age / 0.066, 0, 1)
    end.lerpVectors(a, b, leader)
    const phase = Math.exp(-age * 4.1) + 0.64 * Math.exp(-Math.abs(age - 0.35) * 13)
    const glow = decay * (0.32 + 0.86 * phase)
    for (let j = 0; j < 4; j++) {
      const width = w * (j ? 0.27 : 1)
      const side = fork * (j === 0 ? 0.41 : 0.85 + 0.15 * j)
      filament(a, end, width, hue, glow * (j ? 1.84 : 3.6), age, 2, side, seed + j * 2.9)
    }
    // Discharge branches terminate in space close to the conductor. A
    // branch never supplies a new target or an additional damage receipt.
    for (let j = 0; j < 9; j++) {
      const x = (j + 0.56) / 10
      const angle = j * 2.4 + seed
      start.lerpVectors(a, end, x)
      temp
        .lerpVectors(start, end, 0.19)
        .addScaledVector(u, Math.cos(angle) * fork)
        .addScaledVector(v, Math.sin(angle) * fork)
      filament(start, temp, w * 0.29, hue, glow * 0.9, age, 2, fork * 0.48, seed + 13 * j)
    }
    light(a, w * 6.1, hue, glow)
    if (leader === 1) {
      light(b, w * 8.3, hue, glow * 1.8)
      globe(b, direction, w * (3.2 + 8 * age), hue, glow * 1.8, age, 1, seed)
    }
  }
  function charge(a, b, unit, amount, hue, t, seed = 0) {
    if (amount <= 0) return
    axes(a, b)
    const k = clamp(amount, 0, 1)
    const r = unit * (0.51 + 0.43 * k)
    // Dark gaps between the separate current streams show their
    // handedness as the feeding arc runs aft to fore along the hull.
    globe(a, direction, r * 0.69, hue, k * 1.28, t, 0, seed)
    light(a, r * 1.57, hue, k * k * 1.78)
    const base = seed * 1.48
    for (let j = 0; j < 26; j++) {
      const angle = j * 2.39996 + t * (j % 2 ? 0.21 : -0.19)
      const wide = 0.29 + 1.18 * Math.pow(Math.sin(j * 5.64 + base), 2)
      const reach = unit * (1.05 + 1.97 * Math.abs(Math.sin(j * 5.19))) * k
      start
        .copy(a)
        .addScaledVector(u, Math.sin(angle) * r * wide)
        .addScaledVector(v, Math.cos(angle) * r * wide)
      start.addScaledVector(direction, -reach)
      filament(
        start,
        a,
        (0.009 + 0.018 * wide) * r,
        hue,
        (0.37 + 0.26 * Math.sin(angle)) * k,
        t,
        1,
        r * 0.26,
        j + seed,
      )
    }
    for (let i = 0; i < 14; i++) {
      const flow = (i / 14 + t * 0.193) % 1
      const radius = r * (0.68 + 1.51 * flow)
      start.copy(a).addScaledVector(direction, r * (0.41 - 0.76 * flow))
      end.copy(start).add(direction)
      const level = 0.34 * Math.sin(Math.PI * flow) ** 2
      filament(start, end, (0.004 + 0.014 * (1 - flow)) * r, hue, level * k, t, 3, radius, seed + 1 + i * 1.317)
    }
    sheet(a, direction, r * 1.23, hue, k * 0.67, t * 0.23, seed)
    // Streams of ionised particulate accelerate into the column. Use
    // continuous phase and seed each path once to avoid flicker on pause.
    for (let i = 0; i < 131; i++) {
      const phase = (t * (0.51 + 0.33 * Math.sin(i * 5.4) ** 2) + i * 0.3181) % 1
      const x = 1 - phase * phase
      const angle = i * 2.39996 + 0.65 * x
      const length = r * (1.1 + 2.58 * Math.sin(i * 2.82) ** 2)
      temp.copy(u).multiplyScalar(Math.cos(angle) * length)
      temp
        .addScaledVector(v, Math.sin(angle) * length)
        .addScaledVector(direction, length * Math.cos(i * 43) * 0.63)
      start.copy(a).addScaledVector(temp, x + 0.02)
      end.copy(a).addScaledVector(temp, x + (0.05 + 0.19 * phase) * (0.66 + 0.5 * Math.cos(i * 6.97)))
      filament(
        start,
        end,
        r * 0.009,
        hue,
        k * 0.75 * Math.sin(phase * Math.PI) * (0.83 + 0.61 * Math.cos(i * 3.7)),
        t,
      )
    }
  }
  function lance(a, b, scale, hue, gain, t, mode = 0) {
    if (gain < 0.001 || a.distanceToSquared(b) < 1e-6) return
    axes(a, b)
    const r = scale
    const span = Math.min(a.distanceTo(b) * 0.46, scale * 3.63)
    filament(a, b, r, hue, 3.83 * gain, t)
    for (let j = 0; j < 7; j++) {
      filament(
        a,
        b,
        r * (j === 0 ? 1.19 : 0.109),
        hue,
        gain * (j ? 0.55 : 0.25),
        t,
        1,
        r * (mode === 1 ? 1.58 : 0.718),
        j * 2.91,
      )
    }
    for (let j = 0; j < 4; j++) {
      const x = (0.23 * j + 0.66 * t) % 1
      start.copy(a).addScaledVector(direction, x * span)
      end.copy(start).add(direction)
      filament(start, end, 0.18 * r, hue, gain * (1 - x) * 1.38, t, 3, (0.62 + 1.36 * x) * r, j + 2)
    }
    light(a, r * 3.1, hue, gain * 1.41)
    light(b, r * 3.9, hue, gain * 1.62)
    bank.beam(a, direction, a.distanceTo(b), hue, r * 3, gain * 3)
    // Light nearby structures along the occupied line, not just its ends.
    for (let i = 1; i < 8; i++) {
      temp.lerpVectors(a, b, i / 8)
      bank.lamp(temp, null, hue, r * 6.1, gain * 1.91)
    }
  }
  // Four damage channels, numbered in catalogue order. A burst has
  // finite extent about a surface contact. It cannot schedule another hit.
  function impact(p, n, r, band, age, seed = 0) {
    const hue = warheadHues[band]
    const duration = [0, 1.18, 1.49, 0.82, 1.13][band]
    if (!hue || age < 0 || age >= duration) return
    const t = age / duration
    const k = (1 - t) ** 1.57
    const wave = 1 - Math.exp(-t * 7)
    end.copy(p).add(n)
    axes(p, end)
    let radius = r * (0.14 + wave)
    light(p, r * (1.18 + wave), hue, k * (1.13 + 0.86 * Math.exp(-30 * t)))
    if (band === 2) {
      // A slow, cooling knot of gas behind a rolling luminous lip.
      radius *= 0.8 + 0.51 * t
      start.copy(p).addScaledVector(direction, 0.23 * radius)
      globe(start, direction, radius, hue, 1.28 * k, age, 2, seed % 37)
      globe(start, direction, radius * 0.66, hue, 1.6 * k, age * 1.7, 2, seed % 53)
    } else {
      start.copy(p).addScaledVector(n, radius * 0.044)
      end.copy(start).add(n)
      const impulse = band === 3
      const motion = impulse ? 1.32 : 1
      globe(p, direction, radius * 1.34, hue, k * 1.9, t, 1, seed % 19)
      if (impulse || band === 4) sheet(start, n, radius * motion, hue, k * 1.25, t, seed % 7)
      const count = impulse ? 9 : band === 1 ? 9 : 13
      for (let j = 0; j < count; j++) {
        const key = (seed % 151) + j * 1.413
        const phi = j * 2.399963 + (seed % 17)
        const distance = radius * (0.9 + 0.58 * Math.sin(key * 31))
        start
          .copy(p)
          .addScaledVector(u, 0.12 * radius * Math.cos(phi))
          .addScaledVector(v, 0.12 * radius * Math.sin(phi))
        end
          .copy(start)
          .addScaledVector(u, distance * Math.cos(phi))
          .addScaledVector(v, distance * Math.sin(phi))
        if (band === 1) {
          end.addScaledVector(n, radius * (0.31 + 0.29 * Math.sin(key * 3.3)))
          filament(start, end, 0.054 * r, hue, k * 1.69, t, 2, radius * 0.53, key)
          temp.lerpVectors(start, end, 0.56)
          end.addScaledVector(u, 0.36 * radius).addScaledVector(n, 0.17 * radius)
          filament(temp, end, 0.027 * r, hue, k * 1.04, t, 2, radius * 0.23, key)
        } else {
          end.addScaledVector(n, distance * (impulse ? 0.083 : 0.81 + 0.69 * Math.sin(key * 7)))
          start.lerp(end, Math.min(0.9, t * 1.24))
          filament(
            start,
            end,
            (impulse ? 0.036 : 0.093) * r,
            hue,
            k * 2.71,
            t,
            impulse ? 0 : 2,
            radius * 0.21,
            key,
          )
          if (!impulse && j % 2 === 0) globe(end, n, r * 0.13, hue, k * 2, t, 2, key)
        }
      }
    }
  }

  const round = new T.Vector3(),
    shellBase = new T.Vector3()
  function discharge(fx, a, b, scale, age, transit) {
    const mode = fx.optics
    if (!mode || age < 0 || transit <= 0) return
    const part = Math.min(1, age / transit)
    const r = Math.min(scale, a.distanceTo(b) * 0.24)
    round.lerpVectors(a, b, part)
    if (mode.spool != null) {
      // Continuous gain comes from the matched system run alone.
      const k = mode.spool
      const gain = (0.5 + 0.79 * k) * (1 - T.MathUtils.smoothstep(age, 0.23, 0.58))
      lance(a, round, r * (0.036 + 0.094 * k), 0xff496d, gain, age, 1)
      if (age >= transit) {
        globe(b, direction, r * (0.22 + 0.54 * k), 0xff492e, gain, age, 2, fx.seq % 19)
      }
    } else if (mode.rail || mode.artillery) {
      axes(a, b)
      const rail = mode.rail
      const hue = rail ? 0x6bcaff : 0xff9639
      const opening = Math.min(1, age / 0.12)
      const k = Math.exp(-age * 6)
      const radius = (0.08 + opening * (rail ? 0.28 : 0.67)) * r
      start.copy(a).addScaledVector(direction, r * opening * 0.37)
      sheet(start, direction, radius, hue, k, age, fx.seq)
      if (age < transit) {
        shellBase.lerpVectors(a, b, Math.max(0, part - (rail ? 0.34 : 0.16)))
        filament(shellBase, round, r * (rail ? 0.036 : 0.067), hue, 2.71, age)
        light(round, r * (rail ? 0.12 : 0.19), hue, 1.15)
        if (rail) {
          for (let j = 0; j < 3; j++) filament(shellBase, round, 0.018 * r, hue, 1.04, age, 1, r * 0.089, j)
        } else {
          // Sabot petals separate at the muzzle and fade independently.
          for (let j = 0; j < 7; j++) {
            const phi = j * 2.4 + (fx.seq % 11)
            temp.copy(a).addScaledVector(direction, r * opening * (0.58 + 0.81 * Math.sin(phi) ** 2))
            temp.addScaledVector(u, radius * Math.cos(phi)).addScaledVector(v, radius * Math.sin(phi))
            start.lerpVectors(a, temp, 0.68)
            filament(start, temp, r * 0.031, hue, k * 0.92, age)
          }
        }
      }
    }
  }
  function flush() {
    streams.flush()
    skins.flush()
    rings.flush()
  }
  return { filament, globe, light, discharge, charge, arc, lance, impact, sheet, flush }
}
