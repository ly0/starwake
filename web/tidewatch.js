import * as T from 'three'
import { connectArray } from './chargepaths.js'

// A local unit is the survey radius, 2.94 km. Each vertex stores its
// face normal, the paint's sRGB colour and a one-byte lamp circuit.
// All matrices convert the Blender author's Z-up coordinates to Y-up.
export function readArray(data) {
  const header = new DataView(data)
  function check(ok) {
    if (!ok) throw Error('失联观测站模型数据无效')
  }
  check(data.byteLength >= 16 && header.getUint32(0, false) === 0x53574134)
  const count = header.getUint32(4, true)
  check(count === 8)
  let offset = 16,
    links = 0,
    tris = 0
  const groups = []
  for (let j = 0; j < count; j++) {
    check(offset + 16 <= data.byteLength && header.getUint32(offset, true) === j)
    const n = header.getUint32(offset + 4, true),
      copies = header.getUint32(offset + 8, true)
    offset += 16
    check(n > 0 && n % 3 === 0 && copies > 0 && offset + 28 * n + 64 * copies <= data.byteLength)
    const surface = new Float32Array(data, offset, 6 * n)
    const coats = new Uint8Array(data, offset + 24 * n, 4 * n)
    offset += 28 * n
    const matrices = new Float32Array(data, offset, 16 * copies)
    groups.push({ surface, coats, matrices, n, copies })
    offset += 64 * copies
    links += copies
    tris += (n / 3) * copies
  }
  check(offset === data.byteLength && header.getUint32(8, true) === links && header.getUint32(12, true) === tris)
  return groups
}
let archive
export function arrayArchive() {
  if (!archive) {
    archive = fetch(new URL('./media/tidewatch.bin', import.meta.url))
      .then((r) => {
        if (!r.ok) throw Error('观测站载入失败')
        return r.arrayBuffer()
      })
      .then(readArray)
      .catch((err) => {
        archive = null
        console.warn('残环细节不可用', err.message)
        return null
      })
  }
  return archive
}
function link({ surface, coats, matrices, n, copies }, material) {
  const geometry = new T.BufferGeometry()
  const row = new T.InterleavedBuffer(surface, 6)
  geometry.setAttribute('position', new T.InterleavedBufferAttribute(row, 3, 0))
  geometry.setAttribute('normal', new T.InterleavedBufferAttribute(row, 3, 3))
  geometry.setAttribute('coat', new T.BufferAttribute(coats, 4, true))
  const unit = new T.InstancedMesh(geometry, material, copies)
  unit.instanceMatrix.array.set(matrices)
  unit.computeBoundingSphere()
  return unit
}

const towerSurface = {
  vertexShader: `
    attribute vec4 coat;
    varying vec3 N, metal, point, world;
    varying vec4 emit;
    varying float slot;
    void main(){
      vec4 site=instanceMatrix*vec4(position,1.);
      vec4 view=modelViewMatrix*site;
      point=site.xyz;
      world=(modelMatrix*site).xyz;
      N=mat3(modelMatrix)*mat3(instanceMatrix)*normal;
      metal=pow(coat.rgb,vec3(2.2));
      emit=vec4(coat.rgb,floor(coat.a*255.+.5));
      slot=instanceMatrix[3].y;
      gl_Position=projectionMatrix*view;
    }`,
  fragmentShader: `
    uniform vec3 centre, subject, illuminant, sunlight, spectrum;
    uniform float clock, ignition, hue, caution, shelter;
    varying vec3 N, metal, point, world;
    varying vec4 emit;
    varying float slot;
    void main(){
      vec3 toEye=cameraPosition-world;
      float d=length(toEye);
      vec3 v=toEye/max(.0001,d);
      vec3 n=normalize(N);
      // Leave a clear line to a hull flying through the ghost structure.
      vec3 arm=subject-cameraPosition;
      float t=clamp(-dot(arm,toEye)/max(dot(arm,arm),.0001),0.,1.);
      float fade=smoothstep(.015,.145,d);
      if(shelter>0.)fade*=smoothstep(shelter*.58,shelter,length(toEye+arm*t));
      if(fade<1. && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>fade) discard;
      float signal=sin(6.283*(point.x*1.7+point.z+slot)-clock*1.35);
      vec3 ink;
      if(emit.a>.5) {
        float blink=.89+.11*signal;
        float lit=step(emit.a,2.5)+step(4.5,emit.a);
        float streak=exp(-8.*abs(hue-abs(slot)*1.1-.018));
        vec3 lamp=mix(emit.rgb,spectrum,lit*.41*ignition);
        if(emit.a==4.)blink*=.71+.29*cos(slot*36.-clock*2.);
        ink=lamp*blink*(1.08+.5*ignition+streak*1.7+caution*.49);
      } else {
        vec3 inward=normalize(centre-world);
        float lambert=max(0.,dot(n,illuminant));
        float rim=pow(1.-max(0.,dot(n,v)),3.);
        float reflectivity=pow(max(0.,dot(n,normalize(illuminant+v))),24.);
        float inner=pow(.5+.5*dot(n,inward),2.);
        float green=max(0.,dot(n,normalize(vec3(1.,-.33,.32))));
        vec3 shade=vec3(.037,.064,.115)+vec3(.041,.092,.17)*green;
        shade+=sunlight*(1.3*lambert+.048);
        shade+=spectrum*inner*(.20+.57*ignition+.06*signal);
        shade+=vec3(1.,.31,.108)*max(0.,dot(n,normalize(vec3(-1.,.12,.3))))*.48;
        ink=metal*shade+reflectivity*.36*sunlight+rim*(.43*metal+.023)*vec3(.37,.72,1.);
        ink+=.003*inner*vec3(.32,.58,.91);
      }
      gl_FragColor=vec4(ink,1.);
      #include <colorspace_fragment>
    }`,
}

export function tidewatch(group, uniforms) {
  let done = false,
    metal,
    corona
  const parts = []
  arrayArchive().then((groups) => {
    if (done || !groups) return
    corona = connectArray(group, groups, uniforms)
    metal = new T.ShaderMaterial({ ...towerSurface, uniforms })
    for (const model of groups) {
      const unit = link(model, metal)
      group.add(unit)
      parts.push(unit)
    }
    // A pilot can be looking away when a teammate reveals the site.
    // Submit the new metal, wires and sparks as soon as the asset arrives.
    group.userData.onLinked?.(group)
  })
  return {
    ready: () => parts.length === 8,
    frame(distance, eco) {
      if (!parts.length) return
      corona.frame(distance, eco)
      parts[6].visible = distance < 33 && !eco
      parts[3].visible = distance < 66
      parts[7].visible = distance < 45
    },
    dispose() {
      done = true
      for (const unit of parts) {
        unit.removeFromParent()
        unit.dispose()
        unit.geometry.dispose()
      }
      corona?.dispose()
      metal?.dispose()
      parts.length = 0
    },
  }
}
