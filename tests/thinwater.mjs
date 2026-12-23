// Send identical depth ramps and travel phases through the two production
// contact functions. Compare real transform-feedback and compute readbacks
// with the analytic envelope, including its periodic seam and the far fade.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1168, 812, 0)
    const metrics = await p.evaluate(sample)
    console.log(metrics)
    assert.equal(metrics.channels, 256 * 2 * 97 * 4)
    if (process.argv.includes('--require-device')) assert(metrics.gpu)
    assert(metrics.clear === 256 * 2 && metrics.opaque === 256 * 2)
    assert(metrics.removed === 0 && metrics.reverse === 0 && metrics.invalid === 0)
    assert(metrics.worst < 0.014 && metrics.delta < 0.008 && metrics.seam < 0.00003)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function sample() {
  const { bankFilm, bankLight } = await import('./thinwater.js')
  const n = 256 * 2 * 97
  const records = new Float32Array(n * 12)
  let state = 7324573
  function rand() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  for (let i = 0; i < 256; i++) {
    const time = [0, 0.125, 1.5, 7.984375, 127.99609375, 2496.125, 29793.625, 604800.375][i % 8]
    const travel = i % 5 === 0 ? 0 : rand() * 2300
    const dist = i < 180 ? rand() * 275 : 350 + rand() * 530
    const row = [
      0,
      dist,
      time,
      travel,
      (rand() - 0.5) * 106,
      rand(),
      rand(),
      rand(),
      rand(),
      i % 4 === 0 ? 0 : i % 4 === 1 ? 1 : rand(),
    ]
    for (let j = 0; j < 97; j++) {
      const idx = (i * 194 + j * 2) * 12
      row[0] = j < 64 ? j / 128 : 0.5 + (j - 64) / 16
      records.set(row, idx)
      records.set(row, idx + 12)
      records[idx + 14] += 8
    }
  }
  const inputs = 'p.x,p.y,p.z,p.w,q.x,q.y,q.z,q.w,r.x,r.y'
  const gl = document.createElement('canvas').getContext('webgl2')
  const program = gl.createProgram()
  for (const [kind, source] of [
    [
      gl.VERTEX_SHADER,
      `#version 300 es
    precision highp float;
    in vec4 p,q,r;
    out vec4 probe;
    ${bankFilm}
    void main(){
      probe=bankSkin(${inputs});
      gl_Position=vec4(0.,0.,0.,1.);
    }`,
    ],
    [
      gl.FRAGMENT_SHADER,
      `#version 300 es
    precision highp float;
    out vec4 color;
    void main(){color=vec4(1.);}`,
    ],
  ]) {
    const s = gl.createShader(kind)
    gl.shaderSource(s, source)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
    gl.attachShader(program, s)
    gl.deleteShader(s)
  }
  gl.transformFeedbackVaryings(program, ['probe'], gl.INTERLEAVED_ATTRIBS)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, records, gl.STATIC_DRAW)
  for (const [k, name] of ['p', 'q', 'r'].entries()) {
    const a = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(a)
    gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 48, k * 16)
  }
  const movie = new Float32Array(n * 4)
  const out = gl.createBuffer()
  gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, out)
  gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, movie.byteLength, gl.STREAM_READ)
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, out)
  gl.enable(gl.RASTERIZER_DISCARD)
  gl.beginTransformFeedback(gl.POINTS)
  gl.drawArrays(gl.POINTS, 0, n)
  gl.endTransformFeedback()
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null)
  gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, out)
  gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, movie)
  if (gl.getError()) throw Error('WebGL readback failure')
  gl.deleteBuffer(out)
  gl.deleteBuffer(buffer)
  gl.deleteProgram(program)
  const adapter = await navigator.gpu?.requestAdapter()
  let light
  if (adapter) {
    const dev = await adapter.requestDevice()
    try {
      dev.pushErrorScope('validation')
      const mod = dev.createShaderModule({
        code:
          bankLight +
          `
    @group(0) @binding(0) var<storage,read> rows:array<vec4f>;
    @group(0) @binding(1) var<storage,read_write> result:array<vec4f>;
    @compute @workgroup_size(64) fn measure(@builtin(global_invocation_id) id:vec3u){
      if(id.x>=arrayLength(&result)){return;}
      let i=3u*id.x;
      let p=rows[i];
      let q=rows[i+1u];
      let r=rows[i+2u];
      result[id.x]=bankSkin(${inputs});
    }`,
      })
      const job = await dev.createComputePipelineAsync({
        layout: 'auto',
        compute: { module: mod, entryPoint: 'measure' },
      })
      const size = movie.byteLength
      const U = GPUBufferUsage
      const a = dev.createBuffer({ size: records.byteLength, usage: U.STORAGE | U.COPY_DST })
      const b = dev.createBuffer({ size, usage: U.STORAGE | U.COPY_SRC })
      const c = dev.createBuffer({ size, usage: U.COPY_DST | U.MAP_READ })
      dev.queue.writeBuffer(a, 0, records)
      const group = dev.createBindGroup({
        layout: job.getBindGroupLayout(0),
        entries: [a, b].map((buffer, binding) => ({ binding, resource: { buffer } })),
      })
      const encoder = dev.createCommandEncoder()
      const pass = encoder.beginComputePass()
      pass.setPipeline(job)
      pass.setBindGroup(0, group)
      pass.dispatchWorkgroups(Math.ceil(n / 64))
      pass.end()
      encoder.copyBufferToBuffer(b, 0, c, 0, size)
      dev.queue.submit([encoder.finish()])
      await c.mapAsync(GPUMapMode.READ)
      light = new Float32Array(c.getMappedRange().slice())
      c.unmap()
      const error = await dev.popErrorScope()
      if (error) throw Error(error.message)
    } finally {
      dev.destroy()
    }
  }
  function curve(a, b, x) {
    const k = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)
  }
  let clear = 0,
    opaque = 0,
    removed = 0,
    reverse = 0,
    invalid = 0,
    worst = 0,
    delta = 0,
    seam = 0
  const coeffs = light ? [movie, light] : [movie]
  for (let j = 0; j < n; j++) {
    const [h, d, t, u, v, a, b, c, holes, rock] = records.subarray(j * 12, j * 12 + 10)
    const row = j * 4
    const near = 1 - curve(350, 780, d)
    const phase = u - (t % 8)
    const pulse = Math.sin((0.375 * phase + 0.083 * v) * 2 * Math.PI + 2.19 * b)
    const ripple = Math.sin((phase + 0.371 * v) * 2 * Math.PI + 3.7 * c)
    const wide = 0.112 + 0.081 * a + 0.141 * b + 0.054 * pulse + 0.023 * ripple
    const depth = wide * (1 - rock) + (0.062 + 0.046 * c) * rock
    const band = near * (1 - curve(0.27, 1.82, h))
    const ref = [
      1 - near * (1 - curve(0.014, depth, h)),
      1 - band * (0.927 - 0.78 * holes) * (1 - 0.96 * rock),
      holes * (1 - curve(0.036, 0.147, Math.abs(h - depth - 0.063))),
      band,
    ]
    if (h === 0) clear++
    if (h === 2.5) opaque++
    for (const series of coeffs) {
      if (h > 0 && series[row] + 1e-6 < series[row - 8]) reverse++
      if ((h === 0 && d < 350 && series[row] !== 0) || (h >= 0.5 && series[row] !== 1)) removed++
      for (let k = 0; k < 4; k++) {
        const m = row + k,
          value = series[m]
        if (!(value >= -1e-6 && value <= 1.000001)) invalid++
        worst = Math.max(worst, Math.abs(value - ref[k]))
        delta = Math.max(delta, Math.abs(value - movie[m]))
        if (j % 2 === 1) seam = Math.max(seam, Math.abs(value - series[m - 4]))
      }
    }
  }
  return {
    channels: movie.length,
    gpu: !!light,
    clear,
    opaque,
    removed,
    reverse,
    invalid,
    worst,
    delta,
    seam,
  }
}
