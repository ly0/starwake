import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { flightDirector } from '../web/skyframe.js'
import { fieldAt } from '../web/parallax.js'
import { Vector3 } from 'three'
import { finalApproach } from '../web/approachplan.js'
import { sunlight, cameraLight } from '../web/solarflux.js'
const sites = [0, 18, 34, 35, 12]
const states = sites.map((Orbit) => {
  const { x, y } = Orbit >= 32 ? finalApproach(0, Orbit, 'p1', {}).point(7.8) : { x: 0, y: 0 }
  return { Sector: 0, Orbit, X: x, Y: y }
})
await game(
  async (pilot, errors) => {
    for (const [i, way] of sites.entries()) {
      const { p, wait, snapshot } = await pilot(1640, 960, i)
      const field = fieldAt(0, way)
      const light = sunlight(field)
      const m = flightDirector()(0, way, false, null)
      const star = new Vector3(...field.light.n).applyMatrix3(m.local)
      const yaw = Math.atan2(star.x, -star.z),
        pitch = -Math.asin(star.y)
      await p.evaluate(async () => {
        const T = await import('three')
        const previous = T.Scene.prototype.onBeforeRender
        T.Scene.prototype.onBeforeRender = function (r, s, c, ...args) {
          if (this.getObjectByName('Reflected starlight') && c.near === 0.003 && c.far === 1200) {
            const n = c.getWorldDirection(new T.Vector3())
            window.look = {
              r,
              s,
              c,
              b: r.getRenderTarget(),
              yaw: Math.atan2(n.x, -n.z),
              pitch: -Math.asin(n.y),
            }
          } else if (window.look && this.children[0]?.material?.uniforms?.exposureStar)
            window.look.lens = this.children[0].material.uniforms
          return previous.call(this, r, s, c, ...args)
        }
      })
      const pose = () => p.evaluate(() => [look.yaw, look.pitch])
      const drag = async (dx, dy) => {
        const x = 810,
          y = 480
        await p.mouse.move(x, y)
        await p.mouse.down()
        await p.mouse.move(x + dx, y + dy, { steps: 5 })
        await p.mouse.up()
        await p.mouse.move(2, 6)
        await p.waitForTimeout(975)
      }
      const record = async (label) => {
        await snapshot('optic-' + way + '-' + label)
        const data = await p.evaluate(() => {
          const { lens, r, b, s, yaw, pitch } = window.look
          const info = s.getObjectByName('Solar aperture')
          const [u, v, power] = lens.exposureStar.value.toArray()
          if (!b || !info?.visible || !power) return { yaw, pitch, power, visible: false }
          const offset = new Uint8Array(4 * 4 * 4)
          r.readRenderTargetPixels(
            b,
            Math.floor(u * b.width) - 2,
            Math.floor(v * b.height) - 2,
            4,
            4,
            offset,
          )
          const open = offset.filter((_, j) => j % 4 === 3).reduce((a, b) => a + b, 0) / (16 * 255)
          return { yaw, pitch, power, u, v, open, visible: true }
        })
        console.log(way, label, JSON.stringify(data))
        return data
      }
      await wait(() => window.look?.lens)
      await p.keyboard.press('h')
      await p.waitForTimeout(650)
      const [y0, t0] = await pose()
      const turn = (x) => Math.atan2(Math.sin(x), Math.cos(x))
      await drag(-200 * turn(yaw - y0), 200 * (pitch - t0))
      await wait(
        ([a, b]) => Math.abs(Math.sin(look.yaw - a)) < 0.01 && Math.abs(look.pitch - b) < 0.01,
        [yaw, pitch],
        6500,
      )
      const center = await record('center')
      await drag(56, 21)
      const side = await record('beside')
      await drag(-103, -27)
      const other = await record('other')
      for (const shot of [center, side, other]) {
        const n = new Vector3(
          Math.cos(shot.pitch) * Math.sin(shot.yaw),
          -Math.sin(shot.pitch),
          -Math.cos(shot.pitch) * Math.cos(shot.yaw),
        )
        assert(Math.abs(shot.power - cameraLight(light).veil * n.dot(star) ** 2) < 0.0003)
        assert.equal(shot.visible, way !== 12)
      }
      if (way !== 12) assert(center.open < 0.05, JSON.stringify({ way, center }))
      if ([18, 34, 35].includes(way))
        assert(Math.min(side.open, other.open) > 0.95, JSON.stringify({ way, side, other }))
      if (way === 18) {
        await p.emulateMedia({ reducedMotion: 'reduce' })
        await wait(() => window.look.lens?.exposureStar.value.z === 0)
        await p.emulateMedia({ reducedMotion: 'no-preference' })
        await wait(() => window.look.lens?.exposureStar.value.z > 0)
      }
      await p.close()
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS real camera, foreground silhouette, two exposed views, direct illumination, eclipse and reduced motion',
    )
  },
  { states },
)
