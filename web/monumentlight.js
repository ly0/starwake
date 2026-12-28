// A 50 km shadow cascade for the ground and water. Share the existing
// sampler with the near map: the coastline already uses all 16 units.
import * as T from 'three'
export const skylineVertex = `
 uniform mat4 worksView;
 varying vec3 worksUV;
`
export const skylineFragment = `
 uniform float worksDay;
 varying vec3 worksUV;
 float districtSun(){
   if(worksDay<=0.)return 1.;
   float edge=max(max(abs(hillUV.x),abs(hillUV.y)),abs(hillUV.z));
   if(edge<.71)return 1.;
   vec3 p=worksUV;
   float fall=1.-smoothstep(.89,.991,max(abs(p.x),max(abs(p.y),abs(p.z))));
   if(fall<=0.)return 1.;
   vec3 q=p*vec3(.5,.25,.5)+vec3(.5,.75,.49988);
   vec2 stepXY=vec2(.39,.195)/2048.;
   float lit=texture(hillDepth,q+vec3(stepXY,0.))+texture(hillDepth,q-vec3(stepXY,0.));
   stepXY.x=-stepXY.x;
   lit+=texture(hillDepth,q+vec3(stepXY,0.))+texture(hillDepth,q-vec3(stepXY,0.));
   return 1.-worksDay*fall*smoothstep(.71,.98,edge)*(1.-.25*lit);
 }
`

// The world is camera-relative. Freeze the light frame in one building's
// tangent, and recover the view transform from the anchor each frame.
// A project handover, loss of context or a different district requires a
// fresh depth pass. Flight alone doesn't invalidate a 50 km shadow map.
export function districtLight(target) {
  const width = target.width
  const params = { pitch: 25, span: width * 12.5, range: 42600 }
  const uniforms = { worksView: { value: new T.Matrix4() }, worksDay: { value: 0 } }
  const saved = new T.Matrix4(),
    frame = new T.Matrix4(),
    inverse = new T.Matrix4()
  const focus = new T.Vector3(),
    center = new T.Matrix4()
  let anchor, drawn, canvas
  function forget() {
    anchor = drawn = undefined
  }
  function listen(element) {
    if (canvas === element) return
    canvas?.removeEventListener('webglcontextrestored', forget)
    canvas = element
    canvas?.addEventListener('webglcontextrestored', forget)
    forget()
  }
  function update(gl, cam, eye, day, group, light, radius, sun, at, h) {
    uniforms.worksDay.value = 0
    const sites = group?.shadowDistrict()
    if (!day || !sites?.length) return
    listen(gl.domElement)
    if (target.height === width) {
      target.setSize(width, 2 * width)
      target.scissorTest = true
    }
    if (!anchor || drawn.length !== sites.length || sites.some((s, i) => drawn[i] !== s)) {
      const ref = sites[0].root
      light(at, h, radius, sun, frame, params)
      focus.setFromMatrixPosition(ref.matrix).negate()
      frame.multiply(center.makeTranslation(focus.x, focus.y, focus.z))
      const prev = gl.getRenderTarget(),
        face = gl.getActiveCubeFace(),
        lod = gl.getActiveMipmapLevel()
      try {
        target.viewport.set(0, width, width, width)
        target.scissor.copy(target.viewport)
        gl.setRenderTarget(target)
        gl.clear(false, true, false)
        for (const s of sites) s.shadow.draw(gl, eye, frame, s.root.matrix)
        saved.multiplyMatrices(frame, ref.matrix)
        anchor = ref
        drawn = sites.slice()
      } finally {
        target.viewport.set(0, 0, width, width)
        target.scissor.copy(target.viewport)
        gl.setRenderTarget(prev, face, lod)
      }
    }
    inverse.copy(anchor.matrix).invert()
    uniforms.worksView.value.multiplyMatrices(saved, inverse).multiply(cam.matrixWorld)
    uniforms.worksDay.value = day
  }
  return {
    uniforms,
    update,
    dispose() {
      listen(undefined)
    },
  }
}
