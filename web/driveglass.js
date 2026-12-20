// Reuse the dock's transparent renderer. Components stay in a local Z-up
// coordinate frame. Light in view space so subtle machining stays legible as
// the part turns. One opaque material per bearing, including the moving ones.
import * as T from 'three'
import { template, unpackCasting, linkage, positionParts } from './partsweep.js'

const processVarying = `
 #ifdef PRESS_JOB
 varying vec3 worldPoint;
 #endif
`
const vertexShader = processVarying + `
 attribute vec3 paint;
 attribute vec4 finish;
 varying vec4 vFinish;
 varying vec3 vNormal, vPaint, vLathe;
 uniform mat4 shadowVP;
 varying vec4 vLight;
 void main() {
   vNormal = normalMatrix * normal;
   vPaint = paint;
   vFinish = finish;
   vLathe = position;
   #ifdef PRESS_JOB
   worldPoint = (modelMatrix * vec4(position,1.)).xyz;
   #endif
   vec4 p=modelViewMatrix*vec4(position,1.);
   vLight=shadowVP*modelMatrix*vec4(position,1.);
   gl_Position=projectionMatrix*p;
 }`

const fragmentShader = processVarying + `
 #ifdef PRESS_JOB
 uniform vec4 assembly;
 #endif
 varying vec3 vNormal, vPaint, vLathe;
 varying vec4 vLight, vFinish;
 uniform float load, focus, spread, mist;
 uniform sampler2D depthAtlas;
 uniform vec3 beam;
 float grain(vec3 q){
   q=fract(q*vec3(.1031,.11369,.13787));
   q+=dot(q,q.yzx+19.19);
   return fract((q.x+q.y)*q.z);
 }
 float noiseValue(vec3 q) {
   vec3 a=floor(q), f=fract(q);
   f*=f*(3.-2.*f);
   vec2 s=vec2(1.,0.);
   return mix(mix(mix(grain(a),grain(a+s.xyy),f.x),mix(grain(a+s.yxy),grain(a+s.xxy),f.x),f.y),
     mix(mix(grain(a+s.yyx),grain(a+s.xyx),f.x),mix(grain(a+s.yxx),grain(a+s.xxx),f.x),f.y),f.z);
 }
 float softContact(float slope){
   vec3 p=vLight.xyz*.5+.5;
   float eps=.00036+.0013*(1.-slope);
   float occluded=0.;
   for(int x=-1;x<=1;x++){
     for(int y=-1;y<=1;y++){
        vec2 uv=p.xy+vec2(float(x),float(y))*(1.15/1024.);
        occluded+=smoothstep(eps,eps+.00053,p.z-texture2D(depthAtlas,uv).r);
     }
   }
   return 1.-occluded*.087;
 }
 vec3 fresnel(vec3 f,float a) {
   float b=1.-a;
   return f+(1.-f)*b*b*b*b*b;
 }
 // GGX microfacets. Softboxes have different angular radii.
 vec3 lit(vec3 n,vec3 L,vec3 f,vec3 albedo,float rough,float size,vec3 watts) {
   float nl=max(0.,dot(n,L)), nv=max(.035,n.z);
   vec3 h=normalize(L+vec3(0.,0.,1.));
   float m=rough*rough;float aa=m*m+size;
   float nh=max(dot(n,h),0.);
   float den=1.+nh*nh*(aa-1.);
   float d=aa/(3.14159*den*den);
   float k=(rough+1.)*(rough+1.)*.125;
   float g=1./(4.*mix(nv,1.,k)*mix(nl,1.,k));
   vec3 F=fresnel(f,max(0.,h.z));
   return (albedo*(1.-F)*.31831+d*g*F)*watts*nl;
 }
 vec3 room(vec3 r,float rough) {
   float cloud=.041+rough*.44;
   float ceiling=smoothstep(.21,.88,r.y);
   vec3 bg=mix(vec3(.041,.066,.094),vec3(.31,.448,.62),ceiling);
   float support=1.-smoothstep(.065,.103+cloud,abs(r.y-.18*r.x+.53));
   float edge=1.-smoothstep(.032,.064+cloud,abs(r.x-.27*r.y+.71));
   float window=1.-smoothstep(.039,.068+cloud,abs(r.y-.06*r.x-.357));
   float seams=smoothstep(.08,.185+cloud,abs(sin(r.x*14.)));
   return bg+vec3(.89,.62,.404)*support*smoothstep(-.42,.55,r.z)+vec3(.39,.67,1.13)*edge+
    vec3(1.35,1.48,1.57)*window*seams;
 }
 void main(){
   vec3 n=normalize(vNormal);
   float occ=mix(vFinish.w,sqrt(vFinish.w),spread*.74);
   float scale=length(fwidth(vLathe));
   float grit=noiseValue(vLathe*67.)-.5;
   float score=noiseValue(vLathe*vec3(36.,312.,44.))-.5;
   float detail=(.125*grit+.115*score)*(1.-smoothstep(.002,.017,scale));
   float rough=clamp(vFinish.y+detail,.17,.88);
   float metal=vFinish.x;
   vec3 base=vPaint*(1.+detail+.126*grit);
   vec3 f=mix(vec3(.04),base,metal);
   vec3 diffuse=base*(1.-metal);
   float nv=clamp(n.z,0.,1.), slope=clamp(dot(n,beam),0.,1.);
   float contact=softContact(slope);
   vec3 r=reflect(vec3(0.,0.,-1.),n);
   vec3 ambient=room(r,rough)*fresnel(f,nv)*(.825-.35*rough)+diffuse*(.114+.062*n.y);
   vec3 color=ambient*occ*occ;
   color+=lit(n,beam,f,diffuse,rough,.027,vec3(3.48,3.21,2.85))*contact*mix(occ,1.,.36);
   color+=lit(n,normalize(vec3(.724,.26,-.5)),f,diffuse,rough,.024,vec3(.873,1.75,2.91))*occ;
   color+=lit(n,normalize(vec3(-.781,-.4,-.507)),f,diffuse,rough,.074,vec3(1.71,.91,.46))*occ;
   color+=lit(n,normalize(vec3(.38,-.49,.83)),f,diffuse,rough,.146,vec3(.451,.61,.79))*occ;
   float edge=pow(1.-nv,3.);
   color+=vec3(.105,.23,.384)*edge*occ;
   color=mix(color,color*.215,step(.1,vFinish.z));
   color+=vPaint*vFinish.z*(.152+.356*load);
   color+=focus*vec3(.15,.66,1.)*(.089+.99*edge);
   #ifdef PRESS_JOB
   float current=abs(worldPoint.z-assembly.x)/max(.015,assembly.y);
   float trace=exp(-current*130.)*1.65+.4*exp(-current*14.);
   vec2 line=worldPoint.xy*10./max(.015,assembly.y);
   vec2 grid=abs(fract(line-.5)-.5)/max(vec2(.001),fwidth(line));
   float stripe=1.-min(1.,min(grid.x,grid.y));
   color+=vec3(.053,.81,1.69)*assembly.z*(trace+.058*stripe);
   #endif
   gl_FragColor=vec4(color*mist,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`

