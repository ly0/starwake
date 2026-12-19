import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { compareFlights, fastest } from '../web/fastest.js'
import { direction } from '../web/firmament.js'
import { gateKey, stationName } from '../web/galaxy.js'
await game(async (pilot) => {
  const { p, open, click, close, snapshot, wait } = await pilot(1580, 950)
  const find = async (term) => {
    const search = p.locator('.route-find input')
    await search.fill(term)
    await search.press('Enter')
  }
  const path = () =>
    p.locator('.route-hop [data-nav=locate]').evaluateAll((nodes) => nodes.map((b) => +b.dataset.id))
  const landing = p.locator('.landing-select select')
  const checkbox = p.locator('.route-controls input[type=checkbox]')
  const policy = (id) => p.locator('[data-nav=policy][data-id="' + id + '"]')
  const zoom = async (name) => {
    await p.mouse.move(25, 752)
    await p.waitForTimeout(760)
    await snapshot('journey-' + name)
  }
  await open('map')
  await checkbox.check()
  const ruler = p.locator('.star-ruler')
  const measure = () => click('.sky-tools [data-nav=measure]')
  await find('#16')
  await measure()
  assert.match(await ruler.innerText(), /信风/)
  assert.match(await ruler.innerText(), /另一颗主星/)
  await find('#48')
  const d = direction(16, 48)
  const verify = async () => {
    const msg = await ruler.innerText()
    assert(msg.includes(d.distance.toFixed(3) + ' 光年'))
    assert(msg.includes(d.azimuth.toFixed(1) + '°'))
    assert(msg.includes(d.elevation.toFixed(1) + '°'))
  }
  await verify()
  await zoom('stars')
  await click('[data-nav=orient]')
  await zoom('tilt')
  await verify()
  await click('[data-nav=orient]')
  await click('.star-ruler [data-nav=measure]')
  assert.ok(await ruler.isHidden())
  await find('#686')
  const drive = await p.evaluate(() => messages.brief.stats.drive)
  const { short, quick } = compareFlights(0, 0, [686], { safe: true, arrival: 0, drive })
  assert.deepEqual(await path(), short.path)
  assert.equal(await policy('short').getAttribute('aria-pressed'), 'true')
  assert.match(await p.locator('.flight-options').textContent(), /多 1 跳 · 省 3\.4 秒/)
  await landing.selectOption('0')
  // Detached flights to the same berth in tests/postroute.mjs include
  // the powered stop. Check both the precise ETA and the rounded clock.
  for (const [id, plan, seconds, clock] of [
    ['short', short, 265.8, '04:26'],
    ['quick', quick, 259.8, '04:20'],
  ]) {
    assert.equal(plan.time.seconds, seconds, id + ' flight to a complete stop')
    assert.ok((await policy(id).getAttribute('title')).includes(seconds.toFixed(1) + ' 秒'))
    assert.ok((await policy(id).textContent()).includes(clock))
  }
  assert.match(await p.locator('.flight-options').textContent(), /多 1 跳 · 省 6\.0 秒/)
  await zoom('short')
  await policy('quick').click()
  assert.equal(await policy('quick').getAttribute('aria-pressed'), 'true')
  assert.deepEqual(await path(), quick.path)
  assert.match(await p.locator('.route-info').textContent(), /8 跳.*全程高安/)
  assert.match(await p.locator('.route-legs summary').textContent(), /195\.45 AU/)
  assert.match(await p.locator('.route-berth').textContent(), /15\.66 AU/)
  await zoom('quick')
  const preview = async (selector, leg, name) => {
    const term = leg.au.toFixed(2) + ' AU'
    await click(selector)
    await wait((term) => document.querySelector('.orbit-ruler')?.textContent.includes(term), term)
    assert((await p.locator('.orbit-separation').textContent()).includes(term))
    assert((await p.locator('.orbit-separation').textContent()).includes(leg.time.toFixed(1) + ' 秒'))
    assert((await p.locator('.orbit-mode').textContent()).includes('等比俯视'))
    await zoom(name)
    await click('.orbit-ruler')
    await wait(() => document.querySelector('.orbit-ruler').hidden)
    await click('#dialog [data-do=back]')
    assert.deepEqual(await path(), quick.path)
    assert.equal(await landing.inputValue(), '0')
  }
  await preview('.route-hop [data-nav=preview][data-id="2"]', quick.report.legs[2], 'gates')
  await preview('.route-berth [data-nav=preview]', quick.report.landing, 'landing')
  await preview('.route-hop [data-nav=preview][data-id="0"]', quick.report.legs[0], 'outbound')
  await landing.selectOption('')
  assert.deepEqual(await path(), quick.path)
  // The entry gate at 1673 changes which route wins once the actual
  // terminal at the primary port is included in the calculation.
  await find('#1673')
  const entry=compareFlights(0,0,[1673],{safe:true,drive})
  assert.equal(entry.short,entry.quick)
  assert.deepEqual(await path(),entry.short.path)
  assert.match(await p.locator('.flight-options').textContent(), /两种方案相同/)
  await landing.selectOption('0')
  const berth=compareFlights(0,0,[1673],{safe:true,drive,arrival:0})
  assert.notDeepEqual(berth.quick.path,entry.short.path)
  assert.deepEqual(await path(),berth.quick.path)
  assert.match(await p.locator('.flight-options').textContent(), /多 1 跳 · 省 0\.6 秒/)
  await find(stationName(686,0))
  await click('[data-nav=avoid][data-id="430"]')
  assert.deepEqual(await path(), short.path)
  await click('.route-chips [data-nav=avoid]')
  assert.deepEqual(await path(), quick.path)
  await close()
  await p.reload()
  await wait(() => messages.self)
  await open('map')
  await find(stationName(686, 0))
  assert.equal(await policy('quick').getAttribute('aria-pressed'), 'true')
  assert(await checkbox.isChecked())
  assert.deepEqual(await path(), quick.path)
  for (const [width, height] of [
    [1230, 681],
    [840, 600],
    [360, 780],
    [1580, 950],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(450)
    await policy('quick').scrollIntoViewIfNeeded()
    const clip = await p
      .locator(
        '.flight-options, .flight-options button, .flight-options strong,.flight-options>div,.route-aside,#content',
      )
      .evaluateAll((list) =>
        list
          .filter((e) => e.scrollWidth > e.clientWidth + 2)
          .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
      )
    assert.deepEqual(clip, [], 'overflow ' + width + ' ' + JSON.stringify(clip))
    if (width < 1300) await zoom('width-' + width)
    if (width === 360) {
      await measure()
      await find('#16')
      assert(await ruler.evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
      await ruler.scrollIntoViewIfNeeded()
      await zoom('meter-phone')
      await measure()
      await find(stationName(686, 0))
    }
  }
  await find('#16')
  await click('[data-nav=via]')
  await find(stationName(686, 0))
  assert.deepEqual(await path(), fastest(0, 0, [16, 686], { safe: true, arrival: 0,drive }))
  await click('.route-chips [data-nav=via]')
  await find('#1')
  assert.equal(await policy('quick').count(), 0)
  assert.ok(await p.locator('.route-summary .btn').isDisabled())
  await find('#686')
  await landing.selectOption('0')
  await click('.guide-only')
  await wait(() => document.querySelector('#itinerary [data-act=nextGate]'))
  assert.equal(await p.evaluate(() => messages.self.action), 'idle')
  assert.ok(await p.locator('[data-hop="' + gateKey(0, 128) + '"].plotted').count())
  await zoom('guide')
  console.log(
    'PASS changing destination port changes best time, exclusions, waypoints, saved policy, narrow layouts and advisory marking',
  )
})
