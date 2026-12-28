// Compare a stationary camera before/after the flight-only assembly
// loads. Check real GPU frames, not just the instance transforms.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import './berthplan.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1024, 652)
    const report = await p.evaluate(async () => {
      const T = await import('three')
      const { createStation } = await import('./architecture.js')
      const { armLookout } = await import('./armviews.js')
      const { armBerth } = await import('./berthworks.js')
      const { exposeStructures, releaseSun } = await import('./sundial.js')
      const { stationRadii } = await import('./stationgauge.js')
      const renderer = new T.WebGLRenderer({ antialias: false })
      const w = 709,
        h = 439
      renderer.setSize(w, h)
      const gl = renderer.getContext()
      const world = new T.Scene()
      const light = new T.DirectionalLight(0xffddbb, 3.9)
      light.position.set(-1, 0.82, 0.91)
      world.add(light, new T.HemisphereLight(0xc5dafa, 0x514c61, 0.67))
      const cam = new T.PerspectiveCamera(51, w / h, 0.003, 560)
      const n = 23
      const hall = createStation(n)
      const shell = hall.children[0].children[0]
      const motion = { matches: false }
      hall.scale.setScalar(stationRadii[n] / 1000)
      hall.rotation.y = 0.316
      world.add(hall)
      await Promise.all([hall.userData.detail, shell.material.userData.ready])
      world.updateMatrixWorld()
      function at(view) {
        if (view < 0) {
          cam.position.set(-53, 72, 203)
          cam.up.set(0, 1, 0)
          cam.lookAt(0, 0, 0)
          return
        }
        const { offset, range, pitch, yaw, deckUp } = armLookout(hall, n, view)
        const forward = new T.Vector3(
          Math.sin(yaw) * Math.cos(pitch),
          -Math.sin(pitch),
          -Math.cos(yaw) * Math.cos(pitch),
        )
        cam.position.copy(offset).addScaledVector(forward, -range)
        cam.up.copy(deckUp)
        cam.lookAt(offset)
      }
      function frame(t) {
        hall.userData.animate(t, 0)
        exposeStructures(renderer, world, light, { half: 0.006 })
        renderer.render(world, cam)
        const out = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out)
        if (gl.getError()) throw Error('arm GL error')
        return out
      }
      function diff(a, b) {
        let hits = 0
        for (let i = 0; i < a.length; i += 4) {
          if (
            Math.abs(a[i] - b[i]) > 2 ||
            Math.abs(a[i + 1] - b[i + 1]) > 2 ||
            Math.abs(a[i + 2] - b[i + 2]) > 2
          )
            hits++
        }
        return hits
      }
      const dispose = (o) => {
        o.geometry?.dispose()
        o.material?.dispose()
      }
      const result = {}
      try {
        at(-1)
        const far = frame(9)
        at(1)
        const bare = frame(9)
        const before = shell.geometry.attributes.swAxis.array.slice()
        const cancelled = createStation(7)
        const pending = armBerth(cancelled, 7)
        cancelled.traverse(dispose)
        const ready = armBerth(hall, n, motion)
        if (armBerth(hall, n, motion) !== ready) throw Error('duplicate order')
        if ((await pending) || !(await ready)) throw Error('lost or late casting')
        const branch = shell.children.find((o) => o.isLOD)
        const paint = branch.children[0].material
        const maps = await paint.userData.ready
        if (!maps.every(Boolean)) throw Error('missing coating')
        let uniforms
        const saved = paint.onBeforeCompile
        paint.onBeforeCompile = function (shader, ...rest) {
          saved.call(this, shader, ...rest)
          uniforms = shader.uniforms
        }
        const base = frame(9)
        result.arrived = diff(bare, base)
        const moving = frame(15)
        result.moved = diff(moving, base)
        motion.matches = true
        result.still = diff(moving, frame(72))
        motion.matches = false
        result.repeat = diff(base, frame(9))
        const flags = uniforms.swToolReady.value
        flags.x = 0
        result.relief = diff(base, frame(9))
        flags.x = 1
        result.lit = diff(base, frame(9))
        const count = () => branch.children.reduce((a, m) => a + m.count, 0)
        result.near = count()
        at(-1)
        result.distant = diff(far, frame(9))
        result.collapsed = count()
        at(2)
        const office = frame(9)
        result.workshop = diff(office, base)
        cam.lookAt(cam.position.clone().multiplyScalar(2))
        frame(13)
        result.behind = count()
        at(1)
        result.reopen = diff(base, frame(9))
        const all = branch.children.length
        let released = 0
        branch.children.forEach((mesh) => mesh.addEventListener('dispose', () => released++))
        shell.material.dispose()
        result.released =
          all === released &&
          !branch.parent &&
          !shell.material.userData.armWindows.value &&
          before.every((v, i) => shell.geometry.attributes.swAxis.array[i] === v)
      } finally {
        hall.traverse(dispose)
        releaseSun(renderer)
        renderer.dispose()
      }
      return result
    })
    console.log(report)
    assert(report.arrived > 5000 && report.moved > 500 && report.relief > 800 && report.workshop > 12000)
    assert(report.near > 4 && report.released)
    for (const key of ['still', 'repeat', 'lit', 'distant', 'collapsed', 'behind', 'reopen'])
      assert.equal(report[key], 0, key)
    // Model unavailable in a fresh loader. An incomplete delivery must
    // never punch holes through the base shell.
    await p.route('**/media/arrestors.bin', (r) =>
      r.fulfill({ contentType: 'application/octet-stream', body: 'incomplete' }),
    )
    const sealed = await p.evaluate(async () => {
      const { createStation } = await import('./architecture.js')
      const { armBerth } = await import('./berthworks.js?partial')
      const hall = createStation(0)
      const ok = await armBerth(hall, 0)
      const part = hall.children[0].children[0]
      const intact =
        !ok &&
        !part.material.userData.armWindows.value &&
        part.geometry.attributes.swAxis.array.every((v) => Math.abs(v) <= 1) &&
        !part.children.some((o) => o.isLOD)
      hall.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose()
      })
      return intact
    })
    assert(sealed)
    assert.deepEqual(errors, [])
    console.log('PASS arrestor illumination, motion, LOD, cancelled loading and retirement')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
