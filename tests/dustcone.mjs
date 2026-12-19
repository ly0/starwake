// Project a uniform photosphere with a sunflower lattice, independently of
// the runtime angular quadrature. Work in chart axes (Z is up) here.
import assert from 'node:assert/strict'
import { stars, gateDest, portList } from '../web/galaxy.js'
import { fieldAt, stellarRadius } from '../web/parallax.js'
import { ringScreen, planeAt, pierce } from '../web/ringray.js'
import { unit, delta, cross, dot, distance } from '../web/orbitalframe.js'
import { solarExposure } from '../web/daylight.js'
import { ringData, ringSeed } from '../web/annuli.js'

function reference(s, i, body, count) {
  const w = s.ways[i],
    b = s.bodies[body.way - 5],
    a = [w[0], w[1], w[6]]
  const z = unit(a.map((x) => -x))
  const x = unit(cross(z, [0, 0, 1]))
  const y = cross(z, x)
  const web = s.ways[body.way],
    sign = 0.4 * Math.cos(s.id * 73 + body.way * 51)
  const axis = [Math.sin(sign), 0, Math.cos(sign)]
  const off = delta(a, b)
  const d = -dot(off, axis)
  const size = stellarRadius[s.star] / distance(a)
  const lut = ringData(ringSeed(s.id, body.way, web[4]))
  const density = web[4] === 1 ? 0.925 : 0.78
  let sum = 0
  for (let k = 0; k < count; k++) {
    const r = size * Math.sqrt((k + 0.5) / count)
    const phase = Math.PI * (3 - Math.sqrt(5)) * k
    const u = r * Math.cos(phase),
      v = r * Math.sin(phase),
      j = Math.sqrt(1 - r * r)
    const l = u * x[0] + v * y[0] + j * z[0],
      m = u * x[1] + v * y[1] + j * z[1],
      n = u * x[2] + v * y[2] + j * z[2]
    const cos = l * axis[0] + n * axis[2]
    const t = d / cos
    const range = Math.hypot(off[0] + l * t, off[1] + m * t, off[2] + n * t) / b[3]
    if (t <= 0 || range <= 1.23 || range >= 2.21) {
      sum++
      continue
    }
    const pos = Math.max(0, Math.min(4095, ((range - 1.23) / 0.98) * 4096 - 0.5))
    const f = pos % 1,
      k0 = 4 * Math.floor(pos)
    const tau = (density * ((1 - f) * lut[k0] + f * lut[Math.min(k0 + 4, 16380)])) / 85
    sum += Math.exp(-tau / Math.max(0.009, Math.abs(cos)))
  }
  return sum / count
}
const sweep = process.argv.includes('--sweep')
const errors = []
let port = 0,
  gate = 0,
  hulls = 0,
  planes = 0,
  min = Infinity
for (const s of sweep ? stars : [0, 6, 52, 64, 127, 186, 199, 3952].map((i) => stars[i])) {
  for (const i of [...portList(s.id), ...s.gates]) {
    const f = fieldAt(s.id, i),
      r = ringScreen(f)
    const w = s.ways[i]
    for (const b of f.bodies) {
      const p = planeAt(f, b)
      if (!p) continue
      planes++
      const dx = delta([w[0], w[1], w[6]], s.bodies[b.way - 5])
      const tilt = 0.4 * Math.cos(s.id * 73 + b.way * 51)
      const rho = Math.hypot(dx[0] * Math.cos(tilt) - dx[2] * Math.sin(tilt), dx[1])
      const h = dx[0] * Math.sin(tilt) + dx[2] * Math.cos(tilt)
      const other = Math.hypot(h, Math.max(0, 1.23 * b.radius - rho, rho - 2.21 * b.radius))
      assert.ok(Math.abs(other - p.distance) < Math.max(0.00002, other * 2e-14))
      assert.ok(p.distance > 0)
      min = Math.min(p.distance, min)
      // The star centre can miss a ring hit by rays from the limb.
      const j = pierce(p, f.light.n, f.light.distance)
      if (j?.tau > 1e-3 && solarExposure(f).kind === 'clear') assert.ok(r, s.id + '/' + i)
    }
    if (!r) continue
    assert.equal(solarExposure(f).kind, 'clear')
    assert.ok(r.remaining > 0 && r.remaining < 1)
    if (r.plane.side === 'lit')
      assert.ok(Math.abs(r.plane.sunAngle) < Math.asin(f.light.radius / distance(r.plane.body.xyz)))
    assert.equal(ringScreen(f), r)
    if (gateDest(s, i) != null) gate++
    else port++
    if (!(r.hit?.tau > 0)) hulls++
    const trueFactor = reference(s, i, r.plane.body, sweep ? 32768 : 65536)
    errors.push([Math.abs(r.factor - trueFactor), s.id, i, r.factor, trueFactor])
  }
}
errors.sort((a, b) => b[0] - a[0])
console.log('strata', { port, gate, hulls, min, planes }, errors.slice(0, 4))

assert.ok(errors[0][0] < 0.00075)
if (sweep) {
  assert.deepEqual({ port, gate, hulls, planes }, { port: 136, gate: 70, hulls: 20, planes: 64985 })
  assert.ok(Math.abs(min - 43.4239752139) < 0.00001)
}
console.log('PASS ring-plane separation, illumination and independent uniform-disk ray integration')
