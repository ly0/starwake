import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { show, selectUnit, check } from './systempilot.mjs'
import { ring, ringMatches, ringSource, ringFacts, ringInfo, ringStat } from '../web/projectors.js'
import registry from '../internal/sim/territory.json' with { type: 'json' }
const models = registry.articles.filter(ring)
assert.equal(models.length, 125)
for (const a of models) {
  assert.match(ringSource(a)[0], /震波器/)
  assert.match(ringFacts(a), /单轮伤害/)
  assert.match(ringFacts(a), /设施净距/)
  assert.equal(ringMatches({ fields: { ringSize: 4 } }, a), a.stats.pulseSize === 4)
  assert.ok(ringInfo(a).length >= 5)
  assert.doesNotMatch(ringStat(a, 'pulseClass', a.stats.pulseClass), /undefined/)
}
const cycle = (a, id) =>
  a.wait((id) => messages.self.systems?.runs?.some((r) => r.id === id && r.left > 0), id)
async function photo(a, file, pause = 200) {
  await a.p.mouse.move(9, 9)
  await a.p.waitForTimeout(pause)
  await a.snapshot(file)
}
async function fleet(a, count) {
  await a.p.keyboard.press('f')
  await a.p.fill('#fleetName', '照夜')
  await a.p.locator('#fleetName').press('Enter')
  await a.wait((n) => messages.fleet?.members?.length === n, count)
  await a.close()
}
async function flight(stage, run) {
  if (process.env.SW_RADIAL_CASE && process.env.SW_RADIAL_CASE !== stage) return
  const seed = await chartworld(stage)
  await game(
    async (pilot, errors) => {
      const [a, b] = await Promise.all([
        charter(pilot, 0, 1600, 1000),
        stage === 'radial' ? charter(pilot, 1, 1360, 900) : null,
      ])
      for (const u of [a, b].filter(Boolean))
        u.p.on('console', (e) => {
          if (/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(e.text()))
            errors.push(e.text().slice(-560))
        })
      try {
        await run(a, b)
        assert.deepEqual(errors, [])
        console.log('PASS', stage)
      } catch (error) {
        for (const [i, u] of [a, b].entries())
          if (u) {
            await u.snapshot('issue-' + stage + i)
            console.error(
              stage,
              i,
              await u.read(() => ({
                texts: document.querySelector('#dialog[open]')?.innerText?.slice(-450),
                order: messages.systemReadings?.revision,
                first: messages.systemReadings?.slots?.[0],
                runs: messages.self.systems?.runs,
                probe: messages.scene.entities?.find((e) => e.kind === 'fieldProbe'),
                notice: messages.notice,
                work: messages.workshop?.message,
                fleet: messages.fleet?.members?.length,
              })),
              errors.slice(-2),
            )
          }
        throw error
      }
    },
    { ...seed, serverBinary: process.env.SW_SYSTEM_SERVER, pilotNames: ['照海', '寻川'] },
  )
}
await flight('radialDock', async (a) => {
  await show(a)
  await a.pick('sysKind', 'radialPulse')
  await a.wait(() => document.querySelectorAll('.ss-entry').length === 125)
  await a.pick('ringSize', 3)
  await a.wait(() => document.querySelectorAll('.ss-entry').length === 28)
  await a.pick('ringBand', 5)
  await a.wait(() => document.querySelectorAll('.ss-entry').length === 1)
  await a.pick('ringClass', 6)
  await selectUnit(a, 8210)
  await a.wait(() => document.querySelector('.ss-cast [data-equipment="18210"] canvas'))
  assert.match(await a.p.locator('.rs-chart').innerText(), /180 HP/)
  assert.equal(await a.p.locator('.rs-bands .live').count(), 4)
  await a.set('拆解')
  await a.wait(() => document.querySelector('.ss-cast [data-explode="1"] canvas'))
  await photo(a, 'spectrum', 1710)
  await a.set('合拢')
  for (const name of ['ringClass', 'ringBand', 'ringSize']) await a.pick(name, 0)
  await a.pick('ringSize', 2)
  await a.pick('ringClass', 1)
  await selectUnit(a, 8159)
  await a.wait(() => document.querySelector('.ss-cast [data-equipment="18159"] canvas'))
  await check(a, 'catalogue')
  await a.trade('rackMount')
  await a.wait(
    () =>
      messages.workshop.pages?.instruments?.slots?.includes(8159) &&
      messages.systemReadings?.slots?.some((x) => x.unit === 8159 && x.ring?.cycle === 7500),
  )
  await check(a, 'fit')
  for (const [width, height] of [
    [1280, 720],
    [1050, 692],
    [820, 662],
    [390, 844],
  ]) {
    await a.p.setViewportSize({ width, height })
    await check(a, 'fit-' + width)
  }
})
await flight('radialBan', async (a) => {
  await a.wait(
    () =>
      document.querySelector('.sw-device[data-flight="0"]') &&
      messages.brief?.career?.equipment?.instruments?.[100]?.[0] === 8257,
  )
  await a.p.keyboard.press('F1')
  await a.wait(() => document.querySelector('.rs-orders') && messages.systemReadings?.slots[0]?.block)
  assert.match(await a.p.locator('.rs-orders').innerText(), /12,?600|学区|边缘|交战保护/)
  assert.equal(await a.cmd('fire').count(), 4)
  assert.equal(await a.p.locator('.rs-orders button:not(:disabled)').count(), 0)
  assert(!(await a.read(() => messages.self.systems?.runs?.length)))
  await photo(a, 'ban', 850)
})
await flight('radialWear', async (a) => {
  await show(a)
  await selectUnit(a, 8159)
  await a.set('操作与补给')
  await a.wait(() => document.querySelector('.rs-thermal'))
  assert.match(await a.p.locator('.rs-thermal').innerText(), /73%/)
  await photo(a, 'wear', 740)
  await a.p.getByText('前往维修', { exact: true }).first().click()
  await a.wait(() => document.querySelector('[data-do=ftService]'))
  await photo(a, 'repair')
  await a.p.locator('[data-do=ftService]').first().click()
  await a.click('#dialog [data-do=yes]')
  await a.wait(
    () =>
      !messages.brief?.career?.equipment?.wear?.[100]?.[0] &&
      messages.brief?.career?.equipment?.instruments?.[100]?.[1] === -8159,
  )
})
await flight('radial', async (a, b) => {
  await fleet(a, 1)
  await fleet(b, 2)
  await a.wait(() => messages.fleet?.members?.length === 2)
  await b.p.keyboard.press('F1')
  await cycle(b, 8129)
  await a.wait(() => messages.self.interdiction?.depth === 1)
  await a.p.bringToFront()
  await a.p.keyboard.press('F1')
  await a.wait(
    () =>
      document.querySelector('.rs-orders') && messages.systemReadings?.slots?.[0]?.ring?.charges === 1,
  )
  const sample = await a.read(() => messages.systemReadings.slots[0].ring)
  assert.equal(sample.count, 1)
  assert.equal(sample.cycle, 7500)
  assert.equal(sample.fast, 6375)
  assert(!(await a.read(() => messages.self.systems?.runs?.length)))
  await check(a, 'risk')
  await a.hit('fire', '连续超载')
  await a.wait(() => document.querySelector('#dialog [data-do=yes]'))
  assert.match(await a.p.locator('#dialog').innerText(), /超载.*6\.375/)
  await photo(a, 'authorize')
  await a.click('#dialog [data-do=yes]')
  await cycle(a, 8210)
  await a.wait(() => messages.self.systems.runs[0].heated && messages.self.systems.runs[0].repeat)
  await a.wait(() => document.querySelector('.sw-device.burning[data-flight="0"]'))
  await check(a, 'heat')
  await a.close()
  await a.p.keyboard.press('F1')
  await a.wait(() => !messages.self.systems.runs[0].repeat)
  await a.wait(() => messages.scene.entities?.some((f) => f.kind === 'fieldProbe' && f.hp === 820))
  await a.p.keyboard.press('F3')
  await a.wait(() => document.querySelector('.rs-orders'))
  await a.hit('fire', '释放震波')
  await a.click('#dialog [data-do=yes]')
  await a.close()
  await a.wait(() => document.querySelector('canvas[data-salvo="release"]'))
  await photo(a, 'shell', 60)
  await a.wait(() => messages.scene.entities?.some((f) => f.kind === 'fieldProbe' && f.hp === 570))
  await photo(a, 'after')
  console.log('fleet shot', sample)
})
