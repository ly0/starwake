// Hold both maps back during installation, then follow one leading edge
// with the camera attached to the rotating shaft. With the fixed gallery
// cropped out and axial lighting, an oil stain cannot move on the vane.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'

await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(1200, 720, 0)
    const p = await surfaceKit(live, errors)
    const warnings = []
    p.on('console', (m) => {
      if (/texture units|invalid_operation|invalid_value|webgl.*error/i.test(m.text()))
        warnings.push(m.text().slice(0, 143))
    })
    const result = await p.evaluate(async () => {
      const T = await import('three')
      const { fitTurbine } = await import('./turbine.js')
      const { foundryPaint } = await import('./foundrypaint.js')
      const pose = new T.Matrix4()
      const paint = foundryPaint()
      const centre = new T.Vector3(0, 749, -3260)
      const groups = () => {
        const flywheel = new T.Group(),
          root = new T.Group()
        flywheel.position.copy(centre)
        root.add(flywheel)
        flywheel.updateMatrix()
        const kit = fitTurbine(
          { flywheel, root, near: [], dynamoBay: 'intake', bays: { replaced: new Set() } },
          paint,
        )
        return { kit, flywheel, root }
      }
      const mask = /\/(annealed|hotwork)\.webp$/
      const original = window.fetch
      let bad = false,
        unblock
      const counts = { annealed: 0, hotwork: 0 }
      const waiting = new Promise((resolve) => (unblock = resolve))
      window.fetch = async (url, options) => {
        const tag = mask.exec(String(url))?.[1]
        if (tag) {
          counts[tag]++
          if (bad) return new Response(new Uint8Array(12))
          await waiting
        }
        return original(url, options)
      }
      const scene = new T.Scene()
      scene.fog = new T.FogExp2(0x6d787e, 0.00011)
      const sky = new T.HemisphereLight(0xffdec6, 0x68849d, 1.28)
      scene.add(sky)
      const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true, alpha: true })
      const w = 836,
        h = 504
      const camera = new T.PerspectiveCamera(48, w / h, 0.1, 11500)
      const target = new T.WebGLRenderTarget(w, h)
      gl.setSize(w, h, false)
      gl.setRenderTarget(target)
      const port = groups(),
        partner = groups()
      const first = async (o) => {
        // A slow coating request must never block use of the installed wheel.
        let deadline
        const stuck = new Promise(
          (_, reject) => (deadline = setTimeout(() => reject(Error('waiting on coating')), 9500)),
        )
        try {
          if (!(await Promise.race([o.kit.ready, stuck]))) throw Error('missing drive')
        } finally {
          clearTimeout(deadline)
        }
      }
      let uniforms
      let closed = 0
      const diff = (a, b, limit = 9) => {
        let touched = 0,
          dist = 0,
          active = 0
        for (let i = 0; i < a.length; i += 4) {
          if (!a[i + 3] && !b[i + 3]) continue
          active++
          const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
          dist += d
          if (d > limit) touched++
        }
        return { touched, mean: dist / Math.max(1, active), active }
      }
      try {
        await Promise.all([first(port), first(partner)])
        scene.add(port.root)
        const impeller = port.flywheel.getObjectByName('A-01 / impeller')
        const stator = port.root.getObjectByName('A-01 / stator')
        stator.layers.set(1)
        const material = impeller.material
        const compile = material.onBeforeCompile
        material.onBeforeCompile = (s, ...args) => {
          compile(s, ...args)
          uniforms = s.uniforms
        }
        paint.shared.drivePose.value = port.flywheel.matrix
        paint.shared.millFire.value = 0.89
        const draw = (theta = 0) => {
          const yAxis = new T.Vector3(0, 1, 0)
          const point = (x, y, z) => new T.Vector3(x, y, z).applyAxisAngle(yAxis, theta).add(centre)
          camera.position.copy(point(-8.8, -84, 153))
          camera.lookAt(point(5, -11, 172))
          camera.updateMatrixWorld()
          port.flywheel.rotation.y = theta
          port.kit.update(pose, camera, 1)
          gl.render(scene, camera)
          const pixels = new Uint8Array(w * h * 4)
          gl.readRenderTargetPixels(target, 0, 0, w, h, pixels)
          if (gl.getContext().getError()) throw Error('draw')
          return pixels
        }
        const delayed = draw()
        if (uniforms.swTemper.value.lengthSq() || !impeller.visible || !port.root.visible)
          throw Error('fallback')
        const maps = [uniforms.swAlloy.value, uniforms.swDie.value]
        for (const m of maps) m.addEventListener('dispose', () => closed++)
        const one = { ...counts }
        unblock()
        const ready = await material.userData.ready
        const dimensions = maps.map((map) => [map.image.width, map.image.height])
        const lit = draw()
        const stale = diff(lit, draw(), 0)
        const flags = uniforms.swTemper.value
        flags.x = 0
        const nickel = diff(lit, draw())
        flags.y = 0
        const dry = diff(delayed, draw())
        flags.x = 1
        const die = diff(lit, draw())
        flags.y = 1
        const fallback = diff(lit, delayed)
        let peak = 0,
          maxChanged = 0
        for (let i = 1; i <= 24; i++) {
          const delta = diff(lit, draw((i * Math.PI) / 12), 22)
          peak = Math.max(peak, delta.mean)
          maxChanged = Math.max(maxChanged, delta.touched)
        }
        partner.kit.dispose()
        if (closed || diff(lit, draw(), 0).touched) throw Error('borrower released shared maps')
        port.kit.dispose()
        if (closed !== 2 || maps.some((m) => m.image.width)) throw Error('resources not released')
        // Invalid image bytes retry twice. A subsequent visit can recover.
        bad = true
        const broken = groups()
        await first(broken)
        const missing = await broken.flywheel.getObjectByName('A-01 / impeller').material.userData.ready
        broken.kit.dispose()
        bad = false
        const next = groups()
        await first(next)
        const restored = await next.flywheel.getObjectByName('A-01 / impeller').material.userData.ready
        next.kit.dispose()
        return {
          one,
          ready,
          missing,
          restored,
          counts,
          dimensions,
          closed,
          nickel,
          die,
          dry,
          fallback,
          stale,
          peak,
          maxChanged,
        }
      } finally {
        unblock()
        window.fetch = original
        paint.dispose()
        gl.setRenderTarget(null)
        target.dispose()
        gl.dispose()
      }
    })
    await p.close()
    console.log('Heat-cycled nickel', result)
    assert.deepEqual(result.one, { annealed: 1, hotwork: 1 })
    assert.deepEqual(result.counts, { annealed: 5, hotwork: 5 })
    assert.deepEqual(result.ready, [true, true])
    assert.deepEqual(result.missing, [false, false])
    assert.deepEqual(result.restored, [true, true])
    assert.deepEqual(result.dimensions, [
      [1254, 1254],
      [2048, 2048],
    ])
    assert(result.closed === 2 && result.stale.touched === 0)
    assert(result.nickel.touched > 5000 && result.die.touched > 1000)
    assert(result.fallback.active > 120000 && result.fallback.touched > 30000)
    assert(result.dry.mean < 0.1)
    assert(result.peak < 0.7 && result.maxChanged < result.fallback.active * 0.005)
    assert.deepEqual(errors, [])
    assert.deepEqual(warnings, [])
    console.log('PASS delayed temper, two readers, pressed detail, rotation and download recovery')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
