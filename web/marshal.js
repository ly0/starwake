// Ramp suits are a single draw per worker. Rigid pieces meet at the
// actual seals. The fabric, glass, trim and inspector lights use the
// same skin matrices, including in the landing lights' shadow pass.
import * as T from 'three'
import { finishMap, finishShader } from './finishgrain.js'
import { waysides } from './yardroads.js'
import { waitsAt } from './wayside.js'
import { platformView } from './flightbuffer.js'
import { decode } from './keel.js'
import { modelRequest } from './modelrequest.js'

const patterns = ['pelvis', 'jacket', 'helmet', 'upperarm', 'forearm', 'glove', 'thigh', 'calf', 'boot']
// Crew and commuters share the same seven hard points. Fetch those
// meshes once. Only the low-profile cabin jacket and hood differ.
let loading, transit, fabric
function common() {
  return (fabric ??= modelRequest(new URL('./media/descent/marshal.bin', import.meta.url), (r) =>
    r.arrayBuffer(),
  ).catch((e) => {
    fabric = null
    throw e
  }))
}
export function suitMesh() {
  return (loading ??= common()
    .then((bytes) => readSuit(bytes))
    .catch((e) => {
      fabric = loading = null
      throw e
    }))
}
export function passengerMesh() {
  return (transit ??= Promise.all([
    common(),
    modelRequest(new URL('./media/descent/passengers.bin', import.meta.url), (r) => r.arrayBuffer()),
  ])
    .then(([base, trim]) => readPassengers(base, trim))
    .catch((e) => {
      transit = null
      throw e
    }))
}

export function readPassengers(base, trim) {
  const table = new DataView(trim)
  if (
    trim.byteLength < 20 ||
    new TextDecoder().decode(new Uint8Array(trim, 0, 8)) !== 'SWPASS01' ||
    table.getUint32(8, true) !== 2
  )
    throw Error('通勤服清单无效')
  const a = table.getUint32(12, true),
    b = table.getUint32(16, true)
  if (a < 24 || b < 24 || 20 + a + b !== trim.byteLength) throw Error('通勤服缺少部件')
  return readSuit(base, [null, trim.slice(20, 20 + a), trim.slice(20 + a)])
}
export function readSuit(bytes, alternate) {
  const table = new DataView(bytes)
  if (
    bytes.byteLength < 48 ||
    new TextDecoder().decode(new Uint8Array(bytes, 0, 8)) !== 'SWCREW01' ||
    table.getUint32(8, true) !== patterns.length
  )
    throw Error('地勤服清单无效')
  const position = [],
    normal = [],
    color = [],
    tag = [],
    index = [],
    joint = [],
    weight = []
  let cursor = 12 + patterns.length * 4
  for (let part = 0; part < patterns.length; part++) {
    const size = table.getUint32(12 + part * 4, true)
    if (size < 24 || cursor + size > bytes.byteLength) throw Error('地勤服缺少部件')
    const { layers, wear } = decode(alternate?.[part] ?? bytes.slice(cursor, cursor + size), null)
    cursor += size
    try {
      if (!wear.length || wear.length !== layers[0].attributes.position.count) throw Error('地勤服材质缺失')
      for (const flip of part < 3 ? [1] : [1, -1]) {
        const bone = part + (flip < 0 ? 6 : 0)
        for (let l = 0; l < 2; l++) {
          const layer = layers[l],
            p = layer.attributes.position,
            n = layer.attributes.normal,
            c = layer.attributes.color
          const first = position.length / 3
          for (let k = 0; k < p.count; k++) {
            const x = p.getX(k) * flip * 0.25,
              y = p.getY(k) * 0.25,
              z = p.getZ(k) * 0.25
            if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > 0.735) throw Error('地勤服外形超限')
            position.push(x, y, z)
            if (n) normal.push(n.getX(k) * flip, n.getY(k), n.getZ(k))
            else normal.push(0, 1, 0)
            const r = c.getX(k),
              g = c.getY(k),
              b = c.getZ(k)
            color.push(r, g, b)
            tag.push(l ? 1 : 0, !l && wear[k] ? 1 : 0, !l && r > 0.145 && r > g * 5 && r > b * 27 ? 1 : 0)
            joint.push(bone, 0, 0, 0)
            weight.push(1, 0, 0, 0)
          }
          const idx = layer.index.array
          if (idx.length % 3 !== 0) throw Error('地勤服三角面损坏')
          for (let i = 0; i < idx.length; i += 3) {
            const a = idx[i],
              b = idx[i + 1],
              c = idx[i + 2]
            if (Math.max(a, b, c) >= p.count) throw Error('地勤服顶点缺失')
            if (!l && (wear[a] !== wear[b] || wear[a] !== wear[c])) throw Error('头盔镀层损坏')
            index.push(first + a, first + (flip === 1 ? b : c), first + (flip === 1 ? c : b))
          }
        }
      }
    } finally {
      for (const layer of layers) layer.dispose()
    }
  }
  if (cursor !== bytes.byteLength) throw Error('地勤服长度不符')
  const g = new T.BufferGeometry()
  for (const [name, a] of Object.entries({ position, color, normal, tag }))
    g.setAttribute(name, new T.Float32BufferAttribute(a, 3))
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joint, 4))
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weight, 4))
  g.setIndex(index)
  return g
}

