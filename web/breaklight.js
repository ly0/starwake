import * as T from 'three'
import { shatteredRelay, relayEnvelope } from './shatteredrelay.js'
import { partingHull, shedPlates } from './shear.js'
import { gasField } from './astralfog.js'
import { fragmentMotion, lossPosition, maxRuptures, stillBurning } from './rupture.js'

// Units in this pass are original ship lengths. All layers share a
// frame and a clock, independent of both the new capsule and the loot mesh.
const { clamp } = T.MathUtils
function instances(base, total) {
  const g = new T.InstancedBufferGeometry()
  g.setIndex(base.index)
  for (const [name, attr] of Object.entries(base.attributes)) g.setAttribute(name, attr)
  g.setAttribute(
    'serial',
    new T.InstancedBufferAttribute(
      Float32Array.from({ length: total }, (_, i) => i),
      1,
    ),
  )
  g.instanceCount = total
  return g
}
const gas = instances(new T.IcosahedronGeometry(1.026, 2), 13)
const streaks = instances(new T.PlaneGeometry(2, 2), 296)
const plates = instances(new T.BoxGeometry(1, 1, 1), 48)
const fields = `
  attribute float serial;
  uniform vec3 breach, momentum;
  uniform float age, seed, radial, scrap, low, px, power, broken;
  const float turn=2.39996323;
  float hash(float v){
    v=fract((v+seed)*.1031);
    v*=v+33.33;
    return fract(v*(v+v));
  }
  vec3 spoke(float i){
    float a=i*turn+seed;
    float u=hash(i+2.)*2.-1.;
    return vec3(u,cos(a)*sqrt(1.-u*u),sin(a)*sqrt(1.-u*u));
  }
  vec3 seat(float i){
    float side=mix(.34,.17,radial);
    return vec3((hash(i+.3)*2.-1.)*side,0.,0.);
  }
`

// Ray integrate moving pockets of hot vapour. Surface geometry bounds
// the cost and lets an intervening solid hide the far half of the field.
const ejectaVertex =
  fields +
  `
  varying vec3 eye, shell, grain;
  varying float life, gain;
  void main(){
    float i=serial;
    float n=hash(i+.97);
    float lag=i<.5 ? 0. : .018+.21*hash(i+1.9);
    bool vent=i>10.5;
    float end=i>11.5?-1.:1.;
    if(vent)lag=end>0.?.16:.31;
    float a=(age-lag)/(vent?.58:.48+n*.5);
    life=clamp(a,0.,1.);
    gain=power*(1.-smoothstep(.47,1.,life))*smoothstep(0.,.064,life);
    if(a<=0. || a>=1. || (i>4. && px<40.) || (vent && broken<.5)){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float curve=1.-exp(-5.3*life);
    vec3 flow=spoke(i);
    vec3 root=seat(i);
    vec3 launch=root+flow*(.046+.35*life+.13*curve);
    float width=(.08+.178*n)*(.17+.83*curve+life*.42);
    if(vent){
      vec3 nozzle=vec3(end,.081*sin(seed),.17*cos(seed));
      launch=nozzle*(.355+life*.36)+momentum*age;
      width=.042+.247*curve+.057*life;
    }else if(i<.5) {
      // White-hot core, slightly displaced towards the last strike.
      launch=breach*.073;
      width=.07+.325*curve+.076*life;
    }else if(i<1.5) {
      launch=breach*(.096+.24*curve);
    }
    if(!vent)launch+=momentum*age*.69;
    vec3 axis=modelViewMatrix[0].xyz;
    vec3 origin=-(modelViewMatrix[3].xyz*mat3(modelViewMatrix))/dot(axis,axis);
    eye=(origin-launch)/width;
    shell=position;
    grain=vec3(hash(i+1.2),hash(i+.5),hash(i-3.4))+flow*(.09*life);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(launch+position*width,1.);
  }`
