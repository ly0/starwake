import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1240, 816, 0)
    const r = await p.evaluate(measure)
    console.log(r)
    assert(r.frames === 1024 && r.orthogonal < 1e-12)
    assert(r.shapes === 4 && r.triangles > 0 && r.vertices > 0 && r.open === 0)
    assert(r.wrapped === 0 && r.broken === 0)
    assert(r.angular > 80000 && r.hemisphere > 9800)
    assert(r.vary === 0 && r.mismatch < 0.045 && r.maxShift < 0.004)
    assert(r.animated > 5000 && r.shifted > 10000)
    assert(r.orbital > 5000 && r.shadow === 0)
    assert(r.clear === 0 && r.retained === 0 && r.restored === 0)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function measure() {
  const T = await import('three')
  const { heights, sectors, ovals, ovalSheet, magneticFrame, magneticTime, northernLights } =
    await import('/aurora.js')
  const { localFrame } = await import('/lowerair.js')
  const { unitPoint, offsetPoint } = await import('/geodesy.js')
  const chart = {
    terrain: 3,
    radius: 5654000,
    air: 0.22,
    seed: 609429044,
    sites: [{ at: [-0.45, -2.56] }, { at: [-0.63, -2.59] }, { at: [-0.18, -2.78] }],
  }
  const at = chart.sites[1].at
  let orthogonal = 0,
    wrapped = 0,
    broken = 0
  const frames = 1024
  for (let j = 0; j < frames; j++) {
    const a = j / frames
    const pose = [(2 * a - 1) * Math.PI * 0.5, ((j % 31) / 15 - 1) * Math.PI]
    const d = magneticFrame({ seed: Math.imul(4792063, j), sites: [{ at: pose }] })
    const identity = d.clone().transpose().multiply(d)
    const pole = new T.Vector3(0, 0, 1).applyMatrix3(d)
    orthogonal = Math.max(
      orthogonal,
      Math.abs(1 - d.determinant()),
      ...identity.elements.map((x, i) => Math.abs(x - (i % 4 === 0 ? 1 : 0))),
      Math.abs(Math.cos(0.324) - pole.dot(new T.Vector3(...unitPoint(pose)))),
    )
    if (magneticTime(j * 0.125 - 128) !== magneticTime(j * 0.125 + 384)) wrapped++
    if (
      northernLights({ chart: { ...chart, terrain: j % 2 ? 1 : 7 } }) ||
      northernLights({ chart: { ...chart, air: 0 } }) ||
      northernLights({ chart: { ...chart, broken: true } })
    )
      broken++
  }
  const g = ovalSheet(),
    pos = g.getAttribute('position'),
    vertices = pos.count,
    triangles = g.index.count / 3
  let open = 0
  const h = heights.length,
    stride = (sectors + 1) * h
  if (vertices !== ovals.length * stride || triangles !== ovals.length * 2 * sectors * (h - 1))
    throw Error('pole layout')
  for (let j = 0; j < vertices; j++) {
    if (pos.getY(j) !== heights[j % h] || pos.getZ(j) !== Math.floor(j / stride)) open++
    if (Math.abs(pos.getX(j) - 2 * Math.PI * (Math.floor((j % stride) / h) / sectors - 0.5)) > 2e-7) open++
  }
  for (let j = 0; j < g.index.count; j += 3) {
    const [a, b, c] = [g.index.getX(j), g.index.getX(j + 1), g.index.getX(j + 2)]
    if (
      new Set([a, b, c]).size !== 3 ||
      Math.max(a, b, c) >= vertices ||
      Math.max(a, b, c) - Math.min(a, b, c) > h + 1
    )
      open++
    if (pos.getZ(a) !== pos.getZ(b) || pos.getZ(a) !== pos.getZ(c)) open++
  }
  g.dispose()
  const gl = new T.WebGLRenderer({ antialias: false })
  gl.autoClear = false
  gl.setSize(1333, 829, false)
  gl.setClearColor(0x1764aa, 0.34)
  const cam = new T.PerspectiveCamera(62, 1333 / 829, 0.33, 440000)
  const u = {
    worldR: { value: chart.radius },
    heightEye: { value: 207 },
    storm: { value: new T.Vector4() },
    globalFrame: { value: localFrame(at) },
    daylight: { value: new T.Vector3(0.28, -0.86, 0.3).normalize() },
  }
  const model = northernLights({ chart }, u)
  const seen = new Map(),
    setTarget = gl.setRenderTarget.bind(gl)
  const result = (target) => {
    const w = target.width,
      h = target.height
    const pixels = new Uint8Array(4 * w * h)
    gl.readRenderTargetPixels(target, 0, 0, w, h, pixels)
    return { w, h, pixels }
  }
  gl.setRenderTarget = (target, ...args) => {
    if (target?.texture.name) seen.set(target.texture.name, target)
    return setTarget(target, ...args)
  }
  const diff = (a, b) => a.reduce((n, x, i) => n + +(Math.abs(x - b[i]) > 1), 0)
  const lit = (a) => a.reduce((n, x, i) => n + +(i % 4 === 1 && x > 4), 0)
  const pending = new T.WebGLRenderTarget(15, 13)
  let restored = 0,
    clear = 0
  const draw = (yaw, t = 2710) => {
    cam.rotation.set(0.44, -yaw, 0, 'YXZ')
    cam.updateMatrixWorld()
    model.update(t)
    gl.setRenderTarget(pending)
    gl.setClearColor(0x1764aa, 0.34)
    model.render(gl, cam)
    if (gl.getRenderTarget() !== pending) restored++
    if (gl.getClearAlpha() !== 0.34 || gl.getClearColor(new T.Color()).getHex() !== 0x1764aa) clear++
  }
  await model.prepare(gl, cam)
  draw(2.81)
  const direct = () => result(seen.get('Polar sky exposure'))
  const pole = () => result(seen.get('Hemispherical ice reflection'))
  const a = direct(),
    b = pole()
  const angular = lit(a.pixels),
    hemisphere = lit(b.pixels)
  // Project the camera rays onto the independent hemispherical map.
  // Match directions using the centre of each texel, then measure both
  // absolute RGB error and the energy-weighted centre along each axis.
  const ray = new T.Vector3()
  const sums = [
    [0, 0, 0],
    [0, 0, 0],
  ]
  let err = 0,
    probes = 0
  for (let y = 0; y < a.h; y += 2)
    for (let x = 0; x < a.w; x += 2) {
      const sx = (x + 0.5) / a.w,
        sy = (y + 0.5) / a.h
      ray
        .set(2 * sx - 1, 2 * sy - 1, 0.5)
        .unproject(cam)
        .normalize()
      if (ray.y < 0.08) continue
      const bx = Math.floor(b.w * (0.5 + (0.485 * ray.x) / (1 + ray.y)))
      const by = Math.floor(b.h * (0.5 + (0.485 * ray.z) / (1 + ray.y)))
      for (let k = 0; k < 3; k++) {
        const A = a.pixels[(y * a.w + x) * 4 + k]
        const B = b.pixels[(by * b.w + bx) * 4 + k]
        err += Math.abs(A - B)
        probes++
        if (k === 1)
          for (let j = 0; j < 2; j++) {
            const w = j ? A : B
            sums[j][0] += w
            sums[j][1] += w * sx
            sums[j][2] += w * sy
          }
      }
    }
  const mismatch = err / (255 * probes)
  const maxShift = Math.max(...[1, 2].map((i) => Math.abs(sums[0][i] / sums[0][0] - sums[1][i] / sums[1][0])))
  draw(-0.26)
  const vary = diff(pole().pixels, b.pixels)
  const shifted = diff(direct().pixels, a.pixels)
  draw(2.81, 2710 + 512)
  const retained = diff(direct().pixels, a.pixels)
  draw(2.81, 2721)
  const animated = diff(pole().pixels, b.pixels)
  u.globalFrame.value.copy(localFrame(offsetPoint(at, 0, Math.PI * chart.radius, chart.radius)))
  draw(2.81)
  const shadow = lit(pole().pixels)
  u.globalFrame.value.copy(localFrame(at))
  u.heightEye.value = 240000
  gl.setSize(844, 526, false)
  draw(2.81)
  const orbital = lit(direct().pixels)
  if (u.icePoleStrength.value || direct().w !== 422 || direct().h !== 263) throw Error('resize')
  u.heightEye.value = 61
  u.daylight.value.set(0, 1, 0)
  draw(0.35)
  if (model.surface.auroraRadius.value !== -1 || u.icePoleStrength.value) throw Error('day')
  gl.setRenderTarget(null)
  model.dispose()
  pending.dispose()
  const gpu = gl.getContext()
  if (gpu.getError() !== gpu.NO_ERROR || gl.info.memory.geometries || gl.info.memory.textures)
    throw Error('polar resources')
  gl.dispose()
  return {
    frames,
    orthogonal,
    shapes: ovals.length,
    vertices,
    triangles,
    open,
    wrapped,
    broken,
    angular,
    hemisphere,
    vary,
    mismatch,
    maxShift,
    animated,
    shifted,
    orbital,
    shadow,
    clear,
    retained,
    restored,
  }
}
