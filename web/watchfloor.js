import * as T from 'three'
import { skyTexture } from './skytexture.js'
import { castingGeometry, unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'
import { watchPlan } from './galleryframe.js'
import { bridgeLighting } from './watchlight.js'

const assets = { seat: 1, console: 1, operator: 1, officer: 1, headset: 1, avionics: 1 }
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

function frameMesh(plan, material) {
  const geo = new T.BoxGeometry(1, 1, 1)
  const flags = new Float32Array(plan.blocks.length * 2)
  const layer = new T.InstancedMesh(geo, material, plan.blocks.length)
  layer.name = 'Command galleries'
  const colour = new T.Color()
  plan.blocks.forEach(({ placement, paint, mode }, i) => {
    layer.setMatrixAt(i, placement)
    layer.setColorAt(i, colour.setHex(paint))
    flags[2 * i] = mode
  })
  geo.setAttribute('plate', new T.InstancedBufferAttribute(flags, 2))
  return layer
}

// Diffraction around the narrow working lights. Each emitter has a
// world-space position and vanishes behind beams and seated personnel.
function scatter(plan) {
  const data = new Float32Array(plan.glows.length * 4)
  const geo = new T.PlaneGeometry(1, 1)
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    vertexShader: `
    attribute vec4 dimensions;
    varying vec4 energy;
    varying vec2 wh,offset;
    void main(){
      vec4 p=viewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
      wh=dimensions.xy;
      offset=position.xy*dimensions.z;
      p.xy+=offset*vec2(1.85,1.);
      energy=vec4(instanceColor,dimensions.w);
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

function posts(stations, material, stock) {
  const matrices = {}
  const posesByJob = { operator: [], officer: [], headset: [] }
  for (const key of Object.keys(assets)) matrices[key] = []
  for (const post of stations) {
    const { kind, x, y, z, yaw, variation } = post
    const m = new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z)
    matrices[kind].push(m)
    if (kind === 'operator' || kind === 'officer') {
      const neck = kind === 'operator' ? 1.093 : 1.562
      const phase = variation + x * 3.109 + z * 1.325
      posesByJob[kind].push(phase, neck, 0)
      posesByJob.headset.push(phase, neck, 1)
      const head = new T.Matrix4().makeRotationY(Math.sin(variation) * 0.32)
      head.setPosition(0, neck, -0.055)
      matrices.headset.push(head.premultiply(m))
    }
  }
  const result = []
  for (const [key, poses] of Object.entries(matrices)) {
    if (!poses.length) continue
    const geometry = castingGeometry(stock.get(key))
    const job = posesByJob[key]
    const duty = job ? new Float32Array(job) : new Float32Array(3 * poses.length)
    geometry.setAttribute('duty', new T.InstancedBufferAttribute(duty, 3))
    const mesh = new T.InstancedMesh(geometry, material, poses.length)
    mesh.name = 'Watch ' + key
    poses.forEach((m, i) => mesh.setMatrixAt(i, m))
    result.push(mesh)
  }
  return result
}

// A low, three-dimensional repeater of the contacts already reported on
// the pilot's own scope. Keep the helmet glass clear of floating symbols.
function plot(scene, plan, clock) {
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
      uniform float time;
      void main(){
        float d=length(xy);
        float bearing=atan(xy.y,xy.x);
        float arc=pow(max(0.,cos(bearing-time*.4)),14.);
        float scale=step(.51,d)*max(0.,sin(96.*bearing))*.18;
        float rings=pow(max(0.,cos(26.*d)),18.)*.177;
        float light=rings+scale+.20+arc*.26;
        gl_FragColor=vec4(vec3(.14,.84,1.)*light,1.);
        #include <colorspace_fragment>
      }`,
      uniforms: { time: clock },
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
        gl_PointSize=clamp(pixels*(1.+1.07*max(0.,mark))/max(.1,-p.z),2.4,58.);
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying float mark;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float a=exp(-22.*dot(p,p))*.42+exp(-165.*dot(p,p));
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
          gl_FragColor=vec4(vec3(.058,.79,1.),power*.038);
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
  const lighting = bridgeLighting(fire, plan, grain)
  const steel = lighting.material(false)
  const frame = frameMesh(plan, steel)
  scene.add(frame, scatter(plan))
  const table = plot(scene, plan, steel.uniforms.time)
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

  const tools = equipment()
    .then((data) => {
      if (retired) return []
      const crew = posts(plan.stations, lighting.material(true), data)
      scene.add(...crew)
      return crew
    })
    .catch(() => [])
  return {
    tools,
    diffuse,
    dispose() {
      retired = true
      cancelAnimationFrame(transfer)
      resident?.dispose()
      lightmap?.dispose()
      finish?.()
    },
    update(renderer, cam, seat, state, ship, actors, t, sun) {
      lighting.update(cam, seat, state.saver || quiet.matches ? 0 : t, sun)
      table(renderer, cam, state, ship, actors)
    },
  }
}
