import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { stars, gateDest } from '../web/galaxy.js'
import { flightDirector } from '../web/skyframe.js'
import { planetshine } from '../web/planetshine.js'
import { fieldAt } from '../web/parallax.js'
import { localFix } from '../web/shipview.js'
import { finalApproach } from '../web/approachplan.js'
import { Vector3 } from 'three'

const sites = [
  [0, 0, 'crescent'],
  [0, 35, 'deep'],
  [0, 33, 'green'],
  [224, 22, 'dunes'],
  [297, 34, 'frost'],
  [2011, 15, 'snow'],
  [3082, 35, 'transit'],
  [stars.find((a) => a.star === 5).id, 0, 'dark'],
]
const states = sites.map(([Sector, Orbit]) => {
  const gate = gateDest(stars[Sector], Orbit) != null
  const { x, y } = gate ? finalApproach(Sector, Orbit, 'p1', {}).point(7.8) : { x: 0, y: 0 }
  return { X: x, Y: y, Sector, Orbit }
})

await game(
  async (pilot, errors) => {
    for (const [i, [id, way, label]] of sites.entries()) {
      const { p, wait, snapshot } = await pilot(1664, 936, i)
      p.on('console', (m) => {
        if (m.type() === 'error') console.log(m.text().slice(-450))
      })
      await p.evaluate(async () => {
        const T = await import('three')
        const f = T.Scene.prototype.onBeforeRender
        T.Scene.prototype.onBeforeRender = function (r, s, c, ...args) {
          const glow = this.getObjectByName('Reflected starlight')
          if (glow && c.far === 1200 && c.near === 0.003) window.testWorld = { r, s, c, glow }
          return f.call(this, r, s, c, ...args)
        }
      })
      await wait(() => window.testWorld)
      await p.keyboard.press('h')
      await p.waitForTimeout(1380)
      assert.deepEqual(errors, [])
      await snapshot('shine-' + label)
      // Bind two private render targets in one frame. Camera, materials,
      // ship attitude and light matrices are otherwise identical.
      const result = await p.evaluate(async () => {
        const T = await import('three')
        const { r, s, c, glow } = window.testWorld
        // Read at the actual viewport resolution so the narrow hulls
        // and illuminated ribs of the new docks survive rasterization.
        const size = [1664, 936],
          target = new T.WebGLRenderTarget(...size)
        target.texture.colorSpace = T.SRGBColorSpace
        const original = r.getRenderTarget(),
          g = glow.intensity
        function shot(power) {
          const buffer = new Uint8Array(size[0] * size[1] * 4)
          glow.intensity = power
          r.setRenderTarget(target)
          r.render(s, c)
          r.readRenderTargetPixels(target, 0, 0, ...size, buffer)
          return buffer
        }
        let count = 0,
          largest = 0,
          energy = 0,
          alpha = 0,
          all = 0,
          colors = [0, 0, 0]
        try {
          // Prime the offscreen target before both measurements so first-use
          // shader initialization cannot contribute to the lighting delta.
          shot(0)
          const a = shot(0),
            b = shot(g)
          for (let k = 0; k < a.length; k += 4) {
            let delta = 0
            for (let j = 0; j < 3; j++) {
              const d = b[k + j] - a[k + j]
              delta = Math.max(delta, Math.abs(d))
              energy += d
              colors[j] += d
            }
            count += +(delta > 1)
            all += +(delta > 0)
            largest = Math.max(largest, delta)
            alpha += Math.abs(a[k + 3] - b[k + 3])
          }
        } finally {
          glow.intensity = g
          r.setRenderTarget(original)
          target.dispose()
        }
        const items = messages.scene.entities
        const self = items.find((a) => a.id === messages.self.id)
        const host = items.find((a) => ['station', 'gate'].includes(a.kind))
        return {
          g,
          n: glow.position.toArray(),
          rgb: glow.color.toArray(),
          count,
          all,
          largest,
          energy,
          alpha,
          colors,
          delta: [self.x - host.x, host.y - self.y, (self.z || 0) - (host.z || 0)],
        }
      })
      const field = localFix(fieldAt(id, way), ...result.delta).eye
      const model = planetshine(field)
      console.log(label, id, way, model.flux.toPrecision(5), JSON.stringify(result))
      if (label === 'dark' || label === 'deep') {
        assert.equal(result.g, 0)
        assert.equal(result.all, 0)
      } else {
        assert(result.g > 0)
        const frame = flightDirector()(id, way, false)
        const expected = new Vector3().fromArray(model.n).applyMatrix3(frame.local)
        assert(expected.distanceTo(new Vector3().fromArray(result.n)) < 1e-6)
        if (model.flux > 0.001) assert(result.count > 150 && result.energy > 500)
      }
      assert.equal(result.alpha, 0)
      assert.deepEqual(errors, [])
      await p.close()
    }
    console.log(
      'PASS signed field in real scenes, local geometry lit, no changed pixels at the selected deep-space and dark sites',
    )
  },
  { states },
)
