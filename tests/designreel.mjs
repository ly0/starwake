// Film a disposable pilot's ordinary game controls. The browser supplies
// the frames and game mix, with no edits to the pilot or simulation.
import { game } from './harness.mjs'
import { record, prepare, encodeMemory, chapters } from './capture.mjs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
const folder = process.env.SW_DESIGN_FILM,
  buffers = []
await game(
  async (pilot, errors) => {
    const { p, wait, open, action, tab, click, close, snapshot } = await pilot(1760, 1000, 0)
    const pause = (ms) => p.waitForTimeout(folder ? ms : Math.min(ms, 240))
    const hide = () => p.mouse.move(1630, 968)
    const photo = async (id, ms = 1350) => {
      await hide()
      await pause(ms)
      await snapshot('dispatch-' + id)
      console.log(
        id,
        await p.evaluate(() => [
          messages.self.credits,
          messages.self.speed,
          messages.self.action,
          messages.brief.stats.draw,
        ]),
      )
    }
    const text = (sel, word) => p.locator(sel).getByText(word, { exact: true }).first().click()
    const trip = async (mark) => {
      mark('试装 · 轻装快线')
      await pause(1470)
      await p.keyboard.press('i')
      await tab('bluefit')
      await text('.bf-filters', '动力')
      await photo('bare', 1770)
      for (const n of [17, 18, 3]) {
        await click('[data-do=bfPart][data-part="' + n + '"]')
        await hide()
        await pause(1190)
      }
      await photo('fast', 1540)
      await text('.bf-rows', '制动')
      await photo('brake', 1850)
      await text('.bf-rows', '增压')
      await photo('pulse', 1730)
      mark('双舰试飞 · 起步与折返')
      await action('bfTrial')
      await wait(() => document.querySelector('#trial-desk').open)
      await pause(1900)
      await click('[data-lab=lanes]')
      await wait(() => document.querySelector('.db-deck')?.getAttribute('aria-busy') === 'false')
      await photo('lanes', 2360)
      await pause(1870)
      await click('#trial-desk [data-mode=reverse]')
      await photo('reverse', 2280)
      await pause(2360)
      await click('[data-lab=close]')
      await wait(() => !document.querySelector('#trial-desk').open)
      mark('方案入库 · 采购授权')
      await action('bfShare')
      await p.locator('#bfName').fill('轻装快线')
      await pause(1240)
      await action('bfSave')
      await wait(() => messages.brief.career.designs?.length === 1)
      await photo('entry', 1570)
      await text('.bf-segs', '方案库')
      await pause(1550)
      await action('bfApply')
      assert.equal(await p.evaluate(() => messages.self.credits), 28500)
      await photo('bill', 2240)
      await click('#checkAction [data-do=yes]')
      await wait(() => messages.self.credits === 14900 && messages.brief.stats.draw === 42)
      await photo('installed', 2080)
      await close()
      await pause(1160)
      mark('岚港离站 · 全速推进')
      await p.keyboard.press('5')
      await wait(() => messages.self.action === 'idle' && !messages.self.docked)
      await pause(1580)
      await click('#drive-tab')
      await pause(1230)
      await click('[data-thrust="100"]')
      await hide()
      await wait(() => messages.self.speed > 1640)
      await photo('start', 540)
      await wait(() => messages.self.speed >= 2558)
      await photo('limit', 760)
      mark('断推 · 等待停稳')
      await p.keyboard.press('Space')
      await wait(() => messages.self.speed < 2300)
      assert.ok(await p.evaluate(() => messages.self.speed > 0))
      await photo('coast', 630)
      await wait(() => messages.self.speed === 0, null, 22000)
      await photo('stop', 1140)
      await pause(1060)
      const rec = await p.evaluate(() => [
        messages.self.maxSpeed,
        messages.self.speed,
        messages.self.credits,
        messages.brief.career.installed[0],
        messages.brief.career.designs[0].code,
      ])
      assert.deepEqual(rec, [2564, 0, 14900, [17, 18, 3, 0, 0, 0], 'SW1-00-HJ3000-01'])
      assert.deepEqual(errors, [])
      console.log('PASS saved fit, simultaneous purchase, paired trial, undock, cruise, drift and stop', rec)
    }
    await p.waitForTimeout(1450)
    await hide()
    if (folder) await record(p, resolve(folder), trip, buffers)
    else await trip(console.log)
  },
  { states: [{ Docked: true }], pilotIds: ['u00000000000005e4'], pilotNames: ['青崖'], prepare },
)
if (folder) {
  const raw = resolve(folder, 'flight.mp4')
  await encodeMemory(folder, raw, buffers)
  chapters(folder, raw, 'docs/dispatchfit.mp4', '星潮 · 轻装快线')
}
