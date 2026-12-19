import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const gpu = !process.env.SW_OUTLINE
const office = '.ps-office'
await game(
  async (pilot) => {
    const { p, wait, action, click, snapshot } = await pilot(1780, 991, 0)
    const desk = p.locator(office)
    const plan = () =>
      desk.evaluate((el) => ({
        ...el.dataset,
        cmd: el.querySelector('.ps-primary')?.innerText,
        words: el.querySelector('.ps-results')?.innerText.replaceAll('\n', ' '),
      }))
    const still = async (name, ms = 422) => {
      await p.mouse.move(5, 6)
      await p.waitForTimeout(ms)
      console.log(name, await plan())
      assert.doesNotMatch(await desk.innerText(), /NaN|undefined|Infinity/)
      await snapshot('plate-' + name)
    }
    await p.keyboard.press('Alt+t')
    await desk.waitFor()
    await still('first', 1430)
    assert.equal((await plan()).star, '16')
    await click('.ps-mode button:nth-child(2)')
    await still('angle')
    assert.equal(await desk.locator('.ps-film canvas').getAttribute('data-rendered'), 'parallax')
    await click('.ps-mode button:nth-child(3)')
    await still('discs', 1590)
    await click('.ps-mode button:first-child')
    await desk.locator('select[data-facility=gate]').selectOption('34')
    await still('short')
    assert.equal((await plan()).quality, '2')
    await action('psRead')
    await wait(() => messages.self.action === 'parallax')
    await still('taking')
    await action('psStop')
    await wait(() => messages.self.action === 'idle')
    assert(!(await p.evaluate(() => messages.brief.career.exposure)))
    await action('psRead')
    await wait(() => messages.brief.career.exposure?.ref)
    await still('signed')
    assert.match((await plan()).cmd, /11\.55 AU/)
    await p.reload()
    await wait(
      () =>
        messages.brief?.career.exposure?.ref &&
        document.querySelector('#tracked [data-tab=parallax]'),
    )
    await click('#tracked [data-tab=parallax]')
    await still('reopened')
    assert.equal(await desk.locator('[data-point=B]').getAttribute('data-way'), '34')
    await action('psFly')
    await wait(() => messages.self.action === 'cross')
    await still('cross')
    await wait(
      () => messages.self.action === 'idle' && messages.scene.sector.orbit === 34,
      null,
      24000,
    )
    await still('second', 880)
    await action('psRead')
    await wait(() => messages.brief.career.exposure?.b)
    await still('ready')
    assert.match((await plan()).cmd, /11\.55 AU/)
    await action('psDock')
    await wait(()=>messages.self.action==='cross')
    const inboundMs=await p.evaluate(()=>messages.scene.owner.inbound.ticks*200)
    await wait(() => messages.self.docked && !messages.scene.sector.orbit, null, inboundMs+28000)
    await still('submit')
    await action('psFile')
    await wait(() => messages.brief.career.plates?.length === 1)
    await still('filed', 2720)
    const result = await p.evaluate(() => ({
      credits: messages.self.credits,
      plates: messages.brief.career.plates,
      standing: messages.brief.career.standing,
    }))
    console.log(result)
    assert.equal(result.credits, 29700)
    assert.equal(result.standing, 2)
    assert.equal((await plan()).record, 'archive')
    console.log(
      'PASS two live readings, cancelled first try, flight to local gate, return, settlement',
    )
  },
  { gpu, states: [{ Sector: 0, Orbit: 0 }] },
)
