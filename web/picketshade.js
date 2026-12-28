import * as T from 'three'
import { occluders } from './yardshade.js'

// Local volumes of the fixed hull and turning rack meet at the bearing.
// Rasterise a single copy at rest, then turn rays that cross the bearing
// into the receiving part's rest frame. All three slots share this stock.
export function rackVolumes() {
  const solids = new Map()
  return {
    include(shape, transform) {
      const round = shape.type === 'CylinderGeometry'
      if (!round && shape.type !== 'BoxGeometry' && shape.type !== 'ExtrudeGeometry') return
      let row = solids.get(shape)
      if (!row) {
        row = { matrix: [], round, top: shape.parameters.radiusTop, bottom: shape.parameters.radiusBottom }
        solids.set(shape, row)
      }
      transform.toArray(row.matrix, row.matrix.length)
    },
    finish() {
      const meshes = []
      for (const row of solids.values()) {
        const count = row.matrix.length / 16
        meshes.push({
          ...row,
          count,
          matrix: new Float32Array(row.matrix),
          code: new Uint8Array(count * 2),
        })
      }
      return { w: 208, h: 192, d: 120, step: 0.009, shift: [104, 109, 60], meshes }
    },
  }
}
let shared
export function rackMask(batch, material) {
  if (!shared) {
    const owner = new T.EventDispatcher()
    const map = { value: null }
    const load = occluders(batch, map, owner, 'Picket / radiator and traverse shadow')
    shared = { users: 0, load, map, owner }
  }
  const record = shared
  record.users++
  material.userData.occlusion = record.load
  const drive = { value: new T.Vector4(1, 0, 1, 0) }
  record.load.then((ok) => {
    drive.value.w = +ok
  })
  function release() {
    material.removeEventListener('dispose', release)
    if (--record.users) return
    shared = undefined
    record.owner.dispatchEvent({ type: 'dispose' })
    record.map.value?.dispose()
    record.map.value = null
  }
  material.addEventListener('dispose', release)
  return { swRack: record.map, swBearing: drive }
}
export const shadowField = `
  uniform highp sampler3D swRack;
  uniform vec4 swBearing;
  float shieldAt(vec3 p,float level,float upper){
     float head=step(.300,p.y);
     if(head>swBearing.z)return 0.;
     float diff=upper-head;
     float c=mix(1.,swBearing.x,abs(diff));
     float s=swBearing.y*diff;
     p.xz=vec2(c*p.x+s*p.z,c*p.z-s*p.x);
     vec3 q=(p/.009+vec3(104.,109.,60.))/vec3(208.,192.,120.);
     if(max(max(abs(q.x-.5),abs(q.y-.5)),abs(q.z-.5))>=.5)return 0.;
     return textureLod(swRack,q,level).r;
  }
  float rackAmbient(vec3 p,vec3 n,float top){
    if(swBearing.w<.5)return 1.;
    vec3 side=p+n*.008;
    float contact=shieldAt(side+n*.008,1.,top);
    float rim=shieldAt(side+n*.022,2.,top);
    float shelf=shieldAt(side+n*.046,3.,top);
    float sky=shieldAt(side+n*.09+vec3(0.,.036,0.),4.,top);
    float occlusion=max(0.,dot(vec4(contact,rim,shelf,sky),vec4(.45,.39,.41,.41))-.067);
    return exp2(-occlusion*3.44);
  }
  float rackSun(vec3 p,vec3 n,vec3 l,float upper){
    if(swBearing.w<.5||dot(n,l)<.001)return 1.;
    vec3 start=p+n*.012;
    float cover=0.;
    float t=.014;
    for(int i=0;i<15;i++){
      float hit=shieldAt(start+t*l,clamp(log2(1.+t*10.)-.55,0.,3.),upper);
      cover=max(cover,hit);
      if(cover>.78)break;
      t=t*1.248+.008;
    }
    return 1.-.913*smoothstep(.084,.697,cover);
  }
`
