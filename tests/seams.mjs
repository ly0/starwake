import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { leg, separation } from '../web/astrometry.js'
const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const ice = process.argv.includes('--ice')
const way = ice ? 2 : 14
const tag = small ? 'phone' : flat ? 'tactical' : ice ? 'ice' : 'iron'
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(small ? 390 : 1920, small ? 844 : 1080, 0)
    const still = async (k) => snapshot(`field-${tag}-${k}`)
    const target = '#rows [data-hop="way-' + way + '"]'
    const resource = 'button[data-filter="asteroid"]'
    const act = async (k) => p.keyboard.press(k)
    const expand = async () => {
      if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
    }
    const ore = () => p.evaluate(() => messages.scene.entities.filter((e) => e.kind === 'asteroid'))
    await p.waitForTimeout(860)
    await expand()
    try {
      await click(resource)
      const rows = await p.locator('#rows [data-hop]').allInnerTexts()
      console.log('home', rows)
      assert.equal(rows.length, 3)
      assert.equal((await ore()).length, 0)
      assert.equal(await p.locator('#rows [data-select]').count(), 0)
      await click(target)
      assert.equal(await p.locator(target + ' .range').innerText(), separation(leg(0, 0, way).au))
      await still('range')
      await p.waitForTimeout(500)
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      await click('[data-flyto="depart"]')
      await wait(() => messages.self.action === 'cross')
      await still('flight')
      // Both belt journeys exceed the generic 15 s DOM wait. Use the actual
      // leg duration with time for the grid change and its first snapshot.
      const travelMs = Math.ceil(leg(0, 0, way).time * 1000)
      await wait((i) => messages.scene.sector.orbit === i && messages.self.action === 'idle', way, travelMs + 6000)
      await wait(() => document.querySelectorAll('#rows .asteroid[data-select]').length === 12)
      await p.waitForTimeout(1650)
      console.log(
        'arrived',
        await p.locator('#rows').innerText(),
        await p.locator('#subject').innerText(),
      )
      await still('arrival')
      assert.equal((await ore()).length, 12)
      assert.equal(await p.locator('#rows [data-hop]').count(), 2)
      assert.equal(await p.locator('#rows [data-hop="way-' + way + '"]').count(), 0)
      assert.equal(
        await p.evaluate(() =>
          messages.scene.entities.some((e) => e.kind === 'gate' || e.kind === 'station'),
        ),
        false,
      )
      const slot = 'o' + way + '-a5'
      await click('#rows [data-select="' + slot + '"]')
      const cargo = await p.evaluate(() => messages.self.cargo + (messages.self.freight || 0))
      await act('F2')
      await wait((id) => messages.self.action === 'mine' && messages.self.target === id, slot)
      const start = (await ore()).find((e) => e.id === slot)
      console.log('selected', start)
      await p.waitForTimeout(1650)
      await still('approach')
      await wait(
        // Tenders also mine. A falling reserve does not identify the miner.
        ({ slot, cargo }) =>
          messages.self.mining?.target === slot &&
          messages.self.mining.taken > 0 &&
          messages.self.mining.held >= messages.self.mining.taken &&
          messages.self.cargo + (messages.self.freight || 0) > cargo,
        { slot, cargo },
        63000,
      )
      await p.waitForTimeout(800)
      const now = (await ore()).find((e) => e.id === slot)
      assert.ok(now.hp < start.hp)
      await still('working')
      console.log('dig', now.hp, await p.locator('#subject').innerText())
      if (!flat) {
        await act('h')
        await p.waitForTimeout(850)
        await still('clear')
        await act('h')
      }
      await click('#rows [data-select="' + slot + '"]')
      // Compare both sides of a single network update. The next cycle
      // can debit the node again between two separate browser reads.
      await wait((id) => {
        const model = messages.scene.entities.find((e) => e.id === id)
        return (
          model &&
          document.querySelector('#rows [data-select="' + id + '"] .velocity')?.innerText ===
            String(model.hp)
        )
      }, slot)
      await click('[data-filter=all]')
      await click('#rows [data-select="o' + way + '-t1"]')
      console.log('barge', await p.locator('#subject').innerText())
      await still('tender')
      assert.match(await p.locator('#subject').innerText(), /\/24/)
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log(errors.slice(0, 2), await p.locator('#overview').getAttribute('class'))
      await still('fail')
      throw e
    }
  },
  { states: [{ Sector: 0 }], gpu: !flat },
)
