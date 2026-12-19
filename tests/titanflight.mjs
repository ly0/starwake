import assert from 'node:assert/strict'
import { game } from './harness.mjs'

// Actual browser loader, material callbacks and draw buffers. Use two actors
// at different phases, even when they refer to exactly the same fleet mesh.
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1280, 800)
    const records = await p.evaluate(async () => {
      const T = await import('three')
      const { hull, modelUsage } = await import('/hulls.js')
      const { registerPaints } = await import('/enamel.js')
      const { shipModel } = await import('/shipkeys.js')
      const { surfaceOf } = await import('/hardpoints.js')
      const { splitShell, fractures, generator, freeShell } = await import('/wreckparts.js')
      const catalog = await (await fetch('/catalog.json')).json()
      const manifest = await (await fetch('/media/hulls/manifest.json')).json()
      registerPaints(catalog)
      const canvas = document.createElement('canvas')
      const renderer = new T.WebGLRenderer({ canvas, antialias: true })
      renderer.setSize(480, 288, false)
      const scene = new T.Scene()
      const cam = new T.PerspectiveCamera(32, 480 / 288, 0.02, 100)
      scene.add(new T.HemisphereLight(0xfff8e0, 0xa5adff, 1.1))
      const key = new T.DirectionalLight(0xffeee3, 3.4)
      key.position.set(3, 4, 2)
      scene.add(key)
      cam.position.set(-5, 4, 12)
      cam.lookAt(0, 0, 0)
      const gl = renderer.getContext()
      const pixels = new Uint8Array(canvas.width * canvas.height * 4)
      function frame() {
        renderer.render(scene, cam)
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let visible = 0
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 45) visible++
        if (visible < 3500 || gl.isContextLost() || gl.getError()) throw Error('Missing ship pixels ' + visible)
        return renderer.info.render.triangles
      }
      const records = []
      for (let id = 192; id <= 199; id++) {
        const model = shipModel(id),
          meta = manifest[model],
          spec = meta.rotors || []
        const a = hull(model, true),
          b = hull(model)
        const u = a.userData,
          v = b.userData
        function check(ok, message) {
          if (!ok) throw Error(id + ' ' + message)
        }
        u.setFit(0, 1)
        check(await u.detail, 'no distant hull')
        scene.add(a)
        const far = frame()
        check(!u.detailed() && far >= meta.proxy && far < 0.3 * meta.triangles, 'proxy draw ' + far)
        const distant = surfaceOf(a)
        check((await u.inspect()) && (await v.detail) && u.detailed() && v.detailed(), 'detail request')
        u.animate(12, 0.8)
        v.animate(27, 0.1)
        const near = frame()
        check(near >= meta.triangles && near < meta.triangles + 15000, 'fine draw ' + near)
        const x = a.children[0],
          y = b.children[0]
        const rotors = (s) => s.children.filter((g) => g.children[0]?.userData.moving)
        const left = rotors(x),
          right = rotors(y)
        check(left.length === spec.length && right.length === spec.length, 'moving part count')
        const shared = () => left.every((r, j) => r.children[0].geometry === right[j].children[0].geometry)
        const paints = () =>
          left.every(
            (r, j) =>
              r.children[0].material === x.children[0].material &&
              right[j].children[0].material === y.children[0].material,
          )
        check(shared() && paints() && x.children[0].material !== y.children[0].material, 'first paint')
        for (const [i, item] of left.entries()) {
          const expected = new T.Quaternion().setFromAxisAngle(
            new T.Vector3(...spec[i].axis).normalize(),
            (2 * Math.PI * 12) / spec[i].period,
          )
          check(
            item.quaternion.angleTo(expected) < 1e-6 && item.quaternion.angleTo(right[i].quaternion) > 0.1,
            'phase',
          )
        }
        const s = surfaceOf(a),
          t = surfaceOf(b)
        check(s && t && s !== distant, 'surface revision')
        let mounts = 0
        for (let k = 0; k < catalog.hulls[id].sockets; k++)
          for (const side of [-1, 1]) {
            const a = s.mount(k, side),
              b = t.mount(k, side)
            check(
              a && b && a.point.distanceTo(b.point) < 1e-7 && a.normal.distanceTo(b.normal) < 1e-7,
              'moving hardpoint ' + k + ' ' + side,
            )
            mounts++
          }
        const planes = fractures(generator(id))
        const fragments = splitShell(x.children[0], planes).filter(Boolean)
        const triangles = fragments.reduce((n, g) => n + g.index.count / 3, 0)
        // Actual cuts intentionally overlap. Two planes clear of the hull
        // put the entire uncut surface in the middle, including both rings.
        const whole = splitShell(x.children[0], [
          [-8, 0, 0],
          [8, 0, 0],
        ])
        check(
          !whole[0] && !whole[2] && fragments.length === 3 && triangles >= whole[1].index.count / 3,
          'wreck partition',
        )
        check(
          whole[1].index.count / 3 ===
            (x.children[0].geometry.index.count +
              left.reduce((n, g) => n + g.children[0].geometry.index.count, 0)) /
              3,
          'wreck surface',
        )
        for (const part of [...fragments, whole[1]]) freeShell(part)
        u.standOff()
        check(!u.detailed() && !rotors(a.children[0]).length && frame() === far, 'return to far')
        u.setFit(0, 0)
        check(
          (await u.inspect()) &&
            a.children[0] === x &&
            paints() &&
            shared() &&
            x.children[0].material === y.children[0].material,
          'paint removal across levels',
        )
        u.setFit(2)
        check(paints() && x.children[0].material !== y.children[0].material, 'stripe application')
        scene.remove(a)
        u.release()
        u.release()
        scene.add(b)
        v.animate(41, 0.6)
        check(frame() === near, 'shared buffers disposed early')
        scene.remove(b)
        v.release()
        records.push({ id, near, far, rotors: left.length, mounts, triangles })
      }
      renderer.dispose()
      return { records, cache: modelUsage() }
    })
    assert.equal(records.records.length, 8)
    assert.equal(
      records.records.reduce((n, r) => n + r.rotors, 0),
      8,
    )
    assert(records.cache.close <= 8 && records.cache.far <= 26)
    await p.emulateMedia({ reducedMotion: 'reduce' })
    const stops = await p.evaluate(async () => {
      const { hull } = await import('/hulls.js')
      const { shipModel } = await import('/shipkeys.js')
      const a = hull(shipModel(199))
      if (!(await a.userData.detail)) throw Error('missing model')
      a.userData.animate(24, 0.4)
      const arms = a.children[0].children.filter((g) => g.children[0]?.userData.moving)
      const angles = arms.map((g) => g.quaternion.w)
      a.userData.release()
      return angles
    })
    assert.deepEqual(stops, [1, 1])
    assert.deepEqual(errors, [])
    console.log(
      'PASS Chrome twin titans, phase, fixed mounts, wreck cuts, paint, motion preference',
      JSON.stringify(records),
    )
  },
  { gpu: true },
)
