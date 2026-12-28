import * as T from 'three'

// Static civil works occupy a 4.8 km wide volume around the crossing.
// Fill it before bay culling. The trains, beacon bulbs and rotating plant
// never occlude this field. They move through it as receivers.
const w = 192,
  h = 152,
  d = 208,
  step = 25
const shift = [w / 2, 8, d / 2 + 3260 / step]
export function castMask(meshes, uniform, material) {
  // Structured clone copies the matrices now. The renderer can then
  // reuse the original buffers to compress visible spans every frame.
  const rows = meshes.map(({ geometry, instanceMatrix, count }) => ({
    matrix: instanceMatrix.array,
    code: geometry.getAttribute('plate').array,
    count,
    round: geometry.type === 'CylinderGeometry',
    oct: geometry.type === 'ExtrudeGeometry',
    top: geometry.parameters.radiusTop,
    bottom: geometry.parameters.radiusBottom,
  }))

  return occluders({ w, h, d, step, shift, meshes: rows }, uniform, material, 'A-01 / structural occlusion')
}

// The same worker can bake a set of rigid cosmetic parts at a different
// scale. It never owns the scene geometry or the gameplay envelope.
export function occluders(batch, uniform, material, label) {
  const { w, h, d } = batch
  if (typeof Worker === 'undefined') return Promise.resolve(false)
  return new Promise((resolve) => {
    let worker,
      timer,
      open = true
    function finish(voxels) {
      if (!open) return
      open = false
      worker?.terminate()
      worker = null
      clearTimeout(timer)
      material.removeEventListener('dispose', cancel)
      if (!(voxels instanceof Uint8Array) || voxels.length !== w * h * d) {
        resolve(false)
        return
      }
      const t = new T.Data3DTexture(voxels, w, h, d)
      t.name = label
      t.format = T.RedFormat
      t.generateMipmaps = true
      t.minFilter = T.LinearMipmapNearestFilter
      t.magFilter = T.LinearFilter
      t.needsUpdate = true

      uniform.value = t
      resolve(true)
    }
    function cancel() {
      finish()
    }
    try {
      worker = new Worker(new URL('./pierworker.js', import.meta.url), { type: 'module' })
      material.addEventListener('dispose', cancel)
      worker.onmessage = (e) => finish(e.data)
      worker.onerror = (e) => {
        e.preventDefault()
        cancel()
      }
      worker.onmessageerror = cancel
      timer = setTimeout(cancel, 8500)
      worker.postMessage(batch)
    } catch {
      cancel()
    }
  })
}
export const shadePrint = `
  uniform highp sampler3D portMask;
  float portVisibility(vec3 point,vec3 facing){
    vec3 cell=1./vec3(${w}.,${h}.,${d}.);
    vec3 q=cell*(point/${step}.+vec3(${shift.map((k) => k.toFixed(2)).join(',')}));
    float boundary=max(max(abs(q.x-.5),abs(q.y-.5)),abs(q.z-.5));
    if(boundary>=.5)return 1.;
    vec3 n=cell*facing;
    float nearShade=textureLod(portMask,q+n*1.17,1.).r;
    float middleShade=textureLod(portMask,q+n*2.43,2.).r;
    float farShade=textureLod(portMask,q+n*4.82,3.).r;
    float yard=textureLod(portMask,q+n*8.41+cell*vec3(0.,6.6,0.),4.).r;
    float coverage=max(0.,dot(vec4(nearShade,middleShade,farShade,yard),vec4(.42,.37,.34,.3))-.061);
    float open=exp2(-coverage*3.38);
    return mix(open,1.,smoothstep(.454,.5,boundary));
  }
`

// Follow a cone from a pane into the stationary structure field. The
// first cells are deliberately outside the wall containing the window.
// Integrate front to back and fetch the light at the weighted hit,
// including sources that have already moved off the edge of the screen.
// Both fields are anchored to the terminal, including on a rotating body.
export const glassPrint = `
  vec3 portMirror(vec3 point,vec3 normalAt,vec3 direction,vec3 sky){
    vec3 origin=point+normalAt*19.;
    vec3 cell=1./vec3(${w}.,${h}.,${d}.);
    vec3 base=cell*(origin/${step}.+vec3(${shift.map((k) => k.toFixed(2)).join(',')}));
    vec3 delta=cell*direction/${step}.;
    float through=1.,moment=0.,distanceAt=48.;
    for(int i=0;i<15;i++){
      vec3 p=base+delta*distanceAt;
      vec3 off=abs(p-.5);
      float edge=max(off.x,max(off.y,off.z));
      if(edge>=.5 || through<.015)break;
      float level=clamp(log2(distanceAt*.004),0.,3.);
      float solid=textureLod(portMask,p,level).r;
      float k=through*(1.-smoothstep(.46,.5,edge))*smoothstep(.026,.87,solid);
      moment+=k*distanceAt;
      through-=k;
      distanceAt=distanceAt*1.169+29.;
    }
    float t=moment+through*distanceAt;
    vec3 lamps=textureLod(yardFlux,yardUV(origin+direction*(t-26.)),0.).rgb;
    vec3 metal=lamps*lamps+sky*.107;
    return mix(metal,sky,through);
  }
`
