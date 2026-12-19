// Read the production fragment shader twice, against black and white.
// An opaque surface cannot change with the background colour. Project
// independent heliocentric sight-lines back into the sensor, including
// the offset used to keep the ship clear of the right-hand overview.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(async (pilot) => {
  const { p } = await pilot(1180, 760)
  const samples = await p.evaluate(async () => {
    const T = await import('three')
    const { backdrop } = await import('/dustlight.js')
    const { starChart } = await import('/calibrated.js')
    const { flightDirector } = await import('/skyframe.js')
    const { stars } = await import('/galaxy.js')
    const { transferAt } = await import('/sightline.js')
    const W = 576,
      H = 384
    const gpu = new T.WebGLRenderer({ alpha: false, preserveDrawingBuffer: true })
    gpu.setSize(W, H)
    const gl = gpu.getContext()
    const paint = new T.DataTexture(new Uint8Array([117, 156, 202, 255]), 1, 1)
    paint.needsUpdate = true
    const scene = new T.Scene()
    const chart = starChart(scene, () => paint)
    const rig = flightDirector()
    const frame = new T.PerspectiveCamera(51, W / H, 0.1, 1e3)
    const slot = (value) => ({ value })
    const u = {
      ...Object.fromEntries(Object.entries(backdrop(() => paint)).map(([k, v]) => [k, slot(v)])),
      clock: slot(104),
      linearOutput: slot(0),
      skyBasis: slot(new T.Matrix3()),
      sun: slot(new T.Vector3()),
      chartEnabled: slot(0),
      solarSize: slot(0),
      chartGlow: slot(0),
      irradiance: slot(1),
      place: slot(0),
      intensity: slot(1),
    }
    function read(ink) {
      gpu.setClearColor(ink, 1)
      gpu.render(scene, frame)
      const a = new Uint8Array(W * H * 4)
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a)
      return a
    }
    const probes = []
    const angles = [0, 1, 2, 3, 5, 6, 10, 12, 18, 20, 33, 34, 35]
    const scans = angles.flatMap((way) => [0, 1].map((mode) => ({ way, mode })))
    scans.push(
      { way: 0, to: 18, phase: 0.04, mode: 0 },
      { way: 0, to: 18, phase: 0.96, mode: 0 },
      { way: 0, to: 34, phase: 0.996, mode: 0 },
    )
    for (const { way, to, phase, mode } of scans) {
      const a = stars[0]
      const trip = to != null ? transferAt(0, way, to, 0, phase) : null
      const view = rig(0, way, !!mode, trip, to, phase || 0)
      const w = a.ways[way],
        e = trip ? trip.observer : [w[0], w[6], w[1]]
      const bodies = a.bodies.map(([x, y, z, r], j) => {
        const v = new T.Vector3(x - e[0], z - e[1], y - e[2])
        const k = r / v.length()
        const type = a.ways[j + 5]
        return {
          key: j + 5,
          unit: v.normalize(),
          k,
          dust: !mode && !type[3] && (type[4] === 1 || type[4] === 6),
        }
      })
      const sun = new T.Vector3(...e).negate()
      const solarRadius = 695700 / sun.length()
      const primary = { key: 4, unit: sun.normalize(), k: solarRadius, dust: false }
      const host = bodies.reduce((l, r) => (l.k > r.k ? l : r))
      const aim = host.unit.clone().applyMatrix3(view.local)
      if (way === 0 && !mode && !trip)
        aim.set(
          Math.sin(-0.65) * Math.cos(0.187),
          -Math.sin(0.187),
          -Math.cos(-0.65) * Math.cos(0.187),
        )
      if (host.k > 0.7) aim.applyAxisAngle(new T.Vector3(0, 1, 0), Math.asin(host.k) - 0.163)
      frame.lookAt(aim)
      frame.setViewOffset(W, H, 0.044 * W, -0.126 * H, W, H)
      frame.updateProjectionMatrix()
      frame.updateMatrixWorld()
      u.place.value = way
      chart.sync(frame, view, u, 0, gpu)
      const layers = scene.children.filter((x) => x.visible)
      const black = read(0),
        white = read(0xffffff)
      const discs = [primary, ...bodies].filter((q) => q.k > 0.00006)
      let inside = 0,
        outside = 0,
        holes = 0,
        excess = 0,
        total = 0,
        edge = 0
      const ray = new T.Vector3()
      const pix = (2 * Math.tan((51 * Math.PI) / 360)) / H
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          // readPixels starts at the lower edge. The camera's -0.126
          // top offset puts the optical axis at 0.626 H from the top.
          ray.set((x + 0.5 - W * 0.456) * pix, (y + 0.5 - H * 0.374) * pix, -1)
          ray.normalize().applyQuaternion(frame.quaternion).applyMatrix3(view.inertial)
          let core = false,
            clear = true
          for (const obj of discs) {
            const cos = ray.dot(obj.unit)
            if (cos <= 0 && !obj.dust) continue
            const sin = Math.sqrt(Math.max(0, 1 - cos * cos))
            if (cos > 0 && sin < obj.k - 2 * pix) core = true
            const limit = obj.key === 4 ? 6.4 : obj.dust ? 2.25 : 1.34
            if (sin < obj.k * limit + 2 * pix) clear = false
          }
          total++
          const n = (x + y * W) * 4
          const diff = Math.abs(white[n] - black[n])
          if (core) {
            inside++
            if (diff > 1) holes++
          } else if (clear) {
            outside++
            if (diff < 254) excess++
          } else edge++
        }
      const rim = layers.find((o) => Math.abs(o.material.uniforms.radius.value - host.k) < 1e-11)
      const r = rim?.material.uniforms.radius.value
      probes.push({
        way,
        to,
        phase,
        mode,
        total,
        host: host.key,
        expected: host.k,
        shader: r,
        layers: layers.length,
        holes,
        excess,
        inside,
        outside,
        edge,
      })
    }
    gpu.dispose()
    return probes
  })
  const misses = samples.filter(
    (r) => r.holes || r.excess || r.total !== r.inside + r.outside + r.edge,
  )
  assert.deepEqual(misses, [])
  const sum = (name) => samples.reduce((n, r) => n + r[name], 0)
  assert(sum('inside') > 2e5 && sum('outside') > 2e5)
  for (const r of samples) {
    if (r.expected > 0.01 && r.inside > 500)
      assert(Math.abs(r.expected - r.shader) < 1e-10, JSON.stringify(r))
    if (r.way === 35) assert.equal(r.inside, 0)
  }
  console.log(
    'PASS GPU sensor against independent 3D rays',
    samples.length,
    'views',
    Object.fromEntries(
      ['total', 'inside', 'outside', 'edge', 'holes', 'excess'].map((k) => [k, sum(k)]),
    ),
  )
})
