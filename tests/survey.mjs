import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(async (pilot) => {
  const { p, click, wait, snapshot, action, close } = await pilot(1520, 896)
  const pick = (i) => click('.orbital-row[data-way="' + i + '"]')
  const travel = async (i) => {
    await p.keyboard.press('.')
    await click('.sky-filter [data-changes*="survey"]')
    await pick(i)
    if (i === 1) {
      await p.waitForTimeout(480)
      await snapshot('orbit-survey')
    }
    await action('setOrbit')
    await wait(() => messages.self.action === 'spool')
    await wait(() => messages.self.action === 'cross')
    if (i === 1) {
      await p.waitForTimeout(1150)
      await snapshot('orbit-fold')
    }
    await wait(
      (i) => messages.scene.sector.orbit === i && messages.self.action === 'idle',
      i,
      23000,
    )
    if (i === 4) await wait(() => document.querySelector('.solar-state'))
    await wait(() => document.querySelector('#tracked [data-act=doSurvey]'))
    await click('#tracked [data-act=doSurvey]')
    await wait(() => ['sample', 'mine', 'salvage'].includes(messages.self.action))
    if (i === 2) await click('#modules [data-act=boost]')
    await p.waitForTimeout(1800)
    await snapshot('orbit-job-' + i)
    await wait((bits) => messages.brief?.career?.charts?.[0] === bits, (1 << i) - 1, 27000)
    if (i === 2) await p.keyboard.press('Space')
    console.log('PASS certified', i, 'record', await p.evaluate(() => messages.brief.career.charts))
  }
  for (const i of [1, 2, 3, 4]) await travel(i)
  await click('#tracked [data-act=dock]')
  await wait(() => messages.self.action === 'cross')
  const descent = await p.evaluate(()=>messages.scene.owner.inbound.ticks*200)
  // Final system crossing, deceleration, sublight clearance and docking.
  await wait(() => messages.self.docked && !messages.scene.sector.orbit, null, descent+28000)
  const wallet = await p.evaluate(() => messages.self.credits)
  await click('#tracked [data-act=orbits]')
  await action('submitChart')
  await wait(() => messages.brief.career.charts?.[0] === 31)
  assert.equal(await p.evaluate(() => messages.self.credits), wallet + 18500)
  await snapshot('orbit-settled')
  if (await p.locator('#dialog').isVisible()) await close()
  await p.reload()
  await wait(() => messages.brief?.career?.charts?.[0] === 31)
  console.log('PASS 4 activities, return home, once-only chart redemption and persistence')
})
