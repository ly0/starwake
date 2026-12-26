import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'
import { Crust, basis, unitPoint, offsetPoint } from '../web/crust.js'
import { springCenter, springStage } from '../web/overfall.js'
import { flowTable, springFlow, riverSamples } from '../web/river.js'
const [chart, rows] = await chartworld('overfallProof')
const c = new Crust(chart),
  s = c.spring
assert.equal(s.site, 0)
const oldChart = { ...chart }
delete oldChart.spring
const prior = new Crust(oldChart)
let peak = 0,
  changed = 0,
  wet = 0
for (const [at, h, w, level] of rows) {
  const hit = c.surface(at)
  peak = Math.max(peak, Math.abs(c.level(at) - level), Math.abs(hit.h - h), Math.abs(hit.water - w))
  if (Math.abs(prior.at(at) - h) > 0.001) changed++
  if (hit.wet && w > 1) wet++
}
assert(peak < 0.0002 && changed > 4400 && wet > 170 && rows.length > 12000)
const table = flowTable(chart),
  raw = flowTable(oldChart)
assert.deepEqual(raw, table.subarray(0, raw.length))
assert.equal(table.length, 16 * riverSamples)
const uniforms = new Float32Array(12)
let gradeError = 0,
  sideError = 0,
  frames = 0
const axis = (i, p) =>
  [uniforms[i], uniforms[i + 1], uniforms[i + 2]].reduce((v, x, k) => v + x * p[k], uniforms[i + 3])
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
for (const [r, n, h] of [
  [0, 0, 353],
  [850, -229, 235],
  [1810, -703, 85],
  [1962, -749, 214],
  [3512, 1209, 8],
]) {
  const at = offsetPoint(chart.sites[0].at, r, n, c.R)
  const grid = basis(at)
  springFlow(uniforms, 0, c, grid, unitPoint(at, c.R), h)
  const [step, row, , origin] = uniforms.subarray(8)
  assert.equal(row, 3 * riverSamples)
  let previous = -Infinity
  for (let i = 0; i < riverSamples; i++) {
    const d = step * (255 - i),
      x = springCenter(d),
      stage = springStage(s, d)
    const [a, b] = s.axis
    const p = offsetPoint(
      chart.sites[0].at,
      s.mouth[0] + a * (s.lip + d) + b * x,
      s.mouth[1] + b * (s.lip + d) - a * x,
      c.R,
    )
    const q = unitPoint(p, c.R + stage)
    const local = [dot(q, grid.e), dot(q, grid.u) - c.R - h, -dot(q, grid.n)]
    const t = ((axis(0, local) + origin) * c.R) / (c.R + stage) - origin
    const column = (axis(4, local) * c.R) / (c.R + stage)
    const j = (i + row) * 4
    gradeError = Math.max(gradeError, Math.abs(t - step * i), Math.abs(stage - table[j + 1]))
    sideError = Math.max(sideError, Math.abs(column - table[j]))
    assert(table[j + 2] > 8 && table[j + 3] > previous)
    previous = table[j + 3]
    frames++
  }
}
springFlow(uniforms, 0, prior, basis(chart.home), unitPoint(chart.home, c.R), 1100)
assert.equal(uniforms[8], 0)
assert(gradeError < 0.002 && sideError < 0.002)
console.log({ samples: rows.length, changed, wet, peak, frames, gradeError, sideError })

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1232, 806, 0)
    const view = await p.evaluate(replay, chart)
    console.log(view)
    assert.equal(view.layers, 6)
    assert(view.glints > 15000 && view.sheets > 58000 && view.plumes > 1000)
    assert(view.tests > 47500 && view.deviation < 0.002 && view.clock < 0.002)
    assert(view.basin < -2 && view.under < 0.00001 && view.rim < 0.0001)
    assert(view.disposed === 14)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
