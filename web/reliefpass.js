// Resolve the colour and logarithmic depth from the same MSAA sample set.
// The two canvas snapshots go to GPU textures within the render callback.
// Restore the visible colour so a lost device can fall back immediately.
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

function packingProgram(gl) {
  const program = gl.createProgram()
  try {
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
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
  let fb, rgb, z
  function free() {
    if (fb) gl.deleteFramebuffer(fb)
    if (rgb) gl.deleteTexture(rgb)
    if (z) gl.deleteTexture(z)
    fb = rgb = z = null
  }
  function resize(w, h) {
    free()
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
    } finally {
      gl.bindTexture(gl.TEXTURE_2D, null)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
      renderer.resetState()
    }
  }
  function capture(color, depth) {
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
    dispose() {
      free()
      gl.deleteProgram(program)
      gl.deleteVertexArray(vao)
    },
  }
}