const palettes = [0xff6b1b, 0x17a9ab, 0xffba2f, 0x44aaff, 0xf1ad1e, 0x1cb999]
function suitMaterial(slot, sky) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.114 })
  const hue = new T.Color(palettes[slot % palettes.length]),
    accent = { value: hue }
  const apron = { value: new T.Vector4() }
  const wearer = { value: new T.Vector2(1, 0.246) }
  material.userData.apron = apron
  material.userData.wearer = wearer
  const relief = finishMap(material)
  const tailoring = 'varying vec3 fabricAxis, platformPoint; varying vec2 platformX; varying float part;\n'
  material.onBeforeCompile = (s) => {
    s.uniforms.swFinishMap = relief
    s.uniforms.wearer = wearer
    s.uniforms.apronLight = apron
    s.uniforms.dye = accent
    s.uniforms.sunAxis = sky?.daylight || { value: new T.Vector3(0.372, 0.686, 0.624) }
    s.uniforms.airTint = sky?.mist || { value: new T.Vector3(0.41, 0.578, 0.81) }
    s.uniforms.airDome = sky?.upper || { value: new T.Vector3(0.09, 0.257, 0.558) }
    s.uniforms.visorWet = sky?.storm || { value: new T.Vector4() }
    s.vertexShader =
      tailoring +
      'uniform vec2 wearer; uniform vec4 apronLight; attribute vec3 tag; varying vec3 cover,stitch; varying float lamp;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        cover=tag;
        // Each rigid group starts in the joint's own rest frame.
        stitch=position;
        fabricAxis=normal;
        part=skinIndex.x>8.5?skinIndex.x-6.:skinIndex.x;
      `,
      )
    s.vertexShader = s.vertexShader.replace(
      '#include <skinning_vertex>',
      `
       #include <skinning_vertex>
       // The strip lights stay in the platform frame. Transform the
       // skinned position back to that frame as the marshal turns.
       float sn=sin(apronLight.z), cs=cos(apronLight.z);
       mat2 face=mat2(cs,-sn,sn,cs);
       vec3 cloth=wearer.x*transformed+vec3(.0,wearer.y,.0);
       cloth.xz=apronLight.xy+face*cloth.xz;
       platformPoint=cloth;
       platformX=normalize((mat3(modelMatrix)*vec3(cs,0.,sn)).xz);
       lamp=0.;
       if(wearer.x<.99){
         // Soft strip lighting in the low-floor section, with a short
         // falloff in the doorway. It travels with the suspended car.
         float interior=1.-smoothstep(.93,1.891,cloth.x);
         vec3 beam=vec3(.566*sign(cloth.x),2.52,clamp(cloth.z,-1.152,1.152))-cloth;
         beam.xz=beam.xz*face;
         lamp+=interior*(.26+.74*max(0.,dot(normalize(objectNormal),normalize(beam))))*(.345+.72*apronLight.w);
       }
       if(apronLight.w>.001){
         for(int panel=0;panel<2;panel++){
            vec3 lightAt=panel==0?vec3(2.746,3.048,-3.784):vec3(4.876,2.913,-3.784);
            lightAt.z=clamp(cloth.z,-5.461,-2.104);
            vec3 ray=lightAt-cloth;
            ray.xz=ray.xz*face;
            float k=1./(1.+dot(ray,ray));
            lamp+=max(.0,dot(normalize(objectNormal),normalize(ray))+.184)*k*apronLight.w;
         }

       }
   `,
    )
    s.fragmentShader =
      finishShader +
      tailoring +
      'uniform vec3 dye,sunAxis,airTint,airDome; uniform vec4 visorWet; varying vec3 cover,stitch; varying float lamp;\n' +
      s.fragmentShader
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 paintCode=diffuseColor.rgb;
      float coating=cover.y;
      diffuseColor.rgb=mix(diffuseColor.rgb,dye*diffuseColor.r,cover.z);
      vec2 uvSeam=vec2(stitch.y,(stitch.x+stitch.z)) * 3141.5926;
      vec2 fall=1.-smoothstep(vec2(.7),vec2(3.),fwidth(uvSeam));
      float weave=dot(cos(uvSeam),fall);
      float fabric=(1.-coating)*(1.-cover.x);
      float dyeRatio=paintCode.r/max(.002,paintCode.g);
      float bare=smoothstep(.79,.853,dyeRatio)*(1.-smoothstep(.937,1.,dyeRatio))
                *smoothstep(.013,.102,paintCode.r)*fabric;
      float casing=max(cover.z,smoothstep(.955,1.,dyeRatio)*smoothstep(.19,.54,paintCode.g))*fabric;
      float palm=1.-step(.25,abs(part-5.));
      float boot=(1.-step(.25,abs(part-8.)))*smoothstep(-.085,-.061,stitch.y);
      float leather=max(palm,boot)*(1.-cover.z)*(1.-bare)*fabric;
      float cloth=clamp(fabric-leather-casing-bare,0.,1.);
      float guard=clamp(casing+bare,0.,1.);
      vec3 local=stitch+vec3(.041,.583,.713)*part;
      Grain grain=surfaceGrain(local,fabricAxis,guard>.5||coating>.5?0.:2.,mix(6.34,2.77,guard));
      float buff=leather*smoothstep(.041,.075,length(stitch.xz));
      float cut=grain.wear*(guard*.66+.17*leather);
      float patina=grain.rough;
      vec3 hide=mix(vec3(.025,.014,.009),vec3(.181,.10,.055),smoothstep(.0,.112,paintCode.g));
      hide*=clamp(.94+.61*patina-.67*grain.wear+.25*buff,.33,1.35);
      diffuseColor.rgb=mix(diffuseColor.rgb,hide,leather*.92);
      diffuseColor.rgb*=1.+(.151*weave+.7*patina)*cloth+guard*(.57*patina-.108);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.507,.46,.373),cut*.8);
      diffuseColor.rgb*=1.-visorWet.z*(.12+.23*leather+.094*cloth);
   `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      float dry=.837-.326*casing-.47*bare-.162*leather-.196*buff;
      dry+=patina*(.19+.36*guard+.33*leather)-cut*.184;
      roughnessFactor=mix(clamp(dry-.27*visorWet.z,.162,.953),.108+grain.wear*.195,coating);
   `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `
      #include <metalnessmap_fragment>
      metalnessFactor=clamp(bare*.89+cut*.84,.0,.93);
   `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      float emboss=.28*cloth+.72*leather+.51*guard+.057*coating;
      normal=grainNormal(normal,-vViewPosition,stitch,grain.slope,emboss*(1.-.61*visorWet.z));
   `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=paintCode*cover.x*1.57;
      totalEmissiveRadiance+=lamp*(diffuseColor.rgb+.023)*vec3(1.374,.932,.611);
      vec3 eye=normalize(vViewPosition);
      vec3 scene=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      float cosine=clamp(dot(normal,eye),0.,1.);
      float day=smoothstep(-.14,.2,sunAxis.y);
      float wash=.067+.933*day;
      float horizon=smoothstep(-.073,.071,scene.y);
      vec3 skyline=mix(airTint,airDome,smoothstep(.0,.89,scene.y));
      float rim=smoothstep(-.99,.0,scene.y);
      vec3 ground=mix(vec3(.028,.038,.046),vec3(.22,.27,.31),rim);
      vec3 port=mix(ground*wash,skyline,horizon);
      vec3 glint=grazingLight(diffuseColor.rgb,metalnessFactor,roughnessFactor,cosine);
      totalEmissiveRadiance+=glint*port*(.18*cloth+.69*leather+.86*guard);
      if(coating>.5){
         // Project the lane and platform onto the convex visor. Off-axis
         // highlights slide across the glass as the helmet turns.
         vec2 lateral=vec2(dot(scene.xz,platformX),dot(scene.xz,vec2(-platformX.y,platformX.x)));
         vec2 deck=platformPoint.xz+lateral*min(32.,platformPoint.y/max(.021,-scene.y));
         float lane=abs(abs(deck.x)-1.37);
         float road=1.-smoothstep(1.31,1.38,abs(deck.x));
         float runway=1.-smoothstep(.047,.133,lane);
         float dash=1.-smoothstep(.17,.28,abs(fract(deck.y*.66)-.5));
         float paint=max(runway,dash*(1.-smoothstep(.041,.124,abs(deck.x))));
         float groundView=1.-smoothstep(-.39,-.063,scene.y);
         port=port*(1.-.57*road*groundView)+wash*paint*groundView*vec3(.81,.77,.58);
         float band=exp(-min(48.,abs(scene.y+.112)*18.));
         port+=vec3(.091,.159,.174)*wash*band;
         float fresnel=pow(1.-cosine,3.);
         float sun=pow(max(.0,dot(scene,sunAxis)),157.)*(1.-visorWet.y);
         vec3 glaze=mix(vec3(.246,.65,.84),vec3(.98,.68,.24),smoothstep(.0,.73,fresnel));
         float roof=smoothstep(.15,.33,scene.y);
         float pane=abs(fract(lateral.x*2.03+.34*lateral.y)-.5);
         float strip=1.-smoothstep(.029,.067,abs(scene.y-.49));
         vec3 canopy=mix(airDome,skyline*.24,smoothstep(.29,.89,scene.y));
         port=mix(port,canopy,roof*(.57+.38*smoothstep(.413,.45,pane)));
         port+=vec3(1.,.813,.596)*strip*(1.-smoothstep(.33,.395,pane))*(.32+.46*lamp);
         totalEmissiveRadiance+=port*glaze*(.47+.99*fresnel)+sun*vec3(1.57,1.27,.84);
      }
   `,
      )
  }
  material.customProgramCacheKey = () => 'marshal-grain-1'
  return material
}

export const soleHeight = 0.107
export const hipReach = 0.427
export const kneeReach = 0.413
export const shoulderHeight = 0.376
export function marshal(geometry, slot = 0, sky) {
  const material = suitMaterial(slot, sky)
  const mesh = new T.SkinnedMesh(geometry, material)
  mesh.name = 'Ramp suit ' + (slot + 1)
  mesh.castShadow = mesh.receiveShadow = true
  // The buffers are already in joint space. Bind with coincident joints
  // and introduce the adult proportions after the identity bind.
  const bones = []
  function segment(i, parent, side) {
    const bone = new T.Bone()
    bone.name = (side ? (side > 0 ? 'East ' : 'West ') : '') + patterns[i]
    parent.add(bone)
    bones.push(bone)
    return bone
  }
  const pelvis = segment(0, mesh)
  const spine = segment(1, pelvis)
  const head = segment(2, spine)
  const sides = [1, -1].map((s) => {
    const arm = segment(3, spine, s),
      fore = segment(4, arm, s),
      hand = segment(5, fore, s)
    const thigh = segment(6, pelvis, s),
      calf = segment(7, thigh, s),
      foot = segment(8, calf, s)
    return { s, arm, fore, hand, thigh, calf, foot }
  })
  mesh.bind(new T.Skeleton(bones))
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.305)
  pelvis.position.y = 0.927
  spine.position.y = 0.138
  head.position.y = 0.472
  for (const { s, arm, fore, hand, thigh, calf, foot } of sides) {
    arm.position.set(s * 0.235, shoulderHeight, 0.003)
    fore.position.y = -0.304
    hand.position.y = -0.255
    thigh.position.set(0.098 * s, 0, 0)
    calf.position.y = -hipReach
    foot.position.y = -kneeReach
    arm.rotation.z = 0.157 * s
    arm.rotation.x = -0.144
    fore.rotation.x = 0.426
    thigh.rotation.x = 0.213
    calf.rotation.x = -0.437
    foot.rotation.x = 0.224
  }
  function dispose() {
    mesh.skeleton.dispose()
    material.dispose()
  }
  return { mesh, pelvis, spine, head, sides, dispose }
}

// Footprints are fixed on the platform. The support boot stays in
// contact as the server moves the hips; only the other foot swings.
// A return path starts with the other foot and reverses the stations.
const strideLength = Math.hypot(1.41, 3.213) / 7
const unit = (x) => Math.max(0, Math.min(x, 1))
const cubic = (x) => x * x * (3 - 2 * x)
// Forearm orientation is specified in the jacket frame so that the
// cuffs have independent twist. Point the wrist display at the visor.
function cuffTarget(elbow, screen) {
  const y = elbow.normalize(),
    z = screen.clone().cross(y).normalize(),
    x = y.clone().cross(z)
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z))
}
export const readout = cuffTarget(new T.Vector3(-0.807, -0.457, 0.369), new T.Vector3(-0.13, -0.61, -0.795))
const raised = [1, -1].map((s) =>
  cuffTarget(new T.Vector3(-s * 0.21, -0.899, 0.385), new T.Vector3(0.75, -0.167, s * 0.53)),
)
const bend = new T.Quaternion()
const roll = new T.Quaternion(),
  yAxis = new T.Vector3(0, 1, 0),
  xAxis = new T.Vector3(1, 0, 0)
// Both suits have the same hip, knee and ankle joints in local metres.
export function supportLeg(side, height) {
  const { thigh, calf, foot, offset, rise, flex } = side
  const drop = height - soleHeight - rise
  const h = Math.hypot(side.lean, drop)
  const reach = Math.hypot(h, offset)
  const knee = -Math.acos((reach ** 2 - hipReach ** 2 - kneeReach ** 2) / (2 * hipReach * kneeReach))
  const angle =
    Math.atan2(offset, h) - Math.atan2(kneeReach * Math.sin(knee), hipReach + kneeReach * Math.cos(knee))
  thigh.rotation.set(angle, 0, Math.atan2(side.lean, drop), 'ZXY')
  calf.rotation.x = knee
  foot.quaternion.multiplyQuaternions(thigh.quaternion, calf.quaternion).invert()
  foot.quaternion.multiply(roll.setFromAxisAngle(yAxis, side.turn))
  foot.quaternion.multiply(roll.setFromAxisAngle(xAxis, flex))
}
export function dutyPose(rig, q) {
  const { mesh, pelvis, spine, head, sides } = rig
  mesh.position.set(q.x, 0.2461, q.z)
  mesh.rotation.y = q.turn
  const total = q.stride || 0
  const reverse = total > 8
  const f = reverse ? total - 8 : total
  const step = Math.min(7, Math.floor(f)),
    u = f - step
  const phase = q.phase || 0
  const forward = reverse ? Math.hypot(q.x - 2.737, q.z + 1.108) : Math.hypot(q.x - 4.147, q.z + 4.321)
  const walking = Math.min(1, f, 8 - f)
  const beat = Math.sin(Math.PI * u)
  const right = (step % 2 === 0) !== reverse ? 1 : -1
  const breath = Math.sin(phase * 21 + 0.86 * q.id)
  const turning = q.pivot?.[2] || 0
  const sway = -0.44 * turning - 0.021 * right * beat
  let height =
    0.939 +
    0.0016 * breath -
    0.014 * walking -
    0.032 * Math.cos(Math.PI * u) ** 2 * walking -
    0.138 * Math.abs(turning)
  let swing = 0
  for (const side of sides) {
    const moving = side.s === right
    const location = moving ? Math.max(step - 1, 0) + Math.min(step + 1, 2, 8 - step) * cubic(u) : step
    const yaw = (q.pivot?.[side.s === 1 ? 0 : 1] ?? q.turn) - q.turn
    const hip = 0.098 * side.s
    // The ankle retains a fixed bearing around the point between the
    // feet. Keep a broad stance so neither heel crosses the other boot.
    const width = 0.127 * side.s
    const offset = location * strideLength - forward + width * Math.sin(yaw)
    side.turn = yaw
    side.lateral = width * Math.cos(yaw)
    side.lean = side.lateral - hip - sway
    const flex = moving ? Math.sin((u - 0.5) * Math.PI) * beat * 0.39 : 0
    const rise = moving ? 0.081 * beat * beat + Math.abs(Math.sin(flex)) * (flex < 0 ? 0.213 : 0.093) : 0
    side.rise = rise + Math.max(0, side.s * turning)
    side.offset = offset
    side.flex = flex
    height = Math.min(
      height,
      soleHeight + side.rise + Math.sqrt(Math.max(0.1, 0.835 ** 2 - offset ** 2 - side.lean ** 2)),
    )
    swing += offset * side.s
  }
  pelvis.position.set(sway, height, 0)
  const guide = q.guide || 0,
    release = q.clear || 0,
    check = q.check || 0
  const walk = swing / (strideLength * 2)
  const attend = Math.max(walking, guide, release, check)
  const scan = (1 - attend) * (0.41 * Math.sin(phase * 8 + 0.51 * q.id) + 0.132 * Math.sin(phase * 17))
  spine.position.y = 0.138 + 0.0029 * breath
  spine.rotation.set(
    0.009 * Math.cos(phase * 21) - 0.087 * walking - 0.061 * check,
    0.213 * walk + 0.212 * check + 0.086 * scan - 0.102 * guide,
    0.027 * right * beat - 0.014 * guide + 0.035 * check,
    'YXZ',
  )
  head.rotation.set(
    -0.043 - 0.51 * check + 0.061 * guide + 0.048 * breath,
    scan + 0.263 * check + 0.157 * guide - 0.21 * release - 0.18 * walk,
    0.043 * Math.sin(phase * 11) - 0.064 * check,
    'YXZ',
  )
  for (const side of sides) {
    const { s, arm, fore, hand } = side
    supportLeg(side, height)
    const lift = s > 0 ? guide : release
    const inspect = s < 0 ? check : 0
    const hail = Math.sin(phase * 63) * lift
    arm.rotation.set(
      -0.226 - 0.579 * s * walk + 0.013 * breath + lift * (0.879 + 0.085 * hail) + 0.986 * inspect,
      -0.075 * s + 0.18 * inspect - s * 0.15 * lift,
      s * (0.179 + 1.127 * lift + 0.021 * breath + 0.055 * walking + 0.028 * inspect),
      'ZXY',
    )
    fore.rotation.set(
      0.413 + 0.37 * Math.max(0, -s * walk) + 1.276 * lift + 1.245 * inspect,
      -1.133 * inspect + 0.31 * s * lift,
      0.094 * s * lift + 0.28 * inspect,
      'YXZ',
    )
    if (lift > 0 || inspect > 0) {
      const target = lift > 0 ? raised[s === 1 ? 0 : 1] : readout
      bend.copy(arm.quaternion).invert().multiply(target)
      fore.quaternion.slerp(bend, lift + inspect)
    }
    hand.rotation.set(
      -0.045 + 0.178 * lift - 0.103 * inspect,
      -s * (0.076 + 0.472 * lift),
      s * (0.021 - 0.32 * hail),
    )
  }
}

// One translucent draw for the contact shadows of all eight boots.
// The sun still uses the articulated mesh in the normal shadow map.
export function soles(group) {
  const g = new T.PlaneGeometry(0.84, 1.12).rotateX(-Math.PI / 2)
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    vertexShader: `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec2 st; varying float hold;
    void main(){
      st=(uv-.5)*2.;
      hold=instanceMatrix[1].y;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `
    #include <common>
    #include <logdepthbuf_pars_fragment>
    varying vec2 st; varying float hold;
    void main(){
      #include <logdepthbuf_fragment>
      float d=dot(st,st);
      float a=exp2(-d*17.1)*.704*hold+.194*exp2(-d*5.);
      gl_FragColor=vec4(.031,.027,.024,a);
    }`,
  })
  const map = new T.InstancedMesh(g, m, 8)
  map.name = 'Platform foot contact'
  map.frustumCulled = false
  map.instanceMatrix.setUsage(T.DynamicDrawUsage)
  group.add(map)
  const stamp = new T.Matrix4()
  return {
    map,
    stamp,
    dispose() {
      map.dispose()
      g.dispose()
      m.dispose()
    },
  }
}

