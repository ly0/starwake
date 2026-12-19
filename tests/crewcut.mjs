import { fromSeam } from './fieldseat.mjs'
// The second ship uses its own normal network socket. The first ship must
// see the same mineral reserves, without receiving a copy of its order.
import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
const phone = process.argv.includes('--phone'),
  flat = process.argv.includes('--flat')
const tag = phone ? 'touch' : flat ? 'chart' : 'wing'
await game(
  async (pilot, errors, companion) => {
    const { p, wait, click, snapshot } = await pilot(phone ? 390 : 1570, phone ? 844 : 960, 0)
    const other = await companion(1)
    const its = other.self.id
    const self = await p.evaluate(() => messages.self.id)
    const key = (k) => p.keyboard.press(k)
    const shot = async (k) => snapshot(tag + '-' + k)
    const tray = (q) => click('#assay ' + q)
    const unfold = async () => {
      if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
    }
    await unfold()
    await click('#tabs [data-filter=asteroid]')
    await click('#rows [data-select=o14-a3]')
    await click('#overview .ore-link')
    await wait(() => document.querySelector('#assay')?.dataset.target === 'o14-a3')
    await tray('[data-ore=survey]')
    await p.waitForTimeout(965)
    await shot('survey')
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    assert.equal(await p.evaluate(() => messages.self.energy), 100)
    assert.ok(!(await p.evaluate(() => messages.self.sensors?.tracks?.some((e) => e?.id))))
    await tray('[data-amount=amount]')
    await p.fill('#ore-goal', '70')
    await tray('[data-ore=power]')
    assert.equal(await p.getAttribute('#assay [data-ore=power]', 'aria-pressed'), 'true')
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    await tray('[data-ore=start]')
    other.send('mineTo', { origin: 1, target: 'o14-a3', item: 14, slot: 0, value: 45, mode: 'normal' })
    await wait(() => messages.self.mining?.goal === 70 && messages.self.mining.high)
    const id = await p.evaluate(() => messages.self.mining.run)
    await unfold()
    await tray('[data-ore=survey]')
    await p.waitForTimeout(450)
    await shot('approach')
    if (phone) await click('[data-act=collapseList]')
    await wait(
      ({ its, self }) =>
        messages.scene.cuts?.some((c) => c.ship === its && !c.high) &&
        messages.scene.cuts?.some((c) => c.ship === self && c.high),
      { its, self },
      40000,
    )
    await wait(() => document.querySelector('.assay-head small')?.textContent.includes('1 艘同采'))
    const readings = await p.evaluate((its) => {
      const q = messages.scene,
        rock = q.entities.find((e) => e.id === 'o14-a3'),
        o = q.entities.find((e) => e.id === its)
      const recent = q.cuts.find((c) => c.ship === its)
      const markers = [...document.querySelectorAll('#markers .assayed')].map((n) => n.title)
      return { otherOrder: !!o.mining, keys: Object.keys(recent).sort(), remaining: rock.hp, markers }
    }, its)
    assert.ok(!readings.otherOrder)
    assert.deepEqual(readings.keys, ['at', 'rock', 'ship'])
    assert.ok(readings.remaining < 1200)
    await shot('paired')
    if (phone) await click('#banner .work-info')
    await wait(() => !document.querySelector('#overview').classList.contains('collapsed'))
    await tray('[data-ore=survey]')
    await p.waitForTimeout(285)
    await shot('intersect')
    assert.equal(await p.evaluate(() => messages.self.mining.run), id)
    const b = p.locator('#banner [data-act=stop]')
    if (phone) await b.click()
    else await key('Space')
    await wait(() => messages.self.action === 'idle' && !messages.self.mining)
    const n = await p.evaluate(() => messages.self.cargo)
    assert.ok(n > 0 && n < 70)
    await wait((id) => !messages.scene.cuts?.some((c) => c.ship === id), self)
    await wait((id) => messages.scene.entities.find((e) => e.id === id)?.action === 'idle', its, 18000)
    await wait(() => !document.querySelector('.assay-head small')?.textContent.includes('同采'))
    assert.equal(other.self.cargo, 45)
    assert.equal(await p.evaluate(() => messages.scene.entities.find((e) => e.id === 'o14-a3').hp), 1200 - 45 - n)
    await shot('cancel')
    // A fresh order below one regular cycle uses ordinary power, sends one
    // final visual cue and cannot restart after the last result expires.
    if (phone) await unfold()
    await tray('[data-amount=amount]')
    await p.fill('#ore-goal', String(n + 1))
    await tray('[data-ore=power]')
    await tray('[data-ore=start]')
    await wait(() => messages.self.mining?.result === 'quota')
    assert.deepEqual(
      await p.evaluate(() => {
        const m = messages.self.mining
        return [m.last, m.cost, m.taken, m.rounds, m.boosted || 0]
      }),
      [1, 3, 1, 1, 0],
    )
    await wait(() => !!document.querySelector('.assay-output.replay'))
    assert.equal(await p.evaluate(() => messages.self.cargo), n + 1)
    if (phone) await unfold()
    await shot('tail')
    await p.waitForTimeout(5200)
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    assert.equal(await p.evaluate(() => messages.self.cargo), n + 1)
    assert.equal(await p.locator('.assay-output.replay').count(), 1)
    await click('#assay-back')
    await wait(() => document.querySelector('#assay').hidden && !document.querySelector('#markers .assayed'))
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      tag,
      'two simultaneous miners, actual public reduction, pulse privacy, stop, single-unit tail, result retention',
      { mine: n + 1, theirs: 45, markers: readings.markers },
    )
  },
  { states: [fromSeam(2.65,-8.2),fromSeam(2.65,-8.2)], gpu: !flat, touch: phone },
)
