// One articulated body for the hangar, atmospheric flight and other crews.
// Parts are index ranges in the baked local frame. No remote actor shares
// the local pilot's steering pivots.
import * as T from 'three'
import { flightMeshes } from './airformation.js'
import { plateCoordinates, serviceMarks } from './tailcode.js'
import { skidLinkage } from './skidlink.js'
import { fitPressureShell } from './inlay.js'
import { decode } from './keel.js'
import { bowShock, shockGeometry } from './bowshock.js'
import { submesh } from './rotors.js'
import { modelRequest } from './modelrequest.js'

let archive
const clamp = (x) => Math.min(1, Math.max(0, x))
export { skidHeight } from './crust.js'
export function sandpiperMesh() {
  if (archive) return archive
  archive = Promise.all([
    modelRequest(new URL('./media/descent/sandpiper-flight.bin', import.meta.url), (r) =>
      r.arrayBuffer(),
    ).catch(() => null),
    modelRequest(new URL('./media/descent/sandpiper.bin', import.meta.url), (r) => r.arrayBuffer()),
    modelRequest(new URL('./media/descent/sandpiper.json', import.meta.url), (r) => r.json()),
  ])
    .then(([far, bytes, rig]) => {
      // A missing traffic proxy must not prevent the crew taking off.
      // Keep every transponder visible with full detail on a failed read.
      let traffic = []
      if (far) {
        try {
          traffic = flightMeshes(far, rig.flight)
        } catch (error) {
          console.warn('远景舰模无法读取，保留完整舰模', error)
        }
      }
      const { layers } = decode(bytes, null)
      const pieces = []
      let triangles = 0
      for (const part of rig.parts) {
        const group = rig.groups[part.group]
        const pivot = new T.Vector3(...group.pivot)
        const bright = !!part.light
        const [start, n] = part.light || part.steel
        triangles += n / 3
        const geometry = submesh(layers[+bright], start, n, pivot)
        if (!bright && part.group === 'pressureHull') fitPressureShell(geometry)
        plateCoordinates(geometry, part.group)
        pieces.push({ name: part.group, bright, geometry })
      }
      markSnowAccess(pieces, rig.groups)
      for (const g of layers) g.dispose()
      if (triangles !== rig.triangles) throw Error('登陆舰机体数据不符')
      return { rig, pieces, traffic, transfers: serviceMarks(), shock: shockGeometry() }
    })
    .catch((e) => {
      archive = null
      throw e
    })
  return archive
}

// Glazing and hull share the same rest frame. Trace up through the
// actual panes once per assembly, before sharing it between pilots.
// Moving blades, warm actuators and the heated visor stay clear.
export function markSnowAccess(pieces, groups) {
  const roof = new T.Box3(),
    panes = [],
    ray = new T.Ray(new T.Vector3(), new T.Vector3(0, 1, 0)),
    hit = new T.Vector3()
  for (const { geometry, name } of pieces) {
    if (name !== 'windscreen') continue
    const src = geometry.attributes.position
    roof.union(new T.Box3().setFromBufferAttribute(src))
    for (let i = 0; i < geometry.index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((j) =>
        new T.Vector3().fromBufferAttribute(src, geometry.index.getX(i + j)),
      )
      panes.push(new T.Triangle(a, b, c))
    }
  }
  const covered = ({ a, b, c }) => ray.intersectTriangle(a, b, c, false, hit) !== null
  for (const { geometry, bright, name } of pieces) {
    if (bright || name === 'windscreen') continue
    const p = geometry.attributes.position,
      access = new Uint8Array(p.count)
    if (groups[name].motion === 'tilt') access.fill(105)
    if (name === 'pressureHull') {
      access.fill(255)
      for (let i = 0; i < p.count; i++) {
        const pt = ray.origin.fromBufferAttribute(p, i)
        if (
          pt.x < roof.min.x ||
          pt.x > roof.max.x ||
          pt.z < roof.min.z ||
          pt.z > roof.max.z ||
          pt.y > roof.max.y
        )
          continue
        pt.y += 0.003
        if (panes.some(covered)) access[i] = 0
      }
    }
    geometry.setAttribute('snowAccess', new T.BufferAttribute(access, 1, true))
  }
}

