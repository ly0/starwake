// Compare the same engine flow with and without geometry between the camera
// and the nozzle. Use the orbital depth pass, including its linear fallback.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1280, 800)
    const report = await p.evaluate(async () => {
      const T = await import('three')
      const { hull } = await import('./hulls.js')
      const { ionDrive } = await import('./iondrive.js')
      const { orbitalDepth } = await import('./depthrange.js')
      const check = (ok, label) => {
        if (!ok) throw Error(label)
      }

      // A change of detail must retain the same propulsion settings. The
      // hangar preview and the large multi-nozzle banks keep their own art.
      for (const [model, flight, proxy, type] of [
        [70, true, true, 'flight'],
        [70, true, false, 'flight'],
        [70, false, false, 'display'],
        [208, true, true, 'bank'],
      ]) {
        const ship = hull(model, proxy, { flight })
        const u = ship.userData
        await u.detail
        const jets = () => {
          const found = []
          ship.traverseVisible((m) => {
            if (m.material?.uniforms?.jetColor) found.push(m)
          })
          return found
        }
        if (proxy) {
          check(!jets().length, 'distant exhaust')
          await u.inspect()
        }
        u.animate(1.3, 0.58)
        const [jet] = jets()
        check(jets().length === 1, 'multiple draws per engine bank')
        const a = jet.geometry.attributes
        const mode = a.nozzle ? 'display' : jet.material.defines.FLIGHT_JET ? 'flight' : 'bank'
        check(mode === type, 'wrong drive profile')
        if (proxy) {
          u.standOff()
          check(!jets().length, 'left an exhaust after changing detail')
          await u.inspect()
          check(jets()[0] === jet, 'rebuilt the plume')
        }
        check(jet.material.uniforms.power.value === 0.58, 'power lost')
        u.release()
      }

      const w = 672,
        h = 384
      const renderer = new T.WebGLRenderer()
      const gl = renderer.getContext()
      const world = new T.Scene()
      const depth = orbitalDepth(renderer, world)
      const jet = ionDrive([[0, 0, 0, 0.17]], 0x60caff, true)
      const u = jet.material.uniforms
      const plane = new T.Mesh(new T.PlaneGeometry(60, 40), new T.MeshBasicMaterial({ color: 0 }))
      world.add(jet, plane)
      const lens = new T.PerspectiveCamera(48, w / h, 0.003, 420)
      const map = new T.OrthographicCamera(-3.5, 3.5, 2, -2, 0.003, 420)
      const side = (camera) => {
        camera.position.set(-2, 0, 5)
        camera.lookAt(-2, 0, 0)
      }
      const difference = (a, b) => {
        let diff = 0
        for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i])
        return diff
      }
      const sum = (a) => a.reduce((x, y) => x + y, 0)
      const records = []
      let reference
      // Reuse a material as the colour pass alternates with a conventional
      // depth buffer. A compile-time depth flag can go stale on this path.
      const views = [[lens, false], [map, false]]
      if (depth.supports(0)) views.unshift([lens, true])
      for (const [camera, reverse] of views) {
        const target = new T.WebGLRenderTarget(w, h, {
          depthTexture: new T.DepthTexture(w, h, reverse ? T.FloatType : T.UnsignedIntType),
        })
        renderer.setRenderTarget(target)
        function read(power = 1, phase = 0, z = null) {
          u.power.value = power
          u.stream.value = phase
          plane.visible = z !== null
          plane.position.z = z ?? 0
          camera.updateMatrixWorld()
          const used = depth.draw(world, camera, reverse)
          check(Boolean(used) === reverse, 'wrong depth convention')
          const pixels = new Uint8Array(w * h * 4)
          renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels)
          check(!gl.getError(), 'GL error')
          // Ignore the opaque background. Blue spans both the hot core and sheath.
          const blue = new Uint8Array(w * h)
          for (let i = 0; i < blue.length; i++) blue[i] = pixels[i * 4 + 2]
          return blue
        }
        side(camera)
        const lit = read(),
          total = sum(lit)
        const drift = difference(lit, read(1, 1.3))
        const through = sum(read(1, 0, 0))
        const behind = sum(read(1, 0, -0.7))
        const hidden = sum(read(1, 0, 0.7))
        const idle = sum(read(0))
        const wrap = difference(lit, read(1, 2 * Math.PI))
        const axial = [-6.4, -1.2].map((x) => {
          camera.position.set(x, 0, 0)
          camera.lookAt(0, 0, 0)
          return sum(read())
        })
        if (camera === lens) {
          if (reference) check(difference(lit, reference) < total * 0.001, 'depth mode changed colour')
          reference = lit
        }
        records.push({ reverse, side: camera.type, total, idle, drift, through, behind, hidden, axial, wrap })
        renderer.setRenderTarget(null)
        target.dispose()
      }
      renderer.dispose()
      return records
    })
    console.log(report)
    assert.deepEqual(errors, [])
    for (const r of report) {
      assert(r.total > 10000 && r.idle < r.total * 0.1, 'throttle')
      assert(r.drift > r.total * 0.02 && r.wrap < r.total * 0.001, 'moving, seamless flow')
      assert(r.through > r.total * 0.9 && r.behind === r.total && !r.hidden, 'occlusion')
      assert(r.axial.every((v) => v > 8000), 'astern and inside the jet')
    }
    console.log('PASS flight engines, depth, perspective, material handover and phase continuity')
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