export function dutyWatch(geometry, sky, group) {
  const pads = waysides.map((stop, index) => {
    const base = new T.Group()
    base.matrixAutoUpdate = false
    base.matrix.copy(waitsAt(stop))
    const rig = marshal(geometry, index, sky)
    base.add(rig.mesh)
    base.visible = false
    group.add(base)
    return { base, rig }
  })
  const shadow = soles(group),
    temp = new T.Vector3()
  return {
    head(bay) {
      const pad = pads[bay]
      return pad?.base.visible ? pad.rig.head : null
    },
    pose(site, state, d, night) {
      let count = 0
      const { map, stamp } = shadow
      for (const [index, { base, rig }] of pads.entries()) {
        const person =
          d < (base.visible ? 461 : 399) && state.crew?.find((q) => q.id === site * 4 + index + 1)
        base.visible = !!person
        if (!person) continue
        dutyPose(rig, person)
        const { x, z, turn } = person
        rig.mesh.material.userData.apron.value.set(x, z, turn, night)
        if (d > 177) continue
        for (const side of rig.sides) {
          stamp.makeRotationY(turn + side.turn)
          stamp.scale(temp.set(1, Math.max(0.034, 1 - side.rise * 6.92), 1))
          const v = side.offset + 0.054 * Math.cos(side.turn),
            lateral = side.lateral - 0.054 * Math.sin(side.turn)
          const sn = Math.sin(turn),
            cs = Math.cos(turn)
          stamp.setPosition(x + cs * lateral - sn * v, 0.247, z - sn * lateral - cs * v)
          stamp.premultiply(base.matrix)
          map.setMatrixAt(count++, stamp)
        }
      }
      map.visible = !!count
      map.count = count
      if (count) map.instanceMatrix.needsUpdate = true
    },
    dispose() {
      for (const { rig } of pads) rig.dispose()
      shadow.dispose()
    },
  }
}

