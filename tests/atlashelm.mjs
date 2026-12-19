// Follow a station-to-gate leg directly from the deeply zoomed map.
// Previewing a gate must not cross it. Arriving at a selected port must dock.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay } from '../web/galaxy.js'
const target = process.argv.includes('--port')
const system = target ? 16 : 0,
  way = target ? 18 : 34
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1696, 986, 0)
    p.on('pageerror', (e) => console.log(e.stack))
    const shot = async (name) => {
      await p.mouse.move(42, 80)
      await p.waitForTimeout(315)
      await snapshot((target ? 'inbound' : 'outbound') + '-' + name)
    }
    const action = (x) => click('.atlas-navigation [data-solar="' + x + '"]')
    const check = async (stage) =>
      wait(
        ([id, w, stage]) => {
          const s = document.querySelector('.route-sky')?.dataset
          return (
            s?.atlasId === String(id) &&
            s?.atlasWay === String(w) &&
            s?.atlasPhase === stage &&
            s?.atlasSpan
          )
        },
        [system, way, stage],
        6500,
      )
    await p.keyboard.press('m')
    if (target) {
      const search = p.locator('.route-find input')
      await search.fill('#16')
      await search.press('Enter')
      await p.waitForTimeout(620)
    }
    await click('[data-nav=scope][data-id=detail]')
    await wait((id) => document.querySelector('.route-sky')?.dataset.atlasId === String(id), system)
    await wait(() => document.querySelector('.route-sky')?.dataset.atlasSpan)
    if (target) {
      await action('list')
      await click('[data-solar-choose="18"]')
    }
    await check('disc')
    await action('pair')
    await check('chord')
    const sky = p.locator('.route-sky'),
      b = await sky.getAttribute('data-atlas-from')
    assert.equal(+b, target ? gateWay(16, 0) : 0)
    await shot('both')
    const range = target ? '30.29 AU' : '11.55 AU'
    const point = sky.locator('.solar-name')
    assert.ok((await point.innerText()).includes(range))
    await action('orbit')
    await wait((au) => document.querySelector('.orbit-separation')?.textContent.includes(au), range)
    await shot('orbits')
    await click('[data-do=back]')
    await check('chord')
    console.log('restored', system, way, b, range)
    await action('plan')
    const arrival = p.locator('.landing-select select').first()
    assert.equal(await arrival.inputValue(), target ? '18' : 'o34')
    await shot('course')
    const before = await p.evaluate(() => [
      messages.scene.sector.id,
      messages.scene.sector.orbit || 0,
      messages.self.docked,
    ])
    assert.deepEqual(before, [0, 0, true])
    const totals = await p.locator('.route-summary').innerText()
    console.log('plan', totals.split('\n').join(' '))
    await click('.guide-only')
    await wait(() => document.querySelector('#itinerary [data-act=nextGate]'))
    await shot('guide')
    assert.equal(await p.evaluate(() => messages.self.docked), true)
    const first = (await p.locator('#itinerary').innerText()).split('\n').join(' ')
    console.log('departure', first)
    assert.ok(first.includes('11.55 AU'))
    await click('#itinerary [data-act=nextGate]')
    await wait(() => messages.self.action === 'cross', null, 18000)
    await shot('first')
    if (target) {
      await wait(() => messages.scene.sector.id === 16, null, 20000)
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit), gateWay(16, 0))
      await wait(() => document.querySelector('#itinerary [data-act=nextGate]'))
      assert.match(await p.locator('#itinerary').innerText(), /30\.29 AU/)
      await shot('other')
      await click('#itinerary [data-act=nextGate]')
      await wait(() => messages.self.action === 'cross', null, 23000)
      await shot('second')
    }
    await wait(
      ([id, w, d]) =>
        messages.scene.sector.id === id &&
        messages.scene.sector.orbit === w &&
        !!messages.self.docked === d,
      [system, way, target],
      // Allow the full warp, inertial approach and guided mooring.
      target ? 60000 : 35000,
    )
    await p.waitForTimeout(900)
    const ended = await p.evaluate(() => ({
      id: messages.scene.sector.id,
      way: messages.scene.sector.orbit,
      docked: !!messages.self.docked,
      port: messages.scene.entities.some((e) => e.kind === 'station'),
      gate: messages.scene.entities.some((e) => e.kind === 'gate'),
    }))
    console.log('arrival', ended)
    assert.deepEqual(ended, { id: system, way, docked: target, port: target, gate: !target })
    await shot('landing')
    assert.deepEqual(errors, [])
    console.log('PASS real step-by-step navigation via nested chart')
  },
  { states: [{ Docked: true }] },
)
