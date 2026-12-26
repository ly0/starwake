// Rebuild the actual waterline cuts, then locate them from a moving eye.
// Tests use the real atlas and the presentation pass's WGSL projection.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const charts = []
for (const name of ['cameraProof', 'cameraProof/ocean']) charts.push((await chartworld(name)).chart)
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1216, 806, 0)
    for (const [i, chart] of [...charts, (await chartworld('cameraProof/lava')).chart].entries()) {
      const warm = await p.evaluate(upload, { chart, quality: i === 0 ? 'high' : null })
      console.log('River texture', warm)
      assert.equal(warm.bytes, [4096 * 1024 * 4, 4096 * 768 * 4, 0][i])
      assert.equal(warm.uploads, i < 2 ? 1 : 0)
      assert.equal(warm.different, 0)
      assert.equal(warm.gl, 0)
    }
    const result = await p.evaluate(probe, charts)
    if (process.argv.includes('--require-device')) assert(result)
    if (result)
      for (const row of result) {
        console.log(row)
        assert.equal(row.pixels, 4096 * (row.cascade ? 1024 : 768))
        if (row.cascade) {
          assert(row.lipChecks > 100 && row.inlet > 15)
          assert.equal(row.oldPixels, 4096 * 768)
          assert.equal(row.oldDrift, 0)
        } else assert.equal(row.lipChecks + row.inlet, 0)
        assert.equal(row.diverged, 0)
        assert.equal(row.worker, 1)
        assert(row.shores > 900 && row.contacts > 31000)
        assert(row.bows > 55000 && row.pools > 35000 && row.jets > 18000)
        assert(row.port > 25000 && row.starboard > 25000)
        assert(row.crossings > 1800 && row.missing === 0)
        assert(row.px < 0.032 && row.worst < 6 && row.mean < 0.36)
      }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function probe(charts) {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) return null
  const gpu = await adapter.requestDevice()
  const { basis, Crust, unitPoint } = await import('./crust.js')
  const { localPoint } = await import('./terrainkit.js')
  const { flowFrame, flowTable, riverPoint, springFlow } = await import('./river.js')
  const { flowForms, streamPrint, uploadCurrent } = await import('./flowforms.js')
  const { streamImage, streamBeds } = await import('./rockflow.js')
  const { loadThicket, loadSkerries } = await import('./thicket.js')
  const { print, lightFrameFloats, springStart } = await import('./suntrace.js')
  const detail = await loadThicket(),
    coast = await loadSkerries()
  const module = gpu.createShaderModule({
    code:
      print +
      `
    @group(1) @binding(0) var<storage,read> anchors:array<vec4f>;
    @group(1) @binding(1) var<storage,read_write> outData:array<vec4f>;
    @compute @workgroup_size(64)
    fn riverCheck(@builtin(global_invocation_id) p:vec3u){
       if(p.x>=arrayLength(&anchors)){return;}
       let flow=stream(anchors[p.x].xyz);
       let uv=waterlineUV(flow.waterline);
       outData[p.x*2]=vec4f(uv,flow.travel,flow.rapid);
       outData[p.x*2+1]=textureSampleLevel(rockFlow,wrap,uv,0.);
    }`,
  })
  const pipeline = await gpu.createComputePipelineAsync({
    layout: 'auto',
    compute: { module, entryPoint: 'riverCheck' },
  })
  const U = GPUBufferUsage
  const buffer = (size, usage) => gpu.createBuffer({ size, usage })
  const sampler = gpu.createSampler({
    addressModeU: 'repeat',
    addressModeV: 'repeat',
    magFilter: 'linear',
    minFilter: 'linear',
  })
  const bind = (index, rows) =>
    gpu.createBindGroup({
      layout: pipeline.getBindGroupLayout(index),
      entries: rows.map(([binding, resource]) => ({ binding, resource })),
    })
  const stats = []
  const WorkerCtor = window.Worker
  let worker = 0
  window.Worker = class extends WorkerCtor {
    constructor(url, options) {
      super(url, options)
      if (String(url).endsWith('/rapidworker.js')) this.addEventListener('message', () => worker++)
    }
  }
  try {
    for (const chart of charts) {
      const c = new Crust(chart)
      const shore = c.terrain === 0 ? coast : null
      worker = 0
      const forms = flowForms(c, detail, shore)
      let shores = 0,
        lipChecks = 0,
        inlet = 0,
        oldPixels = 0,
        oldDrift = 0,
        contacts = 0
      const field = streamImage(c, forms, (q, r, cut) => {
        if (cut.edges.length % 4 !== 0 || cut.edges.some((n) => !Number.isFinite(n)))
          throw Error('unpaired crossing')
        if (r.site === chart.sites.length) inlet++
        shores++
        contacts += cut.edges.length / 4
      })
      const replica = await streamPrint(c, detail, shore)
      let diverged = 0,
        bows = 0,
        port = 0,
        starboard = 0,
        pools = 0,
        jets = 0,
        px = 0,
        crossings = 0,
        missing = 0,
        worst = 0,
        sum = 0
      const { width, height, pixels } = field
      for (let i = 0; i < pixels.length; i++) diverged += pixels[i] !== replica.pixels[i]
      for (let i = 0; i < pixels.length; i += 4) {
        bows += pixels[i] > 4
        port += pixels[i + 1] < 126
        starboard += pixels[i + 1] > 130
        pools += pixels[i + 2] > 66
        jets += pixels[i + 3] > 66
      }
      const params = new Float32Array(lightFrameFloats)
      const profile = flowTable(chart)
      const frame = buffer(params.byteLength, U.UNIFORM | U.COPY_DST)
      const nodes = buffer(profile.byteLength, U.STORAGE | U.COPY_DST)
      gpu.queue.writeBuffer(nodes, 0, profile)
      const group = bind(0, [
        [0, { buffer: frame }],
        [8, sampler],
        [11, { buffer: nodes }],
        [17, uploadCurrent(gpu, replica)],
      ])
      if (chart.spring?.blocks?.length) {
        const legacy = streamImage(c, forms.slice(0, 4))
        oldPixels = legacy.width * legacy.height
        for (let i = 0; i < legacy.pixels.length; i++) if (legacy.pixels[i] !== field.pixels[i]) oldDrift++
      }
      for (const bed of streamBeds(c)) {
        if (!bed) continue
        const r = bed.route
        const rows = []
        const span = 255 * r.step
        for (const q of bed.rocks) {
          const u = (q.s - r.start) / r.step,
            lo = Math.floor(u),
            f = u - lo
          const a = r.nodes[lo],
            b = r.nodes[lo + 1]
          const side = q.t - (a[0] + f * (b[0] - a[0]))
          const extent = bed.district !== undefined ? 30 : Math.max(51, 2.2 * (a[2] + f * (b[2] - a[2])) + 12)
          const v = 0.5 + (0.5 * side) / extent
          if (v < 0.02 || v > 0.98) continue
          rows.push({ q, x: (u * width) / 255 - 0.5, y: (v + r.site) * 256 - 0.5 })
        }
        const pos = new Float32Array(rows.length * 4)
        const n = pos.byteLength
        const input = buffer(n, U.STORAGE | U.COPY_DST),
          output = buffer(n * 2, U.STORAGE | U.COPY_SRC)
        const download = buffer(n * 2, U.COPY_DST | U.MAP_READ)
        const checks = bind(1, [
          [0, { buffer: input }],
          [1, { buffer: output }],
        ])
        for (const [index, h] of [
          [16, 106],
          [226, 1688],
        ]) {
          const at = riverPoint(bed, c.R, index, 22)
          const grid = basis(at)
          for (const [i, { q }] of rows.entries()) {
            const point = localPoint(grid, c.R, q.at, q.stage)
            point[1] -= h
            pos.set(point, i * 4)
          }
          params[27] = 604800
          params[31] = h
          params[32] = c.R
          flowFrame(params, 60, c, grid, unitPoint(at, c.R), h)
          springFlow(params, springStart, c, grid, unitPoint(at, c.R), h)
          gpu.queue.writeBuffer(frame, 0, params)
          gpu.queue.writeBuffer(input, 0, pos)
          const enc = gpu.createCommandEncoder()
          const pass = enc.beginComputePass()
          pass.setPipeline(pipeline)
          pass.setBindGroup(0, group)
          pass.setBindGroup(1, checks)
          pass.dispatchWorkgroups(Math.ceil(rows.length / 64))
          pass.end()
          enc.copyBufferToBuffer(output, 0, download, 0, n * 2)
          gpu.queue.submit([enc.finish()])
          await download.mapAsync(GPUMapMode.READ)
          const vec = new Float32Array(download.getMappedRange())
          for (const [i, { x, y }] of rows.entries()) {
            const j = i * 8
            if (vec[j] === 0) missing++
            px = Math.max(px, Math.abs(vec[j] * width - 0.5 - x), Math.abs(vec[j + 1] * height - 0.5 - y))
            const a = Math.floor(x),
              b = Math.floor(y),
              u = x - a,
              v = y - b
            for (let k = 0; k < 4; k++) {
              const p = k + 4 * (b * width + a)
              const north = pixels[p] * (1 - u) + pixels[p + 4] * u
              const south = pixels[p + 4 * width] * (1 - u) + pixels[p + 4 * width + 4] * u
              const err = Math.abs(north * (1 - v) + south * v - 255 * vec[j + k + 4])
              sum += err
              worst = Math.max(err, worst)
            }
            if (bed.district !== undefined) lipChecks++
            crossings++
          }
          download.unmap()
        }
        input.destroy()
        output.destroy()
        download.destroy()
      }
      frame.destroy()
      nodes.destroy()
      stats.push({
        kind: c.terrain,
        pixels: width * height,
        cascade: !!chart.spring?.blocks?.length,
        inlet,
        lipChecks,
        oldPixels,
        oldDrift,
        worker,
        diverged,
        shores,
        contacts,
        bows,
        port,
        starboard,
        pools,
        jets,
        crossings,
        missing,
        px,
        worst,
        mean: sum / (crossings * 4),
      })
    }
    return stats
  } finally {
    window.Worker = WorkerCtor
    gpu.destroy()
  }
}