const ejectaPixel = `
  uniform highp sampler3D grains;
  uniform float radial, px;
  varying vec3 eye,shell,grain;
  varying float life,gain;
  float sampleGas(vec3 p){
    vec3 drift=vec3(.013,-.065,.017)*life;
    float a=texture(grains,p+drift).r-.5;
    p+=a*.036;
    float b=texture(grains,p*2.37+grain).r-.5;
    float c=texture(grains,p*6.35+drift).r-.5;
    float d=texture(grains,p*14.27-drift).r-.5;
    return a*.64+b*.34+c*.22+d*.135;
  }
  void main(){
    vec3 ray=normalize(shell-eye);
    vec3 mid=eye-ray*dot(ray,eye);
    float chord=1.-dot(mid,mid);
    if(chord<=0.)discard;
    float halfPath=sqrt(chord);
    float steps=px>85.&&px<570.?14.:8.;
    float stepSize=2.*halfPath/steps;
    vec3 p=mid-ray*halfPath;
    float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    p+=ray*stepSize*(.18+.64*offset);
    vec4 outflow=vec4(0.);
    for(int j=0;j<14;j++){
      if(float(j)>=steps || outflow.a>.965)break;
      float r=length(p);
      float f=sampleGas(p*(.048+.096*life)+grain);
      float gas=.69-r+1.37*f-life*.25;
      float alpha=clamp(gas*10.*stepSize,0.,.82)*(1.-outflow.a);
      float h=clamp(1.22-r*1.04-1.3*life+f*1.45,0.,1.);
      float hot=smoothstep(.09,.93,h);
      // Glowing material cools to dust. Keep the silhouette of the actual
      // salvage underneath visible as the incandescent mantle tears open.
      vec3 ice=vec3(.018,.15,.64)*h+vec3(.17,1.1,1.24)*hot;
      vec3 fire=vec3(.22,.009,.001)*h+vec3(1.62,.225,.014)*hot;
      vec3 emission=mix(fire,ice,radial);
      emission+=vec3(.88,.84,.68)*pow(h,4.);
      vec3 ash=vec3(.041,.05,.063)*(.74+f);
      outflow+=vec4(ash+emission,1.)*alpha;
      p+=ray*stepSize;
    }
    gl_FragColor=outflow*vec4(vec3(1.),.87)*gain;
  }`

