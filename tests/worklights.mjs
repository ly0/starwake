import { fromSeam } from './fieldseat.mjs'
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const quiet = process.argv.includes('--quiet')
const tag = quiet ? 'portrait' : 'fleet'
const count = quiet ? 3 : 6
await game(
  async (pilot, errors, companion) => {
    const { p, click, wait, snapshot } = await pilot(quiet ? 390 : 1668, quiet ? 844 : 961, 0)
    const other = []
    for (let i = 1; i < count; i++) other.push(await companion(i))
    const key = (k) => p.keyboard.press(k)
    const unfold = async () => {
      if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
    }
    const wide = '#assay [data-ore=wide]'
    const shot = (k) => snapshot(tag + '-' + k)
    await unfold()
    await click('#rows [data-select="o14-a3"]')
    await key('Shift+m')
    await wait(() => document.querySelector('[data-ore=wide]')?.disabled)
    await click('#assay [data-ore=start]')
    for (const c of other) c.send('mine', { target: 'o14-a3' })
    await wait(() => messages.self.action === 'mine')
    const order = await p.evaluate(() => messages.self.mining.run)
    assert.equal(await p.locator('canvas[data-collectors]').count(), 0)
    await wait(
      (n) =>
        messages.scene.cuts?.filter(c=>c.rock==='o14-a3').length === n &&
        messages.self.sensors?.extracting &&
        document.querySelector('canvas[data-collectors]')?.dataset.collectors == 2 * n,
      count,
      43000,
    )
    await p.waitForTimeout(500)
    await shot('near')
    await unfold()
    await click(wide)
    await wait(
      (n) => document.querySelector('canvas[data-ore-view]')?.dataset.oreView === 'o14-a3 ' + n,
      count,
      5800,
    )
    await p.waitForTimeout(1350)
    assert.equal(await p.getAttribute(wide, 'aria-pressed'), 'true')
    await shot('wide')
    await key('h')
    await wait(() => document.body.classList.contains('cinema'))
    await p.waitForTimeout(1240)
    assert.ok(!(await p.isVisible('#overview')))
    assert.ok(!(await p.isVisible('#banner')))
    assert.ok(!(await p.isVisible('#markers')))
    await shot('clean')
    assert.equal(await p.getAttribute('canvas[data-ore-view]', 'data-collectors'), String(2 * count))
    await key('h')
    await unfold()
    await wait(() => document.querySelector('#overview')?.offsetWidth > 0)
    await click(wide)
    await wait(() => !document.querySelector('canvas[data-ore-view]'))
    await unfold()
    await click(wide)
    await wait(() => document.querySelector('canvas[data-ore-view]'))
    await p.mouse.move(quiet ? 160 : 750, quiet ? 380 : 510)
    await p.mouse.down()
    await p.mouse.move(quiet ? 220 : 884, quiet ? 427 : 540, { steps: 6 })
    await p.mouse.up()
    await wait(() => !document.querySelector('canvas[data-ore-view]'))
    assert.equal(await p.evaluate(() => messages.self.mining.run), order)
    assert.ok(await p.evaluate(() => messages.self.mining.taken > 0))
    await key('Space')
    await wait(() => messages.self.action === 'idle')
    for (const c of other) c.send('stop')
    await wait(() => !messages.scene.cuts?.some(c=>c.rock==='o14-a3') && !document.querySelector('canvas[data-collectors]'))
    await shot('manual')
    assert.deepEqual(errors, [])
    console.log('PASS', tag, 'actual workhead/face pairs, lens, cinema, return, manual camera and stop', {
      ships: count,
      beams: count * 2,
    })
  },
  {
    states: Array.from({ length: count }, (_, i) => ({ ...fromSeam(0,0,9), Career: { active: i % 5, owned: 254 } })),
    touch: quiet,
    prepare: async (p) => {
      if (quiet) await p.emulateMedia({ reducedMotion: 'reduce' })
    },
  },
)
