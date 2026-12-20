import * as T from 'three'
import { ripples } from './rippledata.js'
import { tangent, roundBody, shotModels } from './batterysight.js'
import { dropData, guard, hue } from './dropdata.js'
import { aimPoint, inFlight, dropZone } from './dropstrip.js'

// Signed local space, in kilometres. Only the pre-launch plot uses our bow.
// A warp, a turn or a camera change must never steer an existing shot.
const sphere = new T.SphereGeometry(1, 88, 56)
const ray = new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(1, 0, 0)])
const ornament = {
  transparent: true,
  depthTest: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  toneMapped: false,
}
const blank = () => {}
const unit = new T.Vector3(1, 0, 0)
const place = (v, a, scale = 1e-6) => v.set(a[0] * scale, a[2] * scale, -a[1] * scale)
const skyVertex = `
  varying vec3 p,eye;
  void main(){
    p=position;
    vec4 pt=modelMatrix*vec4(position,1.);
    eye=cameraPosition-pt.xyz;
    gl_Position=projectionMatrix*viewMatrix*pt;
  }`
const skyFragment = `
  varying vec3 p,eye;
  uniform vec3 pigment;
  uniform float radiance, radiusKm, phase, pulse;
  float stroke(float v,float w){
    float aa=clamp(fwidth(v),.00003,.2);
    return (1.-smoothstep(w,w+aa,abs(v)))*(w/(w+aa));
  }
  void main(){
    vec3 n=normalize(p);
    float distanceKm=length(eye);
    float a=abs(dot(n,normalize(eye)));
    float rim=pow(1.-a,5.);
    float cover=smoothstep(.003,.09,distanceKm/radiusKm);
    float t=dot(n,vec3(.3,.42,.69));
    vec3 col;
    if(phase<0.){
      // Three intersecting equators. The fine ticks remain perpendicular
      // to their circle even when the observer rolls or flies inside.
      float u=atan(n.z,n.x)*20.37183;
      float ticks=stroke(fract(u+.5)-.5,.034)*stroke(n.y,.009);
      float bar=stroke(n.y,.0018)+.8*stroke(n.x,.0012)+.8*stroke(n.z,.0012);
      float meridian=(.54+.46*smoothstep(.18,.48,fract(n.y*25.+.5)));
      float hatch=min(1.,ticks+.58*bar*meridian);
      col=pigment*(.005+.18*rim+.37*rim*rim*rim+.65*hatch);
      col*=gl_FrontFacing?1.:.58;
    }else{
      // The shock follows a fixed impact in space. Wisps shear along a
      // second axis instead of tiling the surface in screen coordinates.
      float noise=sin(11.*n.z+6.*n.y-phase*3.)+sin(24.*n.x+n.z*9.+phase*4.);
      float filament=.5+.5*cos(t*105.+noise*3.-phase*8.);
      float wave=pow(1.-a,2.)*(.24+.65*rim+.24*filament);
      float stripes=pow(filament,6.)*(.045+.035*noise);
      float halo=stroke(n.y+.09*n.z,.014+.012*phase);
      float sector=.5+.5*cos(42.*n.z-55.*n.x+noise*3.);
      col=pigment*(.066+.09*sector+wave+stripes+.34*halo)+vec3(.94,.96,1.)*(.08*rim+.38*rim*rim+.17*halo);
      col*=gl_FrontFacing?1.:.65;
    }
    gl_FragColor=vec4(col*cover*radiance*pulse,1.);
  }`
function volume() {
  return new T.Mesh(
    sphere,
    new T.ShaderMaterial({
      ...ornament,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms: {
        pigment: { value: new T.Color() },
        phase: { value: -1 },
        radiusKm: { value: 0 },
        radiance: { value: 1 },
        pulse: { value: 1 },
      },
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
    }),
  )
}