// Hot trails are ribbons between two points of the same ballistic path.
// Measure the width in view space, leaving depth writes to the solid ships.
const streamVertex =
  fields +
  `
  varying vec2 st;
  varying vec3 layer;
  uniform float lengthKM, pixelKM;
  void main(){
    st=position.xy;
    float i=serial;
    float n=hash(i+.1);
    float p=clamp(age,0.,1.);
    if(i<.5) {
      float flare=.68*exp(-p*10.)+.38*exp(-abs(p-.18)*13.);
      float fade=mix(flare,.18*(1.-smoothstep(.0,.48,p)),low);
      float growth=mix(.61+1.37*p,.34,low);
      // The diffraction halo can span several pixels even when the
      // physical field fits in one pixel. Do not inflate the hull or cloud.
      float tiny=(1.-smoothstep(7.,40.,px))*(1.-low)*(1.-scrap);
      float width=clamp(lengthKM*growth,pixelKM*(17.+tiny*19.),pixelKM*610.);
      fade*=1.+1.15*tiny;
      vec4 q=modelViewMatrix*vec4(breach*.091,1.);
      q.xy+=st*width*vec2(1.62,.93);
      q.z+=min(lengthKM*.24,-q.z*.25);
      layer=vec3(0.,power*fade,radial);
      gl_Position=projectionMatrix*q;
      return;
    }
    bool vent=i>=176.;
    if(low>.5||(!vent && i>mix(26.,176.,smoothstep(5.,52.,px)))||
       (vent && (broken<.5 || px<35.))){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    if(i<1.5){
      float pulse=clamp((age-.016)*2.4,0.,1.);
      float width=.16+1.56*(1.-pow(1.-pulse,1.43));
      float a=seed*.94;
      vec3 up=vec3(0.,cos(a),sin(a));
      vec3 right=vec3(1.,.0,.0);
      if(radial>.5)up=vec3(0.,0.,1.);
      vec3 arc=(right*st.x+up*st.y)*width;
      layer=vec3(1.,power*smoothstep(.0,.095,pulse)*(1.-pulse)*(1.-scrap),radial);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(arc,1.);
      return;
    }
    float a=(p-.18*pow(hash(i+5.3),2.))*(1.02+hash(i+22.)*1.42);
    float end=i<236.?1.:-1.;
    if(vent)a=(p-(end>0.?.16:.31)-.083*hash(i+2.3))*(1.68+n*1.9);
    if(a<=0. || a>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    float group=floor(i*.11);
    vec3 dir=normalize(mix(spoke(i),spoke(group),.69+.26*n) + breach*.18);
    vec3 root=seat(group)+dir*.054+momentum*a*(.08+.92*n);
    if(vent){
      root=vec3(.35*end,.017*sin(seed),.065*cos(seed))+momentum*p;
      dir=normalize(dir*(.14+.39*n)+vec3(end,.13*sin(seed),.24*cos(seed)));
    }
    float speed=.3+hash(i+9.)*1.32;
    float front=a*speed+.33*(1.-exp(-6.*a));
    float tail=max(0.,front-(.036+.19*n)*speed*(1.-a));
    vec4 v=modelViewMatrix*vec4(root+dir*mix(tail,front,.5+.5*st.x),1.);
    vec3 slope=mat3(modelViewMatrix)*dir;
    vec2 normal=vec2(-slope.y,slope.x)/max(.000001,length(slope.xy));
    float thickness=max(pixelKM*.78,min(pixelKM*4.,lengthKM*(.001+.0033*n*n)));
    v.xy+=normal*st.y*thickness;
    float intensity=power*(1.-a)*(.26+1.27*n)*(1.+.49*min(1.,broken));
    layer=vec3(2.,intensity,radial*step(.22,n));
    gl_Position=projectionMatrix*v;
  }`
const streamPixel = `
  varying vec2 st;
  varying vec3 layer;
  uniform float age,low,seed;
  void main(){
    vec3 tint=mix(vec3(1.,.405,.095),vec3(.15,.72,1.),layer.z);
    float r=length(st);
    vec3 e;
    if(layer.x<.5){
      vec2 q=st*vec2(1.72,1.);
      float d=length(q);
      float heat=exp(-d*3.3)+exp(-d*14.)*1.8;
      float fringe=(1.-smoothstep(.1,.94,r))*exp(-abs(st.y)*110.)*(1.-low);
      e=tint*(heat+fringe*.75)+vec3(exp(-d*23.)*1.74);
      e*=1.-smoothstep(.68,1.,r);
    }else if(layer.x<1.5){
      float a=atan(st.y,st.x);
      float detail=.008*sin(13.*a+seed)+.003*sin(69.*a-.84)+.013*sin(6.*a+age*4.);
      float d=abs(r-.90+detail);
      float rim=.38*exp(-d*146.)+.24*exp(-d*21.);
      float shine=.26+pow(.5+.5*sin(3.*a+seed),2.);
      e=tint*rim*shine;
    }else{
      // A subpixel ribbon can cover a multisample without covering the
      // pixel centre. Bound extrapolation before the HDR resolve.
      float y=max(0.,1.-abs(st.y));
      float tail=clamp(.5+.5*st.x,0.,1.);
      e=(tint+vec3(.65,.52,.43)*(tail*tail*tail))*(y*y*tail);
    }
    gl_FragColor=vec4(e,layer.y);
  }`