// Isolated glow pass. Only illuminated surfaces contribute. The depth
// buffer in the mask is needed when a lamp passes behind a bracket.
function luminous(renderer, scene, view) {
  const flare = new T.ShaderMaterial({
    vertexShader: `attribute vec3 paint; attribute vec4 finish; varying vec3 signal;
    void main(){signal=paint*min(1.,finish.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 signal;
    void main(){gl_FragColor=vec4(signal,1.);}`,
  })
  const a = new T.WebGLRenderTarget(1, 1)
  const b = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const display = new T.Scene()
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const quad = new T.PlaneGeometry(2, 2)
  const vertexShader = `varying vec2 spot;
 void main(){spot=uv;gl_Position=vec4(position.xy,0.,1.);}`
  const fragmentShader = `
 varying vec2 spot;
 uniform sampler2D field;
 uniform vec2 stepSize;
 uniform float intensity;
 void main(){
    vec3 v=texture2D(field,spot).rgb*.201;
    for(int i=1;i<=5;i++) {
      vec2 d=stepSize*(float(i)*1.81-.49);
      float w=.177*exp(-.08*float(i*i));
      v+=w*(texture2D(field,spot+d).rgb+texture2D(field,spot-d).rgb);
    }
    v*=intensity;
    gl_FragColor=vec4(v,max(v.x,max(v.y,v.z))*.32);
 }`
  const pass = (texture, overlay) =>
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: overlay,
      depthWrite: false,
      depthTest: false,
      blending: overlay ? T.AdditiveBlending : T.NoBlending,
      premultipliedAlpha: overlay,
      uniforms: { field: { value: texture }, stepSize: { value: new T.Vector2() }, intensity: { value: 1 } },
    })
  const horizontal = pass(a.texture, false),
    vertical = pass(b.texture, true)
  const screen = new T.Mesh(quad, horizontal)
  screen.frustumCulled = false
  display.add(screen)
  function draw(w, h, amount) {
    // Roughly constant apparent scatter at different device pixel ratios.
    const factor = Math.min(0.475, 830 / Math.max(w, h))
    const x = Math.ceil(w * factor),
      y = Math.ceil(h * factor)
    a.setSize(x, y)
    b.setSize(x, y)
    const old = renderer.getRenderTarget(),
      clear = renderer.autoClear
    horizontal.uniforms.stepSize.value.set(1.07 / x, 0)
    vertical.uniforms.stepSize.value.set(0, 1.07 / y)
    vertical.uniforms.intensity.value = amount
    try {
      scene.overrideMaterial = flare
      renderer.setRenderTarget(a)
      renderer.render(scene, view)
      screen.material = horizontal
      renderer.setRenderTarget(b)
      renderer.render(display, cam)
      screen.material = vertical
      renderer.setRenderTarget(old)
      renderer.autoClear = false
      renderer.render(display, cam)
    } finally {
      scene.overrideMaterial = null
      renderer.setRenderTarget(old)
      renderer.autoClear = clear
    }
  }
  return {
    draw,
    dispose() {
      for (const asset of [a, b, flare, horizontal, vertical, quad]) asset.dispose()
    },
  }
}
const clamp = T.MathUtils.clamp
function dimensions(part, matrix) {
  const data = part.position,
    e = matrix.elements
  let l = Infinity,
    r = -Infinity,
    t = -Infinity,
    b = Infinity,
    near = -Infinity,
    far = Infinity
  for (let i = 0; i < data.length; i += 3) {
    const x = data[i],
      y = data[i + 1],
      z = data[i + 2]
    const u = e[0] * x + e[4] * y + e[8] * z + e[12]
    const v = e[1] * x + e[5] * y + e[9] * z + e[13]
    const w = e[2] * x + e[6] * y + e[10] * z + e[14]
    if (u < l) l = u
    if (u > r) r = u
    if (v < b) b = v
    if (v > t) t = v
    if (w > near) near = w
    if (w < far) far = w
  }
  return { l, r, b, t, near, far }
}

