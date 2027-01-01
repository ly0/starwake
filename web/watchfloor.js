import * as T from 'three'
import { skyTexture } from './skytexture.js'
import { castingGeometry, unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'
import { watchPlan } from './galleryframe.js'
import { bridgeLighting } from './watchlight.js'
import { deskShadows } from './watchshadow.js'
import { watchCrew } from './watchcrew.js'
import { deckContact, watchBeams } from './watchair.js'

const assets = {
  seat: 1,
  console: 1,
  operator: 1,
  officer: 1,
  headset: 1,
  comms: 1,
  commsTie: 1,
  avionics: 1,
  seatFar: 1,
  consoleFar: 1,
  avionicsFar: 1,
  operatorFar: 1,
  officerFar: 1,
  headsetFar: 1,
  commsFar: 1,
}
export function watchEquipment(data) {
  return unpackCastings(data, assets)
}
let kit
function equipment() {
  if (!kit)
    kit = modelRequest(new URL('./media/watchfloor.bin', import.meta.url), async (response) =>
      watchEquipment(await response.arrayBuffer()),
    ).catch((error) => {
      kit = null
      throw error
    })
  return kit
}

function frameMesh(parts, material, rolled = false) {
  const geo = rolled ? new T.CylinderGeometry(0.5, 0.5, 1, 16) : new T.BoxGeometry(1, 1, 1)
  const flags = new Float32Array(parts.length * 2)
  const layer = new T.InstancedMesh(geo, material, parts.length)
  layer.name = rolled ? 'Deck fittings' : 'Command galleries'
  const colour = new T.Color()
  parts.forEach(({ placement, paint, mode }, i) => {
    layer.setMatrixAt(i, placement)
    layer.setColorAt(i, colour.setHex(paint))
    flags[2 * i] = mode
    flags[2 * i + 1] = rolled ? 3 : 0
  })
  geo.setAttribute('plate', new T.InstancedBufferAttribute(flags, 2))
  return layer
}

// Diffraction around the narrow working lights. Each emitter has a
// world-space position and vanishes behind beams and seated personnel.
function scatter(plan, casualty) {
  const data = new Float32Array(plan.glows.length * 4)
  const geo = new T.PlaneGeometry(1, 1)
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    uniforms: { casualty },
    vertexShader: `
    uniform vec4 casualty;
    attribute vec4 dimensions;
    varying vec4 energy;
    varying vec2 wh,offset;
    void main(){
      vec4 p=viewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
      wh=dimensions.xy;
      offset=position.xy*dimensions.z;
      p.xy+=offset*vec2(1.85,1.);
      energy=vec4(instanceColor,dimensions.w);
      energy.rgb=mix(energy.rgb,vec3(1.,.081,.015)*(.23+1.36*casualty.z),casualty.x);
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader: `
    varying vec4 energy;
    varying vec2 wh,offset;
    void main(){
      vec2 q=vec2(max(0.,abs(offset.x)*1.85-wh.x*.46),offset.y);
      float d=length(q)/max(.035,wh.y);
      float wide=exp(-.28*d), tight=exp(-d);
      float a=energy.w*(.41*wide+1.58*tight);
      gl_FragColor=vec4(energy.rgb,a);
    }`,
  })
  const layer = new T.InstancedMesh(geo, material, plan.glows.length)
  layer.raycast = () => {}
  const transform = new T.Matrix4(),
    colour = new T.Color()
  plan.glows.forEach(({ x, y, z, w, h, paint, amount }, i) => {
    layer.setMatrixAt(i, transform.makeTranslation(x, y, z))
    layer.setColorAt(i, colour.setHex(paint))
    data.set([w, h, w * 0.92 + 1.71, amount], i * 4)
  })
  geo.setAttribute('dimensions', new T.InstancedBufferAttribute(data, 4))
  layer.name = 'Watch lights'
  layer.frustumCulled = false
  return layer
}

// Detailed suit and control surfaces near the pilot. Distant galleries
// retain the same joints, stance and duty without drawing every stitch.
function posts(stations, material, stock, people) {
  const groups = new Map()
  let who = 0
  function add(key, near, matrix, duty) {
    const name = near ? key : key + 'Far'
    if (!groups.has(name)) groups.set(name, { name, near, poses: [], duties: [] })
    const group = groups.get(name)
    group.poses.push(matrix)
    group.duties.push(...duty)
  }
  for (const post of stations) {
    const { kind, x, y, z, yaw } = post
    const matrix = new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z)
    if (kind === 'operator' || kind === 'officer') {
      const person = people[who++]
      const duty = [person.row + 1, person.officer ? 2 : 1, person.seed]
      add(kind, person.near, matrix, duty)
      const head = person.officer ? (person.near && person.seed < 0.46 ? 'commsTie' : 'comms') : 'headset'
      add(head, person.near, matrix, duty)
    } else {
      const seed = Math.abs((x * 0.557 + z * 0.631) % 1)
      add(kind, Math.hypot(x, y, z) < 14, matrix, [0, kind === 'seat' ? 3 : kind === 'console' ? 4 : 5, seed])
    }
  }
  const result = []
  for (const { name, near, poses, duties } of groups.values()) {
    const part = stock.get(name)
    const geometry = castingGeometry(part)
    if (near) {
      // Stable partition on whole faces. The same GPU index buffer can
      // omit the smallest details without rebuilding the cabin.
      const { index, code } = part
      const ordered = new Uint16Array(index.length)
      let at = 0
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < index.length; i += 3) {
          if (Number(code[index[i] * 2 + 1] >= 512) !== pass) continue
          ordered[at++] = index[i]
          ordered[at++] = index[i + 1]
          ordered[at++] = index[i + 2]
        }
        if (!pass) geometry.userData.basic = at
      }
      geometry.setIndex(new T.BufferAttribute(ordered, 1))
    }
    geometry.setAttribute('duty', new T.InstancedBufferAttribute(new Float32Array(duties), 3))
    const mesh = new T.InstancedMesh(geometry, material, poses.length)
    mesh.name = 'Watch ' + name
    poses.forEach((m, i) => mesh.setMatrixAt(i, m))
    // The head is modelled at the neck origin. Include its raised
    // position and the full width of the officer's stride.
    mesh.computeBoundingSphere()
    mesh.boundingSphere.radius += 2
    result.push(mesh)
  }
  return result
}

// A low, three-dimensional repeater of the contacts already reported on
// the pilot's own scope. Keep the helmet glass clear of floating symbols.
function plot(scene, plan, { time: clock, action, casualty }) {
  const { table, radius, floor } = plan
  const base = new T.Mesh(
    new T.CircleGeometry(radius, 64),
    new T.ShaderMaterial({
      vertexShader: `
      varying vec2 xy;
      void main(){
        xy=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 xy;
      uniform float time,action;
      uniform vec4 casualty;
      float band(float d,float w){
        float scale=fwidth(d);
        return 1.-smoothstep(max(0.,w-scale*.5),w+scale,abs(d));
      }
      void main(){
        float r=length(xy);
        float bearing=atan(xy.y,xy.x);
        float sweep=mod(bearing-time*.44,6.2831853);
        float arc=exp2(-3.85*sweep)*smoothstep(.06,.25,r);
        float dash=step(.19,fract(bearing*14.0056));
        float outer=band(r-.808,.0013)+band(r-.781,.001)*dash;
        float reticle=band(r-.177,.0018)+band(r-.386,.001)+band(r-.591,.0015);
        float crosshair=band(min(abs(xy.x),abs(xy.y)),.0008);
        vec2 xyGrid=abs(fract(xy*7.+.5)-.5);
        float grid=band(min(xyGrid.x,xyGrid.y),.011);
        float graduations=step(.88,r)*step(r,.932)*smoothstep(.78,1.,cos(bearing*144.));
        float heavy=step(.818,r)*step(r,.948)*smoothstep(.985,1.,cos(bearing*24.));
        float line=reticle*.204+crosshair*.23+grid*.056+outer*.433+graduations*.51;
        float index=band(r-.866,.006)*step(.6,cos(4.*bearing))*step(.24,fract(bearing*5.73));
        float plate=band(r-.936,.02)*step(.09,fract(bearing*3.81972));
        vec3 colour=vec3(.003,.026,.051)+vec3(.037,.53,.87)*(line+arc*.23+plate*.16);
        colour+=vec3(.47,.92,1.)*(heavy*.454+band(r-.058,.006)*.58);
        colour+=mix(vec3(.99,.454,.066),vec3(1.,.113,.024),action)*index*.94;
        colour+=vec3(.07,.33,.51)*exp2(-3.9*r);
        colour=mix(colour,vec3(.003,.006,.009)+vec3(.32,.027,.012)*outer*casualty.z,casualty.y);
        gl_FragColor=vec4(colour,1.);
        #include <colorspace_fragment>
      }`,
      uniforms: { time: clock, action, casualty },
    }),
  )
  base.rotation.x = -Math.PI / 2
  base.position.set(0, floor + 0.077, -table)
  base.name = 'Command repeater'
  const limit = 192
  const points = new T.BufferGeometry()
  const stars = new T.BufferAttribute(new Float32Array(limit * 3), 3).setUsage(T.DynamicDrawUsage)
  const accents = new T.BufferAttribute(new Float32Array(limit), 1).setUsage(T.DynamicDrawUsage)
  points.setAttribute('position', stars)
  points.setAttribute('accent', accents)
  const contacts = new T.Points(
    points,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { pixels: { value: 1 } },
      vertexShader: `
      attribute float accent;
      varying float mark;
      uniform float pixels;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        mark=accent;
        gl_PointSize=clamp(pixels*(1.+1.74*step(.5,mark))/max(.1,-p.z),2.4,58.);
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying float mark;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float d=length(p);
        float a=exp(-22.*d*d)*.49+exp(-165.*d*d);
        if(mark>.5&&mark<1.5){
          float m=max(abs(p.x),abs(p.y));
          a+=.93*step(.22,min(abs(p.x),abs(p.y)))*(1.-smoothstep(.018,.061,abs(m-.343)));
        }
        vec3 tint=mark<-.5?vec3(1.,.24,.09):mix(vec3(.17,.8,1.),vec3(1.,.71,.15),mark);
        if(mark>1.5)tint=vec3(.05,1.,.395);
        gl_FragColor=vec4(tint,a);
      }`,
    }),
  )
  contacts.name = 'Watch contacts'
  contacts.raycast = () => {}
  contacts.frustumCulled = false
  contacts.position.copy(base.position)
  scene.add(base, contacts)
  // Trace a faint column of light only above the map. The expanding
  // radius keeps the contacts legible without obscuring the view outside.
  const mist = new T.Mesh(
    new T.CylinderGeometry(radius * 0.58, radius, 1, 48, 1, false),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { time: clock, radius: { value: radius } },
      vertexShader: `
        uniform float radius;
        varying vec3 v,aim;
        void main(){
          vec3 start=(vec4(-modelViewMatrix[3].xyz,1.)*modelViewMatrix).xyz;
          v=position;
          aim=normalize(position-start);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform float radius,time;
        varying vec3 v,aim;
        void main(){
          vec3 p=v;
          float power=0.;
          for(int i=0;i<8;i++){
            float h=p.y+.5;
            vec2 q=p.xz/radius;
            float r=length(q);
            float glow=exp2(-4.66*h)*(1.-smoothstep(.64,1.,r+h*.37));
            float beam=pow(max(0.,dot(q,vec2(cos(time*.4),-sin(time*.4)))),8.);
            power+=glow*(.54+smoothstep(.975,1.,cos(32.*r))*.09+beam);
            p+=aim*radius*.24;
          }
          gl_FragColor=vec4(vec3(.058,.69,1.),power*.029);
        }`,
    }),
  )
  mist.name = 'Projection well'
  mist.position.copy(base.position)
  mist.position.y += 0.5
  mist.raycast = () => {}
  scene.add(mist)
  const stems = new T.BufferGeometry()
  const heightLines = new T.BufferAttribute(new Float32Array(limit * 6), 3).setUsage(T.DynamicDrawUsage)
  const colours = new T.BufferAttribute(new Uint8Array(limit * 6), 3, true).setUsage(T.DynamicDrawUsage)
  stems.setAttribute('position', heightLines)
  stems.setAttribute('color', colours)
  const trace = new T.LineSegments(
    stems,
    new T.LineBasicMaterial({
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      opacity: 0.32,
      blending: T.AdditiveBlending,
    }),
  )
  trace.name = 'Watch altitudes'
  trace.frustumCulled = false
  trace.raycast = () => {}
  trace.position.copy(base.position)
  scene.add(trace)
  const relative = new T.Vector3(),
    inverse = new T.Quaternion()
  function update(renderer, camera, state, ship, actors) {
    // A repeater has no independent contact list. Powering it down
    // leaves the actual radar, its picks and all targets intact.
    contacts.visible = casualty.value.y < 0.46
    if (!contacts.visible) {
      trace.visible = mist.visible = false
      points.setDrawRange(0, 0)
      return
    }
    let count = 0
    inverse.copy(ship.quaternion).invert()
    for (const e of state.entities) {
      if (!Number.isFinite(e.distance) || e.distance < 0 || e.id === state.id) continue
      const selected = e.id === state.selected
      if (e.distance > 80 && !selected && e.kind !== 'pilot') continue
      const own = state.observation && e.kind === 'pilot'
      const obj = own ? state.home : actors.get(e.id)?.obj
      if (!obj?.visible) continue
      relative.subVectors(obj.position, ship.position).applyQuaternion(inverse)
      const r = Math.min(1, Math.log1p(e.distance) / Math.log(81))
      relative.normalize().multiplyScalar(radius * 0.91 * r)
      const x = relative.z,
        y = 0.21 + radius * 0.21 + relative.y * 0.221,
        z = -relative.x
      const hot = e.kind === 'pirate'
      stars.setXYZ(count, x, y, z)
      accents.setX(count, own ? 2 : selected ? 1 : hot ? -1 : 0)
      const end = count * 2
      heightLines.setXYZ(end, x, 0, z)
      heightLines.setXYZ(end + 1, x, y, z)
      colours.setXYZ(end, 0.01, 0.04, 0.06)
      colours.setXYZ(
        end + 1,
        hot || selected ? 1 : 0.07,
        selected ? 0.66 : hot ? 0.19 : 0.63,
        hot || selected ? 0.08 : 0.79,
      )
      if (++count === limit) break
    }
    mist.visible = trace.visible = !state.saver && count > 0
    if (trace.visible) {
      stems.setDrawRange(0, count * 2)
      heightLines.needsUpdate = colours.needsUpdate = true
    }
    points.setDrawRange(0, count)
    contacts.material.uniforms.pixels.value =
      0.068 * renderer.domElement.height * camera.projectionMatrix.elements[5]
    stars.needsUpdate = accents.needsUpdate = true
  }
  return update
}

export function watchFloor(scene, tier, fire, grain) {
  const quiet = matchMedia('(prefers-reduced-motion: reduce)')
  const plan = watchPlan(tier)
  const crew = watchCrew(plan.stations)
  const shadow = deskShadows(crew.poses)
  const lighting = bridgeLighting({ ...fire, ...shadow.uniforms }, plan, grain, crew.poses)
  const steel = lighting.material(false)
  const frame = frameMesh(plan.blocks, steel)
  const beams = watchBeams(plan, steel.uniforms.time, grain, fire.casualty)
  scene.add(
    frame,
    frameMesh(plan.tubes, steel, true),
    scatter(plan, fire.casualty),
    beams,
    deckContact(plan, crew.people, crew.poses),
  )
  const table = plot(scene, plan, steel.uniforms)
  // Decode the WebP off the rendering thread. Keep only one map per
  // installed deck and close the bitmap even if the ship changed mid-load.
  let lightmap,
    finish,
    retired = false
  let transfer, resident
  function diffuse(small, renderer) {
    const name = 'bridge/watch' + plan.depth + (small ? '-low' : '')
    return new Promise((resolve) => {
      finish = (map) => {
        if (map && !retired) lighting.bake(map)
        finish = null
        resolve(map)
      }
      // Upload the full 6K environment in row groups, at most one per
      // display frame. Bind it only after the entire mip chain exists.
      function ready(source) {
        if (
          small ||
          typeof ImageBitmap === 'undefined' ||
          !(source.image instanceof ImageBitmap) ||
          !renderer.copyTextureToTexture
        )
          return finish(source)
        const { width, height } = source.image
        const slab = new T.Box2(new T.Vector2(), new T.Vector2(width, 0))
        const at = new T.Vector2()
        resident = new T.Texture(source.image)
        resident.flipY = source.flipY
        resident.wrapS = T.RepeatWrapping
        resident.colorSpace = T.SRGBColorSpace
        resident.anisotropy = source.anisotropy
        // Reserve storage without the synchronous full ImageBitmap upload.
        // Keep the same pixels for context restoration after streaming.
        resident.source.dataReady = false
        resident.mipmapsAutoUpdate = false
        resident.needsUpdate = true
        function upload() {
          if (retired) return
          try {
            if (!at.y) renderer.initTexture(resident)
            slab.min.y = at.y
            slab.max.y = Math.min(at.y + 96, height)
            resident.mipmapsAutoUpdate = slab.max.y === height
            renderer.copyTextureToTexture(source, resident, slab, at)
            at.y = slab.max.y
            if (at.y === height) {
              resident.source.dataReady = true
              return finish(resident)
            }
            transfer = requestAnimationFrame(upload)
          } catch {
            resident.dispose()
            resident = null
            finish(source)
          }
        }
        transfer = requestAnimationFrame(upload)
      }
      lightmap = skyTexture(name, true, ready, () => finish())
    })
  }

  let fittings = [],
    saving
  const tools = equipment()
    .then((data) => {
      if (retired) return []
      const models = posts(plan.stations, lighting.material(true), data, crew.people)
      fittings = models.filter((m) => m.geometry.userData.basic)
      saving = undefined
      shadow.install(models)
      scene.add(...models)
      return models
    })
    .catch(() => [])
  return {
    plan,
    tools,
    diffuse,
    dispose() {
      retired = true
      lighting.dispose()
      shadow.dispose()
      crew.dispose()
      cancelAnimationFrame(transfer)
      resident?.dispose()
      lightmap?.dispose()
      finish?.()
    },
    update(renderer, cam, seat, state, ship, actors, t, sun) {
      if (saving !== !!state.saver) {
        saving = !!state.saver
        for (const { geometry } of fittings)
          geometry.setDrawRange(0, saving ? geometry.userData.basic : Infinity)
      }
      beams.visible = !state.saver && fire.casualty.value.y < 0.75
      const alert = crew.update(state, t, quiet.matches, seat.shock)
      shadow.update(renderer, t, state.saver, quiet.matches)
      lighting.update(cam, seat, state.saver || quiet.matches ? 0 : t, sun, alert)
      table(renderer, cam, state, ship, actors)
    },
  }
}
