import { gatherAtReceiver } from './hidden-arrivals.mjs'
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay } from '../web/galaxy.js'
import { range3 } from '../web/spatial.js'
const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const before = process.argv.includes('--plain')
const count = Number(process.env.SW_ARRIVALS) || 18
const crew = Array.from({ length: count }, (_, i) => [7, 0, 6, 4, 3, 5, 7, 1, 7, 2, 0, 6][i % 12])
const states = [
  { Orbit: gateWay(0, 16), X: -16, Y: 13, Z: 5 },
  ...crew.map((active, i) => ({
    Sector: 16,
    Orbit: gateWay(16, 0),
    X: -7.8 + 1.91 * Math.sin(i),
    Y: 10.4 + 1.91 * Math.cos(i),
    Career: { chapter: 3, owned: 254, active },
  })),
]
const pilotIds = states.map((_, i) => 'u0000000000072' + i.toString().padStart(3, '0'))
await game(
  async (pilot, errors, companion) => {
    const u = await pilot(...(small ? [390, 844] : flat ? [1260, 740] : [1920, 1080]), 0)
    const { p, click, wait, snapshot } = u
    const tag = before ? 'before' : small ? 'phone' : flat ? 'fallback' : 'sky'
    const snap = async (k, delay = 320) => {
      await p.mouse.move(8, 24)
      await p.waitForTimeout(delay)
      assert.deepEqual(errors, [])
      const stage = await p.evaluate(() => document.querySelector('#world').dataset.watchLane)
      console.log(k, stage)
      await snapshot('receivers-' + tag + '-' + k)
    }
    const clients = []
    for (let i = 0; i < crew.length; i += 5) {
      const seats = await Promise.all(
        crew
          .slice(i, i + 5)
          .map((_, j) => companion(i + j + 1, ['s3', 's2', 's1', ''][(i + j) % 4])),
      )
      clients.push(...seats)
    }
    await p.keyboard.press('Alt+g')
    await p.locator('#gateWatch').waitFor({ state: 'visible' })
    if (!flat) await click('[data-gw-angle=arrival]')
    await snap('waiting', 1180)
    await gatherAtReceiver(u,clients,snap)
    const [ship, arrivals] = await p.evaluate(() => {
      const t = messages.scene
      return [
        t.entities.find((e) => e.kind === 'gate'),
        t.entities.filter((e) => e.kind === 'player' && e.id !== messages.self.id),
      ]
    })
    assert.equal(arrivals.length, count)
    const chords = arrivals.flatMap((e, i) => arrivals.slice(0, i).map((q) => range3(e, q)))
    const least = Math.min(...chords)
    const highest = Math.max(...arrivals.map((e) => e.z || 0))
    const lowest = Math.min(...arrivals.map((e) => e.z || 0))
    console.log(count, 'pilots, minimum spacing', least, 'altitude', lowest, highest)
    for (const e of arrivals) assert.ok(Math.abs(range3(ship, e) - 12) < 0.015)
    // The exact north/south population is verified for every possible pad
    // in gatevolume. A small random cohort can all occupy one hemisphere.
    assert.ok(least > 0.92)
    assert.ok(highest - lowest > .1)
    assert.ok(highest <= 12 + ship.rimM / 1000 + .01 && lowest >= -12 - ship.rimM / 1000 - .01)
    await snap('arrival', 1345)
    assert.equal(await p.evaluate(()=>Object.keys(messages.scene.reception || {}).length),0)
    for (const q of clients) {
      assert.equal(q.scene.sector.id, 0)
      assert.ok(!q.scene.reception?.[q.self.id])
      const me = q.scene.entities.find((e) => e.id === q.self.id)
      assert.ok(
        range3(
          me,
          arrivals.find((e) => e.id === me.id),
        ) < 0.019,
      )
    }
    if (before) return
    await click('[data-gw-angle=berths]')
    await snap('close', 1900)
    if (process.argv.includes('--sizes')) {
      const { berthWidths } = await import('./berthfit.mjs')
      return berthWidths(u, errors)
    }
    const info = (selector) => p.locator(selector).innerText()
    assert.equal(await p.locator('.gb-pin').count(), count)
    const active = async () => p.locator('.gb-picked').getAttribute('data-gw-pick')
    const locate = async () => {
      const id = await active()
      const point = arrivals.find((k) => k.id === id)
      const nearby = arrivals
        .filter((e) => e.id !== id)
        .sort((a, b) => range3(point, a) - range3(point, b))[0]
      const gap = range3(point, nearby)
      const formatted = gap < 1 ? Math.round(gap * 1000) + ' m' : gap.toFixed(2) + ' km'
      assert.equal(await info('[data-gb=gap]'), formatted)
      assert.equal(await info('[data-gb=near]'), '距 ' + nearby.name)
      assert.equal(
        await info('[data-gb=rise]'),
        ((point.z || 0) > 0 ? '+' : (point.z || 0) < 0 ? '−' : '') +
          Math.abs(point.z || 0).toFixed(2) +
          ' km',
      )
      return { id, other: nearby.id }
    }
    const first = await locate()
    await click('[data-gw-peer]')
    assert.equal(await active(), first.other)
    await locate()
    await click('[data-gw-step="1"]')
    await locate()
    await click('[data-gw-step="-1"]')
    assert.equal(await active(), first.other)
    const box = await p
      .locator('#gateWatch')
      .evaluate((q) => [q.clientWidth, q.scrollWidth, q.clientHeight, q.scrollHeight])
    console.log('panel', ...box)
    assert.ok(box[1] <= box[0] + 2)
    if (!flat) {
      await click('[data-gw-step="-1"]')
      const index = await p
        .locator('.gb-pin')
        .evaluateAll((nodes) => nodes.findIndex((b) => b.classList.contains('gb-picked')))
      for (let i = 0; i < index; i++) await click('[data-gw-step="-1"]')
      assert.equal(await active(), pilotIds[1])
      await click('[data-gw-lens]')
      await wait(() =>
        performance.getEntriesByType('resource').some((e) => e.name.endsWith('/hulls/7.bin')),
      )
      await snap('single', 1770)
      const chosen = async (k) =>
        assert.equal(await p.locator('[data-gw-' + k + ']').getAttribute('aria-pressed'), 'true')
      await chosen('lens')
      await click('[data-gw-ruler]')
      await snap('range', 1960)
      await chosen('ruler')
      assert.match(await info('[data-gb=info]'), /距门 1[12]\.\d+ km/)
      assert.ok(Math.abs(parseFloat((await info('[data-gb=info]')).split('距门 ')[1]) - 12) < 0.015)
      await click('[data-gw-fit]')
      await snap('all', 1710)
      await chosen('fit')
    }
    if (!flat) await click('[data-gw-angle=arrival]')
    else await click('[data-act=gateWatch]')
    await p.locator('.gw-berths').waitFor({ state: 'hidden' })
    assert.deepEqual(errors, [])
    console.log('PASS receiving sphere, real orbital crossing, positions match at both ends')
  },
  { states, pilotIds, gpu: !flat },
)