// A single reusable tessellation. Every conductor moves in the plane
// perpendicular to its own 3-D bearing; only the luminous halo faces the eye.
let coils
function conductor() {
  if (!coils) {
    const vertices = [],
      indices = []
    for (let lane = 0; lane < 5; lane++) {
      const start = vertices.length / 3
      for (let i = 0; i <= 128; i++) {
        vertices.push(i / 128, -1, lane, i / 128, 1, lane)
        const n = start + 2 * i
        if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1)
      }
    }
    coils = new T.BufferGeometry()
    coils.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    coils.setIndex(indices)
  }
  const mesh = new T.Mesh(
    coils,
    new T.ShaderMaterial({
      ...ornament,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms: {
        pigment: { value: new T.Color() },
        phase: { value: 0 },
        span: { value: 1 },
        flash: { value: 0 },
        seed: { value: 0 },
        still: { value: 0 },
      },
      vertexShader: `
    varying vec3 beam;
    uniform float span,phase,flash,seed,still;
    vec2 wave(float p,float offset) {
      vec2 k=vec2(41.51,126.91);
      vec2 a=sin(k*(floor(p)+offset));
      vec2 b=sin(k*(floor(p)+1.+offset));
      return mix(a,b,fract(p));
    }
    void main(){
      float t=position.x, strand=position.z;
      float delay=seed+strand*2.7+(1.-still)*floor(phase*(flash>.5?21.:14.))*.731;
      float wobble=min(3.,span*.054)*sin(t*3.141593);
      vec2 w=wave(t*7.,delay)*.69+wave(t*22.,delay)*.4+wave(t*83.,delay)*.163;
      vec2 feed=vec2(cos(t*12.+strand*1.37+phase*6.),sin(t*12.+strand*1.37+phase*6.));
      vec3 local=vec3(t*span,wobble*mix(.48*feed+.21*w,w,flash));
      vec4 eye=modelViewMatrix*vec4(local,1.);
      vec2 ahead=(modelViewMatrix*vec4(1.,0.,0.,0.)).xy;
      vec2 lateral=normalize(vec2(-ahead.y,ahead.x)+vec2(.000001,0.));
      float thickness=mix(.008,.043,flash)+min(.012*span,.48)*flash;
      float width=max(thickness,.0035*abs(eye.z))*(strand<.5?1.:.54);
      eye.xy+=lateral*position.y*width;
      gl_Position=projectionMatrix*eye;
      beam=position.xyz;
    }`,
      fragmentShader: `
    varying vec3 beam;
    uniform vec3 pigment;
    uniform float phase,flash,still;
    void main(){
      float b=abs(beam.y);
      float haze=exp(-4.*b*b),core=exp(-19.*b);
      float feed=1.-smoothstep(.0,.135,abs(beam.x-phase));
      float power=mix(.26+feed,2.2*(1.-phase)*(1.-phase),flash);
      float gate=beam.z<.5?1.:.44;
      gl_FragColor=vec4((pigment*haze+vec3(.75,.91,1.)*core)*gate*power*(1.-still*.54),1.);
    }`,
    }),
  )
  mesh.frustumCulled = false
  return mesh
}

