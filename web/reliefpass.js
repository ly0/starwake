// Resolve the colour and logarithmic depth from the same MSAA sample set.
// The two canvas snapshots go to GPU textures within the render callback.
// Restore the visible colour so a lost device can fall back immediately.
import { grovePacking } from './grovelight.js'

const vertex = `#version 300 es
void main() {
  gl_Position = vec4(2. * vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) - 1.,0.,1.);
}`
const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D source;
uniform bool encode;
out vec4 color;
void main() {
  vec4 sampleValue = texelFetch(source, ivec2(gl_FragCoord.xy), 0);
  if (!encode) {
    color = vec4(sampleValue.rgb, 1.);
    return;
  }
  uint bits = uint(round(sampleValue.r * 16777215.));
  color = vec4(vec3(uvec3(bits>>16u, (bits>>8u)&255u, bits&255u))/255., 1.);
}`

function packingProgram(gl, fragmentSource = fragment) {
  const program = gl.createProgram()
  try {
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
    return program
  } catch (error) {
    gl.deleteProgram(program)
    throw error
  }
}
export function reliefPass(renderer, device) {
  const gl = renderer.getContext()
  const { alpha, stencil } = gl.getContextAttributes()
  if (gl.getParameter(gl.DEPTH_BITS) !== 24 || !stencil)
    throw new Error('Expected a 24-bit depth surface with stencil')
  const program = packingProgram(gl)
  const flag = gl.getUniformLocation(program, 'encode')
  const vao = gl.createVertexArray()
  let fb, rgb, z, bedFB, bedZ
  let canopy, origin, nearest
  function free() {
    if (fb) gl.deleteFramebuffer(fb)
    if (rgb) gl.deleteTexture(rgb)
    if (z) gl.deleteTexture(z)
    if (bedFB) gl.deleteFramebuffer(bedFB)
    if (bedZ) gl.deleteTexture(bedZ)
    fb = rgb = z = bedFB = bedZ = null
  }
  function resize(w, h, water = false, wooded = false) {
    free()
    if (wooded && !canopy) {
      canopy = packingProgram(gl, grovePacking)
      origin = gl.getUniformLocation(canopy, 'offsetPixel')
      // Read raw depths without disabling PCF on Three's shadow texture.
      nearest = gl.createSampler()
      gl.samplerParameteri(nearest, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.samplerParameteri(nearest, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.samplerParameteri(nearest, gl.TEXTURE_COMPARE_MODE, gl.NONE)
    }
    fb = gl.createFramebuffer()
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb)
    function put(internal, attachment) {
      const texture = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, attachment, gl.TEXTURE_2D, texture, 0)
      return texture
    }
    try {
      rgb = put(alpha ? gl.RGBA8 : gl.RGB8, gl.COLOR_ATTACHMENT0)
      z = put(gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT)
      if (gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw Error('Depth surface incomplete')
      if (water) {
        bedFB = gl.createFramebuffer()
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, bedFB)
        gl.drawBuffers([gl.NONE])
        bedZ = put(gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT)
        if (gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
          throw Error('Bed surface incomplete')
      }
    } finally {
      gl.bindTexture(gl.TEXTURE_2D, null)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
      renderer.resetState()
    }
  }
  // Called once between the bottom and the first transparent sheet.
  // Both passes use the same MSAA sample layout and projection. Do not
  // disturb any renderer state while Three is still drawing the scene.
  function below(color) {
    if (
      !bedFB ||
      gl.drawingBufferWidth !== color.width ||
      gl.drawingBufferHeight !== color.height ||
      gl.isContextLost()
    )
      return false
    const w = color.width,
      h = color.height
    device.queue.copyExternalImageToTexture({ source: gl.canvas }, { texture: color }, [w, h])
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, bedFB)
    try {
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
    } finally {
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
    }
    return true
  }
  function capture(color, depth, bottom, imprint, reflection) {
    const w = color.width,
      h = color.height
    const submit = (texture) =>
      device.queue.copyExternalImageToTexture({ source: gl.canvas }, { texture }, [w, h])
    if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h || gl.isContextLost())
      throw Error('Scene extent changed')
    submit(color)
    gl.disable(gl.SCISSOR_TEST)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb)
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.STENCIL_TEST)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.DITHER)
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    gl.viewport(0, 0, w, h)
    gl.colorMask(true, true, true, true)
    gl.useProgram(program)
    gl.bindVertexArray(vao)
    gl.activeTexture(gl.TEXTURE0)
    function transfer(src, encode) {
      gl.uniform1i(flag, encode)
      gl.bindTexture(gl.TEXTURE_2D, src)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    try {
      transfer(z, 1)
      submit(depth)
      if (bottom) {
        transfer(bedZ, 1)
        submit(bottom)
      }
      // Like the canopy capture, copy through the drawing buffer. Never
      // read pixels into JavaScript or stall the render loop on a fence.
      if (reflection) {
        const { source, target } = reflection
        const { width, height } = target
        try {
          gl.viewport(0, 0, width, height)
          transfer(source, 0)
          device.queue.copyExternalImageToTexture(
            { source: gl.canvas, origin: [0, h - height] },
            { texture: target },
            [width, height],
          )
        } finally {
          gl.viewport(0, 0, w, h)
        }
      }
      if (imprint) {
        const { source, target, x, y } = imprint
        const { width, height } = target
        try {
          gl.useProgram(canopy)
          gl.viewport(0, 0, width, height)
          gl.uniform2i(origin, x, y)
          gl.bindSampler(0, nearest)
          gl.bindTexture(gl.TEXTURE_2D, source)
          gl.drawArrays(gl.TRIANGLES, 0, 3)
          device.queue.copyExternalImageToTexture(
            { source: gl.canvas, origin: [0, h - height] },
            { texture: target },
            [width, height],
          )
        } finally {
          gl.bindSampler(0, null)
          gl.viewport(0, 0, w, h)
          gl.useProgram(program)
        }
      }
    } finally {
      transfer(rgb, 0)
      gl.enable(gl.DITHER)
      gl.bindTexture(gl.TEXTURE_2D, null)
      gl.bindVertexArray(null)
      renderer.resetState()
    }
  }
  return {
    resize,
    capture,
    below,
    dispose() {
      free()
      gl.deleteProgram(program)
      if (canopy) gl.deleteProgram(canopy)
      if (nearest) gl.deleteSampler(nearest)
      gl.deleteVertexArray(vao)
    },
  }
}
