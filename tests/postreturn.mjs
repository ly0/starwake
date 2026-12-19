// The home station has identifier zero. Test both explicit trip guidance
// and a detour through a different berth in the same system.
import { game } from './harness.mjs'
import { portAt } from '../web/galaxy.js'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const { p, open, click, tab, wait, close, snapshot } = await pilot(1680, 1000, 0)
    const local = portAt(0, 18)
    const checkStop = async (i) =>
      wait(
        (i) =>
          messages.self?.docked &&
          messages.scene?.sector?.id === 0 &&
          (messages.scene.sector.orbit || 0) === i &&
          messages.brief?.offers?.[0]?.ports?.from === 4096 * i,
        i,
        35000,
      )
    await checkStop(18)
    await open('tasks')
    await tab('offers')
    await click('[data-mail-row="6"]')
    await wait(() => document.querySelector('.post-order')?.dataset.to === '0')
    const n = p.locator('.post-order')
    assert.match(await n.innerText(), /岚港空间站/)
    assert.equal(await n.getAttribute('data-from'), String(local))
    await click('[data-do=contract]')
    await wait(
      () => messages.brief.career.task?.ports?.to === 0 && document.querySelector('[data-do=mailPlot]'),
    )
    const ticket = await p.evaluate(() => messages.brief.career.task.ports.ticket)
    assert(ticket > 0)
    await click('[data-do=mailPlot]')
    await wait(() => document.querySelector('[data-act=nextGate]'))
    assert.match(await p.locator('.plan-dest').innerText(), /岚港空间站/)
    assert.match(await p.locator('.plan-next').innerText(), /179,311 km/)
    await p.waitForTimeout(860)
    assert.equal(await p.evaluate(() => messages.self.docked), true)
    await snapshot('post-mark')
    await click('[data-act=clearPlan]')
    await open('cargo')
    const entry = p.locator('#content [data-bin="ship"] [data-store="task"]')
    await entry.waitFor({ state: 'visible' })
    assert.match(await entry.innerText(), /密封快件\s*12 m³/)
    await wait(() => !!document.querySelector('#content [data-store=task] time')?.textContent)
    assert.equal(await p.locator('#content [data-bin=ship] [data-item]').count(), 0)
    assert(await p.locator('#content [data-store=unload]').isDisabled())
    assert.equal(await p.locator('#content [data-bin=vault] [data-store=task]').count(), 0)
    await snapshot('post-sealed')
    assert.match(await entry.innerText({ timeout: 3500 }), /岚港空间站/)
    await entry.click()
    assert.equal(await n.getAttribute('data-to'), '0')
    await close()
    console.log('marked, cargo opened task')
    await p.keyboard.press(';')
    await click('[data-directory="1"]')
    await click('#rows [data-address="5"]')
    await p.keyboard.press('d')
    await checkStop(5)
    await p.reload()
    await checkStop(5)
    await open('tasks')
    await tab('active')
    await wait(() => document.querySelector('.post-divert'))
    assert.equal(await p.evaluate(() => messages.brief.career.task.ports.ticket), ticket)
    assert.equal(await p.evaluate(() => messages.self.freight), 12)
    assert.equal(await p.locator('[data-do=deliver]').count(), 0)
    assert.equal(await n.getAttribute('data-to'), '0')
    assert.match(await n.innerText(), /快件仍在货舱/)
    await snapshot('post-detour')
    console.log('in the wrong port', (await p.locator('.post-divert').innerText()).split('\n').at(-1))
    await click('[data-do=mailSail]')
    await checkStop(0)
    await open('tasks')
    await tab('active')
    await wait(() => document.querySelector('[data-do=deliver]'))
    assert.equal(await n.getAttribute('data-received'), 'true')
    assert.match(await n.innerText(), /179,311 km/)
    await click('[data-do=deliver]')
    await wait(() => !messages.brief.career.task.event && !messages.self.freight)
    const end = await p.evaluate(() => [
      messages.self.credits,
      messages.brief.career.travel.legs.map((r) => [r.from, r.to]),
    ])
    console.log('delivered', end)
    assert.deepEqual(end, [
      29585,
      [
        [portAt(0, 5), 0],
        [local, portAt(0, 5)],
      ],
    ])
    assert.deepEqual(errors, [])
    console.log('PASS zero-port actual delivery after plot, diversion and reconnect')
  },
  { states: [{ Sector: 0, Orbit: 18, Docked: true }] },
)