function ribbon() {
  // A single unit line is scaled in world coordinates, so dashes have
  // constant spacing in kilometres along every heading.
  return new T.Line(
    ray,
    new T.ShaderMaterial({
      ...ornament,
      uniforms: { pigment: { value: new T.Color() }, dash: { value: 0 }, alpha: { value: 1 } },
      vertexShader: `varying float along;
   void main(){along=position.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying float along;uniform float dash,alpha;uniform vec3 pigment;
   void main(){
    float mask=dash<0.?pow(along,2.):smoothstep(.06,.13,fract(along*dash))*(1.-smoothstep(.62,.68,fract(along*dash)));
    gl_FragColor=vec4(pigment*mask*alpha,1.);
   }`,
    }),
  )
}
const pin = new T.BufferGeometry().setFromPoints([new T.Vector3()])
function star() {
  return new T.Points(
    pin,
    new T.ShaderMaterial({
      ...ornament,
      uniforms: { pigment: { value: new T.Color() }, size: { value: 1 }, alpha: { value: 1 } },
      vertexShader: `uniform float size;void main(){
     gl_PointSize=size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
      fragmentShader: `uniform vec3 pigment;uniform float alpha;
   void main(){
    vec2 uv=gl_PointCoord*2.-1.;float rr=dot(uv,uv);
    float edge=1.-smoothstep(.16,.92,rr);
    float glow=.55*exp(-6.*rr)+exp(-110.*rr);
    float streak=exp(-72.*abs(uv.y))*.67;
    gl_FragColor=vec4(edge*alpha*(pigment*(glow+streak)+vec3(.84,.93,1.)*exp(-220.*rr)),1.);
   }`,
    }),
  )
}

// Spherical batteries fire two hundred detonators. Each group advances
// along a fixed bearing in scene space, with a secondary lateral spray at
// the *outer* edge. Reuse one buffer across shots and camera changes.
let sparks
function defenceTraces() {
  if (!sparks) {
    const axis = [],
      spray = [],
      params = []
    for (let j = 0; j < 200; j++) {
      const y = 1 - (j + 0.5) * 0.01,
        r = Math.sqrt(1 - y * y),
        q = 2.39996323 * j
      for (let i = 0; i < 9; i++) {
        const angle = 2.39996323 * (i + j),
          a = Math.cos(angle),
          b = Math.sin(angle)
        for (let end = 0; end < 2; end++) {
          axis.push(r * Math.cos(q), y, r * Math.sin(q))
          spray.push(
            -Math.sin(q) * a + y * Math.cos(q) * b,
            -r * b,
            Math.cos(q) * a + y * Math.sin(q) * b,
          )
          params.push(i === 0 ? 0 : 1, end, ((119 * j + 43 * i) % 173) / 173, ((j * 97) % 199) / 199)
        }
      }
    }
    sparks = new T.BufferGeometry()
    sparks.setAttribute('position', new T.Float32BufferAttribute(axis, 3))
    sparks.setAttribute('drift', new T.Float32BufferAttribute(spray, 3))
    sparks.setAttribute('pack', new T.Float32BufferAttribute(params, 4))
  }
  const obj = new T.LineSegments(
    sparks,
    new T.ShaderMaterial({
      ...ornament,
      uniforms: { pigment: { value: new T.Color() }, phase: { value: 0 } },
      vertexShader: `
      attribute vec3 drift;
      attribute vec4 pack;
      uniform float phase;
      varying float glow;
      void main(){
        float age=(phase-.21*pack.w)*1.32;
        bool split=pack.x>.5;
        float k=clamp(split?(age-.36)*1.65:age*2.78,0.,1.);
        float v=max(0.,k-pack.y*(split?.155:.19));
        vec3 p=position*mix(.38,1.,split?1.:v);
        if(split)p+=v*((pack.z-.54)*.086*position+(.031+.055*pack.z)*drift);
        glow=(1.-pack.y*.97)*(1.-smoothstep(.6,1.,k))*(split?.54:1.8);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      uniform vec3 pigment;
      varying float glow;
      void main(){gl_FragColor=vec4(glow*(pigment+vec3(.33,.31,.23)*glow),1.);}
    `,
    }),
  )
  obj.frustumCulled = false
  return obj
}

export function bombFlight(scene, canvas) {
  const group = new T.Group()
  const bodies = shotModels(group, canvas)
  group.name = 'flight-volumes'
  scene.add(group)
  const pools = new Map()
  const from = new T.Vector3(),
    to = new T.Vector3(),
    v = new T.Vector3(),
    vector = new T.Vector3(),
    tail = new T.Vector3()
  let quiet = false,
    phase = ''
  function take(factory, color, at) {
    let pool = pools.get(factory)
    if (!pool) pools.set(factory, (pool = { items: [], index: 0 }))
    let obj = pool.items[pool.index++]
    if (!obj) {
      obj = factory()
      obj.renderOrder = factory === volume ? 5 : 6
      obj.raycast = blank
      group.add(obj)
      pool.items.push(obj)
    }
    obj.visible = true
    obj.position.copy(at)
    obj.material.uniforms.pigment.value.set(color)
    return obj
  }
  function field(center, color, r, a, t = -1, pulse = 1) {
    if (!(r > 0)) return
    const globe = take(volume, color, center),
      u = globe.material.uniforms
    globe.scale.setScalar(r)
    u.radiusKm.value = r
    u.phase.value = t
    u.radiance.value = a
    u.pulse.value = pulse
  }
  function line(a, b, color, alpha, trail = false) {
    v.subVectors(b, a)
    const length = v.length()
    if (length < 0.001) return
    const l = take(ribbon, color, a)
    l.quaternion.setFromUnitVectors(unit, v.normalize())
    l.scale.setScalar(length)
    const u = l.material.uniforms
    u.dash.value = trail ? -1 : Math.max(3, length * 2.6)
    u.alpha.value = alpha
  }
  function shine(at, color, size, alpha) {
    const p = take(star, color, at),
      u = p.material.uniforms
    u.size.value = size
    u.alpha.value = alpha
  }
  function arc(h, progress, flash, color) {
    vector.subVectors(to, from)
    const km = vector.length()
    if (km < 0.001) return
    const beam = take(conductor, color, from)
    beam.quaternion.setFromUnitVectors(unit, vector.normalize())
    const u = beam.material.uniforms
    u.span.value = km
    u.flash.value = Number(flash)
    u.seed.value = (h.key % 512) * 0.753 + (h.delay || 0) * 3.14
    u.still.value = quiet ? 1 : 0
    u.phase.value = !flash && quiet ? 0.5 : progress
  }
  function paint(next) {
    group.visible = !!next
    if (next === phase) return
    phase = next
    if (next) canvas.dataset.bombs = next
    else delete canvas.dataset.bombs
  }
  function clear() {
    bodies.finish()
    paint('')
  }
  function draw(s, actors, t, still, ship, cam) {
    quiet = still
    for (const p of pools.values()) p.index = 0
    let next = ''
    const defence = s.perimeter
    if (defence && s.self?.defenseDeck?.host === defence.host && actors.get(defence.host)) {
      const anchor = actors.get(defence.host).obj.position
      field(anchor, defence.exposed ? '#f6b877' : '#81cadd', defence.radius * 0.001, quiet ? 0.27 : 0.42)
      next = 'perimeter'
    }
    const bay = dropData(s)
    if (bay?.b && !bay.run && !guard(bay.a) && dropZone(s.scene.sector)) {
      const aim = aimPoint(s)
      if (aim) {
        const color = hue(bay.b.id)
        place(to, aim, 1)
        line(ship.position, to, color, 0.69)
        field(to, color, bay.b.stats.radiusM * 0.001, quiet ? 0.48 : 0.7)
        shine(to, color, 28, 0.95)
        next = 'bearing'
      }
    }
    let globes = 0
    if (s.arcPlot?.length > 1 && s.self?.defenseDeck?.session) {
      for (let i = 1; i < s.arcPlot.length; i++) {
        const a = actors.get(s.arcPlot[i - 1])?.obj,
          b = actors.get(s.arcPlot[i])?.obj
        if (!a || !b) continue
        line(a.position, b.position, '#9ae6ff', 0.94)
        if (!quiet) shine(tail.lerpVectors(a.position, b.position, (t * 0.57) % 1), '#b6efff', 17, 0.85)
        next = 'arcPlot'
      }
    }
    let liveShots = 0
    for (const h of s.scene?.hazards || []) {
      if ((h.shape === 'ripple' || h.shape === 'rippleField') && h.to && h.fuseMS > 0) {
        const color = ripples[h.weapon]?.[1] || '#fab77c'
        const radius = h.radius * 0.001
        place(to, h.to)
        if (h.shape === 'ripple') {
          place(from, h.from)
          const ratio = 1 - h.remain / Math.max(1, h.warmup)
          line(from, to, color, 0.52 + ratio * 0.23)
          field(
            to,
            color,
            radius,
            quiet ? 0.26 : 0.43 + ratio * 0.18,
            -1,
            quiet ? 0.6 : 0.84 + 0.2 * Math.sin(t * (1.7 + ratio)),
          )
          if (!quiet) field(to, color, radius * (1 - ratio), 0.36, -1, 0.75)
          shine(to, color, quiet ? 31 : 32 + ratio * 38, 0.65)
        } else {
          field(
            to,
            color,
            radius,
            quiet ? 0.24 : 0.34,
            -1,
            quiet ? 0.65 : 0.81 + 0.14 * Math.sin(t * 1.38),
          )
          shine(to, color, 28, 0.45)
        }
        next = h.shape
        continue
      }
      if (h.shape === 'fortArc' && h.from && h.to && h.fuseMS > 0) {
        const primary = h.mark === s.id
        const color = primary ? '#ff9154' : '#7bdeff'
        const spent = Math.max(0, h.warmup * 0.2 - h.fuseMS * 0.001 + (t - s.received))
        place(from, h.from)
        place(to, h.to)
        const focus = actors.get(h.mark)?.obj
        if (focus) to.copy(focus.position)
        arc(h, (spent * 0.44) % 1, false, color)
        const ratio = 1 - h.remain / Math.max(1, h.warmup)
        shine(to, color, quiet ? 48 : 51 + ratio * 66, 0.7 + ratio)
        field(
          to,
          color,
          h.radius * 0.001,
          quiet ? 0.22 : 0.38 + ratio * 0.18,
          -1,
          quiet ? 1 : 1 + 0.1 * Math.sin(spent * 4),
        )
        if (s.self?.defenseDeck?.host === h.sender || h.arc?.includes(s.id)) {
          for (const key of h.arc?.slice(1) || []) {
            const node = actors.get(key)?.obj
            if (!node) break
            from.copy(to)
            to.copy(node.position)
            line(from, to, key === s.id ? '#ff784a' : '#a8c8fc', 0.88)
            shine(to, '#dbcd82', 31, 0.83)
          }
        }
        next = 'fortArc'
        continue
      }
      if ((h.shape === 'batteryMissile' || h.shape === 'guidedBomb') && h.from && h.to && h.next) {
        const guided = h.shape === 'guidedBomb'
        const tracked =
          s.id === h.mark || s.self?.defenseDeck?.host === h.sender || s.selected === h.mark
        if (++liveShots > (quiet ? 32 : 70) && !tracked) continue
        tangent(h, t - s.received, from, to, vector)
        const lens = s.gunPost?.salvo() === h.key
        const range = cam.position.distanceTo(from)
        const shown = bodies.frame(h, from, vector, range, lens, quiet ? 0 : t % 2048)
        if (shown) from.addScaledVector(vector, (-0.8 * roundBody(h)) / Math.max(0.001, vector.length()))
        tail.copy(from).addScaledVector(vector, guided ? -1.1 : -0.42)
        const color = !h.mark ? '#96adc2' : h.mark === s.id ? '#ff9855' : hue(h.weapon)
        if (h.mark && guided && h.radius > 0 && (tracked || globes < 3)) {
          field(
            to,
            color,
            h.radius * 0.001,
            tracked ? 0.88 : 0.52,
            -1,
            quiet ? 1 : 0.96 + 0.05 * Math.sin(t * 5),
          )
          globes++
        }
        if (!shown && h.mark && (tracked || guided)) line(from, to, color, tracked ? 0.8 : 0.45)
        if (!lens) line(tail, from, color, 1.72, true)
        shine(
          from,
          color,
          quiet ? 24 : Math.min(85, (guided ? 53 : 31) + 130 / Math.max(1, range)),
          shown ? 1.25 : 1.65,
        )
        next = guided ? 'guided' : 'battery'
        continue
      }
      if ((h.shape !== 'bomb' && h.shape !== 'defender') || !h.from || !h.to || !h.mark) continue
      const live = actors.get(h.mark)?.obj
      if (!live) continue
      const color = hue(h.weapon)
      const tracked = s.selected === h.mark || s.id === h.sender
      place(to, h.to)
      place(from, h.from)
      const pos = live.position
      if (h.shape === 'bomb' && h.radius > 0 && (tracked || globes < (quiet ? 3 : 7))) {
        field(
          to,
          color,
          h.radius * 0.001,
          tracked ? 1.04 : 0.65,
          -1,
          quiet ? 1 : 0.96 + 0.08 * Math.sin(t * 5),
        )
        shine(to, color, 20, 0.76)
        globes++
      }
      if (tracked || !quiet) line(pos, to, color, tracked ? 0.87 : 0.46)
      const fraction = Math.min(
        1,
        (h.shape === 'defender' ? 3.7 : 1.4) / Math.max(0.001, pos.distanceTo(from)),
      )
      tail.copy(pos).lerp(from, fraction)
      line(tail, pos, color, 1.65, true)
      shine(
        pos,
        color,
        quiet ? 21 : Math.min(84, 36 + 120 / Math.max(1, cam.position.distanceTo(pos))),
        1.47,
      )
      next = 'flying'
    }
    let flashes = 0
    for (let j = (s.impacts?.length || 0) - 1; j >= 0 && flashes < (quiet ? 3 : 8); j--) {
      const e = s.impacts[j],
        age = t - e.start
      if (e.burst?.shape === 'rippleHit') {
        const h = e.burst,
          k = age / 1.4
        if (k < 0 || k >= 1) continue
        place(to, h.to)
        place(from, h.from)
        const color = ripples[h.weapon]?.[1] || '#fab77c'
        const radius = h.radius * 0.001,
          light = (1 - k) ** 1.4
        if (!quiet) {
          line(from, to, color, light * 1.4, true)
          field(to, color, radius * (0.08 + 0.92 * (1 - light)), light * 0.66, k)
        }
        field(to, color, radius, (quiet ? 0.33 : 0.64) * light, quiet ? 0.5 : k)
        shine(to, color, quiet ? 62 : 55 + 116 * light, light * (quiet ? 0.66 : 1.62))
        next = 'rippleHit'
        flashes++
        continue
      }
      if (e.burst?.shape === 'arcHit') {
        const h = e.burst
        const k = (age - (quiet ? 0 : (h.delay || 0) * 0.048)) / 1.38
        if (k < 0 || k >= 1) continue
        place(from, h.from)
        place(to, h.to)
        const color = h.delay ? '#7cb6ff' : '#8aeaff'
        arc(h, k, true, color)
        const glow = (1 - k) ** 1.7
        shine(to, color, quiet ? 66 : 85 + glow * 151, (quiet ? 0.6 : 2.22) * glow)
        if (!quiet) field(to, color, 1.2 + k * 7, 0.83 * glow, k)
        next = 'arcHit'
        continue
      }
      if (e.burst?.shape === 'flak' && age >= 0 && age < 1.42) {
        const k = age / 1.42,
          r = e.burst.radius * 0.001
        place(to, e.burst.from)
        if (!quiet) {
          const shot = take(defenceTraces, '#ffd58d', to)
          shot.scale.setScalar(r)
          shot.rotation.y = (e.burst.key % 1024) * 2.39996323
          shot.material.uniforms.phase.value = k
        }
        field(to, '#ffb467', r, (quiet ? 0.24 : 0.7) * (1 - k) ** 1.5, quiet ? 0.5 : k)
        next = 'flak'
        flashes++
        continue
      }
      const hit = e.effect === 'intercept'
      if (
        !(age >= 0 && age < 1.42) ||
        (!hit && (e.effect !== 'detonate' || !['bomb', 'guidedBomb'].includes(e.burst?.shape)))
      )
        continue
      if (hit) to.set(e.x, e.z || 0, -e.y)
      else place(to, e.burst.from)
      const color = hue(hit ? 8320 : e.burst.weapon),
        r = hit ? 0.55 : e.burst.radius * 0.001
      const k = age / 1.42,
        cover = 1 - (1 - Math.min(1, k / 0.68)) ** 3
      const glow = (1 - k) ** 1.6
      field(
        to,
        color,
        r * (quiet ? 1 : 0.055 + 0.945 * cover),
        glow * (quiet ? 0.5 : 1.27),
        quiet ? 0.5 : k,
      )
      if (!quiet) {
        shine(to, color, Math.max(18, 192 * (1 - k)), 1.6 * glow)
        if (k < 0.5) field(to, color, r * (0.04 + 0.83 * cover), 0.46 * (1 - 2 * k), 1 - k)
      }
      flashes++
      next = hit ? 'caught' : 'burst'
    }
    for (const p of pools.values())
      for (let i = p.index; i < p.items.length; i++) p.items[i].visible = false
    bodies.finish()
    paint(next)
  }
  return { draw, clear }
}

// Keep one launch in frame, including its terminal event, without claiming
// command of the ship. A second bomb must not take over the selected plot.
export function trajectoryView(canvas) {
  const origin = new T.Vector3(),
    end = new T.Vector3(),
    axis = new T.Vector3()
  let client = null,
    mark = '',
    last = 0,
    r = 0,
    home = '',
    current = null
  const labels = document.querySelector('#drop-scale'),
    pixel = new T.Vector3()
  function labelsAt(cam, actors, w, h) {
    if (!client || !labels) return
    const [start, finish, track] = labels.children
    labels.hidden = false
    function stamp(node, at, text) {
      pixel.copy(at).project(cam)
      node.hidden = !(Math.abs(pixel.x) < 0.98 && Math.abs(pixel.y) < 0.92 && Math.abs(pixel.z) <= 1)
      if (node.hidden) return
      const x = Math.round(((pixel.x + 1) * w) / 2),
        y = Math.round(((1 - pixel.y) * h) / 2)
      const pose = 'translate3d(' + x + 'px,' + y + 'px,0)'
      if (node.style.transform !== pose) node.style.transform = pose
      if (node.textContent !== text) node.textContent = text
    }
    stamp(start, origin, mark ? '投放点' : '舰首')
    stamp(finish, end, '爆心　' + (r < 1 ? Math.round(r * 1000) + ' m' : r + ' km') + ' 半径')
    const flight = mark && current && actors.get(mark)?.obj
    track.hidden = !flight
    if (flight) {
      const distance = flight.position.distanceTo(end)
      stamp(
        track,
        flight.position,
        '余 ' + distance.toFixed(1) + ' km　' + (current.fuseMS / 1000).toFixed(1) + ' s',
      )
    }
  }
  const where = (s) => [s.id, s.self?.class, s.scene?.sector?.id, s.scene?.sector?.orbit || 0].join('/')
  function release() {
    if (labels) labels.hidden = true
    if (client) client.dropLens = false
    client = null
    mark = ''
    delete canvas.dataset.flightLens
  }
  function open(s) {
    release()
    client = s
    home = where(s)
    client.dropLens = true
  }
  function frame(s, aim, t, w, h, allowed) {
    if (!client) return
    const bay = dropData(s)
    if (!allowed || client !== s || where(s) !== home || !bay) {
      release()
      return
    }
    const def = guard(bay.a)
    const list = s.scene.hazards?.filter((x) => x.shape === 'bomb' && x.to && x.from && x.mark) || []
    const hzd = mark
      ? list.find((x) => x.mark === mark)
      : def
        ? list.find((x) => x.mark === s.selected) || inFlight(s)[0]?.h || list[0]
        : list.find((x) => x.sender === s.id)
    current = hzd
    if (hzd) {
      mark = hzd.mark
      last = t
      place(origin, hzd.from)
      place(end, hzd.to)
      r = hzd.radius / 1000
    } else if (mark) {
      if (t < last || t - last > 1.55) {
        release()
        return
      }
    } else {
      const a = !def && bay.b && dropZone(s.scene.sector) && aimPoint(s)
      if (!a || bay.run) {
        release()
        return
      }
      origin.set(s.me.x, s.me.z || 0, -s.me.y)
      place(end, a, 1)
      r = bay.b.stats.radiusM / 1000
    }
    const dx = axis.subVectors(end, origin).length()
    const yaw = Math.atan2(axis.z, axis.x)
    const pitch = Math.atan2(Math.hypot(axis.x, axis.z), Math.abs(axis.y)) * 0.17
    // Bound the target sphere and the launch point in the free viewport.
    // Account for the near cap under perspective, not just a flat disc.
    const half = (dx + r) / 2
    const side = w >= 1020 ? Math.max(294, 0.21 * w) : w >= 810 ? 246 : 29
    const left = w >= 1100 ? Math.min(0.186 * w, 257) : w >= 810 ? 97 : 29
    const width = Math.max(0.35 * w, w - left - side),
      height = h * 0.66
    const fov = 49
    const focus = (0.5 * h) / Math.tan((fov * Math.PI) / 360)
    const range = Math.max(
      (2 * focus * (half + 1.4)) / width + r * 0.68,
      (2 * focus * (r + 0.3)) / height + r * 0.49,
      22,
    )
    aim.copy(origin).lerp(end, dx > 0 ? half / dx : 0.5)
    const name = mark ? 'flight' : 'preview'
    if (canvas.dataset.flightLens !== name) canvas.dataset.flightLens = name
    return { range, yaw, pitch, fov, ox: left + width * 0.5, oy: h * 0.47 }
  }
  return { release, open, frame, labelsAt }
}
