// Send a changing, asymmetric depth field through the actual WebGL
// shadow sampler and WebGPU handoff. Probe each frame in world space.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1182, 750, 0)
    const results = await p.evaluate(profile)
    if (process.argv.includes('--require-device')) assert.ok(results)
    if (results) {
      assert.equal(results.length, 6)
      for (const row of results) {
        console.log('forest light', row)
        assert.equal(row.gl, 0)
        assert(row.lit > 1300 && row.shaded > 1300)
        assert.equal(row.missed, 0)
        assert(row.error < 0.009)
        assert(row.bright > 140 && row.calm > 0 && row.stencil < 0.014)
      }
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function profile() {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter || adapter.info?.isFallbackAdapter) return null
  const device = await adapter.requestDevice()
  const T = await import('three')
  const { groveTarget, groveFrame, groveProbe, groveFields } = await import('./grovelight.js')
  const { reliefPass } = await import('./reliefpass.js')
  const renderer = new T.WebGLRenderer({
    alpha: false,
    stencil: true,
    antialias: true,
    logarithmicDepthBuffer: true,
  })
  renderer.shadowMap.enabled = true
  const gl = renderer.getContext()
  const bridge = reliefPass(renderer, device)
  const n = 2048
  const lamp = new T.DirectionalLight()
  lamp.castShadow = true
  const camera = lamp.shadow.camera
  Object.assign(camera, { left: -175, right: 175, bottom: -175, top: 175, near: 1, far: 780 })
  camera.updateProjectionMatrix()
  const depthTexture = new T.DepthTexture(n, n)
  depthTexture.compareFunction = T.LessEqualCompare
  const map = (lamp.shadow.map = new T.WebGLRenderTarget(n, n, { depthTexture }))
  const phase = { value: 0 }
  const mask = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { phase },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
    uniform int phase;
    void main(){
      ivec2 p=ivec2(gl_FragCoord.xy);
      int tile=p.x<1024?32:64;
      int a=((p.x/tile)+3*(p.y/tile)+phase)&7;
      gl_FragDepth=.382+.021*float(a);
      gl_FragColor=vec4(1.);
    }`,
    }),
  )
  mask.frustumCulled = false
  const count = 8192,
    bytes = count * 16,
    U = GPUBufferUsage
  const points = device.createBuffer({ size: bytes, usage: U.STORAGE | U.COPY_DST })
  const params = device.createBuffer({ size: 64, usage: U.UNIFORM | U.COPY_DST })
  const output = device.createBuffer({ size: bytes, usage: U.STORAGE | U.COPY_SRC })
  const read = device.createBuffer({ size: bytes, usage: U.MAP_READ | U.COPY_DST })
  const results = []
  try {
    device.pushErrorScope('validation')
    const program = device.createShaderModule({
      code: `
    struct S { ${groveFields} }
    @group(0) @binding(0) var<uniform> f:S;
    @group(0) @binding(1) var linearRepeat:sampler;
    @group(0) @binding(2) var<storage,read> probes:array<vec4f>;
    @group(0) @binding(3) var<storage,read_write> responses:array<vec4f>;
    ${groveProbe}
    @compute @workgroup_size(64)
    fn inspect(@builtin(global_invocation_id) id:vec3u){
      let q=probes[id.x];
      let p=vec4f(q.xyz,1.);
      let at=vec2i(vec2f(dot(p,f.groveX),dot(p,f.groveY))*vec2f(textureDimensions(groveDepth)));
      let d=textureLoad(groveDepth,at,0).rg;
      responses[id.x]=vec4f(aperture(lightPoint(p)),d);
    }`,
    })
    const kernel = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: program, entryPoint: 'inspect' },
    })
    const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' })
    const pos = new T.Vector3(),
      data = new Float32Array(count * 4),
      frame = new Float32Array(48)
    const receiver = new T.PerspectiveCamera()
    const crust = { level: () => 151 }
    const update = (texture, alt = 154) =>
      groveFrame(renderer, texture, lamp, crust, [0, 0], alt, receiver, frame, 32)
    for (const [w, h] of [
      [1201, 805],
      [389, 767],
      [1043, 1115],
    ]) {
      renderer.setSize(w, h, false)
      bridge.resize(w, h, false, true)
      const blank = () =>
        device.createTexture({
          size: [w, h],
          format: 'rgba8unorm',
          usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
        })
      const color = blank(),
        depth = blank()
      const target = groveTarget(device, w, h, true)
      if (target.width !== Math.min(w, 640) || target.height !== Math.min(h, 640))
        throw Error('Shadow window')
      const inactive = groveTarget(device, w, h, false)
      const args = device.createBindGroup({
        layout: kernel.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: params } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: { buffer: points } },
          { binding: 3, resource: { buffer: output } },
          { binding: 11, resource: target.createView() },
        ],
      })
      for (const turn of [0, 3]) {
        phase.value = turn
        lamp.position
          .set(turn - 1, 0.93, 1.6)
          .normalize()
          .multiplyScalar(355)
        lamp.updateMatrixWorld()
        lamp.shadow.updateMatrices(lamp)
        renderer.setRenderTarget(map)
        renderer.render(mask, camera)
        renderer.setRenderTarget(null)
        gl.clearColor(0.25, 0.5, 1, 1)
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        frame[21] = lamp.position.y / 355
        // Move the receiver without moving the light. Measure in the
        // original shadow texture, independently of the crop transform.
        receiver.position.set(turn * 8, turn * 1.5, turn * -4)
        const centre = receiver.position.clone().applyMatrix4(lamp.shadow.matrix).multiplyScalar(n)
        const source = update(target)
        if (
          Math.abs(source.x + target.width * 0.5 - centre.x) > 0.50001 ||
          Math.abs(source.y + target.height * 0.5 - centre.y) > 0.50001
        )
          throw Error('Window left the receiver')
        if (!source || frame[44] !== 1) throw Error('Missing canopy')
        device.queue.writeBuffer(params, 0, frame, 32, 16)
        bridge.capture(color, depth, null, source)
        const raw = new Uint8Array(4)
        gl.readPixels(16, 32, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, raw)
        if (raw[2] !== 255 || Math.abs(raw[1] - 128) > 1 || gl.getParameter(gl.SAMPLER_BINDING))
          throw Error('Shadow state leaked')
        const inverse = lamp.shadow.matrix.clone().invert()
        // The nearest depth step is 16.36 m, safely past the end of
        // the overhang ramp. Count nearer neighbours on the CPU.
        const score = new Float32Array(count)
        const cell = (x, y) => {
          const stride = x < n / 2 ? 32 : 64
          return (Math.floor(x / stride) + 3 * Math.floor(y / stride) + turn) & 7
        }
        for (let i = 0; i < count; i++) {
          const x = Math.floor(centre.x + ((((i + 0.21) * 0.871957) % 1) - 0.5) * target.width * 0.672)
          const y = Math.floor(centre.y + ((((i + 0.74) * 0.636427) % 1) - 0.5) * target.height * 0.672)
          const center = cell(x, y)
          const d = 0.382 + 0.021 * center
          let nearer = 0
          for (const sign of [-1, 1]) {
            if (cell(x + 11 * sign, y) < center) nearer++
            if (cell(x, y + 11 * sign) < center) nearer++
            for (const v of [-1, 1]) if (cell(x + 17 * sign, y + 17 * v) < center) nearer++
          }
          score[i] = Math.round(Math.min(1, nearer * 0.205) * 255) / 255
          pos
            .set((x + 0.5) / n, (y + 0.5) / n, 0.4555)
            .applyMatrix4(inverse)
            .toArray(data, i * 4)
          data[i * 4 + 3] = d
        }
        device.queue.writeBuffer(points, 0, data)
        const op = device.createCommandEncoder(),
          pass = op.beginComputePass()
        pass.setPipeline(kernel)
        pass.setBindGroup(0, args)
        pass.dispatchWorkgroups(count / 64)
        pass.end()
        op.copyBufferToBuffer(output, 0, read, 0, bytes)
        device.queue.submit([op.finish()])
        await read.mapAsync(GPUMapMode.READ)
        const values = new Float32Array(read.getMappedRange())
        let stencil = 0,
          error = 0,
          lit = 0,
          shaded = 0,
          bright = 0,
          calm = 0,
          missed = 0
        for (let i = 0; i < bytes / 4; i += 4) {
          const z = data[i + 3],
            v = values[i]
          error = Math.max(error, 779 * Math.abs((values[i + 2] * 256 + values[i + 3]) / 257 - z))
          if (z > 0.4555) {
            lit++
            const opening = score[i / 4]
            stencil = Math.max(stencil, Math.abs(v - (0.054 + 2.84 * opening * opening)))
            if (opening === 1) bright++
            if (opening === 0) calm++
          } else shaded++
          if (values[i + 1] < 0.99 || v > 0.01 !== z > 0.4555) missed++
        }
        read.unmap()
        results.push({
          w,
          h,
          turn,
          lit,
          shaded,
          bright,
          calm,
          missed,
          stencil,
          error,
          gl: gl.getError(),
        })
        for (const sign of [-1, 1]) {
          receiver.position.set(sign * 540, 0, -sign * 880)
          const edge = update(target)
          if (
            !edge ||
            edge.x < 17 ||
            edge.y < 17 ||
            edge.x + target.width + 17 > n ||
            edge.y + target.height + 17 > n
          )
            throw Error('Overhang sample outside shadow map')
        }
        receiver.position.set(0, 0, 0)
        for (const [texture, sun, height] of [
          [target, -0.2, 154],
          [inactive, 0.8, 154],
          [target, 0.8, 875],
          [target, 0.8, 5200],
        ]) {
          frame[21] = sun
          frame[44] = 1
          if (update(texture, height) || frame[44]) throw Error('Stale canopy')
        }
      }
      for (const texture of [color, depth, target, inactive]) texture.destroy()
    }
    const bad = await device.popErrorScope()
    if (bad) throw Error(bad.message)
    return results
  } finally {
    mask.material.dispose()
    mask.geometry.dispose()
    lamp.shadow.dispose()
    bridge.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    device.destroy()
  }
}