// Tapered metal plates tumble independently around their own centre of
// mass. One sheared edge remains hot longer than the two broad faces.
const plateVertex =
  fields +
  `
  varying vec3 shade;
  varying float fade;
  vec3 rotatePiece(vec3 p,vec3 axis,float a){
    float c=cos(a),s=sin(a);
    return p*c+cross(axis,p)*s+axis*dot(axis,p)*(1.-c);
  }
  void main(){
    float i=serial;
    float n=hash(i+13.7);
    float a=(age-hash(i+1.07)*.13)*(1.+.48*n);
    if(a<0.||a>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec3 dir=spoke(i+2.4);
    vec3 axis=spoke(i+1.67);
    float spin=seed+i+a*(4.+n*10.);
    vec3 centre=seat(i)+dir*(.09+a*(.43+hash(i+5.21)))+momentum*a*n;
    vec3 v=position*vec3(.008+.042*pow(n,3.),.002+.005*n,.006+.009*n);
    v.x+=.29*v.z;
    v.z*=1.+.62*position.x;
    vec3 pt=centre+rotatePiece(v,axis,spin);
    vec3 face=normalize(normalMatrix*rotatePiece(normal,axis,spin));
    float light=max(0.,dot(face,vec3(.42,.68,.59)));
    shade=vec3(.018,.023,.031)+vec3(.071,.084,.13)*light;
    float edge=step(.4,position.x)+max(0.,-dot(rotatePiece(normal,axis,spin),dir))*.5;
    shade+=mix(vec3(1.4,.42,.05),vec3(.06,.87,1.25),step(.5,radial))*edge*exp(-a*5.);
    fade=power*(1.-smoothstep(.59,1.,a));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
  }`
const platePixel = `
  varying vec3 shade;
  varying float fade;
  void main(){
    gl_FragColor=vec4(shade,fade);
  }`