// A lava plain has no river image. Where there is a river, verify
// the entire WebGL image before the first visible frame, including the
// original three rivers on a world without the waterfall.
async function upload({ chart, quality }) {
  const { landscape } = await import('./landscape.js')
  const renderer = await landscape(document.createElement('canvas'), chart, undefined, quality)
  const gl = renderer.gl.getContext()
  const send = gl.texSubImage2D
  let bytes = 0,
    uploads = 0,
    different = 0,
    map
  try {
    renderer.scene.traverse((node) => {
      const flow = node.material?.uniforms?.streamPrint?.value
      if (!flow) return
      if (map && map !== flow) throw Error('Duplicate stream atlas')
      map = flow
    })
    gl.texSubImage2D = function (...args) {
      if (map && args.at(-1) === map.image.data) uploads++
      return send.apply(this, args)
    }
    renderer.resize(720, 448, 1)
    await renderer.prepare({ at: chart.home, height: chart.start, phase: 'depart' }, 'max', true)
    if (map) {
      const texture = renderer.gl.properties.get(map).__webglTexture
      if (!texture) throw Error('Cold stream atlas')
      const previous = gl.getParameter(gl.FRAMEBUFFER_BINDING)
      const fb = gl.createFramebuffer()
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
          throw Error('Incomplete stream atlas')
        const { width, height, data } = map.image
        const pixels = new Uint8Array(width * height * 4)
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        bytes = pixels.length
        for (let i = 0; i < pixels.length; i++) if (data[i] !== pixels[i]) different++
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, previous)
        gl.deleteFramebuffer(fb)
      }
      renderer.gl.initTexture(map)
    }
    return { bytes, uploads, different, gl: gl.getError() }
  } finally {
    gl.texSubImage2D = send
    renderer.dispose()
  }
}
