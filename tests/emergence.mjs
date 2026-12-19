import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey, gateWay, gateType, stars } from '../web/galaxy.js'

const ways = [
  [0, 16],
  [0, 64],
  [0, 1],
]
const systems = process.env.SW_ONE ? ways.slice(0, 1) : ways
const states = systems.map(([i, j]) => ({ Sector: i, Orbit: gateWay(i, j), X: -3.12, Y: 4.16 }))
await game(
  async (pilot) => {
    for (const [i, [a, b]] of systems.entries()) {
      const { p, click, wait, snapshot } = await pilot(1740, 985, i)
      assert.equal(gateType(stars[a], stars[b]), i)
      const receiver = gateKey(b, a)
      const projected = b + '/' + gateWay(b, a)
      const key = (k) => p.keyboard.press(k)
      await click('#rows [data-select="' + gateKey(a, b) + '"]')
      await wait(() => document.querySelector('#world').dataset.projection)
      await p.mouse.move(2, 3)
      await p.waitForTimeout(510)
      await key('d')
      await wait(() => document.querySelector('#world').dataset.coupling)
      await wait(() => document.querySelector('#world').dataset.sheath)
      await snapshot('path-' + i + '-entry')
      await p.waitForTimeout(520)
      await snapshot('path-' + i + '-sheath')
      await wait((d) => messages.scene.sector.id === d, b)
      const mark = Date.now()
      const panel = p.locator('#world')
      const read = () => panel.getAttribute('data-passage')
      const info = await p.evaluate((g) => {
        const m = messages.scene,
          u = m.entities.find((q) => q.id === messages.self.id),
          hub = m.entities.find((q) => q.id === g)
        return [
          m.sector.id,
          m.sector.orbit,
          m.reception?.[u.id],
          Math.hypot(u.x - hub.x, u.y - hub.y,(u.z||0)-(hub.z||0))-hub.rimM/1000,
          u.kind,
          hub.variant,
          document.querySelector('#world').dataset.passage,
        ]
      }, receiver)
      console.log('route', a, b, gateType(stars[a], stars[b]), info)
      assert.ok(Math.abs(info[3] - 12) < 0.016)
      await wait((d) => document.querySelector('#world').dataset.passage === d, projected, 1600)
      assert.equal(await panel.getAttribute('data-sheath'), null)
      for (const delay of [0, 180, 380, 580, 810, 1160, 1440, 1880, 2540]) {
        if (Date.now() < mark + delay) await p.waitForTimeout(mark + delay - Date.now())
        await snapshot('path-' + i + '-' + delay)
        if (delay < 1450) assert.equal(await read(), projected)
      }
      assert.equal(await read(), null)
      assert.equal(await p.locator('[data-subject=arrived]').count(), 1)
      await p.reload()
      await wait(
        (d) =>
          messages.scene?.sector?.id === d &&
          messages.self?.id &&
          document.querySelector('#dossier button'),
        b,
      )
      assert.equal(await read(), null)
      await p.close()
    }
  },
  { states },
)
