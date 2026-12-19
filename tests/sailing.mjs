// Full browser trip on a disposable server. Select an intermediate stop,
// preview the plot again in flight, and verify each physical handover.
import { resolve } from 'node:path'
import { prepare, record, encode, publishJourney } from './capture.mjs'
import { game } from './harness.mjs'
import { gateWay, stationName, stars, gateKey } from '../web/galaxy.js'
import { compareFlights } from '../web/fastest.js'
import assert from 'node:assert/strict'
const recording = process.env.SW_TRIP_RECORDING
await game(
  async (pilot) => {
    const { p, open, wait, close, click, snapshot } = recording
      ? await pilot(1920, 1080)
      : await pilot(1660, 970)
    const beat = async (ms) => {
      if (recording) await p.waitForTimeout(ms)
    }
    const find = async (term) => {
      const input = p.locator('.route-find input')
      await input.fill(term)
      await input.press('Enter')
    }
    async function voyage(mark) {
      mark('departures')
      await beat(1500)
      const drive = await p.evaluate(() => messages.brief.stats.drive)
      assert(drive)
      const plan = compareFlights(0, 0, [350, 110], { arrival: 0, safe: true, drive }).quick
      await open('map')
      await p.locator('.route-controls input[type=checkbox]').check()
      await beat(1300)
      await find('#350')
      await beat(1400)
      await click('[data-nav=via]')
      await beat(830)
      await find(stationName(110, 0))
      await beat(2500)
      await click('[data-nav=policy][data-id=quick]')
      assert.equal(await p.locator('.route-hop').count(), plan.path.length)
      assert.deepEqual(plan.path, [128, 350, 30, 110])
      console.log('Safe via 350', plan.path, 'ETA', plan.time.seconds)
      await beat(2600)
      mark('launch')
      const frame = () => p.evaluate(() => messages.scene.frame)
      const start = await frame()
      await click('.route-summary .btn')
      await wait(() => messages.self.action === 'spool')
      const eta = async () => {
        const text = await p.locator('#itinerary time.eta').innerText()
        assert.match(text, /^\d+:\d\d$/)
        return text
          .split(':')
          .map(Number)
          .reduce((a, b) => a * 60 + b, 0)
      }
      const expected = await eta()
      assert(Math.abs(expected - plan.time.seconds) <= 2)
      await click('#itinerary [data-act=seePlan]')
      assert.match(await p.locator('.route-chips').textContent(), new RegExp(stars[350].name))
      assert.equal(await p.locator('.route-hop').count(), plan.path.length)
      await beat(1400)
      await close()
      let previous = expected
      for (const [index, step] of plan.report.legs.entries()) {
        await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.39, null, 46000)
        const projected = await eta()
        const at = ((await frame()) - start) / 5
        console.log('cross', step.from, step.id, step.au.toFixed(2), 'AU elapsed', at, 'ETA', projected)
        assert(projected < previous)
        assert(Math.abs(projected + at - plan.time.seconds) < 4)
        previous = projected
        if (index === 0) {
          await snapshot('sail-countdown')
          await click('#passage [data-act=approachChart]')
          await wait(
            (term) => document.querySelector('.orbit-ruler')?.textContent.includes(term),
            step.au.toFixed(2) + ' AU',
          )
          await beat(2600)
          await close()
        }
        await wait(() => messages.self.action === 'jump', null, 46000)
        assert.equal(await p.evaluate(() => messages.self.target), gateKey(step.from, step.id))
        assert.match(await p.locator('#itinerary .plan-next').textContent(), /km/)
        if (index === 2) await snapshot('sail-approach')
        await wait((n) => messages.scene.sector.id === n, step.id, 16000)
        mark(stars[step.id].name)
        assert.equal(await p.evaluate(() => messages.scene.sector.orbit), gateWay(step.id, step.from))
      }
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.41, null, 46000)
      const remaining = await eta()
      assert(remaining > 2 && remaining < previous)
      await snapshot('sail-dock')
      await wait(
        () =>
          messages.self.helm?.berth &&
          !messages.self.helm.berth.ticks &&
          document.querySelector('#itinerary footer')?.innerText.includes('进港中'),
        null,
        30000,
      )
      await wait(() => {
        const m = messages.self
        if (!m.helm?.berth?.ticks || m.helm.berth.ticks < 7) return false
        const d = Math.hypot(...m.helm.position.map((v, i) => v - m.helm.berth.point[i]))
        return d < 1e6 && document.querySelector('#itinerary time.eta')
      })
      const live = await p.evaluate(() => [
        messages.scene.frame,
        messages.self.helm.berth.ticks,
        document.querySelector('#itinerary time.eta').innerText,
        document.querySelector('.apron-clock').innerText,
      ])
      const [markFrame, left, clock, fine] = live
      assert.equal(clock, '00:' + String(Math.ceil(left / 5)).padStart(2, '0'))
      assert.equal(fine, (left / 5).toFixed(1) + ' s')
      console.log('Last kilometre', live)
      await snapshot('sail-final')
      await wait(() => messages.self.docked && messages.scene.sector.id === 110, null, 30000)
      const berthFrame = await p.evaluate(() => window.arrivalFrame)
      const receipt = await p.evaluate(() => messages.self.dockEntry)
      assert(receipt?.automatic && !receipt.citadel && receipt.gap > 1000)
      assert.equal(receipt.frame, berthFrame)
      assert(receipt.ticks >= left)
      assert.equal(await p.locator('[data-act=bay-memo]').count(),1)
      assert.equal(berthFrame, markFrame + left)
      const arrived = ((await frame()) - start) / 5
      assert(Math.abs(arrived - plan.time.seconds) < 4)
      await wait(() => !document.querySelector('#itinerary').textContent.trim())
      mark('docked')
      await beat(3850)
      console.log(
        'PASS browser flight',
        plan.path.join('–'),
        stationName(110, 0),
        'ETA',
        plan.time.seconds,
        'actual',
        arrived,
      )
    }
    if (!recording) return voyage(() => {})
    await beat(1440)
    await p.keyboard.press('h')
    await p.keyboard.press('h')
    await beat(790)
    await record(p, resolve(recording), voyage)
  },
  {
    prepare: async (p) => {
      if (recording) await prepare(p)
      await p.addInitScript(() => {
        window.testOnSnapshot = (q) => {
          if (q.type === 'scene' && q.owner?.docked && q.sector.id === 110) window.arrivalFrame ??= q.frame
        }
      })
    },
  },
)
if (recording) {
  const raw = resolve(recording, 'voyage.mp4')
  encode(resolve(recording), raw, true)
  publishJourney(recording, raw, 'docs/journey.mp4')
}
