// Inspect positions from the production vertex shader on a real WebGL 2
// context. Check the trajectory relative to the measured downhill slope.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const charts = []
for (const name of ['cameraProof', 'cameraProof/ocean']) charts.push((await chartworld(name)).chart)
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1216, 806, 0)
    const rows = await p.evaluate(probe, charts)
    for (const row of rows) {
      console.log(row)
      if (row.cascade) assert(row.upstream > 16)
      else assert.equal(row.upstream, 0)
      assert(row.samples > 600 && row.workerError === 0 && row.dry === 0)
      assert(row.gradeError < 0.001 && row.stageError < 0.002 && row.unitError < 1e-6)
      assert(row.beads > 6000 && row.rebounds > 250 && row.lateral > 240 && row.clips === 0)
      assert(row.apex > 0.24 && row.deviation < 0.003 && row.skip < 0.003 && row.sheets > 300)
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function probe(charts) {
  const { Crust } = await import('./crust.js')
  const { polar, dot3, mix } = await import('./geodesy.js')
  const { gridBasis } = await import('./heightfield.js')
  const { flowForms, streamPrint } = await import('./flowforms.js')
  const { streamImage, lipStride, streamBeds } = await import('./rockflow.js')
  const { loadThicket, loadSkerries } = await import('./thicket.js')
  const { bowWaves, bowTemplate } = await import('./bowwave.js')
  const detail = await loadThicket(),
    coast = await loadSkerries()
  const gl = document.createElement('canvas').getContext('webgl2')
  const template = bowTemplate()
  const count = Math.max(...template.bead.array)
  if (count !== 49 || template.index.count !== 3480) throw Error('incomplete mesh')
  function feedback(shader, data, g) {
    const program = gl.createProgram()
    function add(type, code) {
      const s = gl.createShader(type)
      gl.shaderSource(s, code)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(program, s)
      gl.deleteShader(s)
    }
    add(
      gl.VERTEX_SHADER,
      `#version 300 es
  precision highp float;
  precision highp int;
  in vec3 position;
  const mat4 modelMatrix=mat4(1.);
  const mat4 modelViewMatrix=mat4(1.);
  const mat4 projectionMatrix=mat4(1.);
  const vec3 cameraPosition=vec3(0.);
  ` +
        shader
          .replace(/#include .*/g, '')
          .replaceAll('attribute ', 'in ')
          .replaceAll('varying ', 'out '),
    )
    add(
      gl.FRAGMENT_SHADER,
      `#version 300 es
  precision highp float;
  out vec4 outColor;
  void main(){outColor=vec4(1.);}`,
    )
    gl.transformFeedbackVaryings(program, ['pos', 'wet'], gl.INTERLEAVED_ATTRIBS)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    const input = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, input)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
    for (const [name, offset, n] of [
      ['source', 0, 4],
      ['axis', 4, 4],
      ['surge', 8, 4],
      ['bead', 12, 1],
      ['position', 13, 3],
    ]) {
      const index = gl.getAttribLocation(program, name)
      gl.enableVertexAttribArray(index)
      gl.vertexAttribPointer(index, n, gl.FLOAT, false, 64, 4 * offset)
    }
    const dest = gl.createBuffer()
    const n = data.length / 16
    const target = gl.TRANSFORM_FEEDBACK_BUFFER
    gl.bindBuffer(target, dest)
    gl.bufferData(target, n * 28, gl.STREAM_READ)
    gl.uniform1f(gl.getUniformLocation(program, 'gravity'), g)
    gl.uniform1f(gl.getUniformLocation(program, 'span'), 3000)
    gl.enable(gl.RASTERIZER_DISCARD)
    function step(time) {
      gl.uniform1f(gl.getUniformLocation(program, 'clock'), time % 128)
      gl.bindBufferBase(target, 0, dest)
      gl.beginTransformFeedback(gl.POINTS)
      gl.drawArrays(gl.POINTS, 0, n)
      gl.endTransformFeedback()
      gl.bindBufferBase(target, 0, null)
      const points = new Float32Array(n * 7)
      gl.bindBuffer(target, dest)
      gl.getBufferSubData(target, 0, points)
      if (gl.getError() || !points.every(Number.isFinite)) throw Error('capture failed')
      return points
    }
    const dt = 1 / 32
    const a = step(128 - dt),
      b = step(128),
      d = step(128 + dt)
    gl.disable(gl.RASTERIZER_DISCARD)
    gl.deleteBuffer(input)
    gl.deleteBuffer(dest)
    gl.deleteProgram(program)
    let apex = 0,
      beads = 0,
      sheets = 0,
      deviation = 0,
      skip = 0
    for (let j = 0; j < n; j++) {
      const k = j * 7,
        q = j * 16
      const height = (p) =>
        p[k + 1] - data[q + 1] - (p[k] - data[q]) * data[q + 6] - (p[k + 2] - data[q + 2]) * data[q + 7]
      if (height(b) < -0.001) throw Error('below surface')
      if (!data[q + 12]) {
        if (height(b) > 0.017) sheets++
        continue
      }
      if (!(b[k + 3] > a[k + 3] && d[k + 3] > b[k + 3] && d[k + 3] < 1)) continue
      beads++
      apex = Math.max(apex, height(b))
      deviation = Math.max(deviation, Math.abs(height(a) + height(d) - 2 * height(b) + g * dt * dt))
      for (const m of [k, k + 2]) skip = Math.max(skip, Math.abs(a[m] + d[m] - 2 * b[m]))
    }
    return { beads, apex, sheets, deviation, skip }
  }

  const rows = []
  for (const chart of charts) {
    const c = new Crust(chart)
    const shore = c.terrain === 0 ? coast : null
    const field = streamImage(c, flowForms(c, detail, shore))
    const replica = await streamPrint(c, detail, shore)
    const spray = bowWaves(c, replica, {}, { uniforms: {} }, null)
    let shader = '',
      samples = 0,
      workerError = 0,
      dry = 0,
      stageError = 0,
      gradeError = 0,
      unitError = 0,
      rebounds = 0,
      lateral = 0,
      clips = 0
    const records = []
    spray.scene.traverse((mesh) => {
      if (!mesh.geometry) return
      shader = mesh.material.vertexShader
      const bounds = mesh.geometry.boundingSphere
      const source = mesh.geometry.attributes.source
      const { x, y, z } = bounds.center
      for (let i = 0; i < source.count; i++)
        if (Math.hypot(source.getX(i) - x, source.getY(i) - y, source.getZ(i) - z) > bounds.radius - 17.99)
          clips++
    })
    let upstream = 0
    for (const bed of streamBeds(c)) {
      if (!bed) continue
      const { route: r, along } = bed
      const { u, e, n } = gridBasis(chart.sites[bed.district ?? r.site].at)
      const src = field.lips[r.site],
        dest = replica.lips[r.site]
      if (src.length !== dest.length || src.length % lipStride !== 0) throw Error('record size')
      for (let k = 0; k < src.length; k++) if (src[k] !== dest[k] || !Number.isFinite(dest[k])) workerError++
      for (let k = 0; k < src.length; k += lipStride) {
        samples++
        if (bed.district !== undefined) upstream++
        const record = src.subarray(k, k + lipStride)
        const [x, y, z, , ax, az, sx, sz, f, v] = record
        if (f < -0.21) rebounds++
        if (Math.abs(v) > 0.6) lateral++
        const p = u.map((a, i) => (c.R + y) * a + x * e[i] - z * n[i])
        const radius = Math.hypot(...p)
        const h = radius - c.R
        const s = (dot3(p, along) * c.R) / radius
        const j = (s - r.start) / r.step
        const l = Math.floor(j)
        const a = r.nodes[l],
          b = r.nodes[l + 1]
        stageError = Math.max(stageError, Math.abs(h - mix(a[1], b[1], j - l)))
        if (h - c.at(polar(p)) < 0.077) dry++
        const incline = (b[1] - a[1]) / r.step
        gradeError = Math.max(
          gradeError,
          Math.abs(sx - incline * dot3(e, along) + x / c.R),
          Math.abs(sz + incline * dot3(n, along) + z / c.R),
        )
        unitError = Math.max(unitError, Math.abs(Math.hypot(ax, az) - 1))
        if (samples % 3 !== 0) continue
        for (let i = 1; i <= count; i++) records.push(...record, i, 0, 0, 0)
        for (let i = -1; i <= 1; i++) records.push(...record, 0, i * 0.63, 0.5, 0)
      }
    }
    rows.push({
      g: chart.gravity,
      cascade: !!c.spring?.blocks?.length,
      upstream,
      samples,
      workerError,
      dry,
      stageError,
      gradeError,
      unitError,
      rebounds,
      lateral,
      clips,
      ...feedback(shader, records, chart.gravity),
    })
    spray.dispose()
  }
  return rows
}