// An eye-level view from the clear end of the waiting area. Keep its
// origin between the tactile strip and the guard rail. The telephoto
// range varies the field of view, never pushing through the bus door.
const platforms = waysides.map(waitsAt)
export function dutyCamera(bay, state, chart, frame, cam, target, look, tilt, scale, screen = 0) {
  const site = state.surface.site
  const q = state.crew.find((v) => v.id === 4 * site + bay + 1)
  const h = chart.sites[site].h,
    platform = platforms[bay]
  const swivel = Math.tanh(look)
  const bus = state.service?.find((v) => v.id === site * 2 + 1)
  const active = bus?.platform?.[bay] ?? platformView(bus, bay, state.riders)
  const traveller =
    state.riders?.find((v) => v.bay === bay) || (active > 0 && state.riders?.find((v) => v.bay === -1))
  // Follow the passenger while the shot moves to the shuttle door.
  cam.userData.dutyRider = active > 0 ? traveller?.id : undefined
  cam.userData.dutyProgress = active
  const portrait = unit((1.09 - cam.aspect) / 0.649)
  const wait = traveller ? cubic(unit((traveller.x - 1.58) / 2.35)) : 0
  const inside = traveller ? cubic(unit((1.973 - traveller.x) / 2.03)) : 0
  const frameOutside = Math.max(active, wait)
  const x =
    2.472 +
    active * (1.433 + 0.53 * inside) -
    0.811 * active * wait +
    0.713 * portrait * wait * (1 - active) +
    (swivel > 0 ? 1.867 - active * 1.543 : 0.742) * swivel
  const z =
    2.263 +
    wait * 1.022 -
    active * (0.597 + 0.64 * inside - 0.31 * (traveller?.sit || 0)) -
    (0.766 - 0.49 * active) * swivel * swivel
  const y = 1.654 + 1.044 * Math.tanh(tilt * 1.96)
  cam.position.set(x, y, z).applyMatrix4(platform)
  const wide = Math.min(1, Math.max(0, (scale - 0.332) / 0.67))
  const compact = screen ? unit((527 - screen) / 154) : 0
  const focus = 0.245 + 0.983 + 0.456 * (1 - wide) - wide * (0.268 * portrait + 0.044 * compact)
  const follow =
    1.047 +
    0.526 * wait +
    Math.max(0, (traveller?.x ?? 0) - 1.04) * (0.531 + 0.253 * portrait) -
    inside * 0.722
  const observer = q.x - (0.413 - 0.134 * portrait) * wide + wait * (4.045 + 0.263 * portrait - q.x)
  target
    .set(
      observer + (follow - observer) * active + swivel * 0.48,
      focus + 0.47 * Math.tanh(tilt) + active * 0.064,
      q.z * (1 - active) * (1 - 0.59 * wait) + active * (-0.237 + 0.241 * inside),
    )
    .applyMatrix4(platform)
  cam.position.y += h
  target.y += h
  cam.position.applyMatrix4(frame)
  target.applyMatrix4(frame)
  const distance = cam.position.distanceTo(target)
  const halfFrame =
    (1.639 +
      0.209 * frameOutside +
      0.391 * wait -
      0.527 * active * inside +
      0.652 * portrait +
      0.405 * compact) *
    Math.min(1.76, scale)
  return Math.max(0.48, Math.min(5.64, (distance * Math.tan((cam.fov * Math.PI) / 360)) / halfFrame))
}
