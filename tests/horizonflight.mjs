// End to end. The disc instrument is observational only. Both exposures
// and the journal entry have to be earned through the regular commands.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const states = [{ Sector: 0, Orbit: 0 }]
await game(
  async (pilot) => {
    const { p, wait, action, click, snapshot } = await pilot(1592, 940, 0)
    const lens = p.locator('#lens-desk')
    const desk = p.locator('.ps-office')
    const get = () =>
      p.evaluate(() => ({
        credits: messages.self.credits,
        action: messages.self.action,
        exposure: messages.brief.career.exposure,
        plates: messages.brief.career.plates,
        standing: messages.brief.career.standing,
        orbit: messages.scene.sector.orbit || 0,
        system: messages.scene.sector.id,
        docked: !!messages.self.docked,
      }))
    const start = await get()
    const shot = async (id) => {
      await p.mouse.move(2, 2)
      await p.waitForTimeout(280)
      await snapshot('lensing-' + id)
    }
    const bh = (op) => click('#lens-desk [data-bh="' + op + '"]')
    const open = async () => {
      await p.keyboard.press('Alt+b')
      await lens.waitFor()
      assert.equal(await lens.locator('[data-bh=list] b').innerText(), '烬海')
    }
    await open()
    const expected = await lens.locator('.bh-program p').innerText()
    assert.match(expected, /1,600 CR/)
    await shot('plan')
    await click('button[data-band="2"]')
    await bh('pause')
    await bh('guide')
    await p.keyboard.press('Escape')
    assert(await lens.isVisible())
    assert.deepEqual(await get(), start)
    await bh('measure')
    await desk.waitFor()
    const panel = () =>
      desk.evaluate((e) => ({
        ...e.dataset,
        cmd: e.querySelector('.ps-primary')?.innerText,
        angle: e.querySelector('[data-meter=angle]')?.innerText,
      }))
    const a = await panel()
    console.log('planned', expected, a)
    assert.equal(a.star, '64')
    assert.equal(a.quality, '3')
    await shot('site-a')
    await action('psRead')
    await wait(() => messages.brief.career.exposure?.ref)
    const first = await get()
    assert.equal(first.exposure.star, 64)
    assert.equal(first.exposure.system, 0)
    assert.equal(first.credits, start.credits)
    await action('psHorizon')
    await lens.waitFor()
    await bh('list')
    await click('.bh-catalog button:nth-child(2)')
    assert.match(await lens.locator('.bh-program p').innerText(), /保留记录.*烬海/)
    await bh('measure')
    await desk.waitFor()
    assert.deepEqual((await get()).exposure, first.exposure)
    assert.equal((await panel()).star, '64')
    await action('psFly')
    await wait(() => messages.self.action === 'cross', null, 18000)
    await wait(() => messages.self.action === 'idle' && !!messages.scene.sector.orbit, null, 48000)
    await shot('site-b')
    const second = await get()
    console.log('at gate', second.orbit, await panel())
    assert.deepEqual(second.exposure, first.exposure)
    await action('psRead')
    await wait(() => !!messages.brief.career.exposure?.b)
    const signed = await get()
    assert.equal(signed.credits, start.credits)
    await p.reload()
    await wait(() => messages.brief?.career.exposure?.b && messages.scene?.sector?.orbit)
    await open()
    assert.match(await lens.locator('.bh-program small').innerText(), /待提交/)
    await bh('measure')
    await desk.waitFor()
    assert.equal((await panel()).record, 'ready')
    await action('psDock')
    await wait(() => messages.self.docked && !messages.scene.sector.orbit, null, 56000)
    assert.equal((await get()).credits, start.credits)
    await action('psFile')
    await wait(() => messages.brief.career.plates?.length === 1)
    await wait(() => document.querySelector('.ps-office')?.dataset.record === 'archive')
    await shot('receipt')
    const after = await get()
    assert(!after.exposure)
    assert.equal(after.credits - start.credits, 1600)
    assert.equal(after.standing, 3)
    assert.equal(after.plates[0].system, 0)
    assert.equal(after.plates[0].star, 64)
    await action('psHorizon')
    await lens.waitFor()
    assert.match(await lens.locator('.bh-program p').innerText(), /已有同级或更高记录/)
    console.log(
      'PASS live lens to two real readings, preservation, reconnect and settlement',
      JSON.stringify({ start, signed, after, report: await panel() }),
    )
  },
  { states, pilotIds: ['u00000000000005e4'] },
)
