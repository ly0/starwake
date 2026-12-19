import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { leg } from '../web/astrometry.js'
const small = process.argv.includes('--small')
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(small ? 390 : 1780, small ? 844 : 996, 0)
    p.on('pageerror', (e) => console.log(e.stack))
    const key = (k) => p.keyboard.press(k)
    const sky = p.locator('.route-sky')
    const read = async () =>
      sky.evaluate((n) => [
        n.dataset.watchKey,
        n.dataset.watchId,
        n.dataset.watchWay,
        n.dataset.watchKind,
        n.dataset.watchStage,
        n.dataset.watchSource,
        n.dataset.watchProgress,
        n.dataset.watchRange,
      ])
    const shot = async (tag, delay = 220) => {
      await p.mouse.move(16, 66)
      if (small) await sky.scrollIntoViewIfNeeded()
      await p.waitForTimeout(delay)
      const info = await read()
      console.log(tag, ...info)
      await snapshot((small ? 'flyphone-' : 'flyship-') + tag)
      return info
    }
    const legStarted = (id) =>
      wait(
        (id) => {
          const q = document.querySelector('.route-sky')?.dataset
          return (
            q?.watchId === String(id) &&
            q.watchStage === 'cross' &&
            q.watchKind === 'leg' &&
            +q.watchProgress > 0.07
          )
        },
        id,
        28000,
      )
    const site = (id, i) =>
      wait(
        ([id, i]) => {
          const s = document.querySelector('.route-sky')?.dataset
          return s?.watchId === String(id) && s.watchWay === String(i) && s.watchKey === 'me'
        },
        [id, i],
        30000,
      )
    await key('m')
    const search = p.locator('.route-find input')
    await search.fill('#16')
    await search.press('Enter')
    await click('[data-nav=scope][data-id=detail]')
    await wait(() => document.querySelector('.route-sky')?.dataset.atlasSpan)
    await click('[data-solar=list]')
    await click('[data-solar-choose="18"]')
    await wait(() => document.querySelector('.route-sky')?.dataset.atlasWay === '18')
    await click('[data-solar=plan]')
    await wait(() => document.querySelector('.landing-select select')?.value === '18')
    await click('.route-summary .btn')
    await wait(() => messages.self.action === 'spool' || messages.self.action === 'cross')
    await key('m')
    await click('[data-nav=ships]')
    await shot('spool')
    await legStarted(0)
    let first = await shot('outbound', 980)
    assert.equal(first[0], 'me')
    assert.equal(first[2], '-1')
    assert.equal(first[5], '航段推算')
    assert.match(await p.locator('.ship-run').innerText(), /11.55 AU/)
    await site(0, 34)
    const approach = await shot('gate', 850)
    assert.match(await p.locator('.ship-run').innerText(), /距过门范围|过门范围内/)
    // Automatic navigation lands at 10 km. Verify that the chart follows the physical approach.
    assert.equal(approach[4], 'jump')
    const rim = await p.evaluate(() => messages.scene.entities.find(e => e.kind === 'gate').rimM / 1000)
    assert.equal(rim, 1.333)
    // The geometric chart samples the centre. Player-facing measurements
    // use the surface, just like command eligibility and the flight HUD.
    assert(+approach[7] - rim <= 10.01 && +approach[7] - rim > 7.8)
    const readings = await p.evaluate(() => [
      document.querySelector('.ship-readout strong').innerText,
      document.querySelector('.ship-main [data-out=w34]').innerText,
    ])
    assert.match(readings[0], /距门缘/)
    assert.equal(readings[1], readings[0])
    await wait(([start, edge]) => {
      const s = document.querySelector('.route-sky')?.dataset
      return (
        s?.watchId === '0' &&
        s.watchWay === '34' &&
        s.watchStage === 'jump' &&
        +s.watchRange < start - 1 &&
        +s.watchRange - edge > 2.5
      )
    }, [+approach[7], rim])
    await site(16, 28)
    await shot('other', 260)
    await legStarted(16)
    await shot('inbound', 2100)
    assert.match(await p.locator('.ship-run').innerText(), /30.29 AU/)
    await site(16, 18)
    await wait(() => messages.self.docked)
    await shot('ice', 780)
    assert.equal(
      await p.evaluate(() => messages.self.docked && messages.scene.sector.id === 16),
      true,
    )
    assert.match(await p.locator('.ship-main').innerText(), /停靠[^]*凝霜冰库/)
    await click('[data-ship-action=back]')
    await wait(() => !document.querySelector('.ship-live'))
    const trip = await p.evaluate(() => messages.brief.career.travel)
    console.log(trip.au, trip.ly)
    assert.ok(Math.abs(trip.au - leg(0, 0, 34).au - leg(16, 28, 18).au) < 0.000001)
    assert.deepEqual(errors, [])
    console.log('PASS live plotted voyage across two folds and a gate')
  },
  { states: [{ Sector: 0, Orbit: 0, Docked: true }], gpu: !small },
)
