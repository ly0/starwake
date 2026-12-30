import { groveTarget, groveFrame } from './grovelight.js'
import { waterResolution, waterOverscan } from './planarwater.js'
import { portraitCamera } from './telephoto.js'
import { uploadCurrent } from './flowforms.js'
import { beamPlate, beamTarget } from './beamtransfer.js'
import { beamStart } from './beamcode.js'
import { springFlow, flowFrame, flowTable } from './river.js'
import { contact, shafts, print, springStart, groveStart, waterStart, lightFrameFloats } from './suntrace.js'
import { reliefPass } from './reliefpass.js'
import { uploadMist } from './mistmap.js'
import { uploadFroth } from './spindrift.js'
import { wakeWaves } from './cushion.js'
import { settleDust } from './suspension.js'
import { sandSheet } from './driftmap.js'
import { seaState } from './seastate.js'
import { magmaState, meltTexture } from './magma.js'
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
  const position = unitPoint(at, c.R),
    site = projectWeather(position),
    grid = basis(at)
  data.set([site[0] % 2048, site[1] % 2048, ...projectWeather(grid.e)], 36)
  data.set([...projectWeather(grid.n).map((v) => -v), ...projectWeather(grid.u)], 40)
  data.set(
    position.map((v) => v % 2048),
    44,
  )
  data[47] = U.dust.value
  data.set(grid.e, 48)
  // A close-up has an explicit focus plane, even with lens blur off.
  data[51] = cam.userData?.portrait?.plane > 0 ? 1 : 0
  data.set(
    grid.n.map((v) => -v),
    52,
  )
  data.set(grid.u, 56)
  flowFrame(data, 60, c, grid, position, h)
  springFlow(data, springStart, c, grid, position, h)
  data[springStart + 15] = 0
  if (c.spring && data[springStart + 8] > 0) {
    const s = c.spring,
      diff = s.origin.map((n, i) => n - position[i])
    const coord = (d) => diff[0] * d[0] + diff[1] * d[1] + diff[2] * d[2]
    data.set(
      [coord(grid.e) - x, coord(grid.u) - h + s.rise * 0.5 - y, -coord(grid.n) - z, 216],
      springStart + 12,
    )
  }
}

