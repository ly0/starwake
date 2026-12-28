// Exercise the full port switch, including the warm-up fence, the
// moving shadow receiver and the old intake if the download fails.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { chart } from './impeller.mjs'

await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(1200, 760, 0)
    const p = await surfaceKit(live, errors)
    const warnings = []
    p.on('console', (m) => {
      if (/texture units|invalid_operation|invalid_value|webgl.*error/i.test(m.text()))
        warnings.push(m.text())
    })
    await p.exposeFunction('quietWheel', (on) =>
      p.emulateMedia({ reducedMotion: on ? 'reduce' : 'no-preference' }),
    )
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    const stats = await p.evaluate(async (chart) => {
      const T = await import('three')
      const { Crust } = await import('./crust.js')
      const { liftPort } = await import('./liftport.js')
      const { pilotHead } = await import('./frontseat.js')
      const c = new Crust(chart)
      const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true, alpha: true })
      const w = 738,
        h = 456
      const camera = new T.PerspectiveCamera(57, w / h, 0.1, 49000)
      const target = new T.WebGLRenderTarget(w, h)
      gl.setSize(w, h, false)
      gl.setRenderTarget(target)
      const scene = new T.Scene()
      const sun = new T.DirectionalLight(0xffcc87, 1.72)
      sun.position.set(-4, 1, 3)
      const key = sun.position.clone().normalize()
      const { bearing, datum } = chart.terminal
      const basis = new T.Matrix4().makeRotationY(-bearing).setPosition(0, datum, 0).invert()
      const model = new T.Matrix4()
      const port = liftPort(c, (m) => m.multiplyMatrices(model, basis), gl)
      const place = () => port.place(chart.sites[0].at, 313)
      place()
      if (!(await port.ready())[2]) throw Error('turbine unavailable')
      scene.add(port.root, port.hearth, sun, new T.HemisphereLight(0xcce0ff, 0x356275, 1.25))
      const stator = scene.getObjectByName('A-01 / stator')
      const impeller = scene.getObjectByName('A-01 / impeller')
      const steel = scene.getObjectByName('Terminal steel 0')
      const load = chart.ports.mills[0] | 12288
      await steel.material.userData.occlusion
      await steel.material.userData.ready
      if (
        !stator?.isBatchedMesh ||
        !impeller?.isBatchedMesh ||
        !impeller.castShadow ||
        !stator.receiveShadow ||
        stator.instanceCount !== 145 ||
        impeller.instanceCount !== 130
      )
        throw Error('assembly')
      if (impeller.material !== stator.material || impeller.material === steel.material)
        throw Error('wheel and cladding material ownership')
      if (!(await impeller.material.userData.ready).every(Boolean)) throw Error('incomplete finish')
      const wheel = impeller.parent
      const old = wheel.children.filter((m) => m !== impeller)
      if (!old.length) throw Error('missing original wheel')
      const update = (t, zoom = 1) => {
        camera.updateMatrixWorld()
        port.update(312, t, zoom, 0.71, camera, key)
      }
      const draw = (t, zoom = 1) => {
        update(t, zoom)
        gl.render(scene, camera)
        const data = new Uint8Array(4 * w * h)
        gl.readRenderTargetPixels(target, 0, 0, w, h, data)
        if (gl.getContext().getError()) throw Error('wheel draw')
        return data
      }
      const contrast = (a, b) => {
        let change = 0,
          heat = 0
        for (let i = 0; i < a.length; i += 4) {
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 19)
            change++
          if (a[i] - b[i] > 24 && a[i] > a[i + 2]) heat++
        }
        return { change, heat }
      }
      chart.ports.mills[0] = load
      camera.position.set(94, 379, -3052)
      camera.lookAt(0, 749, -3260)
      const first = draw(1)
      if (!stator.visible || !impeller.visible || old.some((m) => m.visible)) throw Error('double drive')
      const pose = new T.Matrix4()
      impeller.getMatrixAt(0, pose)
      const fixed = stator.matrixWorld.clone()
      const moving = impeller.matrixWorld.clone()
      const advance = contrast(first, draw(1.2))
      if (moving.equals(impeller.matrixWorld) || !fixed.equals(stator.matrixWorld)) throw Error('slip')
      if (Math.abs(wheel.rotation.y - 0.0262) > 0.00001) throw Error('shaft speed')
      chart.ports.mills[0] = 4096
      const hot = draw(1.4)
      const stopped = wheel.rotation.y
      chart.ports.mills[0] = 0
      const cold = draw(1.4)
      const flicker = contrast(cold, draw(1.4))
      draw(1.69)
      if (wheel.rotation.y !== stopped) throw Error('unpowered rotation')
      const fire = contrast(hot, cold)
      const id = () => [stator.getGeometryIdAt(0), impeller.getGeometryIdAt(0)]
      const detail = id()
      const far = (range, tier, zoom = 1) => {
        camera.position.set(0, 749, range - 3260)
        camera.lookAt(0, 749, -3260)
        update(2, zoom)
        if (
          stator.visible !== tier > 0 ||
          impeller.visible !== stator.visible ||
          old.some((m) => m.visible !== (tier === 0))
        )
          throw Error('discontinuous visibility')
        if (tier > 0 && id().some((value, i) => (value === detail[i]) !== (tier === 2)))
          throw Error('detail ring')
        const later = new T.Matrix4()
        impeller.getMatrixAt(0, later)
        if (!pose.equals(later) || wheel.rotation.y !== stopped) throw Error('lost angle')
      }
      for (const [range, tier] of [
        [1500, 2],
        [1670, 1],
        [1500, 1],
        [1435, 2],
        [4321, 1],
        [9650, 0],
      ])
        far(range, tier)
      far(3777, 2, 3)
      far(1307, 2)
      // Compare only the drive at a fixed projection. Zoom selects
      // the other castings without changing the angular field of view.
      for (const node of [stator, impeller, sun, port.hearth]) node.layers.enable(2)
      camera.layers.set(2)
      const parts = () =>
        [stator, impeller].flatMap((m) =>
          Array.from({ length: m.instanceCount }, (_, i) => m.getGeometryIdAt(i)),
        )
      const nearSeats = parts()
      let total = 0,
        peak = 0,
        previous = nearSeats
      // Two metres per frame at the top approach speed. Verify the
      // changes are distributed and every seat moves exactly once.
      for (let range = 1308; range <= 2210; range += 2) {
        camera.position.set(0, 749, range - 3260)
        update(2)
        const now = parts()
        const changed = now.reduce((n, a, i) => n + (a !== previous[i] ? 1 : 0), 0)
        total += changed
        peak = Math.max(peak, changed)
        previous = now
      }
      if (previous.some((x, i) => x === nearSeats[i]) || total !== 275 || peak > 18)
        throw Error('LOD burst ' + peak)
      camera.position.set(64, 157, -1210)
      camera.lookAt(0, 745, -3260)
      const farPixels = draw(2.2, 0.91)
      if (parts().some((v, i) => v !== previous[i])) throw Error('expected distant kit')
      const closePixels = draw(2.2, 2)
      if (parts().some((v, i) => v !== nearSeats[i])) throw Error('expected near kit')
      const swap = contrast(farPixels, closePixels)
      let outline = 0,
        covered = 0
      for (let i = 3; i < farPixels.length; i += 4) {
        const near = !!closePixels[i],
          far = !!farPixels[i]
        if (near || far) covered++
        if (near !== far) outline++
      }
      camera.layers.set(0)
      model.makeTranslation(120, -313, 2901)
      place()
      const aim = port.inspection(2)
      if (!aim || aim.weight < 0.96 || aim.point.y < 370) throw Error('missed wheel')
      const head = pilotHead()
      const state = { bank: 0, yaw: 0, pitch: 0, circuit: 2 }
      const manual = () => {
        camera.position.set(0, 0, 0)
        camera.quaternion.identity()
        head.pose(camera, 1, state, null, 1 / 60, aim)
        return camera.quaternion.clone()
      }
      for (let k = 0; k < 100; k++) manual()
      const lifted = new T.Vector3(0, 0, -1).applyQuaternion(manual()).y
      head.turn(-0.4, 0.27)
      for (let k = 0; k < 180; k++) manual()
      const own = manual()
      aim.point.x += 503
      if (manual().angleTo(own) > 0.001) throw Error('lost head control')
      await window.quietWheel(true)
      if (port.inspection(2)) throw Error('unwanted head motion')
      await window.quietWheel(false)
      for (const [x, z] of [
        [75, -1900],
        [312, -3250],
        [1980, -3480],
      ]) {
        model.makeTranslation(-x, -313, -z)
        place()
        if (port.inspection(2)) throw Error('looking behind seat')
      }
      chart.ports.built = 0
      place()
      if (port.root.visible || port.inspection(2)) throw Error('unbuilt wheel')
      let released = 0
      for (const resource of [stator.geometry, impeller.geometry, impeller.material])
        resource.addEventListener('dispose', () => released++)
      port.dispose()
      if (stator.parent || impeller.parent) throw Error('mounted after disposal')
      gl.setRenderTarget(null)
      target.dispose()
      gl.dispose()
      // A truncated optional batch must leave the procedural intake in
      // place. A later login gets a clean request and a complete pair.
      const { fitTurbine } = await import('./turbine.js?missing')
      const { assembleTerminal } = await import('./foundry.js')
      const { foundryPaint } = await import('./foundrypaint.js')
      const paint = foundryPaint()
      const portKit = assembleTerminal(chart.terminal, paint.mat)
      const liveFetch = window.fetch
      let attempts = 0
      window.fetch = (url, opts) => {
        if (String(url).endsWith('/turbocharger.bin')) {
          attempts++
          return Promise.resolve(new Response(new Uint8Array(63)))
        }
        return liveFetch(url, opts)
      }
      const idMatrix = new T.Matrix4()
      camera.position.set(0, 428, -2990)
      try {
        const bad = fitTurbine(portKit, paint)
        if (await bad.ready) throw Error('bad wheel accepted')
        bad.update(idMatrix, camera, 1)
        if (portKit.bays.replaced.size || portKit.flywheel.children.some((n) => !n.visible))
          throw Error('placeholder lost')
        bad.dispose()
      } finally {
        window.fetch = liveFetch
      }
      const recovered = fitTurbine(portKit, paint)
      if (!(await recovered.ready)) throw Error('recovery')
      recovered.update(idMatrix, camera, 1)
      if (!portKit.bays.replaced.has(portKit.dynamoBay)) throw Error('double stator')
      recovered.dispose()
      const late = fitTurbine(portKit, paint)
      late.dispose()
      if ((await late.ready) || portKit.root.getObjectByName('A-01 / stator') || portKit.bays.replaced.size)
        throw Error('late install')
      portKit.dispose()
      paint.dispose()
      return {
        advance,
        fire,
        flicker,
        swap,
        lifted,
        released,
        attempts,
        covered,
        outline,
        peak,
        total,
        textures: gl.info.memory.textures,
      }
    }, chart)
    await p.close()
    console.log('Heat recovery', stats)
    assert(stats.advance.change > 10000 && stats.fire.heat > 10000 && !stats.flicker.change)
    assert(stats.lifted > 0.41 && stats.released === 3 && stats.attempts === 3)
    assert(stats.covered > 7500 && stats.outline < stats.covered * 0.05)
    assert(stats.textures === 0)
    assert.deepEqual(errors, [])
    assert.deepEqual(warnings, [])
    console.log('PASS installed wheel, load, motion, level switches, gaze, recovery and disposal')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