function poolItem(scene) {
  const root = new T.Group()
  root.name = 'Hull rupture'
  const uniforms = {
    grains: { value: gasField() },
    breach: { value: new T.Vector3() },
    momentum: { value: new T.Vector3() },
    age: { value: 0 },
    spindle: { value: 0 },
    seed: { value: 0 },
    radial: { value: 0 },
    broken: { value: 0 },
    scrap: { value: 0 },
    low: { value: 0 },
    px: { value: 0 },
    power: { value: 1 },
    lengthKM: { value: 1 },
    pixelKM: { value: 0.001 },
  }
  const add = (name, geometry, vertexShader, fragmentShader, order, opts) => {
    const material = new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      forceSinglePass: true,
      toneMapped: false,
      ...opts,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.renderOrder = order
    root.add(mesh)
    return mesh
  }
  const clouds = add('Ejecta', gas, ejectaVertex, ejectaPixel, 6, { premultipliedAlpha: true })
  const metal = add('Hull plates', plates, plateVertex, platePixel, 7)
  const flash = add('Radial discharge', streaks, streamVertex, streamPixel, 8, {
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  })
  root.visible = false
  scene.add(root)
  let housing
  return {
    root,
    clouds,
    metal,
    flash,
    u: uniforms,
    shell: shedPlates(root,uniforms),
    relay(visible) {
      if (visible && !housing) {
        housing = shatteredRelay(uniforms)
        root.add(housing)
      }
      if (housing) housing.visible = visible
    },
  }
}
export function breakLight(scene, canvas, prepare) {
  const pool = []
  const at = new T.Vector3(),
    ndc = new T.Vector3(),
    inverse = new T.Quaternion()
  const get = (i) => (pool[i] ??= poolItem(scene))
  const debris = new Map()
  // Cooling fragments are decoration around a real, named salvage
  // contact. They cannot outlive it or displace a fresh explosion.
  const cooled = []
  // The server can retire a ship while its last incoming round is
  // still in flight. Keep just the rendered hull until contact. Targeting
  // and selection release the actor immediately, even if its id is reused.
  function coast(actor, t, release) {
    for (const [b, part] of debris) {
      if (part.actor !== actor || t >= b.ignite || part.release) continue
      lossPosition(actor.obj.position, b)
      part.release = release
      return true
    }
    return false
  }
  function finish(part) {
    if (part.release) part.release(part.actor.obj)
    part.actor = part.release = null
  }
  function drop(b) {
    const part = debris.get(b)
    finish(part)
    part.geometry?.dispose()
    debris.delete(b)
  }
  function trim(s,t,quiet) {
    cooled.length=0
    for (const [b,part] of debris) {
      const active = s?.ruptures?.includes(b)
      if (part.actor && (!active || quiet || t >= b.ignite)) finish(part)
      if (active) continue
      if (s && part.linger && part.geometry && t < b.ignite+b.duration*4.2 &&
          s.scene?.sector?.id === part.zone && s.scene?.sector?.orbit === part.orbit &&
          s.entities?.some(e => e.id === b.wreck && e.kind === 'wreck')) {
        cooled.push(b)
      } else drop(b)
    }
  }
  function hide(i) {
    for (; i < pool.length; i++) {
      pool[i].root.visible = false
      pool[i].shell()
    }
  }
  const clear = () => {
    hide(0)
    trim()
    if (canvas?.dataset.rupture) delete canvas.dataset.rupture
  }
  // Capture attitude before the old actor is recycled. Pilots already
  // leave a persistent, open wreck with its own physical break planes.
  function snapshot(s, actors, ship, model, quiet) {
    if (debris.size) trim(s,performance.now()/1000)
    for (const b of s.ruptures || []) {
      if (b.rotation) continue
      const actor = actors.get(b.victim)
      const source =
        b.victim === s.id ? model === b.model && ship : actor?.model === b.model && actor.obj
      if (!quiet && b.type === 'ship' && source && actor && actor.prior?.kind !== 'player') {
        const mesh = source.userData.solid?.userData.outerPlate?.()
        if (mesh) {
          if (debris.size>=6 && cooled.length) drop(cooled.shift())
          if (debris.size<6) debris.set(b,{
            mesh, linger: !!b.wreck && b.size>=1.2,
            actor: b.ignite > b.start && !actor.fixed && source.visible ? actor : null,
            zone:s.scene?.sector?.id, orbit:s.scene?.sector?.orbit,
          })
        }
      }
      if (b.type === 'node') b.spindle = source?.userData?.solid?.children?.[1]?.rotation?.z ?? 0
      const face = b.face
      b.rotation = source
        ? source.quaternion.clone()
        : new T.Quaternion().setFromEuler(
            new T.Euler(0, face ? Math.PI / 2 - face.bearing : 0.65, face?.pitch || 0, 'YZX'),
          )
    }
  }
  function draw(s, cam, t, h, quiet) {
    if (!pool.length && prepare && (s.scene?.rift?.objective || s.self?.fire || s.impacts?.length)) {
      const first = get(0)
      if (!quiet && s.scene?.rift?.objective?.marks?.some((m) => m.role === 'node')) first.relay(true)
      prepare(first.root)?.catch?.(() => {})
    }
    if (debris.size) trim(s,t,quiet)
    if (!s.ruptures?.length && !cooled.length) {
      if (debris.size || pool[0]?.root.visible) clear()
      return
    }
    const pixel = 2 / (h * cam.projectionMatrix.elements[5])
    let used = 0,
      signal,
      best = 0,
      mark = ''
    let surfaces = 0
    const active=s.ruptures || []
    const losses=cooled.length ? active.concat(cooled) : active
    for (const b of losses) {
      if (used>=maxRuptures) break
      const since = t - b.ignite,
        age = since / b.duration
      const pending = since < 0
      const cold = !stillBurning(b,t)
      if (
        !b.rotation ||
        t < b.start ||
        (pending && ((b.type !== 'node' && !debris.has(b)) || quiet)) ||
        (cold && !debris.get(b)?.linger) ||
        (quiet && age > 0.48)
      )
        continue
      lossPosition(at, b)
      ndc.copy(at).applyMatrix4(cam.matrixWorldInverse)
      const depth = -ndc.z
      if (depth <= cam.near || depth > cam.far) continue
      const d = at.distanceTo(cam.position)
      const small = b.type === 'light',
        scrap = b.type === 'scrap',
        node = b.type === 'node'
      const length = b.size * (node ? relayEnvelope : scrap ? 0.73 : small ? 1.44 : 1)
      const px = length / (depth * pixel)
      ndc.applyMatrix4(cam.projectionMatrix)
      const margin = Math.max(0.044, (px / h) * 3.4)
      if (Math.abs(ndc.x) > 1 + margin || Math.abs(ndc.y) > 1 + margin || (px < 0.56 && b.focus <= 1))
        continue
      // Never put an opaque flash over the cockpit, even under a titan.
      const near = clamp((d / length - 0.34) * 2.4, 0, 1)
      if (near < 0.02) continue
      const score = b.focus * Math.min(1, px / 28)
      if (!pending && !cold && !b.heard) {
        b.heard = true
        if (since < 0.24 && score > best && !document.hidden) {
          best = score
          signal = {
            pan: clamp(ndc.x, -0.8, 0.8),
            level: clamp(score * .5, .15, 1) * Math.min(1,.58+.46*Math.sqrt(b.size)+px*.001),
            size: b.size,
            type: b.type,
            vents: debris.has(b) ? b.duration : 0,
          }
        }
      }
      const { root, clouds, metal, flash, relay, shell, u } = get(used++)
      let plates
      if (!quiet && px > 24 && (age < .98 || debris.get(b)?.linger)) {
        const part = debris.get(b)
        if (part?.mesh) {
          part.geometry = partingHull(part.mesh,b.seq)
          part.mesh = null
        }
        plates = part?.geometry
      }
      // Prepare the cut in advance, but never light the seams or
      // replace the intact surface until the shot reaches the hull.
      if (pending && !node) {
        const part = debris.get(b)
        if (part?.release) part.actor.obj.userData.solid.userData.coast?.(t)
      }
      shell(pending ? null : plates)
      u.broken.value = plates ? debris.get(b).linger ? 2 : 1 : 0
      if (!pending && !cold && (!mark || b.focus >= 3)) mark = b.type
      relay(node && !quiet && age < 0.6 && px > 4 && used <= 6)
      u.spindle.value = b.spindle || 0
      flash.visible = !pending && !cold
      root.position.copy(at)
      root.quaternion.copy(b.rotation)
      root.scale.setScalar(length)
      root.visible = true
      u.breach.value.set(0.14, 0.22, 0.88)
      inverse.copy(b.rotation).invert()
      if (b.from) u.breach.value.fromArray(b.from).applyQuaternion(inverse)
      fragmentMotion(u.momentum.value, b, length).applyQuaternion(inverse)
      u.breach.value.normalize()
      u.age.value = age
      u.seed.value = (b.seq * 1.32187) % 71
      u.radial.value = node ? 1 : 0
      u.scrap.value = scrap ? 1 : 0
      u.px.value = px
      u.lengthKM.value = length
      u.pixelKM.value = depth * pixel
      u.low.value = quiet ? 1 : 0
      u.power.value =
        near * (scrap ? 0.45 : small ? 0.7 : 1) * Math.min(1, (b.focus >= 2 ? 0.76 : 0.38) + px * 0.04)
      clouds.visible =
        !pending && !quiet && !scrap && px >= 8 && age < 0.95 && surfaces < h * h * 0.6 && used <= 6
      if (clouds.visible) surfaces += px * px
      metal.visible = !plates && !pending && !cold && !quiet && px > 27
    }
    hide(used)
    if (signal) s.breakSound?.(signal)
    if (canvas) {
      if (!mark) {
        if (canvas.dataset.rupture) delete canvas.dataset.rupture
      } else if (canvas.dataset.rupture !== mark) canvas.dataset.rupture = mark
    }
  }
  return { snapshot, coast, draw, clear }
}
