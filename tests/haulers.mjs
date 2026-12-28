// Compare the installed drives, their motion and the high cable at the
// joint, then leave while loading. The ground collision proxy must
// survive a damaged optional machine or a suspended inspection.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { chart } from './haulplan.mjs'
await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(1200, 760, 0)
    const p = await surfaceKit(live, errors)
    await p.exposeFunction('quietHaulers', (quiet) =>
      p.emulateMedia({ reducedMotion: quiet ? 'reduce' : 'no-preference' }),
    )
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    const warnings = []
    p.on('console', (m) => {
      if (/texture units|invalid_operation|invalid_value|webgl.*error/i.test(m.text()))
        warnings.push(m.text())
    })
    const stats = await p.evaluate(async (chart) => {
      const T = await import('three')
      const { Crust } = await import('./crust.js')
      const { foundryPaint } = await import('./foundrypaint.js')
      const { assembleTerminal } = await import('./foundry.js')
      const { machineShop } = await import('./trunnions.js')
      const { floodlights } = await import('./docklight.js')
      const { castMask } = await import('./yardshade.js')
      // Wild sites have a terminal survey but no working lift.
      const { liftPort } = await import('./liftport.js')
      const wild = new Crust({ ...chart, ports: { ...chart.ports, built: 0 } })
      const quiet = liftPort(wild, () => {
        throw Error('unlicensed terminal')
      })
      quiet.place(chart.sites[0].at, 0)
      if (quiet.root.visible || quiet.upper.visible || quiet.root.children.length) throw Error('unbuilt lift')
      quiet.dispose()
      const c = new Crust(chart)
      const paint = foundryPaint()
      const yard = assembleTerminal(chart.terminal, paint.mat)
      paint.shared.yardFlux.value = floodlights(yard.marks, yard.fixtures, yard.carriers)
      paint.shared.drivePose.value = yard.flywheel.matrix
      paint.shared.millSun.value = 0.49
      const scene = new T.Scene()
      const sun = new T.DirectionalLight(0xffdeab, 2.66)
      sun.position.set(-2, 1, 3)
      paint.shared.keyDir.value.copy(sun.position).normalize()
      scene.add(yard.root, sun, new T.HemisphereLight(0xcce0ff, 0x43576c, 1.63))
      const shop = machineShop(c, paint.mat, scene)
      const linked = (await shop.ready).every(Boolean)
      if (!(await castMask(yard.cast, paint.shared.portMask, paint.mat))) throw Error('occlusion grid')
      await paint.mat.userData.ready
      const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true })
      const w = 720,
        h = 420
      const identity = new T.Matrix4()
      const camera = new T.PerspectiveCamera(49, w / h, 0.1, 57000)
      const target = new T.WebGLRenderTarget(w, h)
      gl.setSize(w, h, false)
      gl.setRenderTarget(target)

      const { upperWorks } = await import('./skyterminal.js')
      const { haulPlan } = await import('./haulers.js')
      const { haulSpeed, haulPitch } = await import('./haulclock.js')
      const upper = upperWorks(chart.terminal)
      const wire = upper.getObjectByName('A-01 / composite tether')
      if (wire.material.userData.ready) throw Error('eager long-range texture')
      upper.visible = true
      scene.add(upper)
      const trains = scene.getObjectByName('A-01 / haulage')
      if (!trains?.isBatchedMesh || !trains.castShadow) throw Error('missing haulers')
      const { mounts, length, tip } = haulPlan(chart.terminal)
      if (mounts.length !== trains.instanceCount) throw Error('seat count')
      const eye = (x, h, z, y) => {
        camera.position.set(x, h, -3260 + z)
        camera.lookAt(0, y, -3260)
        camera.updateMatrixWorld()
        yard.bays.update(identity, camera)
      }
      const moment = (y, sign = 1) =>
        (((((y - tip - length - haulPitch * 0.5) * sign) % haulPitch) + haulPitch) % haulPitch) / haulSpeed
      function draw(time, enabled = true, zoom = 1) {
        shop.update(yard.bays, zoom, time)
        upper.userData.animate(time)
        if (!enabled) trains.visible = false
        gl.render(scene, camera)
        const out = new Uint8Array(w * h * 4)
        gl.readRenderTargetPixels(target, 0, 0, w, h, out)
        if (gl.getContext().getError()) throw Error('tether draw')
        return out
      }
      function diff(a, b) {
        let total = 0
        for (let i = 0; i < a.length; i += 4)
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 8)
            total++
        return total
      }
      // Acquire the shared wear texture only after this tether is first seen.
      eye(-73, 13354, 206, 13296)
      draw(moment(13264))
      if (!(await wire.material.userData.ready).every(Boolean)) throw Error('tether cladding')
      const joint = diff(draw(moment(13264)), draw(moment(13264), false))
      const mid = moment(3700)
      eye(19, 3620, 139, 3661)
      const a = draw(mid)
      const repeat = diff(a, draw(mid))
      // Leave both the lamps and the cars in place and suppress only
      // the pool on the steel. Three sets USE_BATCHING on vertices, but
      // the fragment shader needs an explicit switch of its own.
      const finish = trains.geometry.getAttribute('plate')
      const marks = finish.array.slice()
      for (let i = 0; i < finish.count; i++) if (finish.getY(i) < -1) finish.setY(i, -1)
      finish.needsUpdate = true
      const lampPool = diff(a, draw(mid))
      finish.array.set(marks)
      finish.needsUpdate = true
      const along = diff(a, draw(mid + 0.472))
      await window.quietHaulers(true)
      const still = diff(draw(mid), draw(mid + 0.472))
      await window.quietHaulers(false)
      const changed = diff(a, draw(mid, false))
      const track = (sign, y) => {
        eye(42, y, sign * 222, y)
        let before = null,
          n = 0
        const position = new T.Matrix4()
        for (let i = -8; i <= 8; i++) {
          const time = moment(y, sign) + i / 16
          shop.update(yard.bays, 1, time)
          const slot = mounts.findIndex(
            (m, k) => m.moving?.side === sign && m.moving.offset === 0 && trains.getVisibleAt(k),
          )
          if (slot < 0) throw Error('lost car ' + i)
          trains.getMatrixAt(slot, position)
          const here = position.elements[13]
          if (before !== null && Math.abs(here - before - (sign * haulSpeed) / 16) > 0.003)
            throw Error('slip')
          n++
          before = here
        }
        return n
      }
      const frames = track(1, 3990) + track(-1, 3980)
      // Move through both detail levels without losing a carriage or
      // shifting it along the rail. The same seat must survive a zoom.
      const index = mounts.findIndex((m) => m.moving?.offset === 0 && m.moving.side === 1)
      const at = new T.Matrix4()
      const run = (range, zoom) => {
        eye(0, 3700, range, 3700)
        shop.update(yard.bays, zoom, mid)
        trains.getMatrixAt(index, at)
        if (!trains.getVisibleAt(index) || Math.abs(at.elements[13] - 3700) > 0.003) throw Error('train LOD')
        return trains.getGeometryIdAt(index)
      }
      const full = run(445, 1)
      for (const range of [1480, 2190, 3230, 3740, 5610, 8610]) {
        if ((run(range, 1) === full) !== range < 3260) throw Error('wrong carriage')
        if (run(range, 3) !== full) throw Error('telescope')
      }
      eye(17, 13602, 146, 13600)
      const high = moment(13545)
      const cap = draw(high)
      const after = diff(cap, draw(high + 0.31))
      eye(0, 1300, 10660, 776)
      shop.update(yard.bays, 1, mid)
      const far = trains.visible
      // A distant pass keeps the last per-car mask. Re-enable it only
      // after recomputing the whole view at the new time and eye.
      eye(19, 3620, 139, 3661)
      if (diff(a, draw(mid)) !== 0) throw Error('failed to return to the line')
      let released = 0
      for (const part of [trains.geometry, trains.material, wire.geometry, wire.material])
        part.addEventListener('dispose', () => released++)
      shop.dispose()
      upper.userData.release()
      scene.remove(upper)
      const late = machineShop(c, paint.mat, scene)
      late.dispose()
      await late.ready
      if (scene.getObjectByName('A-01 / haulage')) throw Error('late hauler')
      // An independent cold client must be able to recover after all
      // attempts to decode the optional kit have failed.
      const { fitHaulers } = await import('./haulers.js?unavailable')
      const fetchModel = window.fetch
      let attempts = 0,
        backup = false
      window.fetch = (url, opts) => {
        if (String(url).endsWith('/haulers.bin')) {
          attempts++
          return Promise.resolve(new Response(new Uint8Array(61)))
        }
        return fetchModel(url, opts)
      }
      try {
        const missing = fitHaulers(chart.terminal, paint.mat, scene)
        backup =
          !(await missing.ready) &&
          !scene.getObjectByName('A-01 / haulage') &&
          !!yard.root.getObjectByName('Terminal thimble 0')
        missing.dispose()
      } finally {
        window.fetch = fetchModel
      }
      const again = fitHaulers(chart.terminal, paint.mat, scene)
      const recovered = (await again.ready) && !!scene.getObjectByName('A-01 / haulage')
      again.dispose()
      yard.dispose()
      paint.dispose()
      gl.setRenderTarget(null)
      target.dispose()
      const beforeRenderer = gl.info.memory.textures
      gl.dispose()
      const held = gl.info.memory.textures

      return {
        linked,
        changed,
        lampPool,
        repeat,
        still,
        along,
        frames,
        after,
        joint,
        far,
        released,
        attempts,
        backup,
        recovered,
        beforeRenderer,
        held,
      }
    }, chart)
    await p.close()
    console.log('Haulers', stats)
    assert(stats.linked && stats.changed > 2000 && stats.joint > 100)
    assert(stats.still === 0 && stats.repeat === 0 && stats.along > 400 && stats.after > 200)
    assert(stats.lampPool > 100)
    assert(stats.frames === 34 && !stats.far && stats.released === 4)
    assert(stats.attempts === 3 && stats.backup && stats.recovered)
    assert(stats.beforeRenderer <= 1 && !stats.held)
    assert.deepEqual(errors, [])
    assert.deepEqual(warnings, [])
    console.log('PASS paired ascenders, clamps, orbital handoff, casting recovery and disposal')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
