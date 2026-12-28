import * as T from 'three'

// Planetary flight writes logarithmic depth in the fragment shader. That
// can leave the GPU shading all the machinery behind a wall. Rasterise
// just the opaque, stationary spans first. A coarse texel may hide a
// fragment only when the same triangle covers the entire texel.
export function coverSheet(meshes, stock) {
  const scene = new T.Scene()
  scene.background = new T.Color(0)
  scene.matrixAutoUpdate = false
  const mat = new T.ShaderMaterial({
    vertexShader: `
      attribute vec3 wedge;
      varying vec3 fringe;
      void main(){
        fringe=wedge;
        // As in the visible mesh, apply the instance pose before the model.
        gl_Position=projectionMatrix*(modelViewMatrix*(instanceMatrix*vec4(position,1.)));
      }`,
    fragmentShader: `
      varying vec3 fringe;
      void main(){
        // Reciprocal distance and these three barycentric coordinates
        // are affine in the screen plane. Leave a margin beyond each
        // corner for subpixel coverage, and keep the nearest metre out.
        float inv=gl_FragCoord.w;
        vec3 d=fringe*inv;
        vec3 reach=fwidth(d);
        float dz=fwidth(inv);
        if(any(lessThan(d,reach*.81))||inv+.81*dz>1.)discard;
        // Encode the furthest corner. Move it away by over two levels
        // of the 8-bit target, even on the shallowest slopes.
        float z=max(.000001,inv-.81*dz);
        float level=1.+log2(z)/16.;
        gl_FragColor=vec4(level-.009,0.,0.,1.);
      }`,
  })
  const masks = []
  for (const mesh of meshes) {
    // Eliminate the skinny pipes from this pass. They rarely cover a
    // whole coarse pixel. Only expand the position stream into triangles.
    if (mesh.geometry.type === 'CylinderGeometry' && mesh.geometry.parameters.radialSegments <= 10) continue
    const positions = new T.BufferGeometry()
    positions.setAttribute('position', mesh.geometry.attributes.position)
    let g = positions
    if (mesh.geometry.index) {
      positions.setIndex(mesh.geometry.index)
      g = positions.toNonIndexed()
    } else g = positions.clone()
    const count = g.attributes.position.count
    const corners = new Uint8Array(count * 3)
    for (let i = 0; i < count; i++) corners[3 * i + (i % 3)] = 1
    g.setAttribute('wedge', new T.BufferAttribute(corners, 3))
    const layer = new T.InstancedMesh(g, mat, 0)
    layer.frustumCulled = false
    // Use the same packed range after bay selection and replacement.
    layer.instanceMatrix = mesh.instanceMatrix
    scene.add(layer)
    masks.push({ layer, mesh })
  }
  const screen = new T.WebGLRenderTarget(1, 1, {
    format: T.RedFormat,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  })
  let released = false
  const clear = () => stock.swScale.value.set(0, 0)
  return {
    draw(gl, cam, model) {
      clear()
      if (released || !masks.length || gl.getRenderTarget() || !cam.isPerspectiveCamera) return
      const ctx = gl.getContext()
      const w = ctx.drawingBufferWidth,
        h = ctx.drawingBufferHeight
      if (!w || !h || ctx.isContextLost()) return
      for (const { layer, mesh } of masks) {
        layer.count = mesh.count
        layer.visible = mesh.visible && mesh.count > 0
      }
      screen.setSize(Math.ceil(w / 3), Math.ceil(h / 3))
      scene.matrix.copy(model)
      scene.matrixWorldNeedsUpdate = true
      try {
        gl.setRenderTarget(screen)
        gl.render(scene, cam)
        stock.swCover.value = screen.texture
        stock.swScale.value.set(1 / w, 1 / h)
      } finally {
        gl.setRenderTarget(null)
      }
    },
    clear,
    dispose() {
      if (released) return
      released = true
      clear()
      stock.swCover.value = null
      mat.dispose()
      for (const { layer } of masks) {
        layer.dispose()
        layer.geometry.dispose()
      }
      screen.dispose()
    },
  }
}
