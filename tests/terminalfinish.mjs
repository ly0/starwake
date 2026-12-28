// Sweep over the actual baked geometry. Compare the overlapping pixels
// after undoing an integral camera displacement, including the fine trim.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const sites = new Map()
for (const [chart] of await chartworld('terrainProof')) sites.set(chart.terrain, chart)
assert.equal(sites.size, 6)
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1130, 720, 0)
    const rows = await p.evaluate(
      async (charts) => {
        const T = await import('three')
        const { surveyPort, portMesh } = await import('./rangeport.js')
        const { Crust } = await import('./crust.js')
        const { hallMesh } = await import('./atrium.js')
        const { waysideMesh } = await import('./wayside.js')
        const renderer = new T.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true })
        const width = 448,
          height = 256
        renderer.setSize(width, height, false)
        renderer.toneMapping = T.ACESFilmicToneMapping
        const gl = renderer.getContext()
        const sun = new T.DirectionalLight(0xffe5c3, 3.42)
        sun.position.set(-25, 35, -39)
        const scene = new T.Scene()
        scene.add(sun, new T.HemisphereLight(0xc5defa, 0x797670, 1.09))
        const results = []
        for (const chart of charts) {
          const t = chart.terrain
          const site = chart.sites[0],
            state = { at: site.at, phase: 'air', skids: 64, height: site.h + 75, surface: { site: 0 } }
          const c = new Crust({ ...chart, ports: { built: 0 } })
          const [base, hall, waiting] = await Promise.all([portMesh(), hallMesh(t), waysideMesh()])
          const port = surveyPort(c, base.concat(hall, waiting), (tex) => renderer.initTexture(tex))
          let steel
          port.root.traverse((mesh) => {
            if (
              mesh.material?.name === 'Concourse / cladding and frames' &&
              !mesh.material.transparent &&
              !mesh.material.defines?.SHUTTLE_CANOPY
            )
              steel = mesh.material
          })
          if (!steel) throw Error('missing panels')
          await port.prime(state)
          if (steel.userData.ready) throw Error('stock opened on an empty world')
          let u
          const compile = steel.onBeforeCompile
          steel.onBeforeCompile = function (shader, ...args) {
            compile.call(this, shader, ...args)
            u = shader.uniforms
          }
          c.chart.ports.built = 1
          await port.prime(state)
          const ready = await steel.userData.ready
          port.update(site.at, state.height, 30, state, true, 1, 4)
          scene.add(port.root)
          port.root.matrix.identity()
          port.root.children[0].position.y = 0
          port.yardFrame.value.identity()
          port.root.updateMatrixWorld(true)
          const views = []
          for (const [id, x, y, z, ax, ay, az, span] of [
            ['gate', 27, 2.7, 54, 26, 4, 65, 6.5],
            ['entrance', 30, 2, 61, 22, 3.5, 69, 5.2],
            ['plinth', -55, 3, -25, -76, 8, -38, 9.7],
            ['shed', 51, 6.3, -39, 74, 6, -42, 17],
          ]) {
            const step = span / width
            const cam = new T.OrthographicCamera(
              -span / 2,
              span / 2,
              (step * height) / 2,
              (-step * height) / 2,
              0.01,
              280,
            )
            cam.position.set(x, y, z)
            cam.lookAt(ax, ay, az)
            const left = cam.position.clone()
            function shoot(shift) {
              cam.position.copy(left)
              cam.translateX(shift * step)
              renderer.render(scene, cam)
              const rgb = new Uint8Array(width * height * 4)
              gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgb)
              if (gl.getError() !== 0) throw Error('paint shader')
              return rgb
            }
            const first = shoot(0)
            const gain = u.swFinish.value,
              fine = u.swJoinery.value
            const restore = gain.clone(),
              trim = fine.clone()
            fine.setScalar(0)
            const rough = shoot(0)
            gain.setScalar(0)
            const plain = shoot(0)
            gain.copy(restore)
            fine.copy(trim)
            const delta = (a, b, i, j = i) =>
              Math.max(...[0, 1, 2].map((k) => Math.abs(a[i + k] - b[j + k])))
            let painted = 0,
              detail = 0
            for (let i = 0; i < first.length; i += 4) {
              if (delta(first, plain, i) > 4) painted++
              if (delta(first, rough, i) > 2) detail++
            }
            let sum = 0,
              samples = 0
            const bins = new Uint32Array(256)
            for (const shift of [2, 8, 16, -10, -4, 0]) {
              const frame = shoot(shift)
              for (let row = 4; row < height - 4; row++)
                for (let col = 18; col < width - 18; col++) {
                  const i = (row * width + col) * 4
                  const diff = delta(first, frame, i, i - shift * 4)
                  sum += diff
                  bins[diff]++
                  samples++
                }
            }
            let p95 = 0,
              cumulative = 0
            while ((cumulative += bins[p95]) < samples * 0.95) p95++
            views.push({ id, painted, detail, p95, mean: +(sum / samples).toFixed(3), samples })
          }
          const maps = ['swPlate', 'swRecess', 'swRock', 'swBrushed', 'swTimber']
            .map((name) => u[name].value?.image)
            .filter(Boolean)
          const size = maps.every((img) => img.width === 1254 && img.height === 1254)
          const expected = u.swJoinery.value.toArray()
          scene.remove(port.root)
          port.dispose()
          results.push({
            t,
            ready,
            views,
            expected,
            size,
            images: maps.length,
            closed: maps.every((img) => img.width === 0),
          })
        }
        renderer.dispose()
        return results
      },
      [...sites.values()],
    )
    console.log(JSON.stringify(rows))
    for (const { t, ready, views, expected, size, images, closed } of rows) {
      const timber = t === 0 || t === 7
      assert.deepEqual(ready, Array(timber ? 5 : 4).fill(true))
      assert.deepEqual(expected, [1, +timber, 0])
      assert.equal(images, ready.length)
      assert.ok(size && closed)
      for (const view of views) {
        assert.ok(view.samples > 600000)
        assert.ok(view.painted > 1000, JSON.stringify(view))
        assert.ok(view.detail > 40)
        assert.ok(view.mean < 2 && view.p95 <= 4, JSON.stringify(view))
      }
    }
    assert.deepEqual(errors, [])
    console.log('PASS concourse material frames, lazy stock, pixel tracking and disposal')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
