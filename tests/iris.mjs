// Exercise the production optical resolve and depth buffer with known
// geometry. Never substitute a screenshot for the depth test.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(async (pilot) => {
  const { p } = await pilot(1260, 810)
  const result = await p.evaluate(async () => {
    const T = await import('three')
    const { optics } = await import('/optics.js')
    const r = new T.WebGLRenderer({ alpha: false, preserveDrawingBuffer: true })
    const gl = r.getContext()
    const cam = new T.PerspectiveCamera(52, 1, 0.003, 420)
    const scene = new T.Scene(),
      opt = optics(r)
    scene.background = new T.Color(0x101216)
    const square = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ color: 0x101216 }),
    )
    scene.add(square)
    const reports = []
    for (const [W, H, lx, ly, rad] of [
      [640, 420, 0, 0, 12],
      [790, 454, 59, 10, 5],
      [2040, 1200, 112, 0, 24],
      [733, 391, -70, 0, 0.03],
    ]) {
      r.setSize(W, H)
      opt.resize(true)
      cam.setViewOffset(W, H, lx, ly, W, H)
      cam.rotation.set(0.21, -0.31, 0.006)
      cam.updateMatrixWorld()
      const px = Math.round(W * 0.32),
        py = Math.round(H * 0.55)
      const P = cam.projectionMatrix.elements
      const point = new T.Vector3((2 * px) / W - 1, (2 * py) / H - 1, 0).unproject(cam).normalize()
      const light = { half: Math.atan((2 * rad) / (P[5] * H)), spectral: 0, tint: 0xffe5bf }
      const view = (x, y) =>
        new T.Vector3(((x * 2) / W - 1 + P[8]) / P[0], ((y * 2) / H - 1 + P[9]) / P[5], -1)
      square.quaternion.copy(cam.quaternion)
      square.scale.set(240 / W / P[0], 240 / H / P[5], 1)
      const active = new Uint8Array(192 * 152 * 4),
        ref = new Uint8Array(active.length)
      function draw(src, out) {
        opt.draw(scene, cam, src)
        gl.readPixels(px - 96, py - 76, 192, 152, gl.RGBA, gl.UNSIGNED_BYTE, out)
      }
      function energy(obstruction, gain = 1, normal = point, spectral = 0, extra = {}) {
        square.visible = obstruction !== null
        square.position.copy(view(px + obstruction, py)).applyQuaternion(cam.quaternion)
        draw(null, ref)
        draw({ normal, light: { ...light, spectral, n: [0, 0, -1] }, gain, ...extra }, active)
        let diff = 0,
          max = 0,
          drift = 0
        for (let j = 0; j < ref.length; j += 4) {
          const e = active[j] - ref[j]
          if (e < 0) drift -= e
          diff += e
          max = Math.max(e, max)
        }
        return { diff, max, drift }
      }
      const clear = energy(null),
        stop = energy(0),
        half = energy(60),
        dim = energy(null, 0.5),
        rear = energy(null, 1, point.clone().negate()),
        blackHole = energy(null, 1, point, 5),
        off = energy(null, 0)
      const low = energy(null, 0.18)
      const { masks, transmission } = await import('/daylight.js')
      // From a source on -Z, a planet crosses the right half of the
      // source. Put a local occluder first on the same side, then opposite.
      const t = 0.72
      const w = masks({ ...light, n: [0, 0, -1], distance: 1000 }, [
        { half: t, n: [Math.sin(t), 0, -Math.cos(t)], distance: 10, radius: 10 * Math.sin(t) },
      ])
      const sky = transmission(light.half, w)
      const right = new T.Vector3(P[0], 0, (2 * px) / W - 1 + P[8])
        .normalize()
        .applyQuaternion(cam.quaternion)
      const top = right.clone().cross(point).normalize()
      const local = (sign) =>
        new T.Matrix3().setFromMatrix4(
          new T.Matrix4().makeBasis(
            right.clone().multiplyScalar(sign),
            top.clone().multiplyScalar(sign),
            point.clone().negate(),
          ),
        )
      const pair = (mask, sign = 1) =>
        energy(mask, sky, point, 0, { local: local(sign), blockers: w }).diff
      const overlap = pair(60) / pair(null)
      const apart = pair(-60) / pair(null)
      const flip = pair(60, -1) / pair(null, -1)
      opt.resize(false)
      const plain = energy(null)
      const error = gl.getError()
      reports.push({
        W,
        rad,
        overlap,
        apart,
        flip,
        clear,
        stop,
        half,
        dim,
        rear,
        low,
        off,
        plain,
        blackHole,
        error,
      })
    }
    r.dispose()
    return reports
  })
  for (const m of result) {
    console.log(m)
    assert.equal(m.error, 0)
    if (m.rad >= 5) {
      assert(m.overlap > 0.91)
      assert(m.apart < 0.17)
      assert(m.flip < 0.17)
    }
    assert(m.clear.diff > 1000 && m.clear.max > 10)
    assert(m.clear.diff > m.dim.diff && m.dim.diff > m.low.diff && m.low.diff > 0)
    for (const k of ['stop', 'rear', 'blackHole', 'off', 'plain']) assert.equal(m[k].diff, 0, k)
    assert(Math.abs(m.half.diff / m.dim.diff - 1) < 0.09)
  }
  console.log(
    'PASS GPU aperture with camera shift, open/partial/blocked, multisample, full-resolution and subpixel, black hole and low-power',
  )
})
