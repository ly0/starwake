// Two real pilots. B is halfway along A's initial line of sight to the
// port. The two contacts share screen space but not range or entity ID.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(900, 720, 0)
    const { p: b } = await pilot(900, 720, 1)
    const id = await b.evaluate(() => messages.self.id)
    await wait((id) => messages.scene.entities.some((v) => v.id === id), id)
    const overlap = async () => {
      await p.waitForTimeout(510)
      const info = await p.evaluate((id) => {
        const station = document.querySelector('[data-entity=port]'),
          traffic = document.querySelector('[data-entity="' + id + '"]')
        const tag = station?.querySelector('.tag')
        const port = messages.scene.entities.find((q) => q.id === 'port'),
          other = messages.scene.entities.find((q) => q.id === id)
        const box = tag?.getBoundingClientRect()
        const shown = (el) => el?.checkVisibility({ visibilityProperty: true })
        return {
          port: shown(tag),
          priority: shown(traffic),
          tag: tag?.innerText,
          near: Math.hypot(other.x, other.y, other.z || 0),
          km: Math.hypot(port.x, port.y),
          selected: traffic?.classList.contains('selected'),
          pick: tag?.contains(
            document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
          ),
        }
      }, id)
      console.log('lane', info)
      return info
    }
    const info = await overlap()
    await snapshot('porttraffic')
    assert(info.near < info.km)
    assert(info.port && info.pick)
    assert.match(info.tag, /岚港空间站/)
    // Choosing a ship in the overview must still promote that ship.
    const row = p.locator('#rows [data-select="' + id + '"]')
    await row.click()
    const chosen = await overlap()
    assert(chosen.selected && chosen.priority)
    assert(chosen.port && chosen.pick)
    await snapshot('porttraffic-paired')
    await p.locator('[data-entity=port] .tag').click()
    await wait(() => document.querySelector('[data-entity=port].selected'))
    await snapshot('porttraffic-selected')
    assert.deepEqual(errors, [])
    console.log('PASS port maintained in front of passing traffic, player selection retained')
  },
  { states: [{ Sector: 0 }, { Sector: 0, X: -4.6, Y: 3.22, Z: 0.26 }] },
)