// Forward panes have their own seal and a single translucent outer
// skin. Atmospheric colours come from the same frame as the horizon.
export function canopyGlass(sky, inside = { value: false }) {
  const glass = new T.MeshStandardMaterial({
    color: 0x173953,
    roughness: 0.145,
    metalness: 0.36,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    opacity: 0.36,
  })
  glass.forceSinglePass = true
  glass.onBeforeCompile = (s) => {
    s.uniforms.insideCanopy = inside
    s.uniforms.horizon = sky?.mist || { value: new T.Vector3(0.64, 0.72, 0.81) }
    s.uniforms.zenith = sky?.upper || { value: new T.Vector3(0.21, 0.36, 0.53) }
    s.uniforms.showers = sky?.storm || { value: new T.Vector4() }
    s.uniforms.keyDirection = sky?.daylight || { value: new T.Vector3(0, 1, 0) }
    s.uniforms.windTime = sky?.starTime || { value: 0 }
    s.vertexShader =
      'varying vec3 pane;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npane=position;')
    s.fragmentShader =
      `
    uniform bool insideCanopy;
    uniform vec3 horizon,zenith,keyDirection;
    uniform vec4 showers;
    uniform float windTime;
    varying vec3 pane;
    vec3 droplets(vec2 q) {
       vec2 cell=floor(q);
       vec3 salt=fract(vec3(cell.xyx)*vec3(.1031,.1197,.0982));
       salt+=dot(salt,salt.yzx+31.61);
       vec3 mixup=fract((salt.xxy+salt.yzz)*salt.zyx);
       vec2 offset=(fract(q)-.5-(mixup.xy-.5)*.56)*vec2(1.,.85);
       float age=fract(windTime*.114+mixup.z);
       float wet=smoothstep(.0,.28,age)*(1.-smoothstep(.61,1.,age));
       float edge=length(offset)/(.054+.108*mixup.x);
       float bead=(1.-smoothstep(.372,1.,edge))*wet;
       return vec3(9.*offset*bead,bead);
    }
    ` +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 eye=normalize(vViewPosition);
        vec2 paneUV=vec2(pane.x+pane.z*.33,pane.y*1.93+pane.z*.314)*28.;
        float gleam=1.-smoothstep(.54,1.35,length(fwidth(paneUV)));
        vec3 bead=droplets(paneUV)*(showers.z*gleam);
        vec3 axis=normalize(normal+vec3(bead.xy*.56,0.));
        float lean=clamp(dot(eye,axis),0.,1.);
        vec3 lightRay=(vec4(reflect(-eye,axis),0.)*viewMatrix).xyz;
        float upperSide=smoothstep(-.086,.062,lightRay.y);
        float fresnel=.11+.78*pow(1.-lean,3.65);
        vec3 reflection=mix(horizon,zenith,smoothstep(.03,.72,lightRay.y));
        float sun=pow(max(dot(keyDirection,lightRay),0.),122.);
        reflection=reflection*reflection*mix(vec3(.094,.14,.162),vec3(.69,.91,1.),upperSide);
        reflection+=vec3(.81,.63,.45)*sun*(1.-showers.y);
        vec3 tintGlass=mix(vec3(.031,.101,.109),vec3(.109,.069,.091),1.-lean);
        outgoingLight=outgoingLight*.44+reflection*(.4+fresnel*.67)+tintGlass*.21+bead.z*.068;
        diffuseColor.a=clamp(.23+fresnel+bead.z*.26,.27,.96);
        // The inner coating suppresses reflected skylight but leaves
        // illuminated rain on the outside of the pane visible.
        if(insideCanopy) {
          outgoingLight=reflection*.32+vec3(.059,.099,.125)+bead.z*.24;
          diffuseColor.a=.034+fresnel*.067+bead.z*.32;
        }
        #include <opaque_fragment>
      `,
      )
  }
  return glass
}

function alloy(entry, wash, sky, transfers, frost) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.49 })
  material.onBeforeCompile = (p) => {
    p.uniforms.ink = { value: transfers }
    p.uniforms.coating = frost
    p.uniforms.streamAxis = entry.wake
    p.uniforms.shockPower = entry.strength
    p.uniforms.showers = sky?.storm || { value: new T.Vector4(0, 0, 0, 0) }
    p.uniforms.skyTint = sky?.mist || { value: new T.Vector3() }
    p.uniforms.portDeck = wash?.deck || { value: new T.Vector4(0, 0, 0, 0) }
    p.uniforms.portTower = wash?.tower || { value: new T.Vector3() }
    p.uniforms.portHangar = wash?.hangar || { value: new T.Vector3() }
    p.vertexShader =
      'attribute float snowAccess; varying float exposure; varying vec2 transfer;varying vec3 workshop;\n' +
      p.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nworkshop=position;transfer=uv;exposure=snowAccess;',
      )
    p.fragmentShader =
      `uniform vec3 streamAxis;
    uniform float shockPower;
    uniform vec4 showers;
    uniform float coating;
    varying float exposure;
    uniform vec3 skyTint;
    uniform vec4 portDeck;
    uniform vec3 portTower,portHangar;
    uniform sampler2D ink;
    varying vec2 transfer;
    varying vec3 workshop;
    float speckle(vec3 p){
      p=fract(p*.1031);p+=dot(p,p.yxz+33.33);
      return fract((p.x+p.y)*p.z);
    }
    float drift(vec2 p){
       vec2 base=floor(p),r=fract(p);
       r=r*r*(3.-2.*r);
       return mix(mix(speckle(vec3(base,.67)),speckle(vec3(base+vec2(1.,0.),.67)),r.x),
                  mix(speckle(vec3(base+vec2(0.,1.),.67)),speckle(vec3(base+1.,.67)),r.x),r.y);
    }
    ` + p.fragmentShader
    p.fragmentShader = p.fragmentShader.replace(
      '#include <color_fragment>',
      `
    #include <color_fragment>
    vec3 key=workshop*vec3(1.91,2.07,1.48);
    vec3 blade=abs(normalize(cross(dFdx(workshop),dFdy(workshop))));
    vec2 cells=blade.y>max(blade.x,blade.z)?key.xz:blade.z>blade.x?key.xy:key.zy;
    float aa=clamp(length(fwidth(cells)),.002,1.);
    float row=floor(cells.y+.015);
    cells.x+=floor(4.*speckle(vec3(1.,row,.725)))*.25;
    vec2 tile=floor(cells);
    vec2 grid=abs(fract(cells+.5)-.5);
    float bevel=min(grid.x,grid.y);
    float stamp=step(.0001,transfer.x);
    float lines=(1.-smoothstep(.0,.004+aa*.46,bevel))*(1.-smoothstep(.01,.196,aa))*(1.-stamp);
    float paint=speckle(vec3(tile,1.));
    vec2 bolt=grid-vec2(.027,.019);
    float stud=1.-smoothstep(.003,.004+aa*.36,length(bolt));
    lines+=stud*max(0.,1.-aa*47.)*(1.-stamp);
    float detail=(1.-smoothstep(.002,.021,aa));
    float abrasion=mix(.5,speckle(floor(workshop*vec3(317.,299.,170.))),detail);
    vec4 printInk=texture2D(ink,transfer);
    diffuseColor.rgb=mix(diffuseColor.rgb, printInk.rgb,printInk.a*stamp);
    // Wet paint reflects the open sky. Drain the sides faster and let
    // the airflow scour the underside and the hot jet panels.
    float film=showers.x*(.34+.57*blade.y+.09*paint);
    diffuseColor.rgb*=1.-.139*film;
    diffuseColor.rgb*=.969+paint*.037+abrasion*.031-lines*.226;
    diffuseColor.rgb+=vec3(.015,.021,.03)*(1.-blade.y)*smoothstep(.0,.8,paint);
    `,
    )
    p.fragmentShader = p.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      // Wet snow gathers along seams and on the upper plates. Keep
      // engine collars, illuminated details and hot nozzles clear.
      if(coating>.001 && exposure>.001){
         float upward=dot(normal,viewMatrix[1].xyz);
         float clean=smoothstep(.37,.953,upward);
         float dirt=paint*.44+.36*abrasion+.20*speckle(vec3(tile,32.));
         float cooler=1.-smoothstep(3.2,4.12,workshop.z);
         vec2 q=workshop.xz*vec2(6.4,4.7);
         float grain=mix(.5,drift(q*6.3+vec2(0.,.71)),1.-smoothstep(.019,.067,aa));
         float heaps=drift(q)*.63+grain*.37;
         float depth=coating*exposure*cooler*clean;
         float ice=smoothstep(.247,1.09,depth*(.824+.86*(heaps-.5)+.45*(dirt-.48)+.37*lines-.26*stamp));
         vec3 powder=vec3(.498,.567,.665)*(.89+.163*abrasion);
         diffuseColor.rgb=mix(diffuseColor.rgb,powder,ice);
         roughnessFactor=mix(roughnessFactor,.82,ice);
         metalnessFactor*=1.-ice;
      }
      `,
    )
    p.fragmentShader = p.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      if(portDeck.w>0.){
        // The landing disk is an extended source. A bright edge on a
        // turning nacelle or skid belongs to the field, not the camera.
        vec3 toDeck=(viewMatrix*vec4(portDeck.xyz,1.)).xyz+vViewPosition;
        vec3 toTower=(viewMatrix*vec4(portTower,1.)).xyz+vViewPosition;
        vec3 toHangar=(viewMatrix*vec4(portHangar,1.)).xyz+vViewPosition;
        vec3 eye=normalize(vViewPosition);
        float dist2=dot(toDeck,toDeck);
        vec3 up=viewMatrix[1].xyz;
        float facing=clamp(.37-.63*dot(up,normal),0.,1.);
        float plate=facing*980./(dist2+950.);
        vec3 bounced=vec3(.21,.37,.49)*plate;
        vec3 cold=normalize(toTower);
        vec3 warm=normalize(toHangar);
        float c=clamp(dot(cold,normal),0.,1.);
        float w=clamp(dot(warm,normal),0.,1.);
        vec3 lustre=reflect(-eye,normal);
        vec3 rimLight=vec3(.43,.76,1.)*min(1.,5200./(350.+dot(toTower,toTower)));
        vec3 fillLight=vec3(1.,.69,.37)*min(1.,3500./(350.+dot(toHangar,toHangar)));
        vec3 soft=diffuseColor.rgb*(bounced+rimLight*c*.73+fillLight*w*.49);
        vec3 spec=rimLight*pow(max(.0,dot(cold,lustre)),21.)+fillLight*pow(max(.0,dot(warm,lustre)),19.);
        totalEmissiveRadiance+=portDeck.w*(1.-smoothstep(6400.,40000.,dist2))*(soft+spec*.22);
      }
      if(film>.001){
         vec3 eye=normalize(vViewPosition);
         vec3 direction=(vec4(reflect(-eye,normal),0.)*viewMatrix).xyz;
         float incidence=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
         float sky=smoothstep(-.13,.67,direction.y);
         totalEmissiveRadiance+=skyTint*skyTint*film*sky*(.053+.25*incidence);
      }
      if(shockPower>0.){
         vec3 gas=(viewMatrix*vec4(streamAxis,0.)).xyz;
         float front=max(0.,-dot(normal,gas));
         float grazing=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
         float reflection=.014+.56*front*front+.26*grazing+.034*(1.-blade.y);
         totalEmissiveRadiance+=vec3(1.,.235,.047)*shockPower*reflection;
      }
      `,
    )
    p.fragmentShader = p.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
    #include <roughnessmap_fragment>
    roughnessFactor=mix(clamp(.37+.12*paint+.105*lines,.25,.83),.165,film);
    `,
    )
  }
  return material
}
function jet(burn = { value: 0 }) {
  const mat = new T.ShaderMaterial({
    uniforms: { burn, power: { value: 1 }, time: { value: 0 } },
    depthWrite: false,
    blending: T.AdditiveBlending,
    transparent: true,
    side: T.DoubleSide,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 samplePoint;
      void main(){
        samplePoint=position.xy;
        vec4 origin=modelViewMatrix*vec4(0,0,0,1);
        vec4 end=modelViewMatrix*vec4(0,0,1,1);
        vec3 v=normalize(end.xyz-origin.xyz);
        vec3 ortho=cross(v,normalize(origin.xyz));
        vec3 side=length(ortho)>.001?normalize(ortho):vec3(1,0,0);
        vec3 offset=side*position.x*length(modelViewMatrix[0].xyz)+(end.xyz-origin.xyz)*position.y;
        gl_Position=projectionMatrix*vec4(origin.xyz+offset,1.);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
    #include <common>
    #include <logdepthbuf_pars_fragment>
    varying vec2 samplePoint;
    uniform float power,time,burn;
    void main(){
      #include <logdepthbuf_fragment>
      float along=samplePoint.y,side=abs(samplePoint.x);
      float breadth=.24+.34*(1.-along)+.048*sin(along*25.+time*5.);
      float wake=exp(-4.*side*side/(breadth*breadth));
      float fringe=exp(-10.*side*side);
      float shock=pow(.5+.5*sin(29.*along+sin(time*13.)),4.);
      float fade=pow(max(0.,1.-along),1.7);
      vec3 c=vec3(.09,.37,.96)*fringe+vec3(.46,.98,1.1)*(1.+shock*.55)*wake;
      // Expansion and compression lobes stay attached to the exit.
      if(burn>.001){
        float s=along*(1.+.029*sin(time*4.));
        float diamonds=cos(s*(52.-15.*s)-.32*sin(time*11.));
        float throat=.184+.052*diamonds*(1.-s);
        float ripple=sin(side*73.+s*21.-time*24.)*sin(s*39.-time*14.);
        float r=side*(1.+.21*s*ripple);
        float halo=exp(-9.*r*r);
        float strands=.19*sin(45.*r+2.*sin(3.*s-time*5.)-s*7.);
        float tips=cos(30.*s-16.*r-time*27.);
        float stream=exp(-1.7*r*r/(throat*throat));
        float shocks=pow(max(0.,diamonds),1.4)*exp(-162.*r*r);
        vec3 flame=vec3(.021,.158,.66)*halo*(.91+strands+tips*.05)
                  +vec3(.18,.66,1.)*stream*(1.39+.14*ripple)
                  +vec3(.68,.73,.55)*shocks;
        c=mix(c,flame,burn);
        fade=mix(fade,(1.-smoothstep(.04,.967,s))*(1.-s*.48),burn);
      }
      gl_FragColor=vec4(c,fade*power);
      #include <colorspace_fragment>
    }`,
  })
  mat.forceSinglePass = true
  return mat
}
export function sandpiper({ rig, pieces, shock, transfers }, chart, grain, wash, sky) {
  const node = new T.Group()
  node.scale.setScalar(rig.scale)
  const entry = bowShock(node, shock, chart, grain)
  const frost = { value: 0 }
  const steel = alloy(entry, wash, sky, transfers, frost),
    light = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const liftLights = light.clone()
  const inCabin = { value: false }
  const glass = canopyGlass(sky, inCabin)
  const boost = { value: 0.03 }
  light.onBeforeCompile = (p) => {
    p.uniforms.exhaustGlow = boost
    p.vertexShader =
      'uniform float exhaustGlow;\n' +
      p.vertexShader.replace(
        '#include <color_vertex>',
        `
      #include <color_vertex>
      vec2 axis=vec2(abs(position.x)-1.37,position.y-.375);
      if(position.z>3.8 && dot(axis,axis)<.73) vColor.rgb*=exhaustGlow;
    `,
      )
  }
  const joints = {}
  for (const [name, info] of Object.entries(rig.groups)) {
    const o = new T.Group()
    o.name = name
    o.position.fromArray(info.pivot)
    if (info.motion === 'rotor') {
      const parent = joints[name.slice(0, -4)]
      o.position.sub(parent.position)
      parent.add(o)
    } else node.add(o)
    joints[name] = o
  }
  for (const { geometry, bright, name } of pieces) {
    const glazing = name === 'windscreen'
    const mesh = new T.Mesh(
      geometry,
      glazing ? glass : bright ? (name === 'pressureHull' ? light : liftLights) : steel,
    )
    mesh.castShadow = !bright && !glazing
    mesh.receiveShadow = !bright
    joints[name].add(mesh)
  }
  const undercarriage = skidLinkage(rig.groups, joints)
  const burn = { value: 0 }
  const hot = jet(burn),
    lift = jet()
  const flare = new T.PlaneGeometry(2, 1).translate(0, 0.5, 0)
  const jets = []
  function motor(parent, x, y, z, size, mat) {
    const mesh = new T.Mesh(flare, mat)
    mesh.position.set(x, y, z)
    mesh.frustumCulled = false
    mesh.renderOrder = 7
    parent.add(mesh)
    jets.push({ mesh, size, main: mat === hot })
  }
  for (const s of [-1, 1]) motor(node, s * 1.37, 0.375, 4.55, 0.81, hot)
  for (const [name, info] of Object.entries(rig.groups)) {
    if (info.motion !== 'tilt') continue
    const r = name.startsWith('lead') ? 0.606 : 0.825
    motor(joints[name], 0, 0, r * 0.916, r, lift)
  }
  let last = 0,
    phase = 0
  function update(time, gear, tilt, thrust, power, bank = 0, state) {
    entry.update(state, time)
    const dt = Math.max(0, Math.min(0.1, time - last))
    if (state && sky?.flurry) {
      // Decay under relative airflow or engine heat. The cockpit
      // glass is heated separately and never receives this layer.
      const washout = clamp((Math.hypot(state.groundSpeed || 0, state.vs || 0) - 2.5) / 66)
      const weather = sky.flurry.value
      const cold = clamp((state.height - weather.x + 46) / 92)
      const settling = cold * weather.y * (1 - washout) * clamp(1 - 0.38 * power - 0.42 * thrust)
      const rate =
        settling > frost.value
          ? 0.093 + 0.128 * weather.z
          : 0.083 + (1 - cold) * 0.32 + washout * 1.7 + thrust
      frost.value += (settling - frost.value) * (1 - Math.exp(-dt * rate))
    }
    phase = (phase + dt * (power * 22 + thrust * 15)) % (Math.PI * 2)
    if (state?.phase === 'air' || state?.phase === 'orbit') {
      const demand = state.boost ? 1 : 0
      burn.value += (demand - burn.value) * (1 - Math.exp(-dt * 15))
    } else burn.value = 0
    last = time
    boost.value = 0.016 + 1.54 * thrust + 1.79 * burn.value
    liftLights.color.setScalar(0.025 + power * 1.35 + thrust * 0.23)
    hot.uniforms.power.value = 0.95 * thrust
    lift.uniforms.power.value = 0.73 * power
    hot.uniforms.time.value = lift.uniforms.time.value = time
    undercarriage(gear)
    for (const [name, o] of Object.entries(joints)) {
      const { motion, pivot } = rig.groups[name]
      const side = Math.sign(pivot[0])
      if (motion === 'tilt') {
        o.rotation.x = clamp(tilt) * Math.PI * 0.5 + side * bank * 0.155
      } else if (motion === 'rotor') o.rotation.z = phase * side
    }
    for (const { mesh, size, main } of jets) {
      const u = main ? thrust : power
      mesh.visible = u > 0.012
      const thrustLength = main ? 3.23 + 9.8 * burn.value : 1.78
      mesh.scale.set(
        size * 2,
        size * 2,
        size * (0.9 + u * thrustLength) * (0.96 + 0.04 * Math.cos(time * 37)),
      )
    }
  }
  update(0, 1, 1, 0, 0)
  return {
    node,
    inCabin,
    joints,
    update,
    dispose() {
      entry.dispose()
      steel.dispose()
      light.dispose()
      liftLights.dispose()
      glass.dispose()
      flare.dispose()
      lift.dispose()
      hot.dispose()
      // All live vehicles can reference one decoded assembly. Geometry
      // is released by the renderer which owns this scene.
    },
  }
}