export async function uplight(renderer, c, onFailure, surface) {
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
  const glass = portraitCamera(device, format)
  const frame = new Float32Array(lightFrameFloats)
  const localDust = frame.subarray(120, 128)
  const patch = frame.subarray(80, 84)
  let closed = false,
    attached = false,
    bridge,
    beams,
    targets
  const fail = (reason) => {
    if (closed) return
    if (reason) console.warn('Planet lighting closed', reason)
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
    glass.dispose()
    canvas.remove()
    targets?.release()
    bridge?.dispose()
    beams?.dispose()
    context?.unconfigure()
    device.destroy()
  }
  try {
    if (!context) throw Error('No GPU surface')
    const [[shadows, light, display], sea, wake, silt] = await Promise.all([
      pipelines(device, format),
      c.terrain === 2 && surface ? magmaState(device, c) : seaState(device, c.chart),
      wakeWaves(device, c),
      settleDust(device, c),
      glass.prepare(),
    ])
    if (closed) return null
    // Basalt plates and their vent frame are used only by lava worlds.
    // Ocean worlds keep shelf depths in level 0. Level 1 is an independent
    // near-field mask at the same scale. Both use the same local origin.
    const shelf = c.terrain === 0 && surface?.material.uniforms.reefFloor?.value
    const shelfDepth =
      shelf &&
      device.createTexture({
        label: 'Coastal bed under the reef',
        size: [shelf.extent, shelf.extent],
        mipLevelCount: 2,
        format: 'r8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      })
    let floorVersion = 0
    const currents = uploadCurrent(device, surface?.currentMap)
    const profile = flowTable(c.chart)
    const channels = device.createBuffer({
      label: 'River profiles',
      size: profile.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    })
    device.queue.writeBuffer(channels, 0, profile)
    const mist = uploadMist(device, c.seed)
    const froth = c.terrain === 0 || surface?.currentMap ? uploadFroth(device, c.seed) : mist
    const basin = sandSheet(device, c)
    const plates = shelfDepth
      ? shelfDepth.createView({ dimension: '2d-array' })
      : meltTexture(device, surface?.plates)
    const wind = device.createSampler({
      addressModeU: 'repeat',
      addressModeV: 'repeat',
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'linear',
    })
    const buffer = device.createBuffer({
      label: 'Planet lighting',
      size: frame.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    bridge = reliefPass(renderer, device)
    beams = beamPlate(renderer, device)
    let captured = false,
      wanted = false,
      complete = false
    function allocate(w, h, high) {
      targets?.release()
      if (w > device.limits.maxTextureDimension2D || h > device.limits.maxTextureDimension2D)
        throw Error('GPU surface too large')
      frame[0] = canvas.width = w
      frame[1] = canvas.height = h
      context.configure({ device, format, alphaMode: 'opaque' })
      // Both temperate biomes cast patterned shadows. The balanced
      // compositor already uses one ray for each four-by-four pixel block.
      const wooded = c.terrain === 7 || c.terrain === 0
      bridge.resize(w, h, !!surface, wooded)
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
        rays = texture('Aerial light', far),
        plume = texture('Hot air over the caldera', c.terrain === 2 ? far : Math.max(w, h)),
        bedColor = texture('Bed colour', surface ? 1 : Math.max(w, h), true),
        bedDepth = texture('Bed depth', surface ? 1 : Math.max(w, h), true),
        waterColor = texture('Water before emissions', surface ? 1 : Math.max(w, h), true)
      const grove = groveTarget(device, w, h, wooded, high)
      const sun = beamTarget(device, w, h),
        columns = sun.createView()
      const size = wooded && surface ? waterResolution(w, h, high) : [1, 1]
      const shore = device.createTexture({
        label: 'Shore / reflected daylight',
        size,
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      })
      const globals = [{ buffer }, depth.createView()]
      const shadeView = shade.createView(),
        raysView = rays.createView()
      const shadowGroup = bind(device, shadows, [...globals, shadeView])
      const rayGroup = bind(device, light, [
        ...globals,
        raysView,
        mist.createView(),
        wind,
        basin.view,
        basin.fine,
        silt.view,
        sea.view,
        plume.createView(),
        columns,
        grove.createView(),
      ])
      const viewGroup = bind(device, display, [
        ...globals,
        color.createView(),
        shadeView,
        raysView,
        bedColor.createView(),
        bedDepth.createView(),
        mist.createView(),
        wind,
        sea.view,
        waterColor.createView(),
        { buffer: channels },
        wake.view,
        plates,
        plume.createView(),
        froth.createView(),
        columns,
        currents,
        shore.createView(),
      ])
      targets = {
        shore,
        grove,
        sun,
        color,
        depth,
        shade,
        rays,
        shadowGroup,
        rayGroup,
        viewGroup,
        bedDepth,
        bedColor,
        waterColor,
        near,
        far,
        high,
        release() {
          for (const tex of [color, depth, shade, rays, plume, bedColor, bedDepth, waterColor, sun, grove, shore])
            tex.destroy()
        },
      }
    }
    function begin(h, blend, high) {
      captured = wanted = complete = false
      frame[beamStart + 8] = 0
      if (closed || h >= 31000 || blend <= 0) return
      const src = renderer.domElement
      if (!src.width || !src.height) return
      try {
        if (frame[0] !== src.width || frame[1] !== src.height || targets?.high !== high)
          allocate(src.width, src.height, high)
        wanted = !!surface && h < 5600 && surface.material.uniforms.filmOpacity.value > 0.001
      } catch (error) {
        fail(error.message)
      }
    }
    // Copy the sunlight before clearing the main view. At this point the
    // hill and cloud maps are complete and no sky or hull has been drawn.
    function clouds(cam, u) {
      if (closed || !targets || !u) return
      try {
        beams.send(cam, u, targets.sun, frame)
      } catch (error) {
        fail(error.message)
      }
    }
    function bed() {
      if (!wanted || closed || captured) return false
      try {
        return (captured = bridge.below(targets.bedColor))
      } catch (error) {
        fail(error.message)
        return false
      }
    }
    function sheet() {
      if (!captured || closed || complete) return
      const texture = targets.waterColor
      try {
        device.queue.copyExternalImageToTexture({ source: renderer.domElement }, { texture }, [
          texture.width,
          texture.height,
        ])
        complete = true
      } catch (error) {
        fail(error.message)
      }
    }
    function render(cam, U, at, h, t, blend = 1, lamp) {
      if (closed) return false
      if (h >= 31000 || blend <= 0) {
        glass.drop()
        canvas.hidden = true
        return false
      }
      try {
        const src = renderer.domElement
        if (!src.width || !src.height) return false
        const { color, depth, shade, rays, shadowGroup, rayGroup, viewGroup } = targets
        writeFrame(frame, c, cam, U, at, h, t, blend)
        U.storm.value.toArray(frame, 72)
        U.rainFront.value.toArray(frame, 76)
        // w of eye is the log-depth range. Only use the spare lanes of right and up.
        frame[11] = targets.near
        frame[15] = targets.far
        frame[19] = complete ? surface.material.uniforms.filmOpacity.value : 0
        frame[59] = complete ? surface.material.uniforms.observingDepth.value : 0
        const encoder = device.createCommandEncoder()
        wake.update(encoder, at, t, U, patch)
        silt.update(encoder, at, t, U, localDust)
        basin.write(frame, U.sandLayer?.value, at, h)
        if (complete && c.terrain === 2) sea.update(encoder, t, at, h, frame, surface)
        if (U.fissures) frame.set(U.fissures.value, 128)
        const count = U.schoolCount?.value || 0
        frame[160] = count
        frame[162] = 0
        frame[163] = complete ? (surface.material.uniforms.polarizer?.value ?? 0) : 0
        if (complete && shelfDepth && shelf.guide.z > 0) {
          if (floorVersion !== shelf.version) {
            device.queue.writeTexture({ texture: shelfDepth }, shelf.data, { bytesPerRow: shelf.extent }, [
              shelf.extent,
              shelf.extent,
            ])
            if (shelf.lanes) {
              const side = shelf.extent / 2
              device.queue.writeTexture(
                { texture: shelfDepth, mipLevel: 1 },
                shelf.lanes,
                { bytesPerRow: side },
                [side, side],
              )
            }
            floorVersion = shelf.version
          }
          const e = shelf.space.elements
          frame[128] = e[0]
          frame[129] = e[4]
          frame[130] = e[8]
          frame[131] = e[12] - shelf.guide.x
          frame[132] = e[2]
          frame[133] = e[6]
          frame[134] = e[10]
          frame[135] = e[14] - shelf.guide.y
          frame[136] = shelf.swimming && shelf.lanes ? 2 / shelf.extent : 0
          frame[162] = 1 / shelf.extent
        }
        frame[161] = complete ? (surface.material.uniforms.shelfView?.value.z ?? 0) : 0
        for (let i = 0; i < count; i++) {
          U.swimmerLines.value[i].toArray(frame, 164 + 8 * i)
          U.swimmerStrokes.value[i].toArray(frame, 168 + 8 * i)
          // Optical projection needs the actual dive depth. The surface
          // wake already incorporates the speed used by the WebGL pass.
          frame[171 + 8 * i] = U.surfaceContacts.value.surfaceHeights[i]
        }
        const imprint = groveFrame(renderer, targets.grove, lamp, c, at, h, cam, frame, groveStart)
        const lake = complete && surface.mirror
        const reflected = lake && renderer.properties.get(lake).__webglTexture
        frame[waterStart + 1] = 0
        if (reflected) {
          const plane = surface.material.uniforms.waterPlane.value
          frame[waterStart] = plane.x
          frame[waterStart + 1] = plane.y
          frame[waterStart + 2] = waterOverscan
        }
        device.queue.writeBuffer(buffer, 0, frame)
        bridge.capture(
          color, depth, complete ? targets.bedDepth : null, imprint,
          reflected && { source: reflected, target: targets.shore },
        )
        if (complete && c.terrain !== 2) sea.update(encoder, t)
        dispatch(encoder, shadows, shadowGroup, shade)
        dispatch(encoder, light, rayGroup, rays)
        const control = cam.userData?.portrait
        const film = glass.begin(control, depth)
        const output = context.getCurrentTexture().createView()
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: film?.picture ?? output,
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
        // A known focal plane needs neither a GPU readback nor an
        // autofocus sample. Keep the normal camera's meter independent.
        const manual = control?.plane > 0
        if (film)
          film.expose(
            encoder, output, frame, t, manual ? -1 / control.plane : control.mode, !manual, control.fNumber,
          )
        device.queue.submit([encoder.finish()])
        if (film && !manual) glass.read(control)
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
    return {
      begin, clouds, bed, sheet, render, canvas, dispose, format: mist.format,
      submitted: () => device.queue.onSubmittedWorkDone(),
    }
  } catch (error) {
    dispose()
    throw error
  }
}
