import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1208, 816, 0)
    const r = await p.evaluate(measure)
    console.log(r)
    assert(r.fields >= 90 && r.rays > 5500 && r.maximum < 1e-10 && r.radius < 1e-10 && r.phase < 1e-9)
    assert(r.eclipses > 0 && r.parents > 20 && r.rings > 50)
    assert(r.beamError < 0.05 && r.halfError < 0.002 && r.blind === 0 && r.hidden === 0)
    assert.equal(r.cold, 0, 'first moon in frame required a new program')
    assert.equal(r.lazy, 0, 'first moon in frame had to resolve uniforms')
    assert.equal(r.warmed, 3)
    assert(r.cycles === 3 && r.initial > 50000 && r.restored === 0 && r.crescent > 0)
    assert(r.bright > r.crescent * 1.9 && r.relief > 250 && r.contact < 0.015)
    assert(r.leak === 0 && r.foreground === 0 && r.clean === true)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function measure() {
  const T = await import('three')
  const { skyFamily, skyDirection, skyView, satelliteLayer, penumbra } = await import('/satellites.js')
  const { localFrame } = await import('/lowerair.js')
  const { exerciseSky } = await import('/fieldsky.js')
  const { fieldAt } = await import('/parallax.js')
  const { stars } = await import('/galaxy.js')
  const { orbitalAddress } = await import('/reach.js')
  const { polar, unitPoint } = await import('/geodesy.js')
  const { worlds } = await import('/regions.js')
  function make(sector, j) {
    const a = stars[sector].bodies[j]
    return { sector, way: orbitalAddress(0, j + 5), radius: a[3] * 1000, sun: polar([-a[0], -a[2], -a[1]]) }
  }
  let fields = 0,
    rays = 0,
    maximum = 0,
    radius = 0,
    phase = 0,
    parents = 0,
    rings = 0,
    eclipses = 0
  for (let i = 0; i < 96; i++) {
    const id = (i * 397) % 4096
    const home = stars[id]
    const k = (i * 17) % home.bodies.length
    const c = make(id, k)
    const family = skyFamily(c)
    if (!family || family.bodies.length !== home.bodies.length - 1) throw Error('missing field')
    const site = [Math.asin(2 * ((i + 0.5) / 96) - 1), i * 0.61],
      axis = unitPoint(site)
    for (const h of [0.09, 700, 179000, 240000]) {
      const eye = new T.Vector3(...axis).multiplyScalar((c.radius + h) * 0.001)
      const field = fieldAt(id, c.way, eye.clone().add(family.origin).toArray())
      for (const q of family.bodies) {
        const target = field.bodies.find((a) => a.way === q.way)
        if (!target || q.here) throw Error('unexpected object')
        const o = skyDirection(q, eye)
        rays++
        maximum = Math.max(maximum, o.n.distanceTo(new T.Vector3(...target.n)))
        radius = Math.max(radius, Math.abs(o.radius - Math.sin(target.half)))
        phase = Math.max(phase, Math.abs(o.phase - 0.5 - 0.5 * target.phase))
        if (q.dust) rings++
        if (q.no === family.home.no && !q.moon) parents++
        if (q.shadow) eclipses++
      }
    }
    fields++
  }
  const source = { offset: new T.Vector3(-100, 0, 0), radius: 5 }
  const one = { offset: new T.Vector3(9, 0, 0), radius: 1, way: 5 },
    two = { offset: new T.Vector3(), radius: 2, way: 6 }
  const shade = penumbra(one, [one, two], source)
  if (!shade || shade.depth !== 9 || shade.r !== 2 || shade.by !== 6 || shade.impact.lengthSq() !== 0)
    throw Error('penumbra centre')
  if (penumbra(two, [one, two], source)) throw Error('self shadow')
  one.offset.y = 8
  if (penumbra(one, [one, two], source)) throw Error('penumbra extent')
  const at = [-0.6287407397693829, -2.5922760447518085]
  const c = make(0, 0)
  c.way = 134219240
  c.radius = 5654000
  const [x, y, z] = skyFamily(c).home.center
  c.sun = polar([-x, -z, -y])
  c.sites = [{ at }]
  const chart = (preset) => exerciseSky({ chart: c }, preset, 0).chart
  const family = skyFamily(chart('night'))
  const first = family.bodies.find((o) => o.no === 5 && o.moon === 1)
  const eye = new T.Vector3(...unitPoint(at)).multiplyScalar((c.radius + 86) * 0.001)
  const firstN = skyDirection(first, eye)
  const frame = localFrame(at)
  const aim = firstN.n.clone().applyMatrix3(frame.clone().transpose())
  const degree = 180 / Math.PI,
    heading = (Math.atan2(aim.x, -aim.z) * degree + 360) % 360
  const beamError = Math.max(Math.abs(heading - 314.18), Math.abs(Math.asin(aim.y) * degree - 22.6))
  const halfError = Math.abs(Math.asin(firstN.radius) * degree - 1.0715)
  if (Math.abs(firstN.distance - 134532.68) > 0.1 || firstN.phase < 0.82) throw Error('reference moon')
  const w = 876,
    h = 608
  const gl = new T.WebGLRenderer({ alpha: true, antialias: false })
  gl.setSize(w, h, false)
  const cam = new T.PerspectiveCamera(4.3, w / h, 0.33, 460000)
  const u = {
    satelliteBox: { value: new T.Vector4() },
    satellitePlate: { value: null },
    globalFrame: { value: frame },
    worldR: { value: c.radius },
    heightEye: { value: 86 },
    lookRay: { value: new T.Matrix3() },
  }
  function look(target, zoom = 1) {
    cam.lookAt(target)
    cam.zoom = zoom
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const m = cam.projectionMatrix.elements
    u.lookRay.value
      .setFromMatrix4(cam.matrixWorld)
      .multiply(new T.Matrix3().set(1 / m[0], 0, -m[8] / m[0], 0, 1 / m[5], -m[9] / m[5], 0, 0, 1))
  }
  look(aim)
  const list = skyView(family, u, cam, w, h)
  if (!list.some((o) => o.q === first)) throw Error('outside film')
  const below = family.bodies.find((o) => o.no === 5 && o.moon === 2)
  const plane = skyDirection(below, eye).n.applyMatrix3(frame.clone().transpose())
  look(plane)
  let hidden = skyView(family, u, cam, w, h).filter((o) => o.q === below).length
  // Exercise true off-axis perspective: a narrow zoom may have no
  // projected centre in view while a limb covers the film edge.
  let blind = 0
  for (let j = 0; j < 512; j++) {
    const a = j * 0.312,
      b = Math.atan(firstN.radius) * (1.388 * Math.sin(j * 0.17))
    const d = aim.clone().applyAxisAngle(new T.Vector3(Math.cos(a), Math.sin(a), 0), b)
    look(d, 8 + 8 * (0.5 + 0.5 * Math.cos(a)))
    const v = skyView(family, u, cam, w, h)
    const target = v.find((o) => o.q === first)
    for (let y = 8; y < h; y += 83)
      for (let x = 10; x < w; x += 91) {
        const r = new T.Vector3((x * 2) / w - 1, (y * 2) / h - 1, 0.5).unproject(cam).normalize()
        if (
          r.clone().cross(aim).length() <= firstN.radius &&
          (!target || x < target.l || x > target.r || y < target.b || y > target.t)
        )
          blind++
      }
  }
  const texture = await new T.TextureLoader().loadAsync('/media/' + worlds[first.terrain].map + '.webp')
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  const reference = new T.WebGLRenderTarget(11, 8, { depthBuffer: false })
  gl.setRenderTarget(reference)
  gl.setClearColor(0x431d54, 0.4375)
  const referenceColor = gl.getClearColor(new T.Color()).clone()
  let cycles = 0,
    initial = 0,
    restored = 0,
    bright = 0,
    crescent = 0,
    relief = 0,
    leak = 0,
    foreground = 0,
    contact = 0
  let ref,
    warmed = 0,
    cold = 0,
    lazy = 0
  const api = gl.getContext(),
    link = api.linkProgram,
    query = api.getActiveUniform
  const parallel = gl.extensions.has('KHR_parallel_shader_compile')
  for (const preset of ['night', 'dusk', 'night']) {
    const set = skyFamily(chart(preset))
    const layer = satelliteLayer(set, u, { ground: texture, picture: () => texture })
    const before = cycles === 1 ? reference : null
    gl.setRenderTarget(before)
    const linked = new Set(),
      inspected = new Set()
    api.linkProgram = function (program) {
      linked.add(program)
      return link.call(this, program)
    }
    api.getActiveUniform = function (program, index) {
      inspected.add(program)
      return query.call(this, program, index)
    }
    try {
      const calls = gl.info.render.calls
      const pending = layer.prepare(gl)
      if (gl.getRenderTarget() !== before) throw Error('Target held during prepare')
      await pending
      if (gl.getRenderTarget() !== before || gl.info.render.calls !== calls)
        throw Error('Unexpected draw')
      warmed += linked.size
      const staged = new Set(linked)
      linked.clear()
      inspected.clear()
      gl.setRenderTarget(reference)
      look(aim)
      layer.observe(gl, cam)
      cold += linked.size
      if (parallel) for (const program of inspected) if (staged.has(program)) lazy++
    } finally {
      api.linkProgram = link
      api.getActiveUniform = query
    }
    if (
      gl.getRenderTarget() !== reference ||
      gl.getClearAlpha() !== 0.4375 ||
      !referenceColor.equals(gl.getClearColor(new T.Color())) ||
      !gl.autoClear
    )
      throw Error('context state')
    const [left, bot, width, height] = u.satelliteBox.value.toArray()
    const bytes = new Uint8Array(width * height * 4)
    gl.readRenderTargetPixels(u.satellitePlate.value.renderTarget, 0, 0, width, height, bytes)
    const pixelRadius =
      (0.5 * h * cam.projectionMatrix.elements[5] * firstN.radius) / Math.sqrt(1 - firstN.radius ** 2)
    let weight = 0,
      flux = 0
    const colours = new Set()
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const k = (i + j * width) * 4,
          d = Math.hypot(i + left + 0.5 - w / 2, j + bot + 0.5 - h / 2)
        const a = bytes[k + 3]
        if (d < pixelRadius - 3 && a < 250) foreground++
        if (d > pixelRadius * 1.23 + 4 && a > 3) leak++
        weight += a / 255
        flux += bytes[k] + bytes[k + 1] + bytes[k + 2]
        if (a > 250) colours.add(bytes[k] * 65536 + bytes[k + 1] * 256 + bytes[k + 2])
      }
    contact = Math.max(contact, Math.abs(weight / (Math.PI * pixelRadius ** 2) - 1))
    if (!cycles) {
      initial = weight
      bright = flux
      relief = colours.size
      ref = bytes
    }
    if (cycles === 1) crescent = flux
    if (cycles === 2) for (let i = 0; i < bytes.length; i++) if (ref[i] !== bytes[i]) restored++
    look(aim.clone().negate())
    layer.observe(gl, cam)
    if (u.satelliteBox.value.z) throw Error('stale orbit')
    layer.dispose()
    cycles++
  }
  gl.setRenderTarget(null)
  reference.dispose()
  texture.dispose()
  const gpu = gl.getContext()
  const clean = !gl.info.memory.geometries && !gl.info.memory.textures && gpu.getError() === gpu.NO_ERROR
  gl.dispose()
  return {
    warmed,
    cold,
    lazy,
    fields,
    rays,
    maximum,
    radius,
    phase,
    eclipses,
    parents,
    rings,
    beamError,
    halfError,
    blind,
    hidden,
    cycles,
    initial,
    restored,
    bright,
    crescent,
    relief,
    leak,
    foreground,
    contact,
    clean,
  }
}
