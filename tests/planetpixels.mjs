import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { stars, gateDest } from '../web/galaxy.js'
import { flightDirector } from '../web/skyframe.js'
import { planetshine } from '../web/planetshine.js'
import { fieldAt } from '../web/parallax.js'
import { localFix } from '../web/shipview.js'
import { finalApproach } from '../web/approachplan.js'
import { reflection } from '../web/yardfill.js'
import { incidentLight, cameraLight } from '../web/solarflux.js'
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
      // Keep the same simulation tick, scene and view for all five renders.
      const result = await p.evaluate(async () => {
        const T = await import('three')
        const { shadowData } = await import('/sundial.js')
        const { r, s, c, glow } = window.testWorld
        // Read at the actual viewport resolution so the narrow hulls
        // and illuminated ribs of the new docks survive rasterization.
        const size = [1664, 936],
          target = new T.WebGLRenderTarget(...size)
        target.texture.colorSpace = T.SRGBColorSpace
        const original = r.getRenderTarget(),
          g = glow.intensity
        // The ship uses the directional light. Fixed installations substitute
        // their own uniform in that light's shader slot, even when g is zero.
        const entries = new Map()
        s.traverseVisible((mesh) => {
          if (!mesh.isMesh) return
          const u = shadowData(mesh.material)
          if (!u || u.planetNumber.value < 0 || entries.has(u)) return
          entries.set(u, u.sitePlanet.value.clone())
        })
        const shot = (local, yard) => {
          const buffer = new Uint8Array(size[0] * size[1] * 4)
          glow.intensity = local ? g : 0
          for (const [u, light] of entries) {
            if (yard) u.sitePlanet.value.copy(light)
            else u.sitePlanet.value.setRGB(0, 0, 0)
          }
          r.setRenderTarget(target)
          r.render(s, c)
          r.readRenderTargetPixels(target, 0, 0, ...size, buffer)
          return buffer
        }
        const difference = (a, b) => {
          let count = 0,
            all = 0,
            energy = 0,
            alpha = 0,
            largest = 0
          const colors = [0, 0, 0]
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
          return { count, all, energy, alpha, largest, colors }
        }
        let moving, fixed, total, replay
        try {
          const first = shot(true, true)
          const off = shot(false, false)
          moving = difference(off, shot(true, false))
          fixed = difference(off, shot(false, true))
          const restored = shot(true, true)
          total = difference(off, restored)
          replay = difference(first, restored)
        } finally {
          glow.intensity = g
          for (const [u, color] of entries) u.sitePlanet.value.copy(color)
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
          moving,
          fixed,
          total,
          replay,
          lamps: [...entries].map(([u, light]) => ({
            rgb: light.toArray(),
            n: u.planetDirection.value.toArray(),
          })),
          delta: [self.x - host.x, host.y - self.y, (self.z || 0) - (host.z || 0)],
        }
      })
      const anchor = fieldAt(id, way)
      const eye = localFix(anchor, ...result.delta).eye
      const model = planetshine(eye)
      const frame = flightDirector()(id, way, false)
      const { moving, fixed, total, replay } = result
      console.log(label, id, way, model.flux.toPrecision(5), JSON.stringify(result))

      // Validate both observers independently, including the direction in
      // the current frame and linear RGB before tone mapping.
      function checkLight(field, n, rgb) {
        const sky = reflection(field)
        const gain = sky.power * cameraLight(incidentLight(field)).direct
        const expected = new Vector3().fromArray(sky.n).applyMatrix3(frame.local)
        if (gain > 0) assert(expected.distanceTo(new Vector3().fromArray(n)) < 1e-6, label + ' direction')
        const color = sky.color.toArray().map((v) => v * gain)
        assert(
          color.every((v, i) => Math.abs(rgb[i] - v) < 1e-6),
          label + ' reflected RGB',
        )
      }
      if (label === 'dark') assert.equal(result.lamps.length, 0)
      else {
        assert(result.lamps.length > 0, label + ' missing fixed lamp')
        for (const lamp of result.lamps) checkLight(anchor, lamp.n, lamp.rgb)
        checkLight(
          eye,
          result.n,
          result.rgb.map((v) => v * result.g),
        )
      }
      for (const diff of [moving, fixed, total, replay]) assert.equal(diff.alpha, 0, label)
      assert.equal(replay.all, 0, label + ' failed to restore both lights')
      if (label === 'dark' || label === 'deep') {
        assert.equal(result.g, 0)
        for (const diff of [moving, fixed, total]) assert.equal(diff.all, 0, label)
      } else {
        assert(result.g > 0)
        for (const [name, diff] of Object.entries({ moving, fixed })) {
          assert(diff.count > 0 && diff.energy > 0, label + ' missing ' + name + ' contribution')
        }
        if (model.flux > 0.001) assert(total.count > 150 && total.energy > 500, label + ' combined light')
      }
      assert.deepEqual(errors, [])
      await p.close()
    }
    console.log('PASS moving and fixed reflections, combined light, exact restoration and two unlit controls')
  },
  { states },
)
