// Hold the geometry fixed while switching each contributor in Chrome.
// Camera motion and a rotating silhouette must not count as a moving shadow.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'

await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(836, 538, 0)
    const page = await surfaceKit(live, errors)
    const files = []
    page.on('request', (r) => {
      const path = new URL(r.url()).pathname.split('/').pop()
      if (['shielding.webp', 'quarters.webp', 'belly.webp'].includes(path)) files.push(path)
    })
    const checks = await page.evaluate(async () => {
      const T = await import('three')
      const { postCasting } = await import('./portcast.js')
      const { installation } = await import('./sortieyard.js')
      const { plateStock } = await import('./casttextures.js')
      const { installationRadius } = await import('./stationgauge.js')
      const { fieldRim } = await import('./fieldtypes.js')
      const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
      const w = 824,
        h = 564,
        ctx = renderer.getContext()
      renderer.setSize(w, h)
      const scene = new T.Scene()
      const key = new T.DirectionalLight(0xffe4c0, 3.41)
      key.position.set(0.591, 1, 0.23)
      scene.add(key, new T.HemisphereLight(0xceeaed, 0x484166, 0.68))
      const cam = new T.PerspectiveCamera(44, w / h, 0.00003, 99)
      function snap() {
        renderer.render(scene, cam)
        const data = new Uint8Array(w * h * 4)
        ctx.readPixels(0, 0, w, h, ctx.RGBA, ctx.UNSIGNED_BYTE, data)
        if (ctx.getError()) throw Error('invalid frame')
        return data
      }
      function changed(a, b) {
        let count = 0
        for (let i = 0; i < a.length; i += 4) {
          const sum = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
          if (sum >= 5) count++
        }
        return count
      }
      function watch(material) {
        const old = material.onBeforeCompile
        const vars = {}
        material.onBeforeCompile = function (shader, ...args) {
          old.call(this, shader, ...args)
          Object.assign(vars, shader.uniforms)
        }
        return vars
      }
      function off(uniform, baseline) {
        const saved = uniform.value.clone()
        uniform.value.set(0, 0, 0)
        const answer = changed(baseline, snap())
        uniform.value.copy(saved)
        return answer
      }
      const e = { variant: 5394, kind: 'habitat', machinery: 'armed', rimM: 180 }
      const slots = Array.from({ length: 3 }, () => postCasting(e, 0.18))
      const [first, second, last] = slots
      const hull = first.children[0].levels[0].object
      const head = hull.children[0]
      const shader = watch(hull.material)
      if (!slots.every((o) => o.children[0].levels[0].object.geometry === hull.geometry))
        throw Error('unshared frame')
      const loaded = await Promise.all(slots.map((o) => o.userData.loaded))
      if (!loaded.flat(2).every(Boolean)) throw Error('stock incomplete')
      if (
        !slots.every(
          (o) =>
            o.children[0].levels[0].object.material.userData.occlusion === hull.material.userData.occlusion,
        )
      )
        throw Error('duplicated shadow')
      let radius = 0
      for (const part of [head, hull]) {
        const a = part.geometry.attributes
        if (
          a.chart.itemSize !== 4 ||
          a.chart.count !== a.position.count ||
          !a.chart.array.every(Number.isFinite)
        )
          throw Error('invalid plating')
        const p = new T.Vector3()
        for (let i = 0; i < a.position.count; i++) {
          p.fromBufferAttribute(a.position, i)
          radius = Math.max(radius, p.length())
          if (a.chart.getW(i) > 1.5 !== (part === head)) throw Error('wrong bearing coordinates')
        }
      }
      scene.add(first)
      cam.position.set(1.15, 1.44, 1.07)
      cam.lookAt(0, 0, 0)
      const fixture = snap()
      const { triangles, calls } = renderer.info.render
      const { swBearing, swRack, swSheets, swShield, swBelly } = shader
      const bearing = swBearing.value
      const dims = [swRack.value.image.width, swRack.value.image.height, swRack.value.image.depth]
      const panels = off(swSheets, fixture)
      const repeat = changed(fixture, snap())
      // Hide only the rendered head. The armed bearing still casts its shadow.
      head.visible = false
      const fixed = snap()
      first.userData.animate(4.31)
      const shadow = changed(fixed, snap())
      const angle = head.rotation.y
      if (Math.abs(Math.sin(angle) - bearing.y) > 1e-6) throw Error('lost bearing')
      first.userData.read(e, true)
      first.userData.animate(8.67)
      if (head.rotation.y !== angle) throw Error('motion during hold')
      first.userData.read({ ...e, machinery: 'building' }, false)
      if (head.visible || bearing.z) throw Error('premature assembly')
      const base = snap()
      bearing.w = 0
      const relief = changed(base, snap())
      bearing.w = 1
      first.userData.read(e, false)
      first.userData.animate(0)
      const rewind = changed(fixture, snap())
      cam.position.multiplyScalar(9)
      snap()
      const far = renderer.info.render.triangles
      scene.remove(first)
      let freed = 0
      swRack.value.addEventListener('dispose', () => freed++)
      first.userData.release()
      first.userData.release()
      second.userData.release()
      scene.add(last)
      cam.position.set(1.15, 1.44, 1.07)
      const concurrent = changed(fixture, snap())
      scene.remove(last)
      if (freed) throw Error('shadow closed while in use')

      if (!(await plateStock().ready).every(Boolean)) throw Error('missing plates')
      key.position.set(-1, 1.36, 1.73)
      async function study(number, method, physical, crew, depth) {
        const target =
          method === 'post'
            ? postCasting(
                {
                  kind: 'habitat',
                  variant: number,
                  rimM: physical,
                  x: 0.624,
                  y: 0.262,
                  face: [36000, 9000],
                },
                physical * 0.001,
              )
            : installation(number, physical)
        await target.userData.loaded
        scene.add(target)
        let mat
        target.traverse((o) => {
          if (o.material?.userData?.ready) mat = o.material
        })
        if (!mat || !(await mat.userData.ready).every(Boolean)) throw Error('missing layers ' + number)
        const u = watch(mat)
        target.userData.animate?.(30, 0)
        cam.position.set(-0.85, 0.83, 1.83)
        cam.lookAt(0, 0, 0)
        scene.updateMatrixWorld()
        cam.updateMatrixWorld()
        if (depth) {
          const ray = new T.Raycaster()
          ray.setFromCamera(new T.Vector2(0.048, 0), cam)
          const hit = ray.intersectObject(target, true).find((r) => r.object.material === mat)
          if (!hit) throw Error('no surface ' + number)
          cam.position.sub(hit.point).normalize().multiplyScalar(depth).add(hit.point)
          cam.lookAt(hit.point)
        }
        const row = snap()
        if (!!u.swCabins.value.x !== crew || u.swShield.value !== swShield.value)
          throw Error('cabins or stock ' + number)
        if (method === 'array' && u.swGauge.value.x !== physical) throw Error('wrong model scale')
        const streak = off(u.swCabins, row)
        const sheet = off(u.swSheets, row)
        const steady = changed(row, snap())
        scene.remove(target)
        target.userData.release()
        target.userData.release()
        return [number, streak, sheet, steady]
      }
      const results = []
      results.push(await study(5333, 'post', installationRadius(5333), true, 0.005))
      results.push(await study(6834, 'post', fieldRim(6834), true, 0.19))
      results.push(await study(5000, 'post', fieldRim(5000), false, 0))
      results.push(await study(9109, 'array', 240, false, 0))
      results.push(await study(9180, 'array', 320, false, 0))
      const maps = [swShield.value.image, swBelly.value.image]
      const keep = maps.map((a) => a.width)
      last.userData.release()
      const end = maps.map((a) => a.width)
      if (swRack.value) throw Error('orphan shadow')
      renderer.dispose()
      return {
        radius,
        triangles,
        calls,
        dims,
        far,
        panels,
        repeat,
        relief,
        shadow,
        concurrent,
        rewind,
        results,
        keep,
        end,
        freed,
      }
    })
    console.log(checks)
    assert.deepEqual(files.sort(), ['belly.webp', 'quarters.webp', 'quarters.webp', 'shielding.webp'])
    assert(checks.radius <= 1 && checks.radius > 0.85)
    assert.equal(checks.calls, 4)
    assert(checks.triangles > 20000 && checks.far < 2000)
    assert.deepEqual(checks.dims, [208, 192, 120])
    assert(checks.panels > 3000 && checks.shadow > 200 && checks.relief > 900)
    assert.equal(checks.repeat + checks.concurrent + checks.rewind, 0)
    for (const [id, rooms, armour, steady] of checks.results) {
      if (id === 5333) assert(rooms > 2048)
      if ([5000, 9109, 9180].includes(id)) assert.equal(rooms, 0)
      assert(armour > 450)
      assert.equal(steady, 0)
    }
    assert.deepEqual(checks.keep, [1254, 1254])
    assert.deepEqual(checks.end, [0, 0])
    assert.equal(checks.freed, 1)
    await page.close()
    assert.deepEqual(errors, [])
    console.log('PASS orbiting pickets, rotating shadows, customs, citadel, instrument and command node')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
