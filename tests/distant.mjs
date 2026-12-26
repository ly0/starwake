import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1240, 816, 0)
    const r = await p.evaluate(measure)
    console.log(r)
    assert.equal(r.slots, 4095)
    assert.equal(r.backdrop, 32768)
    assert.equal(r.cold, 0)
    assert(r.reddened > 400 && r.stationary > 200)
    assert(r.pairs > 500 && r.uncentred === 0)
    assert(r.disparity < 0.54 && r.residual < 0.37 && r.reference < 0.41)
    assert(r.guide < 0.08 && r.narrow > 50)
    assert(r.blocked === 0 && r.recovered > 50 && r.dark > 150 && r.ring > 0 && r.ring < r.dark)
    assert(r.horizon > 0 && r.eclipsed === 0)
    assert(r.bright > r.atmosphere && r.atmosphere > 0 && r.hidden > 0)
    assert.equal(r.replay, 0)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
async function measure() {
  const T = await import('three')
  const { chartCentre, nearChart, primaryField, deepField, outerCount } = await import('/distant.js')
  const { fieldStars } = await import('/starfield.js')
  const { localFrame } = await import('/lowerair.js')
  const { stars, lyPerUnit, KM_LY } = await import('/galaxy.js')
  const { celestialIndex } = await import('/ephemerides.js')
  const B = {
    sector: 0,
    way: 134219240,
    body: 5,
    radius: 5654000,
    at: [-0.6287407397693829, -2.5922760447518085],
  }
  const A = {
    sector: 1,
    way: 134219496,
    body: 6,
    radius: 9663000,
    at: [0.7965262142405931, -0.4768727190747038],
  }
  const w = 960,
    h = 636
  const gl = new T.WebGLRenderer({ antialias: false, alpha: true })
  gl.setSize(w, h, false)
  gl.setClearColor(0, 1)
  gl.autoClear = false
  const rt = new T.WebGLRenderTarget(w, h, { depthBuffer: false })
  gl.setRenderTarget(rt)
  const cam = new T.PerspectiveCamera(40, w / h, 0.1, 1e5)
  const target = new T.Vector3()
  const ref = fieldStars()
  const tex = new T.DataTexture(new Uint8Array(64).fill(242), 16, 1)
  tex.needsUpdate = true
  const u = {
    worldR: { value: B.radius },
    heightEye: { value: 86 },
    daylight: { value: new T.Vector3(0, -1, 0) },
    moonRay: { value: new T.Vector3() },
    moonRadius: { value: 0.02 },
    lookMoon: { value: 0 },
    solarSize: { value: 0.005 },
    groundAir: { value: 0 },
    storm: { value: new T.Vector4() },
    hasRings: { value: 0 },
    equator: { value: new T.Vector3() },
    bandProfile: { value: tex },
    globalFrame: { value: new T.Matrix3() },
  }
  const a = new Uint8Array(w * h * 4),
    b = a.slice()
  function shoot(field, img) {
    gl.clear()
    field.update(gl)
    gl.render(field.root, cam)
    gl.readRenderTargetPixels(rt, 0, 0, w, h, img)
  }
  function centre(src, x, y) {
    let total = 0,
      ab = 0,
      cd = 0
    for (let j = Math.floor(y) - 4; j <= Math.floor(y) + 4; j++) {
      for (let i = Math.floor(x) - 4; i <= Math.floor(x) + 4; i++) {
        const k = 4 * (w * j + i),
          weight = (src[k] + src[k + 1] + src[k + 2]) ** 2
        ab += (i + 0.5) * weight
        cd += (j + 0.5) * weight
        total += weight
      }
    }
    return total ? [ab / total, cd / total] : null
  }
  function aim(az, alt, fov) {
    const c = Math.PI / 180
    target.set(Math.cos(alt * c) * Math.sin(az * c), Math.sin(alt * c), -Math.cos(alt * c) * Math.cos(az * c))
    cam.fov = fov
    cam.updateProjectionMatrix()
    cam.lookAt(target)
    cam.updateMatrixWorld()
  }
  let disparity = 0,
    uncentred = 0,
    pairs = 0,
    residual = 0,
    reference = 0,
    guide = 1,
    narrow = 0,
    cold = 0,
    reddened = 0,
    stationary = 0
  const slots = stars.length - 1
  const far = deepField(),
    stamp = far.light.slice()
  for (const c of [
    B,
    A,
    { sector: 2229, body: 1, radius: 5952300, at: [0.052, 0.555] },
    { sector: 4018, body: 3, radius: 5480200, at: [-1.519, 0.951] },
  ]) {
    u.worldR.value = c.radius
    const m = localFrame(c.at)
    u.globalFrame.value.copy(m)
    const src = nearChart(c),
      chart = primaryField(c, u)
    const g = chart.root.geometry
    if (
      g.instanceCount !== slots + outerCount ||
      src.ids.includes(c.sector) ||
      new Set(src.ids).size !== slots
    )
      throw Error('chart')
    const rgb = g.attributes.starlight.array
    for (let i = 0; i < src.ids.length; i++) {
      const j = 4 * i
      const r = rgb[j] / src.light[j],
        b = rgb[j + 2] / src.light[j + 2]
      if (r > 1 || b > 1 || b > r + 1e-6 || rgb[j + 3] !== src.light[j + 3]) cold++
      if (b < r - 0.01) reddened++
      if (r === 1 && b === 1) stationary++
    }
    // Disable unresolved background stars for the optical centre comparison.
    g.instanceCount = slots
    const star = stars[c.sector]
    const [east, south, up] = c.way ? celestialIndex(c.sector, c.way).current.center : star.bodies[c.body - 1]
    const field = {
      id: c.sector,
      origin: new T.Vector3(0, u.worldR.value + u.heightEye.value, 0)
        .applyMatrix3(m)
        .multiplyScalar(0.001)
        .add(new T.Vector3(east, up, south))
        .toArray(),
    }
    const rays = []
    for (const s of stars) {
      if (s.id === star.id) continue
      const p = new T.Vector3(
        (s.x - star.x) * lyPerUnit,
        (s.z - star.z) * lyPerUnit,
        (s.y - star.y) * lyPerUnit,
      )
      p.addScaledVector(new T.Vector3(...field.origin), -1 / KM_LY)
      p.applyMatrix3(m.clone().transpose()).normalize()
      if (p.y > 0.019) rays.push({ id: s.id, p })
    }
    const order = Array.from(src.ids.keys()).sort((a, b) => src.light[4 * b + 3] - src.light[4 * a + 3])
    const views = Array.from({ length: 10 }, (_, i) => [i * 36, 26, 50])
    if (c === B) views.unshift([333.2808576833247, 44.1375082125618, 24])
    for (const i of order) {
      const star = rays.find((s) => s.id === src.ids[i])
      if (!star) continue
      const { x, y, z } = star.p
      views.push([
        (Math.atan2(x, -z) * 180) / Math.PI + 0.0313,
        (Math.asin(y) * 180) / Math.PI + 0.0321,
        3.07,
      ])
      if (views.length > 25) break
    }
    for (const [az, alt, fov] of views) {
      aim(az, alt, fov)
      const axis = (j, s) =>
        new T.Vector3().setFromMatrixColumn(cam.matrixWorld, j).multiplyScalar(s).applyMatrix3(m).toArray()
      const lens = {
        r: axis(0, 1),
        u: axis(1, 1),
        f: axis(2, -1),
        focal: (h * cam.projectionMatrix.elements[5]) / 2,
        width: w,
        height: h,
      }
      gl.clear()
      ref.draw(gl, cam, field, lens, 1)
      gl.readRenderTargetPixels(rt, 0, 0, w, h, b)
      shoot(chart, a)
      const points = []
      for (const { id, p } of rays) {
        const pos = p.clone().project(cam)
        const x = ((pos.x + 1) * w) / 2,
          y = ((pos.y + 1) * h) / 2
        if (pos.z > 1 || Math.min(x, y, w - x, h - y) < 0) continue
        points.push({ x, y, id })
      }
      for (const pt of points) {
        const { x, y, id } = pt
        if (
          Math.min(x, y, w - x, h - y) < 10 ||
          points.some((q) => q !== pt && Math.hypot(q.x - x, q.y - y) < 16)
        )
          continue
        const one = centre(a, x, y),
          two = centre(b, x, y)
        if (!one || !two) {
          uncentred++
          continue
        }
        const gap = Math.hypot(one[0] - two[0], one[1] - two[1])
        const error = Math.hypot(one[0] - x, one[1] - y)
        reference = Math.max(reference, Math.hypot(two[0] - x, two[1] - y))
        residual = Math.max(residual, error)
        disparity = Math.max(disparity, gap)
        if (c === B && id === 48 && fov === 24) guide = Math.hypot(one[0] - w / 2, one[1] - h / 2)
        if (fov < 5) narrow++
        pairs++
      }
    }
    chart.dispose()
  }
  const single = primaryField(B, u)
  const geom = single.root.geometry
  u.worldR.value = B.radius
  u.globalFrame.value.identity()
  geom.instanceCount = 1
  const p = geom.attributes.primary,
    l = geom.attributes.starlight
  l.setXYZW(0, 1, 1, 1, 0.01)
  function aimSource(elevation, move = true) {
    aim(0, elevation, 7)
    if (move) {
      p.setXYZ(0, ...target.toArray())
      p.needsUpdate = true
    }
  }
  function peak() {
    shoot(single, a)
    let sum = 0
    for (let x = w / 2 - 4; x <= w / 2 + 4; x++)
      for (let y = h / 2 - 4; y <= h / 2 + 4; y++) {
        sum += a[4 * (x + w * y)]
      }
    return sum
  }
  aimSource(3)
  const dark = peak()
  u.hasRings.value = 1
  u.equator.value.set(0, 0.75, 0.6614378)
  const ring = peak()
  u.hasRings.value = 0
  u.moonRay.value.copy(target)
  u.lookMoon.value = 1
  const blocked = peak()
  u.moonRay.value.negate()
  const recovered = peak()
  u.lookMoon.value = 0
  u.daylight.value.copy(target)
  const eclipsed = peak()
  u.daylight.value.set(0, -1, 0)
  aimSource(-0.12)
  const horizon = peak()
  aimSource(-4)
  if (peak()) throw Error('through terrain')
  aimSource(33)
  const bright = peak()
  u.groundAir.value = 1
  const atmosphere = peak()
  u.daylight.value.set(0, 1, 0)
  const hidden = +(!peak() && !single.root.visible)
  u.heightEye.value = 150000
  if (!peak()) throw Error('orbital view')
  single.dispose()
  const replayField = primaryField(A, u)
  u.globalFrame.value.copy(localFrame(A.at))
  aim(219, 43, 55)
  shoot(replayField, a)
  aim(-45, 12, 14)
  shoot(replayField, b)
  aim(219, 43, 55)
  shoot(replayField, b)
  let replay = 0
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) replay++
  for (let i = 0; i < stamp.length; i++) if (stamp[i] !== deepField().light[i]) throw Error('cache mutated')
  replayField.dispose()
  gl.setRenderTarget(null)
  ref.close()
  rt.dispose()
  tex.dispose()
  const gpu = gl.getContext()
  if (gpu.getError() !== gpu.NO_ERROR || gl.info.memory.geometries || gl.info.memory.textures)
    throw Error('stellar resources')
  gl.dispose()
  return {
    slots,
    backdrop: outerCount,
    cold,
    reddened,
    stationary,
    pairs,
    uncentred,
    disparity,
    residual,
    reference,
    guide,
    narrow,
    dark,
    ring,
    blocked,
    recovered,
    eclipsed,
    horizon,
    bright,
    atmosphere,
    hidden,
    replay,
  }
}
