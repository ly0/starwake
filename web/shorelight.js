import * as T from 'three'
import { syncPlating, platingPosition } from './hullpass.js'

// Project a world-space filament. Clip its endpoints before deriving the
// screen tangent so that turning away from a harbour cannot flip the beam
// across the frame. The depth test still hides it behind the ship and piers.
const vertex = `
  uniform float height;
  attribute vec3 mouth, keel;
  attribute vec4 phase;
  varying vec2 point;
  varying vec4 state;
  void main(){
    vec3 a=(viewMatrix*vec4(mouth,1.)).xyz;
    vec3 b=(viewMatrix*vec4(keel,1.)).xyz;
    if (min(a.z,b.z)>=-.004) { gl_Position=vec4(3.,3.,1.,1.); return; }
    float a0=a.z, b0=b.z;
    float start=a0>-.004?clamp((a0+.004)/max(.00001,a0-b0),0.,1.):0.;
    float end=b0>-.004?clamp((-a0-.004)/max(.00001,b0-a0),0.,1.):1.;
    vec3 u=mix(a,b,start);
    vec3 v=mix(a,b,end);
    vec2 delta=v.xy/(-v.z)-u.xy/(-u.z);
    vec2 across=vec2(-delta.y,delta.x)/max(.000001,length(delta));
    float along=mix(start,end,position.x);
    vec3 pos=mix(a,b,along);
    float units=(-2.*pos.z)/(height*projectionMatrix[1][1]);
    float radius=min(.52,max(.012,units*(phase.w>.5?9.5:6.)));
    float taper=.82+.45*pow(abs(2.*along-1.),4.);
    pos.xy+=across*position.y*radius*taper;
    point=vec2(along,position.y);
    state=phase;
    gl_Position=projectionMatrix*vec4(pos,1.);
  }
`
const fragment = `
  uniform float clock;
  varying vec2 point;
  varying vec4 state;
  void main() {
    vec3 light=mix(vec3(.19,.731,1.),vec3(.21,1.,.71),state.x);
    light=mix(light,vec3(1.,.431,.083),state.y);
    float u=point.x;
    float y=abs(point.y);
    float t=(clock*.493+state.z);
    float stripe=fract(2.91*u-t);
    float dash=exp(-abs(stripe-.67)*14.);
    float ribbon=sin((u*13.-t*2.1)*3.14159);
    float edge=exp(-abs(y-(.225+.052*ribbon))*35.);
    float core=exp(-y*18.)+(.24+.81*dash)*exp(-y*6.7);
    float flare=(.41+.24*dash)*exp(-y*3.87);
    float intensity=mix(.64,1.,state.w);
    float lip=.05+.23*pow(abs(u*2.-1.),8.);
    vec3 color=light*(core+flare+edge*(.08+state.x*.185+lip));
    color+=vec3(.39,.62,.69)*exp(-y*32.);
    gl_FragColor=vec4(color,intensity*(1.-smoothstep(.69,1.,y)));
  }
`

