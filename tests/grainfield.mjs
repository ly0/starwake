import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1280, 800, 0)
    const results = await p.evaluate(async () => {
      const T = await import('three')
      const { flightDust } = await import('./motefield.js')
      const renderer = new T.WebGLRenderer({ powerPreference: 'low-power', antialias: false })
      const scene = new T.Scene()
      const w = 1600,
        h = 900
      const camera = new T.PerspectiveCamera(51, w / h, 0.003, 450)
      renderer.setSize(w, h, false)
      const dust = flightDust(scene)
      const target = new T.WebGLRenderTarget(w, h, { colorSpace: T.SRGBColorSpace })
      renderer.setRenderTarget(target)
      const image = new Uint8Array(w * h * 4)
      const layer = scene.getObjectByName('Local light scatter')
      const anchor = new T.Vector3()
      function render(x = 0, y = 0, z = 0, range = 1) {
        dust.reset()
        anchor.set(-x / 50, -y / 50, -z / 50)
        dust.frame(anchor, 0, 1, range, w, h)
        anchor.set(0, 0, 0)
        dust.frame(anchor, 1 / 50, 1, range, w, h)
        renderer.render(scene, camera)
        renderer.readRenderTargetPixels(target, 0, 0, w, h, image)
        let inside = 0,
          bright = 0,
          peak = 0,
          across = 0,
          vertical = 0
        for (let n = 4 * w; n < image.length - 4 * w; n += 4) {
          const v = Math.max(image[n], image[n + 1], image[n + 2])
          if (v > 8) {
            inside++
            peak = Math.max(v, peak)
          }
          if (v > 64) bright++
          if (image[n + 1] > 30) {
            across += +(image[n - 3] > 30)
            vertical += +(image[n + 1 - 4 * w] > 30)
          }
        }
        return { inside, bright, peak, across, vertical }
      }
      const counts = {
        rest: render(),
        crawl: render(0.024),
        slow: render(0.3),
        side: render(1.6),
        reverse: render(-1.6),
        stern: render(0, 0, 1.6),
        dive: render(0, -1.6),
        boost: render(7.052),
        distant: render(1.6, 0, 0, 21),
        teleport: render(99),
      }
      // A solid surface closer than the near fade fully occludes the field.
      const screen = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0x000000 }))
      screen.position.z = -0.04
      scene.add(screen)
      counts.hidden = render(1.6)
      const phases = []
      function step(pos, t, stamp = 1) {
        const visible = dust.frame(pos, t, stamp, 1, w, h)
        const motion = layer.material.uniforms.motion.value
        phases.push(visible ? motion.toArray().map((v) => Math.round(v * 1000) || 0) : null)
      }
      dust.reset()
      anchor.set(0, 0, 0)
      step(anchor, 0)
      step(anchor.set(0.032, 0, 0), 0.02)
      step(anchor.set(0.048, 0, 0), 0.04)
      step(anchor, 0.06)
      step(anchor.set(0.032, 0, 0), 0.08)
      step(anchor.set(0, 0.008, 0.024), 0.1)
      const other = anchor.clone().addScalar(0.01)
      step(other, 0.12)
      step(other.set(0.02, 0.018, 0.034), 0.14)
      step(null, 0.16)
      step(other, 0.18)
      step(other.set(1, 1, 1), 0.8)
      step(other.set(1.03, 1, 1), 1)
      step(other.set(1.04, 1, 1), 1.2)
      step(other.set(1.05, 1, 1), 1.4)
      step(other.set(1.06, 1, 1), 1.6)
      step(other.set(1.07, 1, 1), 1.8)
      step(other.set(1.08, 1, 1), 2)
      step(other.set(1.09, 1, 1), 2.2)
      step(other.set(1.1, 1, 1), 2.4, 2)
      other.set(1.12, 1, 1)
      step(other, 2.4, 3)
      target.dispose()
      renderer.dispose()
      return { counts, phases }
    })
    const { counts: c, phases } = results
    console.log('1600×900 pixel counts above 8/255, visible motion in m/s', results)
    for (const k of ['rest', 'crawl', 'distant', 'teleport', 'hidden']) assert.equal(c[k].inside, 0, k)
    for (const k of ['slow', 'side', 'reverse', 'stern', 'dive', 'boost'])
      assert.ok(c[k].inside > 100 && c[k].inside < 14400, k)
    assert.ok(c.side.inside > c.slow.inside * 1.5 && c.boost.inside > c.side.inside * 1.4)
    for (const name of ['side', 'reverse']) assert.ok(c[name].across > c[name].vertical * 1.5)
    assert.ok(c.dive.vertical > c.dive.across * 1.5)
    assert.deepEqual(phases, [
      null,
      [1600, 0, 0],
      [800, 0, 0],
      null,
      [-800, 0, 0],
      [-1600, 400, 1200],
      null,
      [500, 0, 0],
      null,
      null,
      null,
      [150, 0, 0],
      [50, 0, 0],
      [50, 0, 0],
      [50, 0, 0],
      [50, 0, 0],
      [50, 0, 0],
      null,
      [50, 0, 0],
      null,
    ])
    assert.deepEqual(errors, [])
    console.log(
      'PASS local scatter direction, reversal, depth, sparse coverage, subject changes, stale updates and discontinuities',
    )
  },
  { states: [{}] },
)
