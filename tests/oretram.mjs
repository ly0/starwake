// Install from the actual game origin and hold the relief map until
// both viewers are ready. Then test positions and illumination over a
// complete round, including the folds of the two shorter schedules.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import { chart } from './tramgauge.mjs'

await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(1152, 738, 0)
    const p = await surfaceKit(live, errors)
    const warnings = []
    p.on('console', (m) => {
      if (/texture units|invalid_operation|invalid_value|webgl.*error/i.test(m.text()))
        warnings.push(m.text())
    })
    const result = await p.evaluate(async (chart) => {
      const T = await import('three')
      const { assembleTerminal } = await import('./foundry.js')
      const { bridgeFreight } = await import('./liftport.js')
      const { installTrams, lineSchedule, moveTrams, receivingBays } = await import('./oretram.js')
      const { foundryPaint } = await import('./foundrypaint.js')
      const check = (allowed, msg) => {
        if (!allowed) throw Error(msg)
      }
      const paint = foundryPaint()
      const yard = assembleTerminal(chart.terminal, paint.mat)
      const rows = yard.carriers
      const cars = lineSchedule(rows)
      const count = { oretram: 0, ore: 0, ablation: 0, railpress: 0 }
      const original = window.fetch
      let damaged = true,
        hold
      const wait = new Promise((resolve) => (hold = resolve))
      window.fetch = async (url, opt) => {
        const k = /\/(oretram|ablation|ore|railpress)\.(bin|webp)$/.exec(String(url))?.[1]
        if (k) {
          count[k]++
          if (damaged && k === 'oretram') return new Response(new Uint8Array(11))
          if (k === 'railpress') await wait
        }
        return original(url, opt)
      }
      const scene = new T.Scene()
      scene.fog = new T.FogExp2(0x50657d, 0.0001)
      scene.add(new T.HemisphereLight(0xffeee2, 0x869bad, 1.21))
      const sun = new T.DirectionalLight(0xffeacc, 1.932)
      sun.position.set(-0.3, 1, 0.7)
      scene.add(sun)
      paint.shared.millSun.value = 0.73
      const w = 880,
        h = 512
      const gl = new T.WebGLRenderer({ logarithmicDepthBuffer: true, alpha: true })
      gl.setSize(w, h, false)
      const target = new T.WebGLRenderTarget(w, h)
      gl.setRenderTarget(target)
      const cam = new T.PerspectiveCamera(48, w / h, 0.07, 34000)
      const pose = new T.Matrix4()
      const factory = () => {
        const root = new T.Group()
        const proxy = bridgeFreight(rows, paint.mat)
        root.add(proxy.mesh)
        const stock = installTrams(root, rows, paint.shared, proxy)
        return { root, stock, proxy, mesh: () => root.getObjectByName('A-01 / viaduct traffic') }
      }
      const read = () => {
        gl.render(scene, cam)
        const p = new Uint8Array(w * h * 4)
        gl.readRenderTargetPixels(target, 0, 0, w, h, p)
        check(!gl.getContext().getError(), 'WebGL')
        return p
      }
      const delta = (a, b, limit = 9) => {
        let total = 0,
          active = 0,
          change = 0
        for (let i = 0; i < a.length; i += 4) {
          if (!a[i + 3] && !b[i + 3]) continue
          active++
          const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
          total += d
          if (d > limit) change++
        }
        return { active, mean: total / Math.max(1, active), change }
      }
      const ready = async (stock) => {
        let timer
        try {
          return await Promise.race([
            stock.ready,
            new Promise(
              (_, reject) => (timer = setTimeout(() => reject(Error('waiting for coating')), 16500)),
            ),
          ])
        } finally {
          clearTimeout(timer)
        }
      }
      try {
        const late = factory()
        const live = factory()
        const broken = factory()
        // A corrupt shared kit leaves all tracks in service, in both directions.
        await Promise.all(
          [live, late, broken].map(async (unit) => {
            check(!(await ready(unit.stock)), 'bad model accepted')
            unit.stock.update(1, 1, pose, cam, 1)
            check(unit.proxy.mesh.visible && !unit.mesh(), 'lost fallback')
          }),
        )
        check(count.oretram === 3, 'shared retries')
        damaged = false
        const A = factory(),
          B = factory(),
          C = factory()
        C.stock.dispose()
        check(!(await ready(C.stock)) && !C.mesh(), 'late attach')
        check((await ready(A.stock)) && (await ready(B.stock)), 'model recovery')
        for (const u of [live, late, broken]) u.stock.dispose()
        scene.add(A.root)
        const mesh = A.mesh()
        check(mesh.instanceCount === 160 && mesh.isBatchedMesh, 'mounts')
        const m = mesh.material,
          compile = m.onBeforeCompile
        let uniforms,
          closed = 0
        m.onBeforeCompile = (s, ...rest) => {
          compile(s, ...rest)
          uniforms = s.uniforms
        }
        const paintCar = (elapsed, t = elapsed) => {
          A.stock.update(t, elapsed, pose, cam, 1)
          check(!A.proxy.mesh.visible && mesh.visible, 'two fleets')
          return read()
        }
        const first = cars[0]
        const x0 = first.row.matrix.elements[12] + first.centre
        const y0 = first.row.matrix.elements[13] + first.ride
        const z0 = first.row.matrix.elements[14] + first.track
        const focus = (x = 0) => {
          cam.position.set(x0 + 72 + x, y0 + 34, z0 + 46)
          cam.lookAt(x0 + 6 + x, y0 + 11, z0)
          cam.updateMatrixWorld()
        }
        focus()
        const waiting = paintCar(0)
        check(uniforms.swPress.value.x === 0, 'delayed relief')
        const maps = [uniforms.swScuff.value, uniforms.swOre.value, uniforms.swRoll.value]
        for (const tex of maps) tex.addEventListener('dispose', () => closed++)
        hold()
        const loaded = await m.userData.ready
        check(loaded.every(Boolean) && uniforms.swPress.value.x === 1, 'maps')
        const dimensions = maps.map((t) => t.image.width)
        const hot = paintCar(0)
        const still = delta(hot, paintCar(0, 18), 0)
        uniforms.swPress.value.x = 0
        const relief = delta(hot, paintCar(0))
        uniforms.swPress.value.x = 1
        uniforms.swLoad.value.x = 0
        const stone = delta(hot, paintCar(0))
        uniforms.swLoad.value.x = 1
        const moved = delta(hot, paintCar(0.79))
        const checkPose = new T.Matrix4()
        const near = mesh.getGeometryIdAt(0)
        focus(1068)
        paintCar(0)
        const far = mesh.getGeometryIdAt(0)
        check(far !== near, 'stuck in detail')
        focus(716)
        paintCar(0)
        check(mesh.getGeometryIdAt(0) === far, 'oscillating LOD')
        focus(568)
        paintCar(0)
        check(mesh.getGeometryIdAt(0) === near, 'lost detail')
        cam.position.set(0, 31000, 0)
        A.stock.update(18, 0, pose, cam, 1)
        check(!mesh.visible, 'outside yard')
        focus()
        const { hoods } = receivingBays(rows)
        let worst = 0,
          compared = 0
        function compare(id, expected) {
          mesh.getMatrixAt(id, checkPose)
          for (let i = 0; i < 16; i++)
            worst = Math.max(worst, Math.abs(checkPose.elements[i] - expected.elements[i]))
          compared++
        }
        for (let i = 0; i <= 180; i++) {
          const t = i * 1.71
          moveTrams(cars, t, t)
          A.stock.update(t, t, pose, cam, 1)
          let j = 0,
            k = 0
          for (const { row, sign, place } of cars) {
            compare(j, place)
            if (!row.rope) {
              const current = paint.shared.swRoads.value[k >> 2].getComponent(k % 4)
              check(Math.abs(current - place.elements[12]) < 0.001, 'light separated from car')
              k++
            }
            j += row.rope ? 4 : sign > 0 ? 6 : 4
          }
          for (const { place } of hoods) compare(j++, place)
          check(j === mesh.instanceCount && k === 16, 'lost carriage')
        }

        // Look vertically down on a piece of live running strip. Isolate
        // the receiver so a brighter pixel cannot be the headlamp itself.
        scene.remove(A.root)
        const strip = new T.BoxGeometry(1, 1, 1)
        strip.setAttribute('plate', new T.InstancedBufferAttribute(new Float32Array([7, 0.341]), 2))
        const rail = new T.InstancedMesh(strip, paint.mat, 1)
        const { row } = first
        rail.setMatrixAt(
          0,
          new T.Matrix4()
            .makeScale(row.w, 0.04 * row.h, 0.066 * row.d)
            .setPosition(x0, y0 - 0.02 * row.h, z0),
        )
        scene.add(rail)
        await paint.mat.userData.ready
        cam.up.set(0, 0, -1)
        cam.position.set(x0, y0 + 12, z0)
        cam.lookAt(x0, y0, z0)
        cam.updateMatrixWorld()
        const brightness = (x) => {
          A.stock.update(x, (first.length + x) / 34, pose, cam, 1)
          const pixels = read()
          let total = 0
          for (let i = 0; i < pixels.length; i += 4) total += pixels[i] + pixels[i + 1] + pixels[i + 2]
          return total / (w * h)
        }
        const covered = brightness(0),
          lit = brightness(-56),
          open = brightness(-196)
        scene.remove(rail)
        rail.dispose()
        strip.dispose()
        B.stock.dispose()
        check(!closed, 'early release')
        A.stock.dispose()
        check(closed === 3 && maps.every((t) => !t.image.width) && !A.mesh(), 'leaked maps')
        return {
          count,
          dimensions,
          relief,
          stone,
          still,
          moved,
          covered,
          open,
          lit,
          worst,
          compared,
          held: delta(waiting, hot),
          closed,
        }
      } finally {
        hold()
        window.fetch = original
        yard.dispose()
        paint.dispose()
        gl.setRenderTarget(null)
        target.dispose()
        gl.dispose()
        gl.forceContextLoss()
      }
    }, chart)
    console.log('Freight', result)
    assert.deepEqual(result.count, { oretram: 4, ablation: 1, ore: 1, railpress: 1 })
    assert.deepEqual(result.dimensions, [1254, 1254, 2048])
    assert(result.worst < 0.001 && result.compared === 8688)
    assert(result.still.change === 0 && result.relief.change > 6000 && result.stone.change > 110)
    assert(result.moved.change > 18000 && result.held.change > 6000)
    assert(result.covered < 0.43 * result.open && result.open > 2 && result.lit > result.open + 3)
    assert.deepEqual(errors, [])
    assert.deepEqual(warnings, [])
    console.log('PASS rail shadow, castings, suspended pods, crossing, lifetime and recovery')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
