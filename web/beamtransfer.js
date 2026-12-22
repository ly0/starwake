// The depth and colour handoff uses an opaque canvas. Send the four
// components of the light-space atlas as two neighbouring RG pairs.
// No readback and no depth, ship or terrain redraw is involved.
import * as T from 'three'

import { beamStart } from './beamcode.js'
export function beamTarget(device, w, h) {
  return device.createTexture({
    label: 'Direct sunlight through the cloud layers',
    size: [Math.min(512, Math.max(1, Math.floor(w * 0.5))) * 2, Math.min(h, 512)],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
  })
}
export function beamPlate(renderer, device) {
  const source = { value: null }
  const plate = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { columns: source },
      vertexShader:
        'varying vec2 at;void main(){at=vec2(2.*uv.x,1.-uv.y);gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
    uniform sampler2D columns;
    varying vec2 at;
    void main(){
      vec4 layers=textureLod(columns,vec2(fract(at.x),at.y),0.);
      gl_FragColor=vec4(at.x<1.?layers.rg:layers.ba,0.,1.);
    }
  `,
      blending: T.NoBlending,
      depthWrite: false,
      depthTest: false,
    }),
  )
  plate.frustumCulled = false
  const eye = new T.Camera()
  const projection = new T.Matrix4()
  const viewport = new T.Vector4()
  const canvas = renderer.domElement
  function send(camera, u, texture, data) {
    const start = beamStart
    data[start + 8] = 0
    if (!u?.beamAmount.value || !texture || texture.width > canvas.width || texture.height > canvas.height)
      return
    const w = texture.width,
      h = texture.height,
      r = renderer.getPixelRatio()
    const phase = u.beamPhase.value
    const m = projection.multiplyMatrices(u.hillView.value, camera.matrixWorldInverse).elements
    const size = 56 * u.cloudLoss.value.image.width
    const factor = u.beamSize.value.x / size
    // Uplight reconstructs metric points in the current tangent frame.
    // Remove the camera transform before writing that frame's two rows.
    data.set(
      [
        m[0] * factor,
        m[4] * factor,
        m[8] * factor,
        0.5 + m[12] * factor + (phase.z - phase.x) / size,
        m[1] * factor,
        m[5] * factor,
        m[9] * factor,
        0.5 + m[13] * factor + (phase.w - phase.y) / size,
      ],
      start,
    )
    source.value = u.cloudLoss.value
    renderer.getViewport(viewport)
    try {
      renderer.setViewport(0, (canvas.height - h) / r, w / r, h / r)
      renderer.render(plate, eye)
      device.queue.copyExternalImageToTexture({ source: canvas }, { texture }, [w, h])
      data[start + 8] = u.beamAmount.value
    } finally {
      renderer.setViewport(viewport)
      source.value = null
    }
  }
  return {
    send,
    dispose() {
      plate.material.dispose()
      plate.geometry.dispose()
    },
  }
}
