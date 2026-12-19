import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { bodyName, stars } from '../web/galaxy.js'

await game(async (pilot) => {
  const { p, click, open, wait, snapshot, close } = await pilot(1650, 938)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  const key = (k) => p.keyboard.press(k)
  const viewing = p.locator('dialog.voyage')
  const search = p.locator('.route-find input')
  const stop = p.locator('.landing-select select')
  const range = p.locator('.terminal-km')
  const shot = async (tag) => {
    await p.mouse.move(12, 43)
    await p.waitForTimeout(650)
    await snapshot('lastmile-' + tag)
  }
  const find = async (term, tag) => {
    await search.fill(term)
    if (tag) await shot(tag)
    await search.press('Enter')
  }
  const preview = async (tag) => {
    await click('[data-nav=voyage]')
    await wait(() => document.querySelector('.voyage')?.dataset.render)
    await viewing.locator('[data-stage]').last().click()
    await shot(tag)
    await key('Escape')
    await viewing.waitFor({ state: 'detached' })
  }
  const arrive = async (id, way) => {
    await wait(
      ([id, way]) =>
        messages.scene.sector.id === id &&
        (messages.scene.sector.orbit || 0) === way &&
        !document.querySelector('.plan-dest') &&
        messages.self.action === 'idle',
      [id, way],
      50000,
    )
    assert.equal(await p.evaluate(() => !!messages.self.docked), false)
  }
  await open('map')
  await find('晨星湾 落帆门', 'gate')
  assert.equal(await stop.inputValue(), 'o32')
  await range.selectOption('23')
  await shot('route')
  await preview('drop')
  await click('.terminal-leg button')
  await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '32')
  assert.match(await p.locator('.orbit-target .orbit-actions').innerText(), /规划到此门前/)
  await shot('remote')
  await click('.orbit-target [data-do=go]')
  assert.equal(await stop.inputValue(), 'o32')
  await close()
  await open('map')
  await find('曙光星系')
  await stop.selectOption('o18')
  await range.selectOption('17')
  await shot('local')
  await preview('quay')
  await click('.route-summary .btn')
  await arrive(0, 18)
  const dist = await p.evaluate(() => {
    const all = messages.scene.entities,
      ship = all.find((e) => e.id === messages.self.id),
      port = all.find((e) => e.kind === 'station')
    return Math.hypot(ship.x - port.x, ship.y - port.y)
  })
  assert.ok(Math.abs(dist - 17) < 0.02)
  await shot('outside')
  console.log('站外', dist)
  await open('map')
  await find('信风 II', 'body')
  assert.equal(await stop.inputValue(), 'o6')
  assert.equal(await range.count(), 0)
  await preview('platform')
  await click('.guide-only')
  await shot('guide')
  await click('#itinerary [data-act=nextGate]')
  await wait(() => messages.scene.sector.id === 16, null, 31000)
  await wait(() => !!document.querySelector('[data-act=nextGate]'))
  await shot('wait')
  assert.equal(await p.locator('#itinerary [data-act=nextGate]').innerText(), '折航')
  assert.equal(await p.locator('[data-hop=way-6].plotted').count(), 1)
  await click('#itinerary [data-act=seePlan]')
  assert.equal(await stop.inputValue(), 'o6')
  await shot('inspect')
  await close()
  await click('#itinerary [data-act=nextGate]')
  await arrive(16, 6)
  await shot('moon')
  console.log('arrived', bodyName(16, 6), stars[16].ways[6])
  await open('map')
  await find('信风 II')
  assert.equal(await p.locator('.route-summary .btn').isDisabled(), true)
  await find('信风 曙光星系门')
  assert.equal(await range.locator('option').last().getAttribute('value'), '100')
  await range.selectOption('100')
  await click('.route-summary .btn')
  await arrive(16, 28)
  const n = await p.evaluate(() => messages.scene.entities)
  const door = n.find((e) => e.kind === 'gate'),
    player = n.find((e) => e.kind === 'player')
  assert.ok(Math.abs(Math.hypot(player.x - door.x, player.y - door.y, (player.z || 0) - (door.z || 0)) - door.rimM / 1000 - 100) < 0.022)
  await shot('stop')
  await p.reload()
  await wait(() => messages.self && messages.scene)
  assert.equal(await p.locator('.plan-dest').count(), 0)
  assert.equal(await p.evaluate(() => messages.scene.sector.orbit), 28)
  console.log(
    'PASS directed gate search, local 17 km stop outside station, guide via signal gate to II, no duplicate hop and 100 km gate stop',
  )
})
