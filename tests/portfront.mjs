import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars } from '../web/galaxy.js'
import { portDesign, silhouettes } from '../web/dockplans.js'
import { installation } from '../web/installation.js'
import { readFileSync } from 'node:fs'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const chosen = process.env.SW_PORTS?.split(' ').map((s) => s.split('/').map(Number))
const cases = chosen || [
  [0, 0],
  [17, 0],
  [2, 0],
  [3, 0],
  [4, 0],
  [16, 0],
  [0, 6],
  [0, 5],
  [0, 20],
  [0, 12],
  [19, 0],
  [54, 0],
  [64, 0],
]
const states = cases.map(([Sector, Orbit = 0]) => ({ Sector, Orbit, X: 0, Y: 0 }))
await game(
  async (pilot) => {
    for (const [i, [id, way = 0]] of cases.entries()) {
      const { p, click, wait, snapshot } = await pilot(1760, 1016, i)
      p.on('pageerror', (e) => console.log(e.message.slice(0, 200)))
      const port = installation(stars[id], way, catalog)
      const type = portDesign(stars[id], way, port.variant)
      await wait((k) => document.querySelector('#world')?.dataset.terminal === String(k), type)
      const name = await p.evaluate(
        () => messages.scene.entities.find((e) => e.kind === 'station')?.name,
      )
      const station = way ? 'o' + way + '-port' : 'port'
      const key = (k) => p.keyboard.press(k)
      const shot = async (tag) => {
        await p.waitForTimeout(1050)
        await snapshot('terminal-' + type + '-' + tag)
      }
      const d = await p.evaluate(
        () => messages.scene.entities.filter((e) => e.kind === 'gate').length,
      )
      assert.equal(d, 0)
      console.log(type, id, way, name, silhouettes[type][0])
      await shot('ship')
      await click('#rows [data-select="' + station + '"]')
      await key('v')
      await key('h')
      await p.mouse.move(17, 28)
      await p.waitForTimeout(512)
      await shot('near')
      await p.mouse.move(550, 515)
      await p.mouse.down()
      await p.mouse.move(845, 405, { steps: 21 })
      await p.mouse.up()
      await p.mouse.move(28, 42)
      await shot('angle')
      await p.close()
    }
  },
  { states },
)
