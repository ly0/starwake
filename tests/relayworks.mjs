import { game } from './harness.mjs'
import { stars, gateDest, gateKey, gateType } from '../web/galaxy.js'
import { finalApproach } from '../web/approachplan.js'
import { structure } from '../web/dimensions.js'
import { strict as assert } from 'node:assert'
const selected = (process.env.SW_SPANS || '0,1,2').split(',').map(Number)
const courses = selected.map((tier) => {
  const id = 0,
    way = 34 - tier,
    dest = gateDest(stars[id], way)
  const { x, y } = finalApproach(id, way, 'p1', {}).point(7.8)
  assert.equal(gateType(stars[id], stars[dest]), tier)
  return {
    tier,
    id,
    way,
    dest,
    key: gateKey(id, dest),
    fixture: { Sector: id, Orbit: way, X: x, Y: y },
  }
})
await game(
  async (pilot) => {
    for (const [k, { tier, id, way, key, dest }] of courses.entries()) {
      const { p, click, wait, snapshot } = await pilot(1920, 1080, k)
      const press = (key) => p.keyboard.press(key)
      const tag = (process.env.SW_SPAN_TAG || 'portal-') + tier + '-'
      const photo = async (name, ms = 1150) => {
        await p.mouse.move(2, 18)
        await p.waitForTimeout(ms)
        await snapshot(tag + name)
      }
      await wait((w) => messages.scene.sector.orbit === w, way)
      await click('#rows [data-select="' + key + '"]')
      await wait(() => document.querySelector('.arrival-card')?.innerText.includes('对侧投影'))
      await press('v')
      const span = structure(id, way, {}).span
      await photo('desk', 1780)
      await press('h')
      await photo('front', 430)
      const drag = async (x, y) => {
        await p.mouse.move(850, 470)
        await p.mouse.down()
        await p.mouse.move(850 + x, 470 + y, { steps: 12 })
        await p.mouse.up()
      }
      await drag(-237, 8)
      await photo('edge')
      await drag(-329, -95)
      await photo('reverse')
      await drag(-215, 15)
      await p.mouse.move(600, 440)
      await p.mouse.wheel(0, -343)
      await photo('close')
      const obs = await p.evaluate((key) => {
        const g = messages.scene.entities.filter((e) => e.kind === 'gate')
        const ship = messages.scene.entities.find((e) => e.id === messages.self.id)
        return [
          g.length,
          g[0].id === key,
          messages.scene.entities.filter((e) => e.kind === 'station').length,
          window.testGap(g[0], ship),
        ]
      }, key)
      console.log(tier, dest, 'span', span.toFixed(4), 'km', obs)
      assert.deepEqual(obs.slice(0, 3), [1, true, 0])
      assert(Math.abs(obs[3] - 7.8) < 0.015)
      await p.close()
    }
    console.log('PASS front, profile, opposite face and close views at three working relays')
  },
  { states: courses.map((x) => x.fixture) },
)
