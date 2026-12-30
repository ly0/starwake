import { measure, shrink, scatter, develop } from './bokeh.js'

// Prepare pipeline objects alongside the other planet kernels. Only a
// running exposure owns a full-size image and the half-size layers.
export async function lensKernels(device, format) {
  const compile = async (label, code, draw = false) => {
    // A bad optional shader should disable focus, leaving the planet lit.
    // Pop synchronously so other tasks never run inside the lens scope.
    let module, fault
    device.pushErrorScope('validation')
    try {
      module = device.createShaderModule({ label, code })
    } finally {
      fault = await device.popErrorScope()
    }
    if (fault) throw Error(label + ' ' + fault.message)
    const log = await module.getCompilationInfo()
    for (const q of log.messages) {
      if (q.type === 'error') throw Error(label + ' ' + q.lineNum + ' ' + q.message)
    }
    if (draw)
      return device.createRenderPipelineAsync({
        label,
        layout: 'auto',
        vertex: { module, entryPoint: 'vertex' },
        fragment: { module, entryPoint: 'fragment', targets: [{ format }] },
      })
    return device.createComputePipelineAsync({
      label,
      layout: 'auto',
      compute: { module, entryPoint: 'main' },
    })
  }
  return Promise.all([
    compile('Centre autofocus', measure),
    compile('Split CoC', shrink),
    compile('Aperture coverage', scatter),
    compile('Film plate', develop, true),
  ])
}
function pack(device, pipeline, items) {
  return device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: items.map((resource, binding) => ({ resource, binding })),
  })
}

export function lensPlate(device, format, kernels, depth, retained) {
  const { width: w, height: h } = depth,
    sx = Math.ceil(w / 2),
    sy = Math.ceil(h / 2)
  const live = []
  function keep(x) {
    live.push(x)
    return x
  }
  const sizes = new Float32Array(8)
  const optics = keep(
    device.createBuffer({
      label: 'Lens settings',
      size: 32,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    }),
  )
  const plane =
    retained ||
    keep(
      device.createBuffer({
        label: 'Focus plane',
        size: 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
      }),
    )
  const meter = keep(
    device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
  )
  const image = keep(
    device.createTexture({
      label: 'Lit scene',
      size: [w, h],
      format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST,
    }),
  )
  const picture = image.createView()
  function layer(label) {
    return keep(
      device.createTexture({
        label,
        size: [sx, sy],
        format: 'rgba16float',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
      }),
    ).createView()
  }
  const front = layer('Before focus'),
    rear = layer('Behind focus')
  const near = layer('Near layers'),
    far = layer('Far layers')
  const sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear' })
  const args = [{ buffer: optics }, depth.createView(), { buffer: plane }]
  const groups = [
    pack(device, kernels[0], args),
    pack(device, kernels[1], [...args, picture, front, rear]),
    pack(device, kernels[2], [args[0], front, rear, near, far]),
    pack(device, kernels[3], [...args, picture, near, far, sampler]),
  ]
  let previous,
    refresh = -Infinity,
    waiting = false,
    reading = false,
    released = false
  function expose(encoder, output, frame, seconds, mode, wantMeter = true, fNumber = 4.5) {
    const dt = previous === undefined ? 1 : Math.max(0, seconds - previous)
    sizes[0] = w
    sizes[1] = h
    sizes[2] = frame[7]
    sizes[3] = frame[3]
    // vec4(view) + vec4(iris)
    sizes[4] = mode
    sizes[5] = previous === undefined || dt > 0.5 ? 1 : 1 - Math.exp(-dt * 10)
    sizes[6] = fNumber
    sizes[7] = Math.max(5, Math.min(28, h / 70))
    previous = seconds
    device.queue.writeBuffer(optics, 0, sizes)
    for (let i = 0; i < 3; i++) {
      const pass = encoder.beginComputePass()
      pass.setPipeline(kernels[i])
      pass.setBindGroup(0, groups[i])
      if (i === 0) pass.dispatchWorkgroups(1)
      else pass.dispatchWorkgroups(Math.ceil(sx / 8), Math.ceil(sy / 8))
      pass.end()
    }
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: output, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
    })
    pass.setPipeline(kernels[3])
    pass.setBindGroup(0, groups[3])
    pass.draw(3)
    pass.end()
    if (wantMeter && !waiting && !reading && seconds >= refresh) {
      encoder.copyBufferToBuffer(plane, 0, meter, 0, 16)
      waiting = true
      refresh = seconds + 0.15
    }
  }
  async function read() {
    if (!waiting || reading || released) return
    waiting = false
    reading = true
    try {
      await meter.mapAsync(GPUMapMode.READ)
      if (released) return
      const d = new Float32Array(meter.getMappedRange())[0]
      meter.unmap()
      return 1 / Math.max(1e-8, d)
    } catch {
      // A resize, device switch or lens exit may retire this buffer.
      return
    } finally {
      reading = false
    }
  }
  return {
    picture,
    image,
    depth,
    expose,
    read,
    plane,
    dispose() {
      released = true
      for (const resource of live) resource.destroy()
    },
  }
}

export function portraitCamera(device, format) {
  let setup,
    kernels,
    plate,
    sensor,
    owner,
    error,
    closed = false
  function drop() {
    plate?.dispose()
    sensor?.destroy()
    owner = sensor = plate = undefined
  }
  function prepare() {
    if (closed) return
    setup ??= lensKernels(device, format)
      .then((k) => {
        if (!closed) kernels = k
      })
      .catch((err) => {
        if (closed) return
        error = err
        console.warn('Lens unavailable', err.message)
      })
    return setup
  }
  function begin(control, depth) {
    if (!control?.mode || closed) {
      drop()
      return
    }
    if (owner !== control) drop()
    if (error) {
      control.warming = false
      control.failed = true
      control.mode = 0
      return
    }
    if (!kernels) {
      control.warming = true
      prepare()
      return
    }
    control.warming = false
    if (plate?.depth !== depth) {
      plate?.dispose()
      owner = control
      // A resize only changes sensor sampling. Retain the locked plane.
      sensor ??= device.createBuffer({
        label: 'Locked focus',
        size: 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
      })
      plate = lensPlate(device, format, kernels, depth, sensor)
    }
    return plate
  }
  function read(control) {
    const active = plate
    if (active && control === owner)
      active.read().then((distance) => {
        if (distance !== undefined && active === plate && control === owner) control.distance = distance
      })
  }
  return {
    prepare,
    begin,
    read,
    drop,
    dispose() {
      closed = true
      drop()
      kernels = undefined
    },
  }
}