// A tactical cross-section through the pilot and the centre of the berth.
// The server compares the clearance between both hulls. This contour marks
// where THIS pilot's centre would have exactly 10 km of clearance.
function margin(scene) {
  const samples = 256
  const points = []
  for (let i = 0; i < samples; i++) {
    for (const j of [0, i % 8 ? 0.48 : 0.85]) {
      const a = ((i + j) * Math.PI * 2) / samples
      points.push(Math.cos(a), 0, Math.sin(a))
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const material = new T.LineBasicMaterial({
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const frame = new T.LineSegments(geometry, material)
  const side = new T.Vector3(),
    relative = new T.Vector3(),
    normal = new T.Vector3()
  const up = new T.Vector3(0, 1, 0)
  frame.visible = false
  frame.renderOrder = 3
  scene.add(frame)
  return (post, ship, rim, edge) => {
    frame.visible = !!post
    if (!post) return
    relative.subVectors(ship.position, post.position).normalize()
    side.set(relative.z, 0, -relative.x)
    if (side.lengthSq() < 1e-8) side.set(1, 0, 0)
    normal.crossVectors(relative, side).normalize()
    frame.quaternion.setFromUnitVectors(up, normal)
    frame.position.copy(post.position)
    frame.scale.setScalar(post.scale.x + 10 + rim * 0.001)
    material.color.setHex(edge ? 0xffaa43 : 0x72dbff)
  }
}

// A thin repair pass over the *current* opaque hull, including fitted
// subassemblies. Never edit shared hull materials or attach geometry to
// a ship that is reused in the fitting room or the station hangar.
function repairFilm(scene) {
  const group = new T.Group()
  group.name = '系留维修'
  group.visible = false
  scene.add(group)
  const uniforms = {
    at: { value: new T.Vector3() },
    along: { value: new T.Vector3() },
    beat: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms,
    vertexShader: `
      #include <morphtarget_pars_vertex>
      uniform vec3 at, along;
      varying vec3 n, eye;
      varying float station;
      void main() {
        ${platingPosition}
        vec4 hull = modelMatrix*vec4(transformed,1.);
        vec4 view = modelViewMatrix*vec4(transformed,1.);
        station = dot(hull.xyz-at,along);
        eye = -view.xyz;
        n = normalMatrix*normal;
        gl_Position = projectionMatrix*view;
      }
    `,
    fragmentShader: `
      varying vec3 n, eye;
      varying float station;
      uniform float beat;
      void main() {
        float edge=pow(1.-abs(dot(normalize(eye),normalize(n))),2.);
        float s=fract(station*.683-beat*.34+.5);
        float track=exp(-abs(s-.53)*43.);
        float head=exp(-abs(s-.497)*217.);
        float window=exp(-abs(s-.62)*9.);
        float line=.5+.5*cos((s-.53)*690.);
        vec3 light=mix(vec3(.019,.55,.393),vec3(.319,.957,1.),edge);
        float energy=.04+.197*edge+.29*track+.192*head+window*(.044+.066*line);
        gl_FragColor=vec4(light,energy);
      }
    `,
  })
  return (hull, length, t) => {
    if (!hull) {
      group.visible = false
      return
    }
    hull.updateWorldMatrix(true, true)
    uniforms.at.value.copy(hull.position)
    uniforms.along.value.set(1, 0, 0).applyQuaternion(hull.quaternion).divideScalar(Math.max(0.001, length))
    uniforms.beat.value = t
    let n = 0
    hull.traverseVisible((mesh) => {
      if (
        !mesh.isMesh ||
        !mesh.material?.isMeshStandardMaterial ||
        mesh.material.transparent ||
        !mesh.geometry?.attributes.normal ||
        mesh.isInstancedMesh
      )
        return
      if (group.children.length === n) {
        const node = new T.Mesh(mesh.geometry, material)
        node.matrixAutoUpdate = false
        node.renderOrder = 4
        group.add(node)
      }
      const proxy = group.children[n++]
      syncPlating(proxy, mesh)
      proxy.matrix.copy(mesh.matrixWorld)
      proxy.matrixWorldNeedsUpdate = true
      proxy.visible = true
    })
    for (let i = n; i < group.children.length; i++) group.children[i].visible = false
    group.visible = n > 0
  }
}

export function shoreLight(scene, canvas) {
  const data = new T.InstancedBufferGeometry()
  data.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3))
  data.setIndex([0, 1, 2, 1, 3, 2])
  const material = new T.ShaderMaterial({
    uniforms: { clock: { value: 0 }, height: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: vertex,
    fragmentShader: fragment,
  })
  material.forceSinglePass = true
  const sheet = new T.Mesh(data, material)
  sheet.name = '系留光束'
  sheet.frustumCulled = false
  sheet.renderOrder = 5
  sheet.visible = false
  scene.add(sheet)
  const rim = margin(scene)
  const film = repairFilm(scene)
  const local = new T.Vector3(),
    best = new T.Vector3()
  let capacity = 0
  function resize(n) {
    if (n <= capacity) return
    if (capacity) data.dispose()
    capacity = Math.max(8, 2 ** Math.ceil(Math.log2(n)))
    for (const [name, stride] of [
      ['mouth', 3],
      ['keel', 3],
      ['phase', 4],
    ]) {
      const field = new T.InstancedBufferAttribute(new Float32Array(capacity * stride), stride)
      field.setUsage(T.DynamicDrawUsage)
      data.setAttribute(name, field)
    }
  }
  function show(count) {
    sheet.visible = count > 0
    data.instanceCount = count
    if (count) {
      for (const name of ['mouth', 'keel', 'phase']) data.attributes[name].needsUpdate = true
      if (canvas.dataset.shore !== String(count)) canvas.dataset.shore = String(count)
    } else if (canvas.dataset.shore) delete canvas.dataset.shore
  }
  function clear() {
    film(null)
    rim(null)
    show(0)
  }
  function draw(s, actors, ship, t, height, still, overlay) {
    const links = s.scene?.tethers
    const info = s.self?.tether
    if (ship.visible && info?.active && info.repair && links?.[s.id]?.repair) {
      film(ship, ship.scale.x * 10, still ? 0 : t)
    } else film(null)
    const frame = overlay && info?.source && (info.active || info.block === 'range')
    rim(frame && actors.get(info.source)?.obj, ship, s.me?.rimM || 0, info?.gap >= 8000)
    if (!links) return show(0)
    const pilots = Object.keys(links)
    resize(pilots.length)
    let count = 0
    for (const id of pilots) {
      const link = links[id]
      const own = id === s.id
      if (link.guard || !link.source || (own && !info?.active)) continue
      const pilot = own ? ship : actors.get(id)?.obj
      const yard = actors.get(link.source)?.obj
      const ports = yard?.userData.solid?.userData.ports
      if (!ports?.length || !pilot?.visible || !yard.visible) continue
      let nearest = Infinity
      for (const p of ports) {
        local.copy(p).applyQuaternion(yard.quaternion).multiplyScalar(yard.scale.x).add(yard.position)
        const d = local.distanceToSquared(pilot.position)
        if (d < nearest) {
          nearest = d
          best.copy(local)
        }
      }
      if (!(nearest > 0.00001 && nearest < Infinity)) continue
      const k = pilot.position
      data.attributes.mouth.setXYZ(count, best.x, best.y, best.z)
      data.attributes.keel.setXYZ(count, k.x, k.y, k.z)
      data.attributes.phase.setXYZW(
        count,
        link.repair ? 1 : 0,
        own && info.gap >= 8000 ? 1 : 0,
        (count * 0.618) % 1,
        own ? 1 : 0,
      )
      count++
    }
    material.uniforms.height.value = Math.max(height, 1)
    material.uniforms.clock.value = still ? 0 : t
    show(count)
  }
  return { clear, draw }
}