export function componentStage(renderer, production = false) {
  let rig
  const scene = new T.Scene()
  const view = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 48)
  const lamp = view.clone(),
    ray = new T.Raycaster()
  const glow = luminous(renderer, scene, view)
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide })
  const depthAtlas = new T.WebGLRenderTarget(1024, 1024, {
    depthTexture: new T.DepthTexture(1024, 1024, T.UnsignedIntType),
  })
  const light = new T.Vector3(-0.49, 0.726, 0.563).normalize()
  const shadowVP = new T.Matrix4(),
    toEye = new T.Matrix4()
  const zero = new T.Vector3()
  view.up.set(0, 0, 1)
  const records = new Map()
  let active,
    w = 1,
    h = 1,
    disposed = false,
    request = 0
  const exposure = renderer.toneMappingExposure
  function resize(width, height, region = false) {
    if (width < 1 || height < 1) return
    w = width
    h = height
    if (region) return
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1, 2300 / Math.max(w, h)))
    renderer.setSize(w, h, false)
  }
  function clear() {
    request++
    active = null
    scene.clear()
  }
  function create(part,workpiece=false) {
    const uniforms = {
      shadowVP: { value: shadowVP },
      depthAtlas: { value: depthAtlas.depthTexture },
      beam: { value: light },
      load: { value: 0 },
      focus: { value: 0 },
      spread: { value: 0 },
      mist: { value: 1 },
      assembly: { value: new T.Vector4() }
    }
    const mesh = new T.Mesh(template(part), new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, defines: production && workpiece ? {PRESS_JOB:1} : {} }))
    mesh.name = part.role
    return mesh
  }
  async function load(id, signal) {
    clear()
    const stamp = request
    if (!records.has(id)) {
      const file = id >= 200 ? `modules/${id - 200}` : id >= 100 ? `resonance/${id - 100}` : `drive/${id}`
      const reply = await fetch(id>=15000?`/art/mill/${id-10000}.bin`:`media/${file}.bin`, { signal })
      if (!reply.ok) throw Error(reply.statusText)
      const buffer = await reply.arrayBuffer()
      if (stamp !== request || disposed || signal.aborted) return
      const packet = unpackCasting(buffer, id)
      const drive = linkage(packet.parts)
      const meshes = packet.parts.map((part) => {
        const mesh = create(part,true)
        mesh.userData.bearing = drive.get(part.role)
        return mesh
      })
      const record = {
        meshes,
        packet,
        drive,
        eye: new T.Vector3(...packet.eye).normalize(),
        spread: new T.Vector3(...packet.spread).normalize(),
      }
      records.set(id, record)
    }
    if (stamp !== request || disposed || signal.aborted) return
    if(production && !rig) {
      const {assemblyRig} = await import('./pressrig.js')
      if (stamp !== request || disposed || signal.aborted) return
      const bay = await assemblyRig(signal, part=>create(part))
      if (stamp !== request || disposed || signal.aborted) {
        bay?.dispose()
        return
      }
      rig = bay
    }
    if(rig)scene.add(rig.group)
    active = records.get(id)
    scene.add(...active.meshes)
    return active.packet
  }

  function draw({ apart = 0, t = 0, yaw = 0, pitch = 0, zoom = 1, power = 0, cut = 0, chosen = '', solo = false }) {
    if (!active || disposed) return
    const { drive, meshes } = active
    positionParts(drive, t, apart)
    const driveView = active.eye.clone().lerp(active.spread, apart).normalize()
    const horizontal = yaw + Math.atan2(driveView.x, -driveView.y)
    const elevation = rig ? clamp(pitch + .286 + Math.asin(driveView.z)*.355,.058,1.5) :
      clamp(pitch + Math.asin(driveView.z), -1.551, 1.551)
    const radius = 18 * Math.cos(elevation)
    view.position.set(radius * Math.sin(horizontal), -radius * Math.cos(horizontal), 18 * Math.sin(elevation))
    view.lookAt(zero)
    view.updateMatrixWorld()
    let l = Infinity,
      r = -Infinity,
      b = Infinity,
      u = -Infinity
    const ranges = new Map()
    for (const mesh of meshes) {
      const v = mesh.userData.bearing
      const on = chosen === mesh.name
      mesh.visible = !solo || !chosen || on
      if (!mesh.visible) continue
      mesh.position.copy(v.offset)
      mesh.quaternion.copy(v.q)
      const { uniforms } = mesh.material
      uniforms.focus.value = +(on && !solo)
      uniforms.mist.value = !chosen || on ? 1 : 0.274
      uniforms.load.value = power
      uniforms.spread.value = apart
      mesh.updateMatrixWorld()
      const range = dimensions(v.b, toEye.multiplyMatrices(view.matrixWorldInverse, mesh.matrixWorld))
      ranges.set(mesh.name, range)
      l = Math.min(l, range.l)
      r = Math.max(r, range.r)
      b = Math.min(b, range.b)
      u = Math.max(u, range.t)
    }
    let cenX = (l + r) * 0.5,
      cenY = (b + u) * 0.5
    let units = (Math.max((r - l) / w, (u - b) / h) * 1.181) / zoom
    // A ring viewed edge-on should keep its magnification through a turn.
    // Follow a rotating assembly's own centre and enclose its entire sweep.
    if (solo && chosen) {
      const body = meshes.find((mesh) => mesh.visible)
      const pose = body.userData.bearing.b
      if (pose.motion || pose.spin || pose.parent) {
        const shape = body.geometry.boundingSphere
        const aim = shape.center.clone().applyMatrix4(body.matrixWorld).applyMatrix4(view.matrixWorldInverse)
        cenX = aim.x
        cenY = aim.y
        units = (shape.radius * 2.22) / (Math.min(w, h) * zoom)
      }
    }
    if(rig)rig.group.visible=!(solo&&chosen)
    const bay = rig?.group.visible && rig.pose(meshes,horizontal,t,cut,apart)
    if (bay) {
      units = Math.max(units*1.16,(bay.unit*3.77)/w/zoom,(bay.unit*1.84)/h/zoom)
      cenY -= bay.unit*.123
    }
    view.left = cenX - units * w * 0.5
    view.right = cenX + units * w * 0.5
    view.top = cenY + units * h * 0.5
    view.bottom = cenY - units * h * 0.5
    view.updateProjectionMatrix()
    // A fitted shadow frustum keeps small edges on the rings legible.
    const center = new T.Vector3()
    for (const mesh of meshes)
      if (mesh.visible) {
        center.add(mesh.geometry.boundingSphere.center.clone().applyMatrix4(mesh.matrixWorld))
      }
    center.multiplyScalar(1 / ranges.size)
    let span = 0
    for (const mesh of meshes)
      if (mesh.visible) {
        const ball = mesh.geometry.boundingSphere
        span = Math.max(span, ball.radius + ball.center.clone().applyMatrix4(mesh.matrixWorld).distanceTo(center))
      }
    if(bay) span=Math.max(span,bay.unit*2.43)
    lamp.position.copy(light).applyQuaternion(view.quaternion).multiplyScalar(17).add(center)
    lamp.up.set(0, 1, 0).applyQuaternion(view.quaternion)
    lamp.lookAt(center)
    lamp.near = 16 - span
    lamp.far = 18 + span
    lamp.left = lamp.bottom = -span
    lamp.right = lamp.top = span
    lamp.updateProjectionMatrix()
    lamp.updateMatrixWorld()
    shadowVP.multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse)
    const previous = renderer.getRenderTarget()
    try {
      scene.overrideMaterial = depth
      renderer.setRenderTarget(depthAtlas)
      renderer.render(scene, lamp)
    } finally {
      renderer.setRenderTarget(previous)
      scene.overrideMaterial = null
    }
    renderer.toneMappingExposure = 1.153
    renderer.render(scene, view)
    if (active.packet.module !== 5) glow.draw(w, h, (0.47 + power * 0.94) * (chosen && !solo ? 0.51 : 1))
    return Array.from(ranges, ([role, s]) => ({
      role,
      x: (0.5 * (s.l + s.r) - view.left) / units,
      y: (view.top - 0.5 * (s.t + s.b)) / units,
      left: (s.l - view.left) / units,
      right: (s.r - view.left) / units,
      top: (view.top - s.t) / units,
      bottom: (view.top - s.b) / units,
      z: s.near,
    }))
  }
  function pick(x, y) {
    if (!active) return
    ray.setFromCamera({ x: (2 * x) / w - 1, y: 1 - (2 * y) / h }, view)
    return (
      ray.intersectObjects(
        active.meshes.filter((o) => o.visible),
        false,
      )[0]?.object.name || ''
    )
  }
  function dispose() {
    if (disposed) return
    disposed = true
    clear()
    for (const { meshes } of records.values())
      for (const obj of meshes) {
        obj.geometry.dispose()
        obj.material.dispose()
      }
    rig?.dispose()
    glow.dispose()
    depth.dispose()
    depthAtlas.dispose()
    records.clear()
    renderer.toneMappingExposure = exposure
  }
  // Optional flight inspection borrows the current meshes only while this record is active.
  const geometries = () => active.meshes.map(m => m.geometry)
  return { resize, load, draw, pick, dispose, clear, geometries }
}

