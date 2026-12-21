import { contact, shafts, print } from './suntrace.js'
import { reliefPass } from './reliefpass.js'
import { uploadMist } from './mistmap.js'
import { basis, unitPoint } from './crust.js'

async function moduleFor(device, label, code) {
  const module = device.createShaderModule({ label, code })
  const { messages } = await module.getCompilationInfo()
  const error = messages.find((x) => x.type === 'error')
  if (error) throw Error(label + ' ' + error.lineNum + ' ' + error.message)
  return module
}
async function pipelines(device, format) {
  const compute = async (label, src) => {
    const module = await moduleFor(device, label, src)
    return device.createComputePipelineAsync({
      label,
      layout: 'auto',
      compute: { module, entryPoint: 'main' },
    })
  }
  const draw = async () => {
    const label = 'Valley light'
    const module = await moduleFor(device, label, print)
    return device.createRenderPipelineAsync({
      label,
      layout: 'auto',
      vertex: { module, entryPoint: 'vertex' },
      fragment: { module, entryPoint: 'fragment', targets: [{ format }] },
    })
  }
  return Promise.all([compute('Contact shadows', contact), compute('Light shafts', shafts), draw()])
}
function bind(device, pipeline, items) {
  return device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: items.map((resource, binding) => ({ binding, resource })),
  })
}
function dispatch(encoder, pipeline, group, target) {
  const pass = encoder.beginComputePass()
  pass.setPipeline(pipeline)
  pass.setBindGroup(0, group)
  pass.dispatchWorkgroups(Math.ceil(target.width / 8), Math.ceil(target.height / 8))
  pass.end()
}
function projectWeather([x, y, z]) {
  return [x - 0.61 * z, -y + 0.37 * z]
}
function writeFrame(data, c, cam, U, at, h, t, blend) {
  const p = cam.projectionMatrix.elements,
    m = cam.matrixWorld.elements
  const { x, y, z } = cam.position
  data[2] = 1 / p[0]
  data[3] = 1 / p[5]
  data.set([x, y, z, Math.log2(cam.far + 1)], 4)
  data.set([m[0], m[1], m[2], 0, m[4], m[5], m[6], 0, -m[8], -m[9], -m[10], 0], 8)
  U.daylight.value.toArray(data, 20)
  data[23] = U.baseLight.value
  U.mist.value.toArray(data, 24)
  data[27] = t
  U.upper.value.toArray(data, 28)
  data[31] = h
  data.set([c.R, U.groundAir.value, c.terrain, blend], 32)
  const site = projectWeather(unitPoint(at, c.R)),
    grid = basis(at)
  data.set([site[0] % 2048, site[1] % 2048, ...projectWeather(grid.e)], 36)
  data.set([...projectWeather(grid.n).map((v) => -v), ...projectWeather(grid.u)], 40)
}

export async function uplight(renderer, c, onFailure) {
  const api = navigator.gpu
  if (!api || !isSecureContext || !c.solid) return null
  const adapter = await api.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter || adapter.info?.isFallbackAdapter) return null
  const requiredFeatures = adapter.features.has('texture-compression-bc') ? ['texture-compression-bc'] : []
  const device = await adapter.requestDevice({ requiredFeatures })
  const canvas = document.createElement('canvas')
  canvas.className = 'da-uplight'
  canvas.hidden = true
  canvas.setAttribute('aria-hidden', 'true')
  const context = canvas.getContext('webgpu')
  const format = api.getPreferredCanvasFormat()
  const frame = new Float32Array(44)
  let closed = false,
    attached = false,
    bridge,
    targets
  const fail = (reason) => {
    if (closed) return
    dispose()
    onFailure(reason)
  }
  device.lost.then((info) => fail(info.message || info.reason))
  device.onuncapturederror = (e) => {
    e.preventDefault()
    fail(e.error.message)
  }
  function dispose() {
    if (closed) return
    closed = true
    canvas.remove()
    targets?.release()
    bridge?.dispose()
    context?.unconfigure()
    device.destroy()
  }
  try {
    if (!context) throw Error('No GPU surface')
    const [shadows, light, display] = await pipelines(device, format)
    if (closed) return null
    const mist = uploadMist(device, c.seed)
    const wind = device.createSampler({
      addressModeU: 'repeat',
      addressModeV: 'repeat',
      magFilter: 'linear',
      minFilter: 'linear',
    })
    const buffer = device.createBuffer({
      label: 'Planet lighting',
      size: frame.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    bridge = reliefPass(renderer, device)
    function allocate(w, h, high) {
      targets?.release()
      if (w > device.limits.maxTextureDimension2D || h > device.limits.maxTextureDimension2D)
        throw Error('GPU surface too large')
      frame[0] = canvas.width = w
      frame[1] = canvas.height = h
      context.configure({ device, format, alphaMode: 'opaque' })
      bridge.resize(w, h)
      const near = high ? 1 : 2,
        far = high ? 2 : 4
      function texture(label, d, imported = false) {
        return device.createTexture({
          label,
          size: [Math.ceil(w / d), Math.ceil(h / d)],
          format: imported ? 'rgba8unorm' : 'rgba16float',
          usage:
            GPUTextureUsage.TEXTURE_BINDING |
            (imported
              ? GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
              : GPUTextureUsage.STORAGE_BINDING),
        })
      }
      const color = texture('Planet colour', 1, true),
        depth = texture('Log depth', 1, true),
        shade = texture('Local shadow', near),
        rays = texture('Aerial light', far)
      const globals = [{ buffer }, depth.createView()]
      const shadeView = shade.createView(),
        raysView = rays.createView()
      const shadowGroup = bind(device, shadows, [...globals, shadeView])
      const rayGroup = bind(device, light, [...globals, raysView, mist.createView(), wind])
      const viewGroup = bind(device, display, [...globals, color.createView(), shadeView, raysView])
      targets = {
        color,
        depth,
        shade,
        rays,
        shadowGroup,
        rayGroup,
        viewGroup,
        near,
        far,
        high,
        release() {
          for (const tex of [color, depth, shade, rays]) tex.destroy()
        },
      }
    }
    function render(cam, U, at, h, t, blend = 1, high = false) {
      if (closed) return false
      if (h >= 31000 || blend <= 0) {
        canvas.hidden = true
        return false
      }
      try {
        const src = renderer.domElement
        if (!src.width || !src.height) return false
        if (frame[0] !== src.width || frame[1] !== src.height || targets?.high !== high)
          allocate(src.width, src.height, high)
        const { color, depth, shade, rays, shadowGroup, rayGroup, viewGroup } = targets
        writeFrame(frame, c, cam, U, at, h, t, blend)
        // w of eye is the log-depth range. Only use the spare lanes of right and up.
        frame[11] = targets.near
        frame[15] = targets.far
        device.queue.writeBuffer(buffer, 0, frame)
        bridge.capture(color, depth)
        const encoder = device.createCommandEncoder()
        dispatch(encoder, shadows, shadowGroup, shade)
        dispatch(encoder, light, rayGroup, rays)
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: context.getCurrentTexture().createView(),
              loadOp: 'clear',
              storeOp: 'store',
              clearValue: [0, 0, 0, 1],
            },
          ],
        })
        pass.setPipeline(display)
        pass.setBindGroup(0, viewGroup)
        pass.draw(3)
        pass.end()
        device.queue.submit([encoder.finish()])
        if (!attached) {
          src.after(canvas)
          attached = true
        }
        canvas.hidden = false
        return true
      } catch (error) {
        fail(error.message)
        return false
      }
    }
    return { render, canvas, dispose, format: mist.format }
  } catch (error) {
    dispose()
    throw error
  }
}
