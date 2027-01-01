import * as T from 'three'
import { modelRequest } from './modelrequest.js'

// Local coordinates in the plume use the width of the cable tray as the
// unit of length. The empty boundary cells separate adjoining time slices.
const W = 56,
  H = 96,
  D = 36,
  cols = 5,
  rows = 3
export const frames = 120,
  fps = 32
const width = cols * W,
  height = rows * H,
  depth = (frames / (cols * rows)) * D
const size = 2 * width * height * depth

// Sample the centre and output of the same gas that the eye sees.
// Keeping this track with the decoded field avoids GPU readback and
// prevents the reflections from pulsing out of time with the flame.
function radiance(bytes) {
  const lights = new Float32Array(frames * 4)
  let sum = 0
  for (let j = 0; j < frames; j++) {
    const base =
      (j % cols) * W +
      (Math.floor(j / cols) % rows) * H * width +
      Math.floor(j / (cols * rows)) * D * width * height
    let sx = 0,
      sy = 0,
      sz = 0,
      energy = 0
    for (let z = 1; z < D; z += 2)
      for (let y = 1; y < H; y += 2)
        for (let x = 1; x < W; x += 2) {
          const v = bytes[(base + x + width * (y + height * z)) * 2] / 255
          const w = v * v
          sx += x * w
          sy += y * w
          sz += z * w
          energy += w
        }
    if (!energy) throw Error('Empty fire frame')
    lights.set(
      [(sx / energy + 0.5) / W - 0.5, (sy / energy + 0.5) / W, (sz / energy + 0.5 - D * 0.5) / W, energy],
      j * 4,
    )
    sum += energy
  }
  for (let j = 3; j < lights.length; j += 4) lights[j] *= frames / sum
  return lights
}

export async function readVents(buffer) {
  const layout = [83, 87, 86, 70, 1, W, H, D, cols, rows, frames, fps] // SWVF
  const header = new Uint8Array(buffer, 0, layout.length)
  if (layout.some((n, i) => header[i] !== n)) throw Error('Invalid vent field')
  const stream = new Blob([new Uint8Array(buffer, layout.length)])
    .stream()
    .pipeThrough(new DecompressionStream('deflate'))
  const bytes = new Uint8Array(size)
  let used = 0
  for await (const chunk of stream) {
    bytes.set(chunk, used)
    used += chunk.length
  }
  if (used !== size) throw Error('Incomplete vent field')
  return { bytes, lights: radiance(bytes) }
}

let loading, cached
function request() {
  const result = cached?.deref()
  if (result) return Promise.resolve(result)
  if (!loading)
    loading = modelRequest(new URL('./media/ventfire.bin', import.meta.url), async (response) =>
      readVents(await response.arrayBuffer()),
    )
      .then((field) => {
        if (typeof WeakRef === 'function') cached = new WeakRef(field)
        return field
      })
      .finally(() => {
        loading = undefined
      })
  return loading
}

export function ventField() {
  const volume = { value: null }
  const ready = { value: false }
  let retired = false,
    data
  return {
    volume,
    ready,
    async prepare(renderer) {
      if (retired || data || !globalThis.DecompressionStream || !renderer.getContext) return
      const gl = renderer.getContext()
      if (gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) < Math.max(width, height, depth)) return
      const field = await request().catch(() => null)
      if (!field || retired || data) return
      const map = new T.Data3DTexture(field.bytes, width, height, depth)
      map.name = 'Cable fire · hot gas and soot'
      map.format = T.RGFormat
      map.magFilter = map.minFilter = T.LinearFilter
      map.needsUpdate = true
      renderer.initTexture(map)
      data = field
      volume.value = map
      ready.value = true
    },
    light(time, target) {
      if (!data) return target.set(0, 0.24, 0, 1)
      const a = Math.floor(time),
        b = (a + 1) % frames
      const w = time - a,
        row = data.lights
      const interpolate = (k) => row[4 * a + k] * (1 - w) + row[4 * b + k] * w
      return target.set(interpolate(0), interpolate(1), interpolate(2), interpolate(3))
    },
    dispose() {
      retired = true
      volume.value?.dispose()
      volume.value = null
      ready.value = false
      data = undefined
    },
  }
}

export const sampleGLSL = `
  uniform highp sampler3D burningGas;
  uniform bool fieldReady;
  varying vec3 tile0, tile1;
  varying vec4 drive;
  vec2 advected(vec3 p) {
    vec3 loc=p*vec3(1.,${W / H},${W / D})+vec3(.5,0.,.5);
    vec3 cell=clamp(loc,vec3(0.),vec3(1.))*vec3(${1 / cols},${1 / rows},${D / depth});
    vec2 a=textureLod(burningGas,tile0+cell,0.).rg;
    vec2 b=textureLod(burningGas,tile1+cell,0.).rg;
    return mix(a,b,fract(drive.x));
  }`
export const tilesGLSL = `
  varying vec3 tile0, tile1;
  vec3 startAt(float frame) {
    float row=floor(frame/${cols}.);
    return vec3(mod(frame,${cols}.)/${cols}.,mod(row,${rows}.)/${rows}.,floor(row/${rows}.)*${D / depth});
  }`

// The opaque room and the glass already share one optical centre.
// Resolve only while gas is visible. Use a matching depth/stencil format:
// a bare 24-bit destination can reject a packed browser depth buffer.
export function plumeBackground() {
  let surface, compatible
  const viewport = new T.Vector2()
  const uniforms = {
    underFire: { value: null },
    frontDepth: { value: null },
    stepUV: { value: viewport },
  }
  function capture(renderer) {
    viewport.set(0, 0)
    if (renderer.getRenderTarget()) return
    const gl = renderer.getContext()
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    if (!w || !h || gl.isContextLost()) return
    if (compatible === undefined)
      compatible = gl.getContextAttributes()?.stencil && gl.getParameter(gl.DEPTH_BITS) === 24
    if (!compatible) return
    if (!surface || w !== surface.width || h !== surface.height) {
      surface?.dispose()
      const depthTexture = new T.DepthTexture(w, h, T.UnsignedInt248Type)
      depthTexture.format = T.DepthStencilFormat
      surface = new T.WebGLRenderTarget(w, h, {
        depthTexture,
        stencilBuffer: true,
        format: gl.getContextAttributes().alpha ? T.RGBAFormat : T.RGBFormat,
      })
      uniforms.underFire.value = surface.texture
      uniforms.frontDepth.value = depthTexture
    }
    try {
      renderer.setRenderTarget(surface)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST)
      viewport.set(1 / w, 1 / h)
    } finally {
      renderer.setRenderTarget(null)
    }
  }
  function clear() {
    if (!surface) return
    surface.dispose()
    surface = undefined
    uniforms.underFire.value = uniforms.frontDepth.value = null
    viewport.set(0, 0)
  }
  return { capture, uniforms, clear }
}