// Two independent casts share a renderer. Each cast is framed separately:
// the catalogue does not give physical dimensions for interchangeable
// variants. Restore the viewport even when a shadow pass was interrupted.
export function pairedStage(renderer) {
  const sides = [componentStage(renderer), componentStage(renderer)]
  const oldView = new T.Vector4(), oldClip = new T.Vector4()
  let mid = 0, w = 0, h = 0
  async function load(ids, signal) {
    if (ids.length !== sides.length) return
    const packets = await Promise.all(sides.map((stage, i) => stage.load(ids[i], signal)))
    return packets.every(Boolean) && !signal.aborted
  }
  function resize(width, height) {
    if (width < 2 || height < 1) return
    w = width
    h = height
    mid = Math.floor(w / 2)
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1, 2520 / Math.max(w, h)))
    renderer.setSize(w, h, false)
    sides[0].resize(mid, h, true)
    sides[1].resize(w - mid, h, true)
  }
  function draw(pose) {
    if (!mid) return
    const clipped = renderer.getScissorTest()
    renderer.getViewport(oldView)
    renderer.getScissor(oldClip)
    try {
      renderer.setScissorTest(true)
      for (const [i, stage] of sides.entries()) {
        const width = i ? w - mid : mid
        renderer.setViewport(i * mid, 0, width, h)
        renderer.setScissor(i * mid, 0, width, h)
        stage.draw(pose)
      }
    } finally {
      renderer.setViewport(oldView)
      renderer.setScissor(oldClip)
      renderer.setScissorTest(clipped)
    }
  }
  return { resize, load, draw, dispose() { for (const stage of sides) stage.dispose() } }
}