async function replay(chart) {
  const { Crust } = await import('./crust.js')
  const { flightSpan, lipPoint, outfall } = await import('./outfall.js')
  const { chartMatrix } = await import('./underfoot.js')
  const { rangeBearing, offsetPoint } = await import('./geodesy.js')
  const { springCenter } = await import('./overfall.js')
  const c = new Crust(chart),
    s = c.spring
  const gl = document.createElement('canvas').getContext('webgl2')
  const plume = outfall(c, {}, { uniforms: {} }, chartMatrix)
  const root = plume.scene.children[0]
  const locate = (kind) => root.children.find((m) => m.material.defines[kind])
  const pieces = (kind) => locate(kind).geometry.instanceCount
  const sheets = locate('SPILL')
  const count = sheets.geometry.attributes.position.count
  const { time, reach } = flightSpan(s, chart.gravity)
  const run = sheets.material.uniforms.run.value.toArray()
  const rim = Math.abs(time ** 2 * 0.5 * chart.gravity - s.rise)
  if (rim > 0.0001 || Math.abs(reach - 56.57) > 0.05 || run[2] !== reach) throw Error('wrong gravity')
  function point(d, x) {
    const [a, b] = s.axis
    return offsetPoint(
      chart.sites[0].at,
      s.mouth[0] + (s.lip - d) * a + x * b,
      s.mouth[1] + (s.lip - d) * b - x * a,
      c.R,
    )
  }
  const at = lipPoint(c)
  const under = rangeBearing(at, point(0, springCenter(0)), c.R).range
  const values = []
  const { position, stream } = sheets.geometry.attributes
  for (let j = 0; j < pieces('SPILL'); j++) {
    for (let i = 0; i < count; i++)
      values.push(...stream.array.subarray(j * 4, j * 4 + 4), ...position.array.subarray(i * 3, i * 3 + 3))
  }
  const [start, end] = feedback(sheets.material.vertexShader, values, run)
  let deviation = 0,
    clock = 0,
    basin = -Infinity,
    tests = 0
  for (let i = 0; i < start.length; i += 7) {
    const phase = start[i + 4]
    for (let k = i; k < i + 3; k++) clock = Math.max(clock, Math.abs(start[k] - end[k]))
    if (phase < 0) continue
    const t = phase * time
    const expected = s.rise - 0.5 * chart.gravity * t * t
    // The free surface has a thin scallop at the tangency to the lip.
    const crest = start[i + 1] - expected
    deviation = Math.max(deviation, Math.abs(crest - 0.56) - 0.2401)
    if (Math.abs(phase - 1) < 0.005) {
      const p = point(start[i + 2], springCenter(0) + start[i])
      basin = Math.max(basin, c.at(p))
    }
    tests++
  }
  if (!Number.isFinite(basin)) throw Error('no impact samples')
  const scattering = sheets.material.uniforms.scattering.value
  const pool = sheets.material.uniforms.pool.value
  if (root.children.some((m) => m.material.uniforms.pool.value !== pool))
    throw Error('duplicated current atlas')
  if (root.children.some((m) => m.material.uniforms.scattering.value !== scattering))
    throw Error('duplicated spectral texture')
  let disposed = 0
  scattering.addEventListener('dispose', () => disposed++)
  pool.addEventListener('dispose', () => disposed++)
  for (const m of root.children) {
    for (const v of [m.geometry, m.material]) v.addEventListener('dispose', () => disposed++)
  }
  plume.dispose()
  return {
    layers: root.children.length,
    glints: pieces('DROPS'),
    sheets: count * pieces('SPILL'),
    plumes: pieces('COLUMN') + pieces('SCUD'),
    tests,
    basin,
    under,
    rim,
    clock,
    deviation,
    disposed,
  }
  function feedback(shader, data, run) {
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
  #define SPILL 1
  in vec3 position;
  const mat4 modelMatrix=mat4(1.);
  const mat4 modelViewMatrix=mat4(1.);
  const mat4 viewMatrix=mat4(1.);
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
    gl.transformFeedbackVaryings(program, ['fallPose', 'detail'], gl.INTERLEAVED_ATTRIBS)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    const input = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, input)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
    for (const [name, offset, n] of [
      ['stream', 0, 4],
      ['position', 4, 3],
    ]) {
      const index = gl.getAttribLocation(program, name)
      gl.enableVertexAttribArray(index)
      gl.vertexAttribPointer(index, n, gl.FLOAT, false, 28, 4 * offset)
    }
    const dest = gl.createBuffer()
    const n = data.length / 7
    const target = gl.TRANSFORM_FEEDBACK_BUFFER
    gl.bindBuffer(target, dest)
    gl.bufferData(target, n * 28, gl.STREAM_READ)
    gl.uniform4fv(gl.getUniformLocation(program, 'run'), run)
    gl.uniform1f(gl.getUniformLocation(program, 'span'), 3000)
    gl.enable(gl.RASTERIZER_DISCARD)
    function step(time) {
      gl.uniform1f(gl.getUniformLocation(program, 'age'), time)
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
    const start = step(0),
      end = step(128)
    gl.disable(gl.RASTERIZER_DISCARD)
    gl.deleteBuffer(input)
    gl.deleteBuffer(dest)
    gl.deleteProgram(program)
    return [start, end]
  }
}
